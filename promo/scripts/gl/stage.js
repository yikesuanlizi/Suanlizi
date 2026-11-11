import * as THREE from '../../vendor/three.module.js';
import { SHAPE_BUILDERS, POINT_COUNT } from './shapes.js';

const VERT = /* glsl */ `
  attribute vec3 aTarget;
  attribute float aSeed;
  attribute float aScale;

  uniform float uMorph;
  uniform float uTime;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform vec3  uPointer;
  uniform float uPointerStrength;

  varying float vMix;
  varying float vSeed;
  varying float vDepth;
  varying float vCharge;

  // 便宜的伪 curl 噪声，够用来做扰动
  vec3 wobble(vec3 p, float t) {
    return vec3(
      sin(p.y * 1.7 + t * 0.9) * cos(p.z * 1.3 - t * 0.6),
      sin(p.z * 1.4 - t * 0.7) * cos(p.x * 1.6 + t * 0.5),
      sin(p.x * 1.5 + t * 0.8) * cos(p.y * 1.2 - t * 0.55)
    );
  }

  void main() {
    // 每个粒子带随机延迟，让形变像波浪一样推开而不是整体平移
    float delay = aSeed * 0.42;
    float local = clamp((uMorph - delay) / (1.0 - delay), 0.0, 1.0);
    local = local * local * (3.0 - 2.0 * local);
    float eased = local * local * (3.0 - 2.0 * local);

    vec3 pos = mix(position, aTarget, eased);

    // 形变过程中的能量爆发：中间态更亮更大
    float burst = sin(eased * 3.14159265);
    float breathe = 0.86 + 0.14 * sin(uTime * 1.4 + aSeed * 12.0);

    // 鼠标斥力
    vec3 toPointer = pos - uPointer;
    float dist = length(toPointer);
    float push = uPointerStrength * exp(-dist * dist * 0.55);
    pos += normalize(toPointer + 1e-4) * push * 1.5;

    // 常态扰动，形变静止后仍在呼吸
    float amp = 0.055 + burst * 0.16;
    pos += wobble(pos, uTime) * amp;

    vMix = eased;
    vSeed = aSeed;
    vCharge = burst;

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * aScale * (0.72 + burst * 0.85) * breathe * uPixelRatio * (320.0 / max(vDepth, 0.001));
  }
`;

const FRAG = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uHot;
  uniform float uOpacity;

  varying float vMix;
  varying float vSeed;
  varying float vDepth;
  varying float vCharge;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    // 软圆点 + 边缘衰减
    float alpha = smoothstep(0.5, 0.06, d);
    float core = smoothstep(0.24, 0.0, d);

    vec3 base = mix(uColorA, uColorB, clamp(vMix + vSeed * 0.22 - 0.11, 0.0, 1.0));
    vec3 col = mix(base, uHot, vCharge * 0.85);
    col += core * 0.55 * (0.35 + vCharge);

    // 远处压暗，制造纵深
    float fog = smoothstep(16.0, 4.0, vDepth);
    col *= 0.42 + fog * 0.72;

    gl_FragColor = vec4(col, alpha * uOpacity * (0.35 + core * 0.85));
  }
