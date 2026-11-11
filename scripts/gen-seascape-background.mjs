// 生成青蓝调水彩海景背景图（对照参考图 36.webp）。
//
// 为什么用 canvas 直接算噪声而不用 SVG 滤镜：
// SVG 滤镜里「噪声 → alpha → 合成」的浓淡关系很难量化，改一个参数就得重新渲染
// 一次才知道对不对。canvas 里可以逐像素算完立刻统计纹理指标，直接对着参考图调。
//
// 参考图实测（海面区 y 62%–98%）：
//   水平相邻像素亮度差 2.97 / 垂直 8.17  → 横向连续、上下分明
//   平均梯度 16.72、硬边像素 17.8%        → 有笔触起伏，边缘是湿边不是直边
//   水平自相关到 lag=39 仍在上升          → 团块横向尺度 > 39px
// → 笔触是**横向拉长的湿边色域**，不是一根根规则色带，也不是平涂。
//
// 实现：各向异性 fBm 值噪声。横向频率低、纵向频率高 → 噪声天然形成横向笔触；
// 用 ridged（脊状）变换让笔触出现明确的浓淡边界，再用高斯柔化把边化成湿边。
// — English: the sea is built from an anisotropic fBm value-noise field — long
//   in x, short in y — so the noise forms horizontal strokes; a ridged transform
//   gives them wet edges rather than flat bands.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT_DIR = join(import.meta.dirname, '..', 'apps', 'desktop', 'public');
const W = 1920;
const H = 1080;
const HORIZON = 545;

/* ── 确定性噪声 ───────────────────────────────────────────────── */
function makeHash(seed) {
  let s = seed >>> 0;
  return (ix, iy) => {
    // 整数哈希（xorshift 变体），保证同一 seed 每次结果一致
    let h = (ix * 374761393 + iy * 668265263 + s * 2246822519) >>> 0;
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
  };
}

const smooth = (t) => t * t * (3 - 2 * t);

/** 二维值噪声，频率分别给 x/y（用于各向异性）。 */
function valueNoise(hash, x, y, fx, fy) {
  const px = x * fx, py = y * fy;
  const ix = Math.floor(px), iy = Math.floor(py);
  const tx = smooth(px - ix), ty = smooth(py - iy);
  const v00 = hash(ix, iy), v10 = hash(ix + 1, iy);
  const v01 = hash(ix, iy + 1), v11 = hash(ix + 1, iy + 1);
  const a = v00 + (v10 - v00) * tx;
  const b = v01 + (v11 - v01) * tx;
  return a + (b - a) * ty;
}

