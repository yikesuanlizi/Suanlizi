// 目标形状生成器：每个生成器返回固定点数的 Float32Array，供粒子在视角切换时形变。

export const POINT_COUNT = 19683;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 斐波那契球面：整体视图，粒子均匀铺满球壳。 */
export function buildSphere(count = POINT_COUNT) {
  const out = new Float32Array(count * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = golden * i;
    out[i * 3] = Math.cos(theta) * radius * 2.15;
    out[i * 3 + 1] = y * 2.15;
    out[i * 3 + 2] = Math.sin(theta) * radius * 2.15;
  }
  return out;
}

/** 环面：Agent 主循环，粒子沿一条闭合环路流动并分三股缠绕。 */
export function buildTorus(count = POINT_COUNT) {
  const out = new Float32Array(count * 3);
  const rand = mulberry32(0x5eed);
  const major = 2.25;
  const minor = 0.62;
  const strands = 3;
  for (let i = 0; i < count; i++) {
    const u = (i / count) * Math.PI * 2;
    const strand = i % strands;
    const v = strand * ((Math.PI * 2) / strands) + u * 2.0;
    const jitter = (rand() - 0.5) * 0.16;
    const r = major + (minor + jitter) * Math.cos(v);
    out[i * 3] = Math.cos(u) * r;
    out[i * 3 + 1] = (minor + jitter) * Math.sin(v) * 0.78;
    out[i * 3 + 2] = Math.sin(u) * r;
  }
  return out;
}

/** 立方晶格：工具注册表，每个格点是一个可调用工具。 */
export function buildLattice(count = POINT_COUNT) {
  const out = new Float32Array(count * 3);
  const side = 27;
  const step = 4.1 / (side - 1);
  const rand = mulberry32(0x10ad);
  for (let i = 0; i < count; i++) {
    const ix = i % side;
    const iy = Math.floor(i / side) % side;
    const iz = Math.floor(i / (side * side));
    const j = (rand() - 0.5) * step * 0.42;
    out[i * 3] = (ix - (side - 1) / 2) * step + j;
    out[i * 3 + 1] = (iy - (side - 1) / 2) * step + j * 0.8;
    out[i * 3 + 2] = (iz - (side - 1) / 2) * step + j;
  }
  return out;
}

/** 螺旋星系：记忆与上下文压缩，向内坍缩的旋臂。 */
export function buildSpiral(count = POINT_COUNT) {
  const out = new Float32Array(count * 3);
  const rand = mulberry32(0x7a11);
  const arms = 3;
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const arm = i % arms;
    // 指数分布让内圈更密
    const radial = Math.pow(rand(), 0.62) * 3.1;
    const spin = radial * 1.85 + (arm / arms) * Math.PI * 2;
    const spread = 0.34 + radial * 0.3;
    const armOffset = (rand() - 0.5) * spread + Math.sin(t * Math.PI * 9) * 0.08;
    const r = radial;
    out[i * 3] = Math.cos(spin + armOffset) * r;
    out[i * 3 + 1] = (rand() - 0.5) * 0.5 * (1 - r / 4) + armOffset * 0.32;
    out[i * 3 + 2] = Math.sin(spin + armOffset) * r;
  }
  return out;
}

/** 视口堆叠：内置浏览器，多个 WebContentsView 层叠成瀑布。 */
export function buildPanels(count = POINT_COUNT) {
  const out = new Float32Array(count * 3);
  const rand = mulberry32(0xb0a7);
  const layers = 5;
  const perLayer = Math.floor(count / layers);
  let w = 0;
  for (let i = 0; i < count; i++) {
    const layer = Math.min(layers - 1, Math.floor(i / perLayer));
    const local = i - layer * perLayer;
    const lw = 3.5 - layer * 0.42;
    const lh = 2.2 - layer * 0.26;
    const y = (layer - (layers - 1) / 2) * 0.92;
    const z = -layer * 0.78;
    const onEdge = local % 4 !== 3;
    let x;
    let py;
    if (onEdge) {
      const edge = local % 4;
      const p = rand() * 2 - 1;
      if (edge === 0) { x = p * lw; py = lh; }
      else if (edge === 1) { x = lw; py = p * lh; }
      else if (edge === 2) { x = p * lw; py = -lh; }
      else { x = -lw; py = p * lh; }
    } else {
      x = (rand() - 0.5) * lw * 2;
      py = (rand() - 0.5) * lh * 2;
    }
    out[i * 3] = x;
    out[i * 3 + 1] = y + py;
    out[i * 3 + 2] = z;
    w = Math.max(w, 0);
  }
  return out;
}

/** 甜甜圈结：技能编排，多条流程互相穿插。 */
export function buildKnot(count = POINT_COUNT) {
  const out = new Float32Array(count * 3);
  const p = 2;
  const q = 3;
  const scale = 0.62;
  for (let i = 0; i < count; i++) {
    const u = (i / count) * Math.PI * 2;
    const r = 1.55 + 0.55 * Math.cos(q * u);
    out[i * 3] = r * Math.cos(p * u) * scale * 1.55;
    out[i * 3 + 1] = 0.72 * Math.sin(q * u) * scale;
    out[i * 3 + 2] = r * Math.sin(p * u) * scale * 1.55;
  }
  return out;
}

export const SHAPE_BUILDERS = {
  sphere: buildSphere,
  torus: buildTorus,
  lattice: buildLattice,
  spiral: buildSpiral,
  panels: buildPanels,
  knot: buildKnot,
};
