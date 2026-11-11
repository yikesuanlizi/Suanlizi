import { gsap } from '../vendor/gsap/index.js';
import { ScrollTrigger } from '../vendor/gsap/ScrollTrigger.js';
import { ParticleStage } from './gl/stage.js';
import { FlowField, Epicycle, ThermalPanel, CanvasDirector } from './fx/canvas-fx.js';
import { VIEWS, PALETTES, CAPABILITIES, ARCHITECTURE, BOOT_LOG } from './data/views.js';

gsap.registerPlugin(ScrollTrigger);

const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* ------------------------------------------------------------------ *
 * 视角切换
 * ------------------------------------------------------------------ */
class ViewController {
  constructor(stage) {
    this.stage = stage;
    this.tabs = $$('.view-tab');
    this.panels = $$('.view-panel');
    this.counter = $('#view-counter');
    this.shapeLabel = $('#stage-shape');
    this.sweep = $('#sweep');
    this.current = 0;
    this.locked = false;
    this._bind();
  }

  _bind() {
    this.tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => this.go(i));
      tab.addEventListener('mouseenter', () => {
        if (this.current === i) return;
        gsap.to(tab, { scale: 1.04, duration: 0.28, ease: 'power2.out' });
      });
      tab.addEventListener('mouseleave', () => {
        gsap.to(tab, { scale: 1, duration: 0.28, ease: 'power2.out' });
      });
    });

    window.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const target = e.target;
      if (target && /^(INPUT|TEXTAREA)$/.test(target.tagName)) return;
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      this.go((this.current + dir + this.tabs.length) % this.tabs.length);
    });
  }

  go(index, immediate = false) {
    if (this.locked || index === this.current) return;
    const prevIndex = this.current;
    this.locked = true;
    const view = VIEWS[index];
    const prev = VIEWS[prevIndex];
    this.current = index;

    this.tabs.forEach((t, i) => {
      t.classList.toggle('is-active', i === index);
      t.setAttribute('aria-selected', i === index ? 'true' : 'false');
    });

    this.stage.setShape(view.shape);
    this.stage.setMorph(0);
    if (this.shapeLabel) this.shapeLabel.textContent = view.shape;

    const finish = () => {
      this.stage.commitMorph();
      this.locked = false;
    };

    if (immediate || prefersReduced) {
      this.stage.setMorph(1);
      this.stage.commitMorph();
      this.stage.setPalette(PALETTES[view.palette]);
      this.stage.setCamera(view.camera);
      this._swapPanel(index, prevIndex, true);
      this._updateCounter(index);
      this.locked = false;
      return;
    }

    const tl = gsap.timeline({ onComplete: finish });

    // 光带扫过
    tl.fromTo(
      this.sweep,
      { xPercent: -120, opacity: 0 },
      { xPercent: 120, opacity: 1, duration: 0.9, ease: 'power2.inOut' },
      0,
    ).to(this.sweep, { opacity: 0, duration: 0.5, ease: 'power1.out' }, 0.52);

    // 粒子形变
    tl.to(
      this.stage.material.uniforms.uMorph,
      { value: 1, duration: 1.5, ease: 'power2.inOut' },
      0,
    );

    // 相机推移
    tl.to(
      this.stage.camera.position,
      {
        x: view.camera.position[0],
        y: view.camera.position[1],
        z: view.camera.position[2],
        duration: 1.6,
        ease: 'power3.inOut',
      },
      0,
    );

    // 配色渐变
    const from = PALETTES[prev.palette];
    const to = PALETTES[view.palette];
    const proxy = { ...from };
    tl.to(
      proxy,
      {
        a: to.a,
        b: to.b,
        hot: to.hot,
        core: to.core,
        edge: to.edge,
        ring: to.ring,
        duration: 1.5,
        ease: 'power2.inOut',
        onUpdate: () => this.stage.applyPalette(proxy),
      },
      0,
    );

    this._swapPanel(index, prevIndex, false, tl);
    this._updateCounter(index, tl);
  }

  /**
   * 把粒子同步到当前视角的形状。
   * hero 用的是球体，进到视角区后需要形变成视角 0 对应的形状。
   */
  syncShape() {
    const view = VIEWS[this.current];
    if (this.locked) return;
    if (this.shapeLabel && this.shapeLabel.textContent.trim() === view.shape) return;

    if (prefersReduced) {
      this.stage.setShape(view.shape);
      this.stage.setMorph(1);
      this.stage.commitMorph();
      if (this.shapeLabel) this.shapeLabel.textContent = view.shape;
      return;
    }

    this.locked = true;
    const tl = gsap.timeline({
      onComplete: () => {
        this.stage.commitMorph();
        this.locked = false;
      },
    });

    tl.to(this.stage.material.uniforms.uMorph, { value: 0, duration: 0.01 })
      .call(() => {
        this.stage.setShape(view.shape);
        this.stage.setMorph(0);
        if (this.shapeLabel) this.shapeLabel.textContent = view.shape;
      })
      .to(
        this.stage.material.uniforms.uMorph,
        { value: 1, duration: 1.4, ease: 'power2.inOut' },
        '>',
      );
  }

  _swapPanel(index, prevIndex, immediate, tl) {
    const nextEl = this.panels[index];
    const prevEl = this.panels[prevIndex];

    const show = () => {
      this.panels.forEach((p) => p.classList.remove('is-active'));
      nextEl.classList.add('is-active');
      if (immediate) {
        gsap.set(nextEl, { opacity: 1, y: 0, filter: 'blur(0px)' });
        gsap.set($$('.vp-line', nextEl), { opacity: 1, y: 0 });
        return;
      }
      gsap.fromTo(
        nextEl,
        { opacity: 0, y: 26, filter: 'blur(8px)' },
        { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.75, ease: 'power3.out' },
      );
      gsap.fromTo(
        $$('.vp-line', nextEl),
        { opacity: 0, y: 18 },
        { opacity: 1, y: 0, duration: 0.6, stagger: 0.07, ease: 'power2.out', delay: 0.12 },
      );
    };

    if (immediate || !tl) {
      show();
      return;
    }

    if (prevEl && prevEl !== nextEl) {
      tl.to(
        prevEl,
        { opacity: 0, y: -22, filter: 'blur(6px)', duration: 0.42, ease: 'power2.in' },
        0,
      );
    }
    tl.call(show, [], 0.34);
  }

  _updateCounter(index, tl) {
    if (!this.counter) return;
    const apply = () => {
      this.counter.querySelector('[data-current]').textContent = VIEWS[index].index;
      this.counter.querySelector('[data-label]').textContent = VIEWS[index].label;
    };
    if (!tl) return apply();
    tl.call(apply, [], 0.3);
  }
}

