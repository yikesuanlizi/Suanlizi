/**
 * Canvas 2D 特效层：流场粒子、傅里叶本轮、热成像面板。
 * 三者共用一个 rAF 调度器，避免多个 canvas 各自驱动帧。
 */

const TAU = Math.PI * 2;

/* ------------------------------------------------------------------ *
 * 通用噪声：值噪声 + 三次插值，够用且不引入依赖
 * ------------------------------------------------------------------ */
function makeNoise(seed = 1337) {
  const perm = new Uint8Array(512);
  let s = seed;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  const base = new Uint8Array(256);
  for (let i = 0; i < 256; i++) base[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [base[i], base[j]] = [base[j], base[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = base[i & 255];

  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + (b - a) * t;
  const grad = (hash, x, y) => {
    const h = hash & 3;
    const u = h < 2 ? x : y;
    const v = h < 2 ? y : x;
    return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
  };

  return function noise2(x, y) {
    const xi = Math.floor(x) & 255;
    const yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = fade(xf);
    const v = fade(yf);
    const aa = perm[perm[xi] + yi];
    const ab = perm[perm[xi] + yi + 1];
    const ba = perm[perm[xi + 1] + yi];
    const bb = perm[perm[xi + 1] + yi + 1];
    const x1 = lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u);
    const x2 = lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u);
    return lerp(x1, x2, v) * 0.5;
  };
}

/* ------------------------------------------------------------------ *
 * 流场粒子
 * ------------------------------------------------------------------ */
export class FlowField {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.noise = makeNoise(options.seed ?? 9182);
    this.count = options.count ?? 260;
    this.color = options.color ?? '143, 216, 196';
    this.accent = options.accent ?? '163, 230, 53';
    this.speed = options.speed ?? 0.85;
    this.pointer = { x: 0, y: 0, active: false };
    this.particles = [];
    this.time = 0;
    this._resize();
  }

  _resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio, 2);
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._seed();
  }

  _seed() {
    this.particles = [];
    for (let i = 0; i < this.count; i++) {
      this.particles.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: 0,
        vy: 0,
        life: Math.random() * 220,
        max: 140 + Math.random() * 200,
        size: 0.6 + Math.random() * 1.5,
        tone: Math.random(),
      });
    }
  }

  setPointer(x, y, active) {
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.active = active;
  }

  draw(dt) {
    const { ctx, width, height } = this;
    this.time += dt;

    // 拖尾式衰减，不做全屏清除
    ctx.fillStyle = 'rgba(8, 10, 9, 0.16)';
    ctx.fillRect(0, 0, width, height);

    const scale = 0.0032;
    const t = this.time * 0.06;

    for (const p of this.particles) {
      const angle = this.noise(p.x * scale, p.y * scale + t) * TAU * 1.6;
      p.vx += Math.cos(angle) * this.speed * dt * 60 * 0.03;
      p.vy += Math.sin(angle) * this.speed * dt * 60 * 0.03;

      if (this.pointer.active) {
        const dx = p.x - this.pointer.x;
        const dy = p.y - this.pointer.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 26000) {
          const f = (1 - d2 / 26000) * 0.9;
          const d = Math.sqrt(d2) || 1;
          p.vx += (dx / d) * f;
          p.vy += (dy / d) * f;
        }
      }

      p.vx *= 0.94;
      p.vy *= 0.94;
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 1;

      if (p.life <= 0 || p.x < -30 || p.x > width + 30 || p.y < -30 || p.y > height + 30) {
        p.x = Math.random() * width;
        p.y = Math.random() * height;
        p.vx = 0;
        p.vy = 0;
        p.life = p.max;
      }

      const fade = Math.min(1, p.life / 60) * Math.min(1, (p.max - p.life) / 40);
      const alpha = Math.max(0, fade) * 0.72;
      const rgb = p.tone > 0.82 ? this.accent : this.color;
      ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, TAU);
      ctx.fill();
    }
  }
}

/* ------------------------------------------------------------------ *
 * 傅里叶本轮：把目标形状做 DFT 分解，用旋转的圆链还原它
 * ------------------------------------------------------------------ */
