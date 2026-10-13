import { useEffect, useRef } from 'react';
import plumPixelSwingUrl from '../assets/plum-pixel-swing.svg';

type IdleTheme = 'light' | 'dark';

type Flitter = {
  x: number;
  y: number;
  sway: number;
  swaySpeed: number;
  fallSpeed: number;
  /** 朝向：初始化一次后固定。绝不能每帧累加，否则看起来在自转。 */
  rotation: number;
  phase: number;
  tint: number;
  scale: number;
};

/* 叶片：细长菱形，中间最宽，两端收尖。 */
const LEAF_SPRITE = [
  '..XXX..',
  '.XXXXX.',
  'XXXXXXX',
  '.XXXXX.',
  '..XXX..',
] as const;

/* 单瓣水滴：横宽、底端收尖。行数保持 7（与叶片一致），
   否则 9 行的瓣在等宽下高度是叶片的两倍，怎么缩都显大。
   形状靠「上半宽、下半收窄」来读，而不是靠拉长。
   — English: keeping the sprite 7 rows tall (like the leaf) stops a
   9-row petal from being ~1.8x taller at equal width. */
const PETAL_SPRITE = [
  '..XXX..',
  '.XXXXX.',
  'XXXXXXX',
  'XXXXXXX',
  '.XXXXX.',
  '..XXX..',
  '...X...',
] as const;

const LEAF_COUNT = 9;
const PETAL_COUNT = 8;

/** 落叶与花瓣可在设置里各自独立开关，两者可同时开启；这里各管一批粒子。
 *  两种飘落物共用 plum-pixel-swing.svg 的像素网格，视觉语言一致。
 *  — English: leaves and petals toggle independently and may run together;
 *  each owns its own particle batch. */