/* ------------------------------------------------------------------ *
 * 内容构建
 * ------------------------------------------------------------------ */
function buildViewMarkup() {
  const tabWrap = $('#view-tabs');
  const panelWrap = $('#view-panels');
  if (!tabWrap || !panelWrap) return;

  tabWrap.innerHTML = VIEWS.map(
    (v, i) => `
    <button class="view-tab${i === 0 ? ' is-active' : ''}" role="tab" aria-selected="${i === 0}" data-index="${i}">
      <span class="vt-idx">${v.index}</span>
      <span class="vt-label">${v.label}</span>
      <span class="vt-en">${v.en}</span>
    </button>`,
  ).join('');

  panelWrap.innerHTML = VIEWS.map(
    (v, i) => `
    <div class="view-panel${i === 0 ? ' is-active' : ''}" role="tabpanel">
      <div class="vp-line vp-head">
        <h2>${v.title.replace(/\n/g, '<br>')}</h2>
      </div>
      <div class="vp-line"><p class="vp-body">${v.body}</p></div>
      <ul class="vp-points">
        ${v.points
          .map(
            (p) => `
          <li class="vp-line">
            <b>${p.k}</b>
            <span>${p.v}</span>
          </li>`,
          )
          .join('')}
      </ul>
      <div class="vp-line vp-metric">
        <b>${v.metric.value}<em>${v.metric.unit}</em></b>
        <span>${v.metric.label}</span>
      </div>
    </div>`,
  ).join('');
}

function buildCapabilities() {
  const grid = $('#cap-grid');
  if (!grid) return;
  grid.innerHTML = CAPABILITIES.map(
    (c, i) => `
    <article class="cap-card" style="--i:${i}">
      <span class="cap-tag">${c.tag}</span>
      <h3>${c.title}</h3>
      <p>${c.body}</p>
      <span class="cap-idx">${String(i + 1).padStart(2, '0')}</span>
    </article>`,
  ).join('');

  gsap.fromTo(
    '.cap-card',
    { opacity: 0, y: 30 },
    {
      opacity: 1,
      y: 0,
      duration: 0.7,
      stagger: 0.08,
      ease: 'power3.out',
      scrollTrigger: { trigger: grid, start: 'top 82%' },
    },
  );
}

function buildArchitecture() {
  const wrap = $('#arch-body');
  if (!wrap) return;
  wrap.innerHTML = `
    <div class="arch-layer arch-protocol">
      <span class="arch-layer-name">protocol</span>
      <div class="arch-chips">${ARCHITECTURE.protocol.map((p) => `<span class="chip">${p}</span>`).join('')}</div>
    </div>
    <div class="arch-layer arch-core">
      <span class="arch-layer-name">packages</span>
      <div class="arch-grid">
        ${ARCHITECTURE.core
          .map(
            (m) => `
          <div class="arch-mod">
            <b>${m.name}</b>
            <em>${m.desc}</em>
          </div>`,
          )
          .join('')}
      </div>
    </div>
    <div class="arch-layer arch-apps">
      <span class="arch-layer-name">apps</span>
      <div class="arch-chips">${ARCHITECTURE.apps.map((p) => `<span class="chip chip-app">${p}</span>`).join('')}</div>
    </div>`;

  gsap.fromTo(
    '.arch-mod',
    { opacity: 0, scale: 0.9, y: 14 },
    {
      opacity: 1,
      scale: 1,
      y: 0,
      duration: 0.5,
      stagger: 0.045,
      ease: 'power2.out',
      scrollTrigger: { trigger: wrap, start: 'top 78%' },
    },
  );
}

function buildBootLog() {
  const box = $('#boot-log');
  if (!box) return;
  box.innerHTML = BOOT_LOG.map(
    (l) => `<div class="boot-line"><span class="boot-t">${l.t}</span><span class="boot-text">${l.text}</span></div>`,
  ).join('');

  const lines = $$('.boot-line', box);
  gsap.set(lines, { opacity: 0, x: -12 });
  const tl = gsap.timeline({ scrollTrigger: { trigger: box, start: 'top 80%' } });
  lines.forEach((line, i) => {
    tl.to(line, { opacity: 1, x: 0, duration: 0.3, ease: 'power2.out' }, i * 0.13);
  });
}

/* ------------------------------------------------------------------ *
 * 页面主体
 * ------------------------------------------------------------------ */
