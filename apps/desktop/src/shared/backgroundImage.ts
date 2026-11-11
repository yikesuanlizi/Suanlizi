/**
 * 文件用途：读取用户选的背景图，并压到适合存进 localStorage 的尺寸。
 *
 * 为什么不直接存原图：浏览器的 localStorage 配额通常只有 5MB，而一张手机拍的
 * 照片转成 data URL 常有 3–8MB。原样存会触发 QuotaExceededError，表现就是
 * 「选了背景图但刷新后没了」甚至整个配置都存不下去 —— 比不保存还糟，因为它
 * 会连带把其它外观设置一起挤掉。
 *
 * 所以这里等比缩放到最长边不超过 {@link MAX_BACKGROUND_EDGE}，再按质量参数
 * 重编码成 JPEG。缩放后仍超预算就继续降质量，直到达标；最后兜底拒绝并回报，
 * 让调用方能提示用户换一张图，而不是静默失败。
 * — English: browsers cap localStorage at ~5MB while a phone photo is easily
 * 3–8MB as a data URL. Storing it raw throws QuotaExceededError and takes the
 * rest of the appearance settings down with it, so images are downscaled and
 * re-encoded, stepping quality down until they fit.
 */

/** 缩放后的最长边（px）。屏幕壁纸够用，data URL 能压到几百 KB。 */
export const MAX_BACKGROUND_EDGE = 1920;
/** 缩放 + 编码后的目标字节上限（留足余量给其它设置项）。 */
export const MAX_BACKGROUND_BYTES = 1_500_000;

export interface PreparedBackgroundImage {
  /** 可直接写进配置的 data URL。 */
  dataUrl: string;
  /** 估算体积（data URL 长度换算成字节）。 */
  bytes: number;
  /**
   * 从图里采样的主色调（`#rrggbb`）。
   *
   * 图片模式下界面表面（侧栏 / 卡片 / 边框）就靠它染色 —— 这样「换一张图」时
   * 整套界面会跟着图的气质走，而不是所有图片都配同一套灰白界面。
   * 它只用于派生表面色，**不会**被铺到画布上（那是 `dataUrl` 的职责）。
   * — English: dominant hue sampled from the image, used only to tint surfaces in
   * image mode. Never painted on the canvas.
   */
  tint: string;
}

/** 采样用的缩略尺寸：32×32 足够代表整体色调，且几乎不耗时。 */
const TINT_SAMPLE_EDGE = 32;

/**
 * 从图片采样一个可用的主色调。
 *
 * 直接取平均色在大多数照片上会退化成灰（蓝天 + 土地 + 人像平均完就是灰），
 * 所以这里按「饱和度加权」统计：饱和度高的像素权重大，平均下来仍保留图的色相。
 * 拿到色相后再把饱和度抬到能看出来的下限 —— 它只参与 2~6% 的掺色，
 * 太灰就等于没染。极端明度也一并夹回可用区间。
 * — English: average colour alone collapses to grey on most photos, so pixels are
 * weighted by saturation to keep the hue; the result is then pushed to a minimum
 * saturation because it only ever contributes a few percent of tint.
 */
export function sampleImageTint(image: HTMLImageElement): string {
  const canvas = document.createElement('canvas');
  canvas.width = TINT_SAMPLE_EDGE;
  canvas.height = TINT_SAMPLE_EDGE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return '#808080';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  let data: Uint8ClampedArray;
  try {
    data = context.getImageData(0, 0, canvas.width, canvas.height).data;
  } catch {
    return '#808080';
  }
  let r = 0;
  let g = 0;
  let b = 0;
  let weight = 0;
  for (let index = 0; index < data.length; index += 4) {
    if (data[index + 3] < 24) continue;
    const pr = data[index] / 255;
    const pg = data[index + 1] / 255;
    const pb = data[index + 2] / 255;
    const max = Math.max(pr, pg, pb);
    const min = Math.min(pr, pg, pb);
    const saturation = max === 0 ? 0 : (max - min) / max;
    const lightness = (max + min) / 2;
    // 极暗/极亮的像素几乎不带色相信息，权重压低但不清零，避免整图纯黑时除零。
    const luminanceWeight = 1 - Math.abs(lightness - 0.5) * 1.2;
    const pixelWeight = (0.15 + saturation * 2.2) * Math.max(0.05, luminanceWeight);
    r += pr * pixelWeight;
    g += pg * pixelWeight;
    b += pb * pixelWeight;
    weight += pixelWeight;
  }
  if (weight <= 0) return '#808080';
  const rgb: Rgb = [r / weight, g / weight, b / weight];
  return toHex(normalizeTint(rgb));
}

