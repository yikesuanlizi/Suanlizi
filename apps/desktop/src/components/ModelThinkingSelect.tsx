import React, { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ComposerThinkingMode } from '../features/composer/executionMode.js';
import { Icon } from './Icon.js';
import { DropdownSelect, type DropdownOption } from './DropdownSelect.js';

const LEVELS: Array<{ value: ComposerThinkingMode; label: string }> = [
  { value: 'no', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'xhigh', label: 'XHigh' },
  { value: 'max', label: 'Max' },
  { value: 'workflow', label: 'Workflow' },
];

const THUMB = 26;
/* 粒子变大变密后 52 会把尾部整段截掉，看起来像粒子流被一刀切断。
   提到 96 让尾迹自然收尾，同时仍能给 draw() 的开销封顶。 */
const PARTICLE_CAP = 96;

/* 轨道底色（浅色主题的白、 深色主题的深）决定粒子需要多亮多实。
   变量原先叫 lightTrack，但判定条件是「spark 本身偏暗」，语义正好相反，
   读代码时极易误判，改成 onDarkTrack。
   — English: renamed for clarity; the condition tests the spark colour, not
   the track colour, so particles get brighter on a light surface. */
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function indexOfMode(value: ComposerThinkingMode): number {
  const index = LEVELS.findIndex((level) => level.value === value);
  return index < 0 ? 0 : index;
}

function ratioFromIndex(index: number): number {
  return index / (LEVELS.length - 1);
}

function indexFromRatio(ratio: number): number {
  return Math.round(clamp(ratio, 0, 1) * (LEVELS.length - 1));
}

function ratioFromClientX(track: HTMLElement, clientX: number): number {
  const rect = track.getBoundingClientRect();
  const span = Math.max(1, rect.width - THUMB);
  return clamp((clientX - rect.left - THUMB / 2) / span, 0, 1);
}

/* 用浏览器自己的色彩解析，不要手写正则。
   原实现只认 #rrggbb 和 rgb(r,g,b)，一旦变量写成 #abc、#rrggbbaa、
   color-mix() 或现代空格语法 rgb(30 98 143 / .5)，就会静默退回硬编码的
   深蓝，在浅色主题下明显偏暗。

   也不能只靠 style.color 归一化：轨道背景被 Tailwind 计算成 color(srgb ...)
   语法，不是 rgb()，正则照样匹配不上。正确做法是把值交给 canvas 自己去
   量化成像素——它接受全部 CSS 颜色语法，返回的就是浏览器解析后的结果。
   — English: hand canvas a 1×1 context and read back the pixel; it accepts
   every CSS colour syntax and hands back the browser-resolved value. */
const colorProbe = typeof document !== 'undefined'
  ? document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  : null;