function init() {
  buildViewMarkup();

  const stage = new ParticleStage($('#gl-canvas'), { palette: PALETTES.lime });
  stage.setShape('sphere');
  stage.setMorph(1);
  stage.setCamera({ position: [0, 0, 9.4], target: [0, 0, 0] });
  stage.start();

  const controller = new ViewController(stage);

  // Canvas 2D 层
  const flowCanvas = $('#flow-canvas');
  const flow = flowCanvas ? new FlowField(flowCanvas, { count: 300 }) : null;
  const epiCanvas = $('#epicycle-canvas');
  const epi = epiCanvas ? new Epicycle(epiCanvas) : null;
  const thermalCanvas = $('#thermal-canvas');
  const thermal = thermalCanvas ? new ThermalPanel(thermalCanvas) : null;

  const director = new CanvasDirector([flow, epi, thermal].filter(Boolean));
  director.start();

  if (thermal) {
    const inject = () => {
      thermal.inject(
        Math.random() * thermal.cols,
        Math.random() * thermal.rows,
        4 + Math.random() * 9,
        0.55 + Math.random() * 0.5,
      );
    };
    setInterval(inject, 420);
    inject();
  }

  if (flow && flowCanvas) {
    flowCanvas.addEventListener('pointermove', (e) => {
      const rect = flowCanvas.getBoundingClientRect();
      flow.setPointer(e.clientX - rect.left, e.clientY - rect.top, true);
    });
    flowCanvas.addEventListener('pointerleave', () => flow.setPointer(0, 0, false));
  }

  buildCapabilities();
  buildArchitecture();
  buildBootLog();

  /* ---------- 入场 ---------- */
  if (!prefersReduced) {
    const intro = gsap.timeline({ defaults: { ease: 'power3.out' } });
    intro
      .fromTo('#hero-eyebrow', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.7 })
      .fromTo(
        '#hero-cta .btn',
        { opacity: 0, y: 16 },
        { opacity: 1, y: 0, duration: 0.6, stagger: 0.09 },
        '-=0.3',
      )
      .fromTo(
        '#hero-meta .meta-item',
        { opacity: 0, y: 14 },
        { opacity: 1, y: 0, duration: 0.55, stagger: 0.07 },
        '-=0.35',
      )
      .fromTo('#scroll-hint', { opacity: 0 }, { opacity: 1, duration: 0.6 }, '-=0.25');
  }

  // 标题逐字入场
  if (!prefersReduced) {
    $$('#hero-title .ht-char').forEach((c, i) => {
      gsap.fromTo(
        c,
        { opacity: 0, yPercent: 40, rotateX: -55 },
        {
          opacity: 1,
          yPercent: 0,
          rotateX: 0,
          duration: 0.8,
          delay: 0.15 + i * 0.035,
          ease: 'back.out(1.7)',
        },
      );
    });
    gsap.fromTo(
      '#hero-sub',
      { opacity: 0, y: 20 },
      { opacity: 1, y: 0, duration: 0.7, delay: 0.55, ease: 'power3.out' },
    );
  }

  /* ---------- 3D 舞台与版面的关系 ----------
     hero 段粒子偏右（文字在左），views 段粒子偏左（内容在右），
     其余段落把画布淡出，避免干扰阅读。 */
  const heroOffset = 1.9;
  const viewsOffset = -2.3;

  // 首屏立刻偏移，不要等第一次滚动
  stage.setOffsetX(heroOffset);

  ScrollTrigger.create({
    trigger: '#hero',
    start: 'top top',
    end: 'bottom top',
    scrub: 0.6,
    onUpdate: (self) => {
      stage.setOffsetX(heroOffset * (1 - self.progress));
    },
  });

  ScrollTrigger.create({
    trigger: '#views',
    start: 'top 85%',
    end: 'top 25%',
    scrub: 0.6,
    onUpdate: (self) => {
      stage.setOffsetX(heroOffset + (viewsOffset - heroOffset) * self.progress);
    },
  });

  // 滚进视角区时，把粒子从 hero 的球体同步成当前视角的形状
  ScrollTrigger.create({
    trigger: '#views',
    start: 'top 62%',
    end: 'bottom bottom',
    onEnter: () => controller.syncShape(),
    onEnterBack: () => controller.syncShape(),
  });

  // 进入 views 段后保持偏左
  ScrollTrigger.create({
    trigger: '#views',
    start: 'top 25%',
    end: 'bottom top',
    onToggle: (self) => {
      if (self.isActive) stage.setOffsetX(viewsOffset);
    },
  });

  // 离开 views 段后淡出画布
  gsap.to('#gl-canvas', {
    opacity: 0,
    ease: 'none',
    scrollTrigger: {
      trigger: '#views',
      start: 'bottom 60%',
      end: 'bottom 10%',
      scrub: true,
    },
  });

  /* ---------- 通用滚动浮现 ---------- */
  $$('[data-reveal]').forEach((el) => {
    if (prefersReduced) {
      gsap.set(el, { opacity: 1, y: 0 });
      return;
    }
    gsap.fromTo(
      el,
      { opacity: 0, y: 34 },
      {
        opacity: 1,
        y: 0,
        duration: 0.8,
        ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 86%' },
      },
    );
  });

  // 标题字符拆分
  $$('[data-split]').forEach((el) => {
    const text = el.textContent;
    el.innerHTML = text
      .split('')
      .map((ch) => (ch === ' ' ? '<span class="sp-space"></span>' : `<span class="sp-char">${ch}</span>`))
      .join('');
    if (prefersReduced) {
      gsap.set($$('.sp-char', el), { opacity: 1, yPercent: 0, rotateX: 0 });
      return;
    }
    gsap.fromTo(
      $$('.sp-char', el),
      { opacity: 0, yPercent: 55, rotateX: -50 },
      {
        opacity: 1,
        yPercent: 0,
        rotateX: 0,
        duration: 0.72,
        stagger: 0.028,
        ease: 'back.out(1.5)',
        scrollTrigger: { trigger: el, start: 'top 88%' },
      },
    );
  });

  // 视差
  if (!prefersReduced) {
    gsap.to('#thermal-canvas', {
      yPercent: 8,
      ease: 'none',
      scrollTrigger: {
        trigger: '#thermal-panel',
        start: 'top bottom',
        end: 'bottom top',
        scrub: true,
      },
    });
    gsap.to('#epicycle-canvas', {
      yPercent: -7,
      ease: 'none',
      scrollTrigger: {
        trigger: '#epicycle-panel',
        start: 'top bottom',
        end: 'bottom top',
        scrub: true,
      },
    });
  }

  // 页面隐藏时停渲染
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stage.stop();
      director.stop();
    } else {
      stage.start();
      director.start();
    }
  });

  // 复制命令
  $$('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = btn.dataset.copy;
      const label = $('.copy-label', btn);
      let ok = false;
      try {
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch {
        // 非安全上下文或无权限时退回 execCommand
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          ok = document.execCommand('copy');
          document.body.removeChild(ta);
        } catch {
          ok = false;
        }
      }
      if (!ok) return;
      const prev = label.textContent;
      label.textContent = '已复制';
      setTimeout(() => {
        label.textContent = prev;
      }, 1600);
    });
  });

  // 导航高亮
  const navLinks = $$('.nav-link');
  $$('section[id]').forEach((sec) => {
    ScrollTrigger.create({
      trigger: sec,
      start: 'top 45%',
      end: 'bottom 45%',
      onToggle: (self) => {
        if (!self.isActive) return;
        navLinks.forEach((a) => {
          a.classList.toggle('is-active', a.getAttribute('href') === `#${sec.id}`);
        });
      },
    });
  });

  const handle = { stage, controller, director };
  window.__promo = handle;
  return handle;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
