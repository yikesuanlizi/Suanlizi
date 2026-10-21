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
   「涌向」粒子引擎
   移植自 tmp/thinking-capsules/10-project-capsule.html 的 surgeTo：
   粒子沿轨匀加速冲向手柄，落在填充段里的更亮、近端白热。

   两处微调（用户要求）：
   1) 密度从左到右逐渐变高，像火箭尾部火焰的加速。做法是给速度加一个
      「位置相关的下限」：右侧速度远高于左侧，而密度 ∝ 1/v，于是右侧更密。
   2) 轨道高度加倍：参考实现的 TRACK_H 是 8px，这里用 16px，粒子随之放大。
   ══════════════════════════════════════════════════════════════ */

/** 轨道高度（px）。参考实现是 8px，这里加倍。 */
export const EFFORT_TRACK_HEIGHT = 16;

interface EffortParticle {
  /** 横向位置（px，相对轨道左端） */
  x: number;
  /** 纵向分层（0..1，相对轨道高度） */
  lane: number;
  /** 横向速度（px/帧基准） */
  vx: number;
  /** 半径系数 */
  size: number;
  /** 上一帧位置，用于画拖尾 */
  px: number;
  py: number;
}

/**
 * 初始粒子群。位置与分层用确定性公式散开（不用随机），
 * 这样同一档位每次挂载的分布一致，便于测试。
 * 数量随档位增长。
 */
export function effortParticles(index: number): EffortParticle[] {
  const level = index / (LEVELS.length - 1);
  const count = 14 + Math.round(level * 10);
  return Array.from({ length: count }, (_, i) => ({
    x: (i / count) * 100,
    /* 黄金比例散开：相邻粒子的纵向位置不会重复。 */
    lane: 0.16 + ((i * 0.6180339887) % 1) * 0.68,
    vx: 0.3 + ((i * 0.37) % 1) * 0.36,
    size: 1.4 + ((i * 0.53) % 1) * 1.2,
    px: 0,
    py: 0,
  }));
}

/**
 * 位置相关的速度。
 *
 * 与直觉相反：速度随位置**递减**。稳态下粒子密度 ∝ 1/v，于是右侧
 * （靠近手柄）堆积得更多 —— 就是用户要的「从左到右密集度逐渐变高，
 * 像火箭尾部火焰的加速效果」。
 * 只靠恒定加速的话右侧跑得太快、停留时间短，密度反而是左高右低
 * （实测 left=78829 / right=12781，与期望相反）。
 */
export function effortSpeedFloor(x: number): number {
  return 1.15 - x * 0.0085;
}

/** 粒子向中线收拢的强度：越靠近手柄收得越紧，右侧的墨迹因此更密。 */
export function effortConverge(x: number, handleX: number): number {
  if (handleX <= 0) return 0;
  return Math.min(1, x / handleX);
}

/** 粒子的纵向坐标（px，相对轨道顶端）。 */
export function effortLaneY(lane: number, height: number): number {
  return 2.5 + lane * (height - 5);
}

/**
 * 一颗粒子此刻的亮度与尺寸。
 *
 * 密度从左到右逐渐变高（用户要求「像火箭尾部火焰的加速效果」）：
 * 位置越靠右，粒子越大越亮，拖尾也越长。
 * 落在填充段（手柄左侧）里的更亮，靠近手柄的一段近乎白热。
 */