`;

function gradientMap() {
  // WebGL2 不再接受 RGBFormat，必须用 RGBA
  const data = new Uint8Array([
    26, 30, 28, 255,
    92, 104, 92, 255,
    168, 196, 128, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export class ParticleStage {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
    this.camera.position.set(0, 0, 9.4);

    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);

    this.pointer = new THREE.Vector3(0, 0, 0);
    this.pointerStrength = 0;
    this.pointerTarget = 0;
    this.offsetX = 0;

    this._buildParticles(options.palette);
    this._buildCore(options.palette);
    this._buildShell(options.palette);

    this.clock = new THREE.Clock();
    this.raf = 0;
    this.visible = true;
    this.paused = false;

    this._onResize = this._onResize.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerLeave = this._onPointerLeave.bind(this);
    window.addEventListener('resize', this._onResize);
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    document.addEventListener('pointerleave', this._onPointerLeave);
    this._onResize();
  }

  _buildParticles(palette) {
    const count = POINT_COUNT;
    const positions = new Float32Array(count * 3);
    const targets = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const scales = new Float32Array(count);

    const shape = SHAPE_BUILDERS.sphere();
    positions.set(shape);
    targets.set(shape);

    for (let i = 0; i < count; i++) {
      seeds[i] = Math.random();
      // 少量超大粒子形成前景层次
      scales[i] = Math.random() < 0.045 ? 2.2 + Math.random() * 2.4 : 0.5 + Math.random() * 1.1;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aTarget', new THREE.BufferAttribute(targets, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 8);

    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uMorph: { value: 1 },
        uTime: { value: 0 },
        uSize: { value: 0.062 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uPointer: { value: this.pointer },
        uPointerStrength: { value: 0 },
        uColorA: { value: new THREE.Color(palette?.a ?? 0x8fd94f) },
        uColorB: { value: new THREE.Color(palette?.b ?? 0x2fd6c4) },
        uHot: { value: new THREE.Color(palette?.hot ?? 0xfff2c0) },
        uOpacity: { value: 1 },
      },
    });

    this.points = new THREE.Points(geo, this.material);
    this.pivot.add(this.points);
  }

  // 三渲二核心：低多边形外壳 + 反向法线描边
  _buildCore(palette) {
    this.coreGroup = new THREE.Group();
    this.coreGroup.scale.setScalar(0.001);
    this.pivot.add(this.coreGroup);

    const toon = new THREE.MeshToonMaterial({
      color: new THREE.Color(palette?.core ?? 0xb9e04a),
      gradientMap: gradientMap(),
    });
    this.core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.42, 1), toon);
    this.coreGroup.add(this.core);

    // 反向壳描边
    const outline = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.42, 1),
      new THREE.MeshBasicMaterial({ color: 0x0a0f0c, side: THREE.BackSide }),
    );
    outline.scale.setScalar(1.075);
    this.coreGroup.add(outline);
    this.coreOutline = outline;

    const wire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.43, 1)),
      new THREE.LineBasicMaterial({
        color: new THREE.Color(palette?.edge ?? 0x1f2a22),
        transparent: true,
        opacity: 0.85,
      }),
    );
    this.coreGroup.add(wire);
    this.coreWire = wire;

    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(4, 6, 5);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fe6d8, 1.25);
    rim.position.set(-5, -2, -4);
    this.scene.add(rim);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.5));
  }

  // 外层轨道环，增加纵深与结构感
  _buildShell(palette) {
    this.shell = new THREE.Group();
    const rings = [
      { r: 2.55, tilt: 0.42, color: palette?.ring ?? 0x2a3a2e, op: 0.5 },
      { r: 2.95, tilt: -0.66, color: palette?.ring ?? 0x2a3a2e, op: 0.34 },
      { r: 3.35, tilt: 1.02, color: palette?.ring ?? 0x2a3a2e, op: 0.2 },
    ];
    for (const cfg of rings) {
      const geo = new THREE.TorusGeometry(cfg.r, 0.006, 6, 220);
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(cfg.color),
          transparent: true,
          opacity: cfg.op,
        }),
      );
      mesh.rotation.x = Math.PI / 2 + cfg.tilt;
      mesh.rotation.y = cfg.tilt * 0.7;
      this.shell.add(mesh);
    }
    this.pivot.add(this.shell);
  }

  /** 切到新形状：写入 aTarget，morph 值由外部动画驱动。 */
  setShape(name) {
    const builder = SHAPE_BUILDERS[name];
    if (!builder) return false;
    const next = builder();
    const attr = this.points.geometry.getAttribute('aTarget');
    attr.array.set(next);
    attr.needsUpdate = true;
    return true;
  }

  /**
   * 提交形变：把 aTarget 写回 position 并把 morph 归零。
   * 不做这一步的话，下一次形变永远会从最初的位置出发。
   */
  commitMorph() {
    const pos = this.points.geometry.getAttribute('position');
    const tgt = this.points.geometry.getAttribute('aTarget');
    pos.array.set(tgt.array);
    pos.needsUpdate = true;
    this.material.uniforms.uMorph.value = 0;
  }

  /** 整体左右偏移，用来给文字让位。 */
  setOffsetX(x) {
    this.offsetX = x;
  }

  /** 整体应用一套配色。传入的对象会被逐项读取。 */
  applyPalette(palette) {
    if (!palette) return;
    this.material.uniforms.uColorA.value.set(palette.a);
    this.material.uniforms.uColorB.value.set(palette.b);
    this.material.uniforms.uHot.value.set(palette.hot);
    this.core.material.color.set(palette.core);
    this.coreOutline.material.color.set(palette.outline ?? 0x0a0f0c);
    this.coreWire.material.color.set(palette.edge);
    for (const ring of this.shell.children) {
      ring.material.color.set(palette.ring);
    }
  }

  setPalette(palette) {
    this.applyPalette(palette);
  }

  setMorph(value) {
    this.material.uniforms.uMorph.value = value;
  }

  setCamera({ position, target }) {
    if (position) this.camera.position.set(...position);
    if (target) {
      this.lookTarget = new THREE.Vector3(...target);
      this.camera.lookAt(this.lookTarget);
    }
  }

  setCoreScale(value) {
    this.coreScaleTarget = value;
  }

  _onPointerMove(event) {
    const rect = this.canvas.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    // 映射到粒子所在的世界平面
    this.pointerTarget = 1;
    const v = new THREE.Vector3(nx, ny, 0.5).unproject(this.camera);
    v.sub(this.camera.position).normalize();
    const t = (0 - this.camera.position.z) / v.z;
    this.pointer.copy(this.camera.position).addScaledVector(v, t);
    this.pointerStrength = Math.min(1, 0.75 + Math.abs(nx) * 0.25);
  }

  _onPointerLeave() {
    this.pointerTarget = 0;
  }

  _onResize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  start() {
    if (this.raf) return;
    this.clock.start();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      this._frame();
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  _frame() {
    const dt = this.clock.getDelta();
    const t = this.clock.elapsedTime;

    if (!this.paused) {
      this.material.uniforms.uTime.value = t;
      this.pivot.rotation.y += dt * 0.075;
      this.pivot.rotation.x = Math.sin(t * 0.16) * 0.16;
      this.pivot.position.x += (this.offsetX - this.pivot.position.x) * Math.min(1, dt * 4);
      this.shell.rotation.y -= dt * 0.045;
      this.shell.rotation.z += dt * 0.022;
      this.core.rotation.x += dt * 0.16;
      this.core.rotation.y -= dt * 0.12;
      this.coreWire.rotation.copy(this.core.rotation);
      this.coreOutline.rotation.copy(this.core.rotation);

      // 核心缩放缓动
      const targetScale = this.coreScaleTarget ?? 0.42;
      const cur = this.coreGroup.scale.x;
      const next = cur + (targetScale - cur) * Math.min(1, dt * 5.5);
      this.coreGroup.scale.setScalar(next);
    }

    // 斥力强度跟随指针进出
    const target = this.pointerTarget ? 0.62 : 0;
    this.material.uniforms.uPointerStrength.value +=
      (target - this.material.uniforms.uPointerStrength.value) * Math.min(1, dt * 3.4);

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.stop();
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    document.removeEventListener('pointerleave', this._onPointerLeave);
    this.points.geometry.dispose();
    this.material.dispose();
    this.renderer.dispose();
  }
}
