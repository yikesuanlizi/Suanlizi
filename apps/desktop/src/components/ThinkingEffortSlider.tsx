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

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function indexOfMode(value: ComposerThinkingMode): number {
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

/** 粒子数量与速度随档位增长：最高档跑得最快、跑得最多。 */
export function effortParticles(index: number): Array<{ delay: number; duration: number; lane: number }> {
  const count = 2 + Math.round((index / (LEVELS.length - 1)) * 4);
  const duration = 1.9 - (index / (LEVELS.length - 1)) * 0.9;
  return Array.from({ length: count }, (_, i) => ({
    delay: -((i + 1) * (duration / (count + 1))),
    duration,
    /* 纵向分层：原型把所有粒子钉在 top:50%，于是它们排成一条直线
       （用户反馈「粒子依旧是排队这么一行」）。这里让每颗落在不同的
       高度上，轨道内散开成星尘。轨道只有 8px，分层幅度不能大，
       否则粒子被 overflow:hidden 裁掉。 */
    lane: (i % 3) - 1,
  }));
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
  const draggingRef = React.useRef(false);
  const [dragging, setDragging] = React.useState(false);
  const shownIndex = indexOfMode(value);
  const [pending, setPending] = React.useState<ComposerThinkingMode | null>(null);
  const index = pending === null ? shownIndex : indexOfMode(pending);
  const ratio = thinkingRatio(index);

  React.useEffect(() => {
    if (pending !== null && pending === value) setPending(null);
  }, [pending, value]);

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
        <span className="effFill" style={{ width: `${ratio * 100}%` }} />
        <span className="effParticles" aria-hidden="true">
          {effortParticles(index).map((particle, i, all) => (
            <i
              key={i}
              style={{
                left: `${(i * 100) / all.length}%`,
                /* 纵向分层：每颗粒子落在不同的水平线上，不再排成一条直线。 */
                top: `calc(50% + ${particle.lane}px)`,
                ['--eff-delay' as string]: `${particle.delay}s`,
                ['--eff-dur' as string]: `${particle.duration}s`,
              }}
            />
          ))}
        </span>
        <span className="effHandle" aria-hidden="true" style={{ left: `${ratio * 100}%` }} />
      </div>
    </div>
  );
});