export function ConversationIdleAnimation({
  theme,
  showLeaf = true,
  showPetal = false,
}: {
  theme: IdleTheme;
  showLeaf?: boolean;
  showPetal?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);
  const dragPointRef = useRef({ x: 0, y: 0 });
  const enabled = showLeaf || showPetal;

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return undefined;
    const context = canvas.getContext('2d');
    if (!context) return undefined;

    let width = 1;
    let height = 1;
    let pixelRatio = 1;
    let frame = 0;
    let elapsed = 0;
    let previousTime = performance.now();
    let coreRadius = 120;
    let unit = 3;
    /* renderBatch 闭包读取这三个值，集中声明在绘制函数之前。 */
    let delta = 0;
    let centerX = 0;
    let centerY = 0;

    const spawn = (seed: number): Flitter => ({
      x: Math.random(),
      y: seed * 0.9 - 0.1,
      sway: 0.6 + Math.random() * 1.3,
      swaySpeed: 0.00035 + Math.random() * 0.0005,
      fallSpeed: 0.00005 + Math.random() * 0.00008,
      rotation: Math.random() * Math.PI * 2,
      phase: Math.random() * Math.PI * 2,
      tint: Math.floor(Math.random() * 3),
      scale: 0.7 + Math.random() * 0.6,
    });
    /* 纵向必须打散，否则开局所有粒子堆在 y≈0 排成一行。 */
    const leaves: Flitter[] = Array.from({ length: LEAF_COUNT }, () => spawn(Math.random()));
    const petals: Flitter[] = Array.from({ length: PETAL_COUNT }, () => spawn(Math.random()));

    const palette = {
      leaf: theme === 'dark'
        ? { tints: ['#24361c', '#3c5c30', '#527a42'], deep: '#1b2a15', alpha: 0.62 }
        : { tints: ['#2f5623', '#4d8538', '#6db252'], deep: '#27481d', alpha: 0.48 },
      /* 粉白瓣落在白底上要靠色相差区分，不能是纯白。 */
      petal: theme === 'dark'
        ? { tints: ['#f6e3ea', '#eec9d7', '#fdf3f5'], deep: '#dfaebe', alpha: 0.92 }
        : { tints: ['#fdeef2', '#f8dde6', '#fffafc'], deep: '#eec3d1', alpha: 0.96 },
    };

    const resize = () => {
      const bounds = host.getBoundingClientRect();
      width = Math.max(1, bounds.width);
      height = Math.max(1, bounds.height);
      pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      coreRadius = Math.min(width, height) * 0.34;
      unit = Math.max(2, Math.min(width, height) / 110);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    /* 单瓣 / 单叶的通用绘制。点阵行数相同，故两者的 span 系数一致，
       形状差异全部来自点阵本身。 */
    const drawSprite = (
      item: Flitter,
      sprite: readonly string[],
      colors: { tints: string[]; deep: string; alpha: number },
      alpha: number,
      flip: number,
    ) => {
      const span = unit * 5 * item.scale;
      const cell = span / 7;
      const rows = sprite.length;
      const ox = 3;
      const oy = (rows - 1) / 2;
      const tipRow = rows - 1;
      context.save();
      /* 只有 ±0.12rad 的轻微摇摆，朝向本身固定。 */
      context.rotate(item.rotation + Math.sin(elapsed * 0.0006 + item.phase) * 0.12);
      context.scale(0.35 + flip * 0.65, 1);
      context.globalAlpha = alpha;
      for (let row = 0; row < rows; row += 1) {
        const line = sprite[row];
        for (let column = 0; column < line.length; column += 1) {
          if (line[column] !== 'X') continue;
          /* 尖端和下半部压深，做出厚度 */
          context.fillStyle = row >= tipRow || row > rows * 0.62
            ? colors.deep
            : (colors.tints[item.tint] ?? colors.tints[1]);
          context.fillRect((column - ox) * cell, (row - oy) * cell, cell + 0.5, cell + 0.5);
        }
      }
      context.restore();
    };

    const renderBatch = (
      batch: Flitter[],
      sprite: readonly string[],
      colors: { tints: string[]; deep: string; alpha: number },
    ) => {
      for (let index = 0; index < batch.length; index += 1) {
        const item = batch[index];
        item.y += item.fallSpeed * delta;
        if (item.y > 1.06) {
          Object.assign(item, spawn(0), { y: -0.04 });
          continue;
        }

        const x = (item.x + Math.sin(elapsed * item.swaySpeed + item.phase) * item.sway * 0.045) * width;
        const y = item.y * height;

        // Keep the copy area clear so the wordmark never sits on a particle.
        const distance = Math.hypot(x - centerX, y - centerY);
        if (distance < coreRadius) continue;
        const edge = Math.min(1, (distance - coreRadius) / 34);
        const fade = Math.min(1, Math.min(y, height - y) / 30);
        const alpha = edge * fade * colors.alpha;
        if (alpha < 0.02) continue;

        /* 侧翻独立于朝向，只用来算横向压缩。
           粉瓣在白底上靠色相差显形，压扁幅度大一点更立体。 */
        const flip = Math.abs(Math.cos(elapsed * 0.0009 + item.phase));
        context.save();
        context.translate(x, y);
        drawSprite(item, sprite, colors, alpha, flip);
        context.restore();
      }
    };

    const render = (now: number) => {
      delta = Math.min(48, now - previousTime);
      previousTime = now;
      elapsed += delta;

      // Transparent clear instead of an opaque fill: an opaque tone that only
      // approximates the page surface shows up as a visible rectangle.
      context.clearRect(0, 0, width, height);

      centerX = width / 2;
      centerY = height / 2;

      if (showLeaf) renderBatch(leaves, LEAF_SPRITE, palette.leaf);
      if (showPetal) renderBatch(petals, PETAL_SPRITE, palette.petal);

      context.globalAlpha = 1;
      frame = requestAnimationFrame(render);
    };

    let running = false;
    const startLoop = () => {
      if (running || reducedMotion) return;
      running = true;
      previousTime = performance.now();
      frame = requestAnimationFrame(render);
    };
    const stopLoop = () => {
      running = false;
      cancelAnimationFrame(frame);
    };
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const visibilityObserver = new IntersectionObserver((entries) => {
      const entry = entries[0];
      if (entry && entry.isIntersecting) startLoop();
      else stopLoop();
    }, { threshold: 0.05 });
    visibilityObserver.observe(host);
    if (!enabled) {
      /* 两个开关都关：完全不启动绘制循环 */
      context.clearRect(0, 0, width, height);
    } else if (reducedMotion) {
      // Static frame: render once so the idle state is not blank.
      render(performance.now());
      stopLoop();
    } else {
      startLoop();
    }
    const onPointerDown = (event: PointerEvent) => {
      draggingRef.current = true;
      dragPointRef.current = { x: event.clientX, y: event.clientY };
      canvas.setPointerCapture?.(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!draggingRef.current) return;
      const deltaX = event.clientX - dragPointRef.current.x;
      const deltaY = event.clientY - dragPointRef.current.y;
      const shift = deltaX * 0.0009;
      for (const item of [...leaves, ...petals]) {
        item.x = (item.x + shift + 1) % 1;
        item.phase += deltaY * 0.0004;
      }
      dragPointRef.current = { x: event.clientX, y: event.clientY };
    };
    const onPointerUp = () => {
      draggingRef.current = false;
    };
    if (enabled) {
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointercancel', onPointerUp);
    }

    return () => {
      visibilityObserver.disconnect();
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
    };
  }, [theme, showLeaf, showPetal, enabled]);

  const zh = theme === 'light';
  return (
    <div className="conversationIdleAnimation" aria-label={zh ? 'Suanlizi 空闲状态' : 'Suanlizi idle state'}>
      <canvas
        ref={canvasRef}
        className="conversationIdleAnimationCanvas"
        style={enabled ? undefined : { display: 'none' }}
        aria-hidden="true"
      />
      <div className="conversationIdleCopy" aria-hidden="true">
        <div className="conversationIdleBrand">
          <img className="conversationIdlePlum" src={plumPixelSwingUrl} alt="" />
          <strong>Suanlizi</strong>
        </div>
        <p className="conversationIdleTagline">
          一棵李子树，一池酸粒子
        </p>
        <p className="conversationIdleHint">
          {showLeaf && showPetal
            ? '叶子和花瓣还在落，消息还没来'
            : showPetal
              ? '花瓣还在落，消息还没来'
              : showLeaf
                ? '叶子还在落，消息还没来'
                : '消息还没来'}
        </p>
        <div className="conversationIdleActions">
          <span className="conversationIdleAction">选中项目开始</span>
          <span className="conversationIdleDivider" />
          <span className="conversationIdleAction">或直接说话</span>
        </div>
      </div>
    </div>
  );
}