function parseColor(input: string, fallback: [number, number, number, number]): [number, number, number, number] {
  const value = input.trim();
  if (!value || !colorProbe) return fallback;
  // fillStyle 遇到非法值会保留上一次的内容，所以先写一个不可能命中的哨兵。
  colorProbe.fillStyle = '#010203';
  colorProbe.fillStyle = value;
  if (colorProbe.fillStyle === '#010203' && !/^#010203$/i.test(value)) return fallback;
  colorProbe.clearRect(0, 0, 1, 1);
  colorProbe.fillRect(0, 0, 1, 1);
  const [red, green, blue, alpha] = colorProbe.getImageData(0, 0, 1, 1).data;
  if (red === 1 && green === 2 && blue === 3) return fallback;
  return [red, green, blue, alpha / 255];
}

/** 粒子实际叠在轨道上，所以判断深浅要用「轨道叠在面板之后」的合成色。
 *  轨道是半透明的：直接读它的 backgroundColor 会得到未合成的原色，深浅
 *  可能与视觉相反（浅色面板上的深色半透明轨道读出来还是深色）。必须先与
 *  面板背景做一次 alpha 合成再算亮度。
 *  — English: composite the translucent rail over the panel before measuring
 *  luminance; reading the rail alone can invert the perceived lightness. */
function compositedLuminance(rail: HTMLElement, panel: HTMLElement): number {
  const railColor = parseColor(getComputedStyle(rail).backgroundColor, [0, 0, 0, 0]);
  const panelColor = parseColor(getComputedStyle(panel).backgroundColor, [255, 255, 255, 1]);
  const alpha = railColor[3];
  const mixed = railColor.slice(0, 3).map((channel, index) =>
    channel * alpha + panelColor[index] * (1 - alpha));
  return (mixed[0] * 0.2126 + mixed[1] * 0.7152 + mixed[2] * 0.0722) / 255;
}

type Particle = {
  x: number;
  y: number;
  vx: number;
  size: number;
  bright: number;
};

export const ModelThinkingSelect = memo(function ModelThinkingSelect({
  locale,
  thinkingMode,
  modelLabel,
  modelIcon,
  onChange,
  onModelClick,
  className,
  modelValue = '',
  modelOptions,
  onModelChange,
}: {
  locale: 'zh' | 'en';
  thinkingMode: ComposerThinkingMode;
  modelLabel: string;
  modelIcon?: React.ReactNode;
  onChange: (mode: ComposerThinkingMode) => void;
  onModelClick?: () => void;
  className?: string;
  modelValue?: string;
  modelOptions?: Array<DropdownOption<string>>;
  onModelChange?: (value: string) => void;
}) {
  const ariaLabel = locale === 'zh' ? '思考程度' : 'Reasoning effort';
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ratioRef = useRef(ratioFromIndex(indexOfMode(thinkingMode)));
  const draggingRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [pending, setPending] = useState<ComposerThinkingMode | null>(null);
  const [dragLabel, setDragLabel] = useState<string | null>(null);

  const shown = pending ?? thinkingMode;
  const shownIndex = indexOfMode(shown);
  const shownRatio = ratioFromIndex(shownIndex);
  const shownLabel = LEVELS[shownIndex]?.label ?? 'Low';
  const labelText = dragging && dragLabel ? dragLabel : shownLabel;

  useEffect(() => {
    if (draggingRef.current) return;
    ratioRef.current = shownRatio;
    trackRef.current?.style.setProperty('--thinking-ratio', String(shownRatio));
  }, [shownRatio]);

  useEffect(() => {
    if (pending && thinkingMode === pending) setPending(null);
  }, [pending, thinkingMode]);

  function paintRatio(next: number): void {
    ratioRef.current = next;
    trackRef.current?.style.setProperty('--thinking-ratio', String(next));
    const text = LEVELS[indexFromRatio(next)]?.label ?? 'Low';
    if (labelRef.current && labelRef.current.textContent !== text) {
      labelRef.current.textContent = text;
      setDragLabel(text);
    }
  }

  function commit(next: ComposerThinkingMode): void {
    const index = indexOfMode(next);
    const ratio = ratioFromIndex(index);
    ratioRef.current = ratio;
    trackRef.current?.style.setProperty('--thinking-ratio', String(ratio));
    setDragLabel(null);
    setPending(next);
    onChange(next);
  }

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const button = buttonRef.current;
      const panel = panelRef.current;
      if (!button || !panel) return;
      panel.style.visibility = 'hidden';
      panel.style.top = '0px';
      panel.style.left = '0px';
      const width = panel.offsetWidth;
      const height = panel.offsetHeight;
      const rect = button.getBoundingClientRect();
      const gap = 8;
      const above = rect.top - gap - height;
      const top = above >= 8 ? above : rect.bottom + gap;
      const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
      panel.style.top = `${Math.round(top)}px`;
      panel.style.left = `${Math.round(left)}px`;
      panel.style.visibility = 'visible';
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent): void {
      if (draggingRef.current) return;
      const target = event.target as Node | null;
      if (target && (rootRef.current?.contains(target) || panelRef.current?.contains(target))) return;
      setOpen(false);
    }
    function onKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') setOpen(false);
    }
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    const rail = canvas?.parentElement;
    const panel = panelRef.current;
    if (!canvas || !rail || !panel) return;
    const particles: Particle[] = [];
    let frame = 0;
    let stopped = false;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const context = canvas.getContext('2d');
    if (!context) return;

    const resize = () => {
      const rect = rail.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    /* 兜底色取浅色主题的 spark 值（#3d6c8c）而不是硬编码深蓝：解析失败时
       在深色轨道上也还能看清，不至于出现一串突兀的亮蓝。 */
    const readColor = () => parseColor(
      getComputedStyle(panel).getPropertyValue('--thinking-spark'),
      [61, 108, 140, 1],
    );
    const thumbXFor = (width: number) => THUMB / 2 + ratioRef.current * Math.max(1, width - THUMB);

    /* 初始粒子与运行时同一套尺寸分布，否则面板刚打开的第一秒会显得比之后更细。 */
    const seed = (width: number, height: number) => {
      particles.length = 0;
      const thumbX = thumbXFor(width);
      const count = 18 + Math.round(ratioRef.current * 34);
      for (let index = 0; index < count; index += 1) {
        const x = Math.random() * Math.max(12, thumbX * 0.96);
        const progress = x / Math.max(12, thumbX);
        particles.push({
          x,
          y: height * (0.22 + Math.random() * 0.56),
          vx: 0.4 + progress * progress * (1.1 + ratioRef.current * 2.2),
          size: 1.5 + Math.random() * 3.1,
          bright: Math.random(),
        });
      }
    };

    /* 每帧两次 getComputedStyle 会触发强制样式重算，太贵。缓存并只在轨道/面板
       的 class 变化时重算：主题切换正是通过 class 走的（theme-light /
       theme-dark），所以切主题仍会正确刷新，而稳态下零开销。
       — English: cache the computed colours and invalidate on class change;
       a theme switch is a class change, so it still refreshes correctly. */
    let styleCacheKey = '';
    let styleCache: { red: number; green: number; blue: number; onDarkTrack: boolean } | null = null;
    const readStyle = () => {
      const key = `${rail.className}|${panel.className}`;
      if (styleCache && key === styleCacheKey) return styleCache;
      const [red, green, blue] = readColor();
      styleCacheKey = key;
      styleCache = { red, green, blue, onDarkTrack: compositedLuminance(rail, panel) < 0.5 };
      return styleCache;
    };
    /* class 变了就把缓存丢掉，下一帧重新取色。 */
    const themeWatcher = new MutationObserver(() => { styleCache = null; });
    themeWatcher.observe(rail, { attributes: true, attributeFilter: ['class'] });
    themeWatcher.observe(panel, { attributes: true, attributeFilter: ['class'] });

    const draw = () => {
      const width = rail.clientWidth;
      const height = rail.clientHeight;
      if (width < 2 || height < 2) {
        resize();
        return;
      }
      if (canvas.width < 2) resize();
      const ratio = ratioRef.current;
      const thumbX = thumbXFor(width);
      /* 颜色每帧从 CSS 变量读，所以切主题时粒子会自动跟着换色，
         不需要重启动画。轨道亮度决定粒子该多亮还是多暗。
         — English: the colour is re-read every frame, so a theme switch
         re-tints the particles without restarting the loop. */
      const { red, green, blue, onDarkTrack } = readStyle();
      /* 粒子更粗更密：size 上限从 3.4 提到 4.6，尾迹线宽与光晕同步放大。
         低档位稀疏细弱、高档位密集炽亮，切换时能一眼看出差别。
         — English: fatter, denser particles so the effort level reads at a glance. */
      const target = 18 + Math.round(ratio * 34);
      if (particles.length < target && Math.random() < 0.66 + ratio * 0.3) {
        particles.push({
          x: 1 + Math.random() * 5,
          y: height * (0.22 + Math.random() * 0.56),
          vx: 0.32 + Math.random() * 0.28 + ratio * 0.18,
          size: 1.5 + Math.random() * 3.1,
          bright: Math.random(),
        });
      }
      context.clearRect(0, 0, width, height);
      for (let index = particles.length - 1; index >= 0; index -= 1) {
        const particle = particles[index];
        const progress = Math.min(1, particle.x / Math.max(12, thumbX));
        const accel = (0.055 + ratio * 0.2) * (0.28 + progress * progress * 3.1);
        particle.vx += accel;
        const trail = Math.min(48, 7 + particle.vx * (3.6 + ratio * 8.5));
        particle.x += particle.vx;
        if (particle.x > thumbX + 2) {
          particles.splice(index, 1);
          continue;
        }
        const fade = particle.x > thumbX - 16 ? Math.max(0, (thumbX + 2 - particle.x) / 18) : 1;
        /* 浅色轨道上粒子要更实更深才看得见；深色轨道上要更透，头部混白
           多一些来提亮。轨道越暗，混白越多。 */
        const alpha = (onDarkTrack ? 0.3 + particle.bright * 0.4 : 0.58 + particle.bright * 0.38) * fade * (0.42 + progress * 0.58);
        const headMix = onDarkTrack ? 0.62 : 0.34;
        const headRed = Math.round(red + (255 - red) * headMix);
        const headGreen = Math.round(green + (255 - green) * headMix);
        const headBlue = Math.round(blue + (255 - blue) * headMix);
        const start = Math.max(0, particle.x - trail);
        const gradient = context.createLinearGradient(start, particle.y, particle.x, particle.y);
        gradient.addColorStop(0, `rgba(${red},${green},${blue},0)`);
        gradient.addColorStop(0.62, `rgba(${red},${green},${blue},${alpha * 0.45})`);
        gradient.addColorStop(1, `rgba(${red},${green},${blue},${alpha})`);
        /* 尾迹按粒子粗细决定线宽：高档位更亮更粗，低档位细弱如游丝。
           — English: trail width tracks particle size, so high levels read hotter. */
        context.lineWidth = particle.size * (0.9 + progress * 1.15);
        context.lineCap = 'round';
        /* 尾迹挂一层同色光晕，越接近滑块越强，形成「能量涌向滑块」的观感。
           — English: a matching glow on the trail intensifies toward the thumb. */
        context.shadowColor = `rgba(${headRed},${headGreen},${headBlue},${alpha * 0.95})`;
        context.shadowBlur = particle.size * (2.6 + progress * 9);
        context.strokeStyle = gradient;
        context.beginPath();
        context.moveTo(start, particle.y);
        context.lineTo(particle.x, particle.y);
        context.stroke();
        /* 粒子头部：实心圆点 + 更亮的内核，高档位内核变白，像被加热的火花。
           — English: solid head plus a hot core that whitens at high levels. */
        const radius = particle.size * (0.72 + progress * 0.5);
        context.fillStyle = `rgba(${headRed},${headGreen},${headBlue},${Math.min(1, alpha + 0.3)})`;
        context.beginPath();
        context.arc(particle.x, particle.y, radius, 0, Math.PI * 2);
        context.fill();
        const coreAlpha = Math.min(1, alpha * (0.55 + ratio * 0.75));
        if (coreAlpha > 0.04) {
          context.fillStyle = `rgba(255,255,255,${coreAlpha})`;
          context.beginPath();
          context.arc(particle.x, particle.y, radius * (0.3 + progress * 0.26), 0, Math.PI * 2);
          context.fill();
        }
        context.shadowBlur = 0;
      }
      if (particles.length > PARTICLE_CAP) particles.splice(0, particles.length - PARTICLE_CAP);
    };

    seed(Math.max(rail.clientWidth, 1), Math.max(rail.clientHeight, 1));
    draw();
    const loop = () => {
      if (stopped) return;
      draw();
      frame = window.requestAnimationFrame(loop);
    };
    if (!reduced) frame = window.requestAnimationFrame(loop);
    window.addEventListener('resize', resize);
    return () => {
      stopped = true;
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      themeWatcher.disconnect();
    };
  }, [open]);

  function beginDrag(event: React.PointerEvent<HTMLDivElement>): void {
    if (event.button !== 0) return;
    event.preventDefault();
    draggingRef.current = true;
    event.currentTarget.classList.add('isDragging');
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
    paintRatio(ratioFromClientX(event.currentTarget, event.clientX));
  }

  function moveDrag(event: React.PointerEvent<HTMLDivElement>): void {
    if (!draggingRef.current) return;
    paintRatio(ratioFromClientX(event.currentTarget, event.clientX));
  }

  function endDrag(event: React.PointerEvent<HTMLDivElement>): void {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    event.currentTarget.classList.remove('isDragging');
    setDragging(false);
    const ratio = event.type === 'pointercancel' ? ratioRef.current : ratioFromClientX(event.currentTarget, event.clientX);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* already released */ }
    }
    commit(LEVELS[indexFromRatio(ratio)].value);
  }

  function nudge(event: React.KeyboardEvent<HTMLDivElement>): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    event.stopPropagation();
    const current = indexOfMode(pending ?? thinkingMode);
    const next = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? LEVELS.length - 1
        : clamp(current + (event.key === 'ArrowRight' ? 1 : -1), 0, LEVELS.length - 1);
    commit(LEVELS[next].value);
  }

  const panel = (
    <div
      aria-label={ariaLabel}
      className="thinkingEffortPanel"
      onPointerDown={(event) => event.stopPropagation()}
      ref={panelRef}
      role="dialog"
      style={{ visibility: 'hidden', top: 0, left: 0 }}
    >
      <div className="thinkingEffortLabel" ref={labelRef}>{labelText}</div>
      <div
        aria-label={ariaLabel}
        aria-orientation="horizontal"
        aria-valuemax={LEVELS.length - 1}
        aria-valuemin={0}
        aria-valuenow={shownIndex}
        aria-valuetext={labelText}
        className={dragging ? 'thinkingEffortTrack isDragging' : 'thinkingEffortTrack'}
        onKeyDown={nudge}
        onPointerCancel={endDrag}
        onPointerDown={beginDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        ref={trackRef}
        role="slider"
        style={{ ['--thinking-ratio' as string]: String(dragging ? ratioRef.current : shownRatio) }}
        tabIndex={0}
      >
        <span className="thinkingEffortRail">
          <span className="thinkingEffortFill" />
          <canvas aria-hidden="true" className="thinkingEffortField" ref={canvasRef} />
          <span className="thinkingEffortTicks" aria-hidden="true">
            {LEVELS.map((_, i) => (
              <span key={i} className={i <= shownIndex ? 'thinkingEffortTick active' : 'thinkingEffortTick'} style={{ left: `${(i / (LEVELS.length - 1)) * 100}%` }} />
            ))}
          </span>
        </span>
        <span aria-hidden="true" className="thinkingEffortThumb" />
      </div>
    </div>
  );

  return (
    <div className={["modelThinkingSelect", open ? "isOpen" : ""].filter(Boolean).join(" ")} ref={rootRef}>
      <div className="modelThinkingCapsule">
        {modelOptions && onModelChange ? (
          <DropdownSelect
            ariaLabel={locale === "zh" ? "模型配置" : "Model preset"}
            className="modelThinkingModelDropdown"
            portal
            /* chip 定宽后模型名会被截断，title 放完整名字，悬浮可见全文。 */
            title={modelLabel}
            value={modelValue}
            onChange={onModelChange}
            options={modelOptions}
          />
        ) : (
          <button
            aria-label={locale === "zh" ? "模型选择" : "Model selection"}
            className="modelThinkingModel"
            onClick={onModelClick}
            title={modelLabel}
            type="button"
          >
            {modelIcon}
            <span className="modelThinkingModelName">{modelLabel}</span>
          </button>
        )}
        <span className="modelThinkingDivider" />
        <button
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={ariaLabel}
          className="modelThinkingEffort"
          onClick={() => setOpen((current) => !current)}
          ref={buttonRef}
          title={ariaLabel}
          type="button"
        >
          <span className="modelThinkingEffortLabel">{shownLabel}</span>
          <Icon name="chevronDown" />
        </button>
      </div>
      {open && typeof document !== "undefined"
        ? createPortal(panel, document.querySelector(".appShell") ?? document.body)
        : null}
    </div>
  );
});