type Rgb = [number, number, number];

/** 把采样色夹到「能当染色源」的范围：饱和度不低于 0.32，明度落在 0.28–0.78。 */
function normalizeTint([r, g, b]: Rgb): Rgb {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const delta = max - min;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1) || 1);
  let hue = 0;
  if (delta !== 0) {
    if (max === r) hue = ((g - b) / delta) % 6;
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }
  const nextSaturation = Math.min(0.72, Math.max(0.32, saturation));
  const nextLightness = Math.min(0.78, Math.max(0.28, lightness));
  return hslToRgb(hue, nextSaturation, nextLightness);
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = h / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const [r1, g1, b1] = hp < 1 ? [c, x, 0]
    : hp < 2 ? [x, c, 0]
      : hp < 3 ? [0, c, x]
        : hp < 4 ? [0, x, c]
          : hp < 5 ? [x, 0, c]
            : [c, 0, x];
  const m = l - c / 2;
  return [(r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255];
}

function toHex(rgb: Rgb): string {
  return `#${rgb.map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0')).join('')}`;
}

export type PrepareFailure = 'unsupported' | 'decode-failed' | 'too-large';

/** data URL 的字符数换算大致字节数（base64 每 4 字符约 3 字节）。 */
function approxBytes(dataUrl: string): number {
  return Math.floor((dataUrl.length * 3) / 4);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('decode failed'));
    image.src = src;
  });
}

/** 按最长边等比缩放后的目标尺寸。 */
export function scaledDimensions(width: number, height: number, maxEdge = MAX_BACKGROUND_EDGE): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxEdge) return { width, height };
  const ratio = maxEdge / longest;
  return { width: Math.round(width * ratio), height: Math.round(height * ratio) };
}

/**
 * 读取文件并压成可存储的背景图 data URL。
 * 失败时返回原因字符串，由调用方决定怎么提示（不抛异常：设置页不该因为
 * 用户选了一张太大的图而崩）。
 */
export async function prepareBackgroundImage(file: File): Promise<
  | { ok: true; image: PreparedBackgroundImage }
  | { ok: false; reason: PrepareFailure }
> {
  if (!file.type.startsWith('image/')) return { ok: false, reason: 'unsupported' };
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('read failed'));
    reader.readAsDataURL(file);
  }).catch(() => '');
  if (!rawUrl) return { ok: false, reason: 'decode-failed' };
  /* 采样主色调需要解码，所以两条路径都先解一次图；解码失败才算失败。 */
  let image: HTMLImageElement;
  try {
    image = await loadImage(rawUrl);
  } catch {
    return { ok: false, reason: 'decode-failed' };
  }
  const tint = sampleImageTint(image);
  // 小图直接用原图，避免无谓的二次编码损耗画质。
  if (approxBytes(rawUrl) <= MAX_BACKGROUND_BYTES) {
    return { ok: true, image: { dataUrl: rawUrl, bytes: approxBytes(rawUrl), tint } };
  }
  const { width, height } = scaledDimensions(image.naturalWidth || image.width, image.naturalHeight || image.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const context = canvas.getContext('2d');
  if (!context) return { ok: false, reason: 'decode-failed' };
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  /* 背景图会被界面完全覆盖，不需要透明通道，统一转 JPEG 换更小的体积。
     逐档降质量直到进入预算；最低一档仍超标就拒绝。 */
  for (const quality of [0.82, 0.7, 0.58, 0.45]) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const bytes = approxBytes(dataUrl);
    if (bytes <= MAX_BACKGROUND_BYTES) return { ok: true, image: { dataUrl, bytes, tint } };
  }
  return { ok: false, reason: 'too-large' };
}
