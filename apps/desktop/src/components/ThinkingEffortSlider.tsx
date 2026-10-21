import React, { memo } from 'react';
import type { ComposerThinkingMode } from '../features/composer/executionMode.js';

/**
 * 思考档位：横向拖动的粒子加速滑轨，不是下拉菜单。
 * 拖得越靠右，轨道里的粒子越多、跑得越快，视觉上就是「加速」。
 * 档位集合与 ModelThinkingSelect 一致 —— workflow 仍是第四档之外的独立档，
 * 这里只是把入口从下拉换成滑轨，没有新增或删除任何档位。
 */
const LEVELS: Array<{ value: ComposerThinkingMode; label: string }> = [
  { value: 'no', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'xhigh', label: 'XHigh' },
  { value: 'max', label: 'Max' },
  { value: 'workflow', label: 'Workflow' },
];

/** 拖动一步的把手位移，粒子位移与之无关（粒子跑满整条轨道）。 */
const HANDLE_TRAVEL = 84;
const HANDLE_RADIUS = 7;
/** 手柄直径。CSS 与 canvas 必须用同一个值来算手柄位置。 */
export const HANDLE_DIAMETER = HANDLE_RADIUS * 2;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function indexOfMode(value: ComposerThinkingMode): number {
  const index = LEVELS.findIndex((level) => level.value === value);
  return index < 0 ? 0 : index;
}

export function thinkingRatio(index: number): number {
  return clamp(index, 0, LEVELS.length - 1) / (LEVELS.length - 1);
}

export function indexFromRatio(ratio: number): number {
  return Math.round(clamp(ratio, 0, 1) * (LEVELS.length - 1));
}

export function effortSliderPointerRatio(track: HTMLElement, clientX: number): number {
  // 原型 new-ui.html:3867 setEffFromX：按轨道自身宽度取比例，
  // 手柄居中在比例点上（CSS margin -7px 已做居中），不额外扣手柄行程。
  const rect = track.getBoundingClientRect();
  if (rect.width <= 0) return 0;
  return clamp((clientX - rect.left) / rect.width, 0, 1);
}

/* ══════════════════════════════════════════════════════════════
   粒子物理
   移植自旧版 ThinkingEffortSelect（3bec59e，UI 对齐原型之前）——
   那版才是用户要的「Claude Code 式加速」：粒子从轨道左端不断生成，
   越靠近手柄加速越猛（二次方），拖尾长度随速度变长，于是墨迹密度
   从左到右逐渐变高，像火箭尾焰在喷口处收紧。
   之前那版 canvas「涌向」画得不对：速度随位置递减、填充段压到近乎
   透明，右侧虽然密了但整体寡淡，完全不是这个样子。

   密度从左到右升高有三个来源：
   1) 拖尾长度 ∝ 速度 —— 右侧的粒子拖着更长的亮尾；
   2) 亮度 ∝ 进度 —— 越靠近手柄越白热；
   3) 二次方加速 —— 粒子在右侧跑得又快又亮，堆出的墨迹更重。
   ══════════════════════════════════════════════════════════════ */

/** 轨道高度（px）。原型是 8px 的细轨，这里按要求加倍。 */
export const EFFORT_TRACK_HEIGHT = 16;

/** 粒子数量随档位增长：最高档跑得最多。 */
export function effortParticleCount(index: number): number {
  const level = index / (LEVELS.length - 1);
  return 16 + Math.round(level * 30);
}

/**
 * 粒子的加速度。进度越接近手柄，加速度越大（二次方），
 * 所以右侧的粒子明显更快 —— 就是「加速」的字面意思。
 */
export function effortAcceleration(progress: number, level: number): number {
  return (0.055 + level * 0.2) * (0.28 + progress * progress * 3.1);
}

/**
 * 拖尾长度（px）：随速度变长，上限 48。
 * 这是密度从左到右升高的主因 —— 右侧的粒子拖着更长的亮尾。
 */
export function effortTrailLength(velocity: number, level: number): number {
  return Math.min(48, 7 + velocity * (3.6 + level * 8.5));
}

/** 粒子的纵向位置：在轨道内分层，不排成一条直线。 */
export function effortParticleY(lane: number, height: number): number {
  return height * (0.22 + lane * 0.56);
}

/** 粒子的亮度：越靠近手柄越白热。 */
export function effortParticleAlpha(progress: number, bright: number, fade: number, darkSpark: boolean): number {
  const base = darkSpark ? 0.58 + bright * 0.38 : 0.32 + bright * 0.4;
  return base * fade * (0.42 + progress * 0.58);
}

/** 靠近手柄时淡出，避免粒子在手柄上糊成一块。 */
export function effortFade(x: number, handleX: number): number {
  if (x <= handleX - 16) return 1;
  return Math.max(0, (handleX + 2 - x) / 18);
}