/** 各向异性 fBm。 */
function fbm(hash, x, y, fx, fy, octaves) {
  let sum = 0, amp = 1, norm = 0, cf = 1;
  for (let o = 0; o < octaves; o += 1) {
    sum += valueNoise(hash, x, y, fx * cf, fy * cf) * amp;
    norm += amp;
    amp *= 0.5;
    cf *= 2;
  }
  return sum / norm;
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, v) => {
  const t = clamp01((v - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};

/* ── 颜色工具 ─────────────────────────────────────────────────── */
const hexToRgb = (hex) => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
const lerpRgb = (a, b, t) => [
  Math.round(mix(a[0], b[0], t)),
  Math.round(mix(a[1], b[1], t)),
  Math.round(mix(a[2], b[2], t)),
];

/* ── 调色板（对齐参考图的实测色带） ────────────────────────────── */
const SKY_TOP = hexToRgb('#f0ebe6');
const SKY_MID = hexToRgb('#eae5df');
const SKY_LOW = hexToRgb('#dee2e0');
const SKY_HORIZON = hexToRgb('#c9dade');
const SEA_TOP = hexToRgb('#a5d3db');
const SEA_MID = hexToRgb('#74b1c3');
const SEA_LOW = hexToRgb('#4a8ba6');
const SEA_BOTTOM = hexToRgb('#3a7790');
const INK = hexToRgb('#1c5872');       // 笔触的深色（颜料沉积，可压到近黑）
const FOAM = hexToRgb('#f4fbfc');     // 浪花与湿边水光（可推到近白）

const hashBroad = makeHash(77123);
const hashStroke = makeHash(1337);
const hashFiber = makeHash(90210);
const hashGrain = makeHash(5150);
const hashCloud = makeHash(2024);

/* ── 逐像素合成 ───────────────────────────────────────────────── */
const rgba = new Uint8ClampedArray(W * H * 4);

// 预计算笔触场（与 x 强相关、y 弱相关）
for (let y = 0; y < H; y += 1) {
  for (let x = 0; x < W; x += 1) {
    const i = (y * W + x) * 4;
    const inSky = y < HORIZON;

    if (inSky) {
      /* 天空：暖白 → 近地平线转冷。t 随高度非线性，上半段更暖。
         实测参考图：顶带 #ede8e4、[1] #ece6e1 几乎同色，[2] 才转冷。
         所以暖段要占前 40%，冷化要在 50% 之后才明显。 */
      const t = Math.pow(y / HORIZON, 1.35);
      let rgb = t < 0.42
        ? lerpRgb(SKY_TOP, SKY_MID, t / 0.42)
        : lerpRgb(SKY_MID, SKY_LOW, (t - 0.42) / 0.58);
      rgb = lerpRgb(rgb, SKY_HORIZON, smoothstep(0.78, 1.0, t));

      /* 云：细碎的高频噪声，暖白压在冷底上 */
      const cloud = fbm(hashCloud, x, y, 0.0022, 0.0085, 5);
      const cloudMask = smoothstep(0.42, 0.72, cloud) * smoothstep(0.95, 0.55, y / HORIZON);
      rgb = lerpRgb(rgb, [255, 253, 250], cloudMask * 0.55);

      /* 顶部柔光 */
      const glow = smoothstep(0.55, 0.0, y / HORIZON) * 0.35;
      rgb = lerpRgb(rgb, [255, 255, 253], glow);

      /* 近地平线的冷薄雾：把暖天过渡到冷海。
         参考图 [2] 带（y 40%–60%）还是浅中性 #d8e2e1，不是冷青 —— 说明
         冷化主要发生在**地平线以下**，靠海面自己的浅色起势来过渡，
         天空这边保持中性。所以这层雾要轻，且压在最底下。 */
      const mist = smoothstep(0.80, 1.0, y / HORIZON) * 0.30;
      rgb = lerpRgb(rgb, [216, 231, 235], mist);

      rgba[i] = rgb[0]; rgba[i + 1] = rgb[1]; rgba[i + 2] = rgb[2]; rgba[i + 3] = 255;
      continue;
    }

    /* ── 海面 ── */
    const t = (y - HORIZON) / (H - HORIZON);
    let rgb = t < 0.30
      ? lerpRgb(SEA_TOP, SEA_MID, t / 0.30)
      : t < 0.68
        ? lerpRgb(SEA_MID, SEA_LOW, (t - 0.30) / 0.38)
        : lerpRgb(SEA_LOW, SEA_BOTTOM, (t - 0.68) / 0.32);

    /* ── 笔触场（三层，各管一件事）─────────────────────────────
       1) 大尺度色域 broad：横向特征 ~2900px、纵向 ~290px。
          参考图的自相关到 lag=120 仍在涨（1.1 → 16.4），说明存在**贯穿画面的
          横向浓淡区**——有的大片区域整体深，有的大片整体浅。这一层负责它，
          所以要给足权重（0.55），并且梯度要陡，把大片区推成明显的深/浅。
       2) 笔触带 stroke：横向 ~4500px / 纵向 ~33px，ridged 变换出明暗交替的
          湿边带（参考图垂直剖面是「亮带→暗带→亮带」，周期约 20–30px）。
          垂直差要压着：参考图的垂直相邻差只有 1.59，说明笔触带本身是**低对比**的，
          真正的明暗层次来自 broad 层。所以这里的权重不能太高。
       3) 纤维 fiber：更细的横纹。
       参考图海面亮度跨度 34–246：既有近黑的深潭也有近白的浪花。 */
    const broad = fbm(hashBroad, x, y, 0.0016, 0.0052, 3);
    const broadMask = smoothstep(0.26, 0.74, broad);
    /* 二值化：参考图的大片深浅区对比很强（亮度跨度 34–246），softstep 不够，
       用硬阈值把 noise 切成「深潭区 / 亮浪区」两块。 */
    const broadHard = smoothstep(0.42, 0.58, broad);

    const raw = fbm(hashStroke, x, y, 0.0009, 0.030, 2);
    /* ridged：|2n-1| 取反 → 噪声等值线成为笔触的脊，天然形成明暗交替 */
    const ridged = 1 - Math.abs(raw * 2 - 1);
    const stroke = smoothstep(0.14, 0.90, ridged);
    /* 深度调制：越靠下笔触越重（近景水色更浓） */
    const weight = 0.42 + 0.46 * Math.pow(t, 0.7);

    /* 大尺度深潭：整片压暗，可到近黑 —— 这一层撑起长程自相关。
       权重随深度递增：近景本来就该更浓，否则大片亮区会把深度梯度冲平
       （实测修之前 [4] 带是 #80a7b7，比参考的 #619cb0 浅了整整一档）。 */
    const deepWeight = 0.55 + 0.35 * Math.pow(t, 0.8);
    rgb = lerpRgb(rgb, INK, broadHard * deepWeight);
    /* 大尺度亮区：整片提亮，可到近白（越浅的地方少提一些） */
    rgb = lerpRgb(rgb, FOAM, (1 - broadHard) * (0.52 - 0.26 * t));
    /* softstep 版本：在大片区边界上留一道柔和过渡，避免硬边 */
    rgb = lerpRgb(rgb, INK, broadMask * 0.22);

    /* 笔触的深色颜料沉积（低权重：只做纹理，不做层次） */
    rgb = lerpRgb(rgb, INK, stroke * weight * 0.34);
    /* 湿边水光：脊顶泛白 */
    const foam = smoothstep(0.46, 0.78, ridged) * (1 - smoothstep(0.80, 0.97, ridged));
    rgb = lerpRgb(rgb, FOAM, foam * weight * 0.30);

    /* 横向纤维纹：更细一层的横纹 */
    const fiber = fbm(hashFiber, x, y, 0.00040, 0.070, 2);
    const fiberMask = smoothstep(0.46, 0.80, fiber);
    rgb = lerpRgb(rgb, FOAM, fiberMask * 0.14 * (0.30 + 0.70 * t));
    rgb = lerpRgb(rgb, INK, smoothstep(0.42, 0.18, fiber) * 0.08);

    /* 颗粒沉淀：各向同性，所以要压低 —— 参考图水平/垂直比只有 0.34，
       各向同性噪声会同时抬高两个方向，把横向连续性拉坏。 */
    const grain = fbm(hashGrain, x, y, 0.30, 0.30, 3);
    const gran = (grain - 0.5) * 9 * (0.4 + 0.6 * t);
    rgb = [rgb[0] + gran, rgb[1] + gran, rgb[2] + gran];

    /* 远海更浅（远处水汽）：参考图 [3] 带是 #89bcc4，明显比近景淡。
       这层雾要够重，才能把地平线附近托成浅色。 */
    const haze = smoothstep(0.34, 0.0, t);
    rgb = lerpRgb(rgb, [196, 224, 230], haze * 0.70);

    rgba[i] = rgb[0]; rgba[i + 1] = rgb[1]; rgba[i + 2] = rgb[2]; rgba[i + 3] = 255;
  }
}

/* ── 输出 ─────────────────────────────────────────────────────── */
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
const dataUrl = await page.evaluate(({ data, w, h }) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const id = ctx.createImageData(w, h);
  id.data.set(data);
  ctx.putImageData(id, 0, 0);
  return c.toDataURL('image/jpeg', 0.92);
}, { data: Array.from(rgba), w: W, h: H });
await browser.close();

const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
writeFileSync(join(OUT_DIR, 'background-seascape.jpg'), buf);
console.log(`background-seascape.jpg  ${W}x${H}  ${(buf.length / 1024).toFixed(0)} KB`);