export class Epicycle {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.terms = options.terms ?? 30;
    this.color = options.color ?? '163, 230, 53';
    this.accent = options.accent ?? '143, 216, 196';
    this.radius = 0;
    this.time = 0;
    this.trail = [];
    this.curve = this._sampleTarget(240);
    this.coeffs = this._dft(this.curve, this.terms);
    this._resize();
  }

  _resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio, 2);
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.radius = Math.min(this.width, this.height) * 0.33;
  }

  /** 目标形状：心形闭合曲线。 */
  _sampleTarget(count = 240) {
    const pts = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      const x = 16 * Math.pow(Math.sin(a), 3);
      const y =
        13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
      pts.push([x, y]);
    }
    return pts;
  }

  /**
   * 复信号的 DFT：c_k = (1/N) Σ z_n e^{-2πikn/N}，k 取 -terms..terms。
   * 负频率系数并不等于正频率系数的共轭（曲线的 x 与 y 谐波结构可以不对称），
   * 所以正负两侧都要单独算，圆链里也各自用自己的相位。
   */
  _dft(points, terms) {
    const N = points.length;
    const map = new Map();
    for (let k = -terms; k <= terms; k++) {
      let re = 0;
      let im = 0;
      for (let n = 0; n < N; n++) {
        const a = (-TAU * k * n) / N;
        const c = Math.cos(a);
        const s = Math.sin(a);
        re += points[n][0] * c - points[n][1] * s;
        im += points[n][0] * s + points[n][1] * c;
      }
      re /= N;
      im /= N;
      map.set(k, { k, re, im, mag: Math.hypot(re, im), phase: Math.atan2(im, re) });
    }
    return map;
  }

  draw(dt) {
    const { ctx, width, height } = this;
    this.time += dt;
    ctx.clearRect(0, 0, width, height);

    const cx = width / 2;
    const cy = height / 2;
    const scale = this.radius / 17;
    const t = (this.time * 0.55) % TAU;

    // 目标形状的淡影，方便对照还原精度
    ctx.beginPath();
    for (let i = 0; i < this.curve.length; i++) {
      const x = cx + this.curve[i][0] * scale;
      const y = cy - this.curve[i][1] * scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = `rgba(${this.accent}, 0.13)`;
    ctx.lineWidth = 1;
    ctx.stroke();

    // 圆链：每个谐波贡献两个反向旋转的向量，正负频率各用自己的相位
    let px = cx + this.coeffs.get(0).re * scale;
    let py = cy - this.coeffs.get(0).im * scale;

    for (let k = 1; k <= this.terms; k++) {
      for (const dir of [1, -1]) {
        const c = this.coeffs.get(dir * k);
        if (!c) continue;
        const r = c.mag * scale;
        if (r < 0.6) continue;

        const ang = c.phase + dir * k * t;
        const x = px + Math.cos(ang) * r;
        const y = py - Math.sin(ang) * r;

        ctx.strokeStyle = `rgba(${this.accent}, ${Math.max(0.02, 0.2 - k * 0.02).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, TAU);
        ctx.stroke();

        ctx.fillStyle = `rgba(${this.accent}, 0.45)`;
        ctx.beginPath();
        ctx.arc(x, y, 1.6, 0, TAU);
        ctx.fill();

        px = x;
        py = y;
      }
    }

    // 笔尖轨迹：留下拖尾，形状才看得出来
    this.trail.push([px, py]);
    if (this.trail.length > 280) this.trail.shift();

    ctx.beginPath();
    for (let i = 0; i < this.trail.length; i++) {
      const [tx, ty] = this.trail[i];
      if (i === 0) ctx.moveTo(tx, ty);
      else ctx.lineTo(tx, ty);
    }
    ctx.strokeStyle = `rgba(${this.color}, 0.9)`;
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 笔尖光点
    const g = ctx.createRadialGradient(px, py, 0, px, py, 13);
    g.addColorStop(0, `rgba(${this.color}, 0.9)`);
    g.addColorStop(1, `rgba(${this.color}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, 13, 0, TAU);
    ctx.fill();
  }
}

/* ------------------------------------------------------------------ *
 * 热成像面板：模拟本地进程负载热图
 * ------------------------------------------------------------------ */
export class ThermalPanel {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cols = options.cols ?? 72;
    this.rows = options.rows ?? 26;
    this.heat = new Float32Array(this.cols * this.rows);
    this.target = new Float32Array(this.cols * this.rows);
    this.time = 0;
    this._resize();
  }

  _resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio, 2);
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.canvas.width = this.width * dpr;
    this.canvas.height = this.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** 注入一块热区，模拟一次工具调用带来的负载。 */
  inject(cx, cy, radius, power) {
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const d = Math.sqrt(dx * dx + dy * dy) / radius;
        if (d < 1) {
          this.target[y * this.cols + x] += (1 - d) * (1 - d) * power;
        }
      }
    }
  }

  draw(dt) {
    const { ctx, width, height } = this;
    this.time += dt;

    // 随时间自然衰减，模拟负载回落
    for (let i = 0; i < this.heat.length; i++) {
      this.heat[i] += (this.target[i] - this.heat[i]) * Math.min(1, dt * 3.2);
      this.target[i] *= 0.965;
    }

    const cw = width / this.cols;
    const ch = height / this.rows;
    ctx.clearRect(0, 0, width, height);

    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const v = Math.min(1, this.heat[y * this.cols + x]);
        if (v < 0.012) continue;
        const [r, g, b] = thermalColor(v);
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(0.15 + v * 0.82).toFixed(3)})`;
        ctx.fillRect(x * cw, y * ch, cw + 0.6, ch + 0.6);
      }
    }

    // 扫描线
    const scanY = ((this.time * 42) % (height + 120)) - 60;
    const grad = ctx.createLinearGradient(0, scanY - 40, 0, scanY + 40);
    grad.addColorStop(0, 'rgba(163, 230, 53, 0)');
    grad.addColorStop(0.5, 'rgba(163, 230, 53, 0.16)');
    grad.addColorStop(1, 'rgba(163, 230, 53, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, scanY - 40, width, 80);
  }
}

function thermalColor(v) {
  // 黑 → 靛 → 青 → 黄 → 白
  const stops = [
    [8, 12, 18],
    [28, 62, 120],
    [38, 150, 170],
    [150, 210, 80],
    [240, 225, 90],
    [255, 255, 240],
  ];
  const x = Math.min(0.999, Math.max(0, v)) * (stops.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  const a = stops[i];
  const b = stops[i + 1];
  return [
    Math.round(a[0] + (b[0] - a[0]) * f),
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f),
  ];
}

/* ------------------------------------------------------------------ *
 * 统一调度
 * ------------------------------------------------------------------ */
export class CanvasDirector {
  constructor(layers = []) {
    this.layers = layers;
    this.last = performance.now();
    this.running = false;
    this._loop = this._loop.bind(this);
  }

  add(layer) {
    this.layers.push(layer);
    return layer;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this._loop);
  }

  stop() {
    this.running = false;
  }

  _loop(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    for (const layer of this.layers) {
      if (layer.enabled === false) continue;
      layer.draw(dt);
    }
    requestAnimationFrame(this._loop);
  }
}