export const EFFORT_LEVEL_COUNT = LEVELS.length;
export { HANDLE_TRAVEL, HANDLE_RADIUS, LEVELS };

/* ══════════════════════════════════════════════════════════════
   组件
   ══════════════════════════════════════════════════════════════ */

type Rgb = { r: number; g: number; b: number };

function parseRgb(value: string, fallback: Rgb): Rgb {
  const match = value.match(/rgba?\(([^)]+)\)/);
  if (!match) return fallback;
  const parts = match[1]!.split(/[\s,/]+/).filter(Boolean).map(Number);
  return { r: parts[0] ?? 0, g: parts[1] ?? 0, b: parts[2] ?? 0 };
}

function mixWhite(color: Rgb, amount: number): Rgb {
  return {
    r: Math.round(color.r + (255 - color.r) * amount),
    g: Math.round(color.g + (255 - color.g) * amount),
    b: Math.round(color.b + (255 - color.b) * amount),
  };
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  size: number;
  bright: number;
}

export const ThinkingEffortSlider = memo(function ThinkingEffortSlider({
  ariaLabel,
  value,
  onChange,
}: {
  ariaLabel: string;
  value: ComposerThinkingMode;
  onChange(mode: ComposerThinkingMode): void;
}) {
  const trackRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const draggingRef = React.useRef(false);
  const [dragging, setDragging] = React.useState(false);
  const shownIndex = indexOfMode(value);
  const [pending, setPending] = React.useState<ComposerThinkingMode | null>(null);
  const index = pending === null ? shownIndex : indexOfMode(pending);
  const ratio = thinkingRatio(index);

  React.useEffect(() => {
    if (pending !== null && pending === value) setPending(null);
  }, [pending, value]);

  /* 粒子动画：粒子从左端生成，向手柄二次方加速，越过手柄即销毁。 */
  React.useEffect(() => {
    const canvas = canvasRef.current;
    const track = trackRef.current;
    if (!canvas || !track) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const trackWidth = track.clientWidth || HANDLE_TRAVEL;
    const height = EFFORT_TRACK_HEIGHT;
    /* 手柄中心在轨道上的位置，也是粒子加速冲向的目标。
       必须与 CSS 里 .effHandle 的定位公式完全一致，否则粒子会冲向一个
       并不存在的地方（此前两套公式差 7px）。
       — Chinese: the handle position must match the CSS formula exactly. */
    const handleX = ratio * Math.max(1, trackWidth - HANDLE_DIAMETER) + HANDLE_RADIUS;
    /* 画布裁到填充段（旧版 .thinkingEffortField 的做法）：粒子只活在
       已选中的那一段里，轨道右侧留白。
       — Chinese: the canvas is clipped to the filled part. */
    const width = ratio * Math.max(1, trackWidth - HANDLE_DIAMETER) + HANDLE_DIAMETER;
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';

    const particles: Particle[] = [];
    let frame = 0;
    let stopped = false;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const level = index / (LEVELS.length - 1);
    const styles = getComputedStyle(track);
    const spark = parseRgb(styles.getPropertyValue('--eff-spark'), { r: 61, g: 108, b: 140 });
    const luminance = (spark.r * 0.2126 + spark.g * 0.7152 + spark.b * 0.0722) / 255;
    const darkSpark = luminance < 0.55;
    const headMix = darkSpark ? 0.72 : 0.42;

    const spawn = (): void => {
      particles.push({
        x: 1 + Math.random() * 5,
        y: height * (0.28 + Math.random() * 0.44),
        vx: 0.32 + Math.random() * 0.28 + level * 0.18,
        size: 0.8 + Math.random() * 1.2,
        bright: Math.random(),
      });
    };

    const draw = (): void => {
      ctx.clearRect(0, 0, width, height);
      /* 维持粒子数：档位越高越多。 */
      const target = effortParticleCount(index);
      if (particles.length < target) spawn();

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const particle = particles[i]!;
        const progress = Math.min(1, particle.x / Math.max(12, handleX));
        particle.vx += effortAcceleration(progress, level);
        const trail = effortTrailLength(particle.vx, level);
        particle.x += particle.vx;
        /* 越过手柄即回收 —— 粒子只活在填充段里（旧版 ThinkingEffortSelect
           的做法）。密度从左到右升高靠的不是粒子堆积，而是**拖尾随速度
           变长、随进度变亮**：越靠近手柄，拖尾越长越亮，墨迹越重。
           — Chinese: particles live inside the filled part; the rising
             density comes from trails that lengthen and brighten toward
             the handle, not from piling up particles. */
        if (particle.x > handleX + 2) {
          particles.splice(i, 1);
          continue;
        }
        const fade = effortFade(particle.x, handleX);
        const alpha = effortParticleAlpha(progress, particle.bright, fade, darkSpark);
        const head = mixWhite(spark, headMix);
        /* 拖尾：蓝色 → 亮蓝 → 近白的三段渐变。 */
        const start = Math.max(0, particle.x - trail);
        const gradient = ctx.createLinearGradient(start, particle.y, particle.x, particle.y);
        gradient.addColorStop(0, `rgba(${spark.r},${spark.g},${spark.b},0)`);
        gradient.addColorStop(0.62, `rgba(${spark.r},${spark.g},${spark.b},${(alpha * 0.45).toFixed(3)})`);
        gradient.addColorStop(1, `rgba(${spark.r},${spark.g},${spark.b},${alpha.toFixed(3)})`);
        ctx.strokeStyle = gradient;
        ctx.lineWidth = particle.size * (0.7 + progress * 0.65);
        ctx.beginPath();
        ctx.moveTo(start, particle.y);
        ctx.lineTo(particle.x, particle.y);
        ctx.stroke();
        ctx.fillStyle = `rgba(${head.r},${head.g},${head.b},${Math.min(1, alpha + 0.3).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size * (0.55 + progress * 0.28), 0, Math.PI * 2);
        ctx.fill();
      }
    };

    /* 预热：把粒子撒在填充段里（旧版 ThinkingEffortSelect 的 seed）。
       初速度按 progress² 给 —— 越靠右的粒子一开始就快，拖尾立刻就是长的，
       于是右侧从一开始就有密实的墨迹（旧版实测曲线是从左端稀疏一路爬升
       到 500，再在 300~450 的高位带上保持到手柄）。
       若漏掉这条、初速度一律给小值，右侧就会塌成稀稀拉拉 ——
       实测曲线是 [70,200,327,452,653,1230,1171,1109,1087,711,702,542,...]，
       中段直接掉下去。
       — Chinese: seeded particles get a progress² initial velocity, so the
         right side is dense from the start, like the original. */
    for (let i = 0; i < effortParticleCount(index); i += 1) {
      spawn();
      const particle = particles[particles.length - 1]!;
      particle.x = Math.random() * Math.max(12, handleX * 0.96);
      const progress = particle.x / Math.max(12, handleX);
      particle.vx = 0.4 + progress * progress * (1.1 + level * 2.2);
    }

    draw();
    const loop = (): void => {
      if (stopped) return;
      draw();
      frame = window.requestAnimationFrame(loop);
    };
    if (!reduced) frame = window.requestAnimationFrame(loop);
    return () => {
      stopped = true;
      window.cancelAnimationFrame(frame);
    };
  }, [index, ratio]);

  function commit(next: ComposerThinkingMode): void {
    setPending(next);
    onChange(next);
  }

  function beginDrag(event: React.PointerEvent<HTMLDivElement>): void {
    if (event.button !== 0 || !trackRef.current) return;
    event.preventDefault();
    draggingRef.current = true;
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
    commit(LEVELS[indexFromRatio(effortSliderPointerRatio(trackRef.current, event.clientX))]!.value);
  }

  function moveDrag(event: React.PointerEvent<HTMLDivElement>): void {
    if (!draggingRef.current || !trackRef.current) return;
    commit(LEVELS[indexFromRatio(effortSliderPointerRatio(trackRef.current, event.clientX))]!.value);
  }

  function endDrag(event: React.PointerEvent<HTMLDivElement>): void {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* already released */ }
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    event.stopPropagation();
    const next = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? LEVELS.length - 1
        : clamp(index + (event.key === 'ArrowRight' ? 1 : -1), 0, LEVELS.length - 1);
    commit(LEVELS[next]!.value);
  }

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={LEVELS.length - 1}
      aria-valuenow={index}
      aria-valuetext={LEVELS[index]?.label ?? 'Low'}
      className={dragging ? 'effSlider dragging' : 'effSlider'}
    >
      <span className="effSliderLabel">{LEVELS[index]?.label ?? 'Low'}</span>
      <div
        className="effTrack"
        ref={trackRef}
        onKeyDown={handleKeyDown}
        onPointerDown={beginDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {/* 填充段与画布都止于手柄右缘；手柄中心 = ratio×(宽-14)+7。
            这套公式与 CSS 里的 .effFill / .effHandle 一致，粒子加速的目标
            才是真正的手柄位置。
            — Chinese: the fill and canvas end at the handle's right edge. */}
        <span className="effFill" style={{ width: `calc(${ratio} * (100% - ${HANDLE_DIAMETER}px) + ${HANDLE_DIAMETER}px)` }} />
        <canvas className="effCanvas" ref={canvasRef} aria-hidden="true" />
        <span className="effHandle" aria-hidden="true" style={{ left: `calc(${ratio} * (100% - ${HANDLE_DIAMETER}px) + ${HANDLE_RADIUS}px)` }} />
      </div>
    </div>
  );
});