export function effortParticleLook(
  x: number,
  handleX: number,
  size: number,
  trackWidth: number,
): { alpha: number; radius: number; white: number; hot: number; trail: number } {
  const t = trackWidth > 0 ? Math.min(1, Math.max(0, x / trackWidth)) : 0;
  const inFill = x <= handleX;
  const progress = inFill ? Math.min(1, x / Math.max(1, handleX)) : 0;
  return {
    /* 越靠右越亮 —— 尾焰堆积带来的墨迹密度。 */
    alpha: 0.14 + t * 0.42 + (inFill ? progress * 0.2 : 0),
    radius: size * (0.5 + t * 0.45 + progress * 0.3),
    white: 0.05 + t * 0.22 + (inFill ? progress * 0.4 : 0),
    /* 拖尾长度：右侧更长，像被拉开的尾焰。 */
    trail: 3 + t * 9,
    /* 进度过半才出现白热内核，越靠近手柄越强。 */
    hot: progress > 0.5 ? (progress - 0.5) * 2 : 0,
  };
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

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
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

  /* 动画循环：粒子持续涌向手柄。 */
  React.useEffect(() => {
    const canvas = canvasRef.current;
    const track = trackRef.current;
    if (!canvas || !track) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = track.clientWidth || HANDLE_TRAVEL;
    const height = EFFORT_TRACK_HEIGHT;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';

    const particles = effortParticles(index);
    /* 初始 x 铺满整条轨，之后各自加速涌向手柄。 */
    particles.forEach((particle) => {
      particle.x = particle.x / 100 * width;
      particle.px = particle.x;
      particle.py = effortLaneY(particle.lane, height);
    });

    let frame = 0;
    let last = performance.now();
    const sparkle = { r: 91, g: 141, b: 214 };

    const draw = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const level = index / (LEVELS.length - 1);
      const handleX = HANDLE_RADIUS + ratio * Math.max(1, width - HANDLE_RADIUS * 2);
      const boost = 0.5 + level * 1.1;

      ctx.clearRect(0, 0, width, height);

      /* 轨道底 + 填充段（与参考实现 drawTrack 一致）。
         填充段刻意压得很淡：实心的填充条是「充实风格」的元凶（用户反馈
         「怎么又做成了这种充实风格的」），它把粒子的墨迹完全压住了 ——
         实测填充段的 alpha 累加高达 3646/列，而粒子只有 300~1000/列。
         这里让填充只作一个淡淡的底，粒子的疏密才是画面的主角。
         — Chinese: the fill is deliberately faint — a solid bar drowns the
           particles and reads as the "filled" style the user disliked. */
      const styles = getComputedStyle(track);
      const ink = parseRgb(styles.getPropertyValue('--sl-ink'), { r: 22, g: 24, b: 28 });
      const azure = parseRgb(styles.getPropertyValue('--sl-azure'), sparkle);
      ctx.fillStyle = `rgba(${ink.r},${ink.g},${ink.b},0.08)`;
      roundRect(ctx, 0, 0, width, height, height / 2);
      ctx.fill();
      if (handleX > 1) {
        const grad = ctx.createLinearGradient(0, 0, handleX, 0);
        grad.addColorStop(0, `rgba(${azure.r},${azure.g},${azure.b},0.1)`);
        grad.addColorStop(1, `rgba(${azure.r},${azure.g},${azure.b},0.42)`);
        ctx.fillStyle = grad;
        roundRect(ctx, 0, 0, handleX, height, height / 2);
        ctx.fill();
      }

      /* 粒子：先更新，再画。 */
      for (const particle of particles) {
        particle.px = particle.x;
        /* 向中线收拢：越靠近手柄收得越紧，右侧的墨迹因此更密。 */
        const converge = effortConverge(particle.x, handleX);
        particle.lane += (0.5 - particle.lane) * Math.min(1, converge * 0.9 * dt * 60);
        const y = effortLaneY(particle.lane, height);
        particle.py = y;
        /* 速度随位置递减：稳态密度 ∝ 1/v，右侧（靠近手柄）堆积得更多 ——
           就是火箭尾焰在喷口处收紧变密的感觉。
           — English: velocity decreases with position, so the steady-state
             density (∝ 1/v) rises toward the handle. */
        particle.vx = effortSpeedFloor(particle.x) * boost;
        particle.x += particle.vx * dt * 60;
        if (particle.x > width + 4) {
          particle.x = -4;
          /* 回到左侧时散开，恢复纵向层次。 */
          particle.lane = 0.16 + ((particle.lane * 7.3) % 1) * 0.68;
        }
      }

      for (const particle of particles) {
        const look = effortParticleLook(particle.x, handleX, particle.size, width);
        const color = mixWhite(sparkle, look.white);
        const y = effortLaneY(particle.lane, height);
        /* 拖尾：固定像素长度，从粒子往左延伸并渐隐。右侧的尾迹更长 ——
           尾焰收紧的感觉。
           — Chinese: a fixed-length trail trailing to the left; longer on the
             right, like a flame narrowing at the nozzle. */
        const segments = 6;
        for (let i = 1; i <= segments; i += 1) {
          const t0 = (i - 1) / segments;
          const t1 = i / segments;
          const alpha = look.alpha * (1 - t0) * 0.55;
          if (alpha < 0.012) continue;
          ctx.strokeStyle = `rgba(${color.r},${color.g},${color.b},${alpha.toFixed(3)})`;
          ctx.lineWidth = (0.6 + look.white * 0.8) * (1 - t0 * 0.6);
          ctx.beginPath();
          ctx.moveTo(particle.x - look.trail * t0, y);
          ctx.lineTo(particle.x - look.trail * t1, y);
          ctx.stroke();
        }
        ctx.fillStyle = `rgba(${color.r},${color.g},${color.b},${Math.min(1, look.alpha + 0.2)})`;
        ctx.beginPath();
        ctx.arc(particle.x, y, look.radius, 0, Math.PI * 2);
        ctx.fill();
        if (look.hot > 0) {
          const hot = mixWhite(sparkle, 0.85);
          ctx.fillStyle = `rgba(${hot.r},${hot.g},${hot.b},${Math.min(1, look.hot * (0.4 + level * 0.55))})`;
          ctx.beginPath();
          ctx.arc(particle.x, y, look.radius * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      /* 手柄：白底 + azure 描边（与参考实现 drawHandle 一致）。 */
      const radius = HANDLE_RADIUS - 1;
      ctx.save();
      ctx.shadowColor = `rgba(${ink.r},${ink.g},${ink.b},0.22)`;
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1;
      ctx.beginPath();
      ctx.arc(handleX, height / 2, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(handleX, height / 2, radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${azure.r},${azure.g},${azure.b},1)`;
      ctx.lineWidth = 1;
      ctx.stroke();

      frame = window.requestAnimationFrame(draw);
    };
    frame = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frame);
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
        <canvas className="effCanvas" ref={canvasRef} aria-hidden="true" />
      </div>
    </div>
  );
});
