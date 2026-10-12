import { useEffect, useRef } from 'react';
import plumPixelSwingUrl from '../assets/plum-pixel-swing.svg';

type IdleTheme = 'light' | 'dark';
type Petal = {
  x: number;
  y: number;
  sway: number;
  swaySpeed: number;
  fallSpeed: number;
  /** 朝向：初始化一次，整个生命周期固定（不累加，否则看起来在自转） */
  rotation: number;
  phase: number;
  tint: number;
  scale: number;
};

const COUNT = 11;
/** 单瓣：李子花是圆弧顶的扇形，下缘收成细爪。
 *  7 宽 × 7 高，上半弧顶、下半收窄；不是上下对称的菱形。 */
const PETAL_SPRITE = [
  '..XXX..',
  '.XXXXX.',
  'XXXXXXX',
  'XXXXXXX',
  '.XXXXX.',
  '..XXX..',
  '...X...',
] as const;

/** Falling blossom petals behind the idle brand. Drawn on the same pixel grid as
 *  plum-pixel-swing.svg so the mark and the background share one visual language. */
export function ConversationIdleAnimation({ theme, enabled = true }: { theme: IdleTheme; enabled?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);
  const dragPointRef = useRef({ x: 0, y: 0 });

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

    const spawnPetal = (seed: number): Petal => ({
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
    /* 纵向必须打散，否则开局所有花瓣堆在 y≈0 排成一行。 */
    const petals: Petal[] = Array.from({ length: COUNT }, () => spawnPetal(Math.random()));

    /* 粉白瓣落在白底上要靠色相差区分，不能是纯白。 */
    const palette = theme === 'dark'
      ? { tints: ['#f6e3ea', '#eec9d7', '#fdf3f5'], edge: '#dfaebe', alpha: 0.9 }
      : { tints: ['#fdeef2', '#f8dde6', '#fffafc'], edge: '#eec3d1', alpha: 0.95 };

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

    const drawPetal = (petal: Petal, alpha: number, flip: number) => {
      const span = unit * 6 * petal.scale;
      const cell = span / 7;
      context.save();
      /* 只有 ±0.12rad 的轻微摇摆；任何随时间累加到 rotation 的写法
         都会让花瓣看起来在自转。 */
      context.rotate(petal.rotation + Math.sin(elapsed * 0.0006 + petal.phase) * 0.12);
      context.scale(0.35 + flip * 0.65, 1);
      context.globalAlpha = alpha;
      const tint = palette.tints[petal.tint] ?? palette.tints[1];
      for (let row = 0; row < PETAL_SPRITE.length; row += 1) {
        const line = PETAL_SPRITE[row];
        for (let column = 0; column < line.length; column += 1) {
          if (line[column] !== 'X') continue;
          /* 下半部压深，做出向花心收拢的体积 */
          context.fillStyle = row > PETAL_SPRITE.length * 0.55 ? palette.edge : tint;
          context.fillRect((column - 3) * cell, (row - 3) * cell, cell + 0.5, cell + 0.5);
        }
      }
      context.restore();
    };

    const render = (now: number) => {
      const delta = Math.min(48, now - previousTime);
      previousTime = now;
      elapsed += delta;

      // Transparent clear instead of an opaque fill: an opaque tone that only
      // approximates the page surface shows up as a visible rectangle.
      context.clearRect(0, 0, width, height);

      const centerX = width / 2;
      const centerY = height / 2;

      for (let index = 0; index < COUNT; index += 1) {
        const petal = petals[index];
        petal.y += petal.fallSpeed * delta;
        if (petal.y > 1.06) {
          Object.assign(petal, spawnPetal(0), { y: -0.04 });
          continue;
        }

        const x = (petal.x + Math.sin(elapsed * petal.swaySpeed + petal.phase) * petal.sway * 0.045) * width;
        const y = petal.y * height;

        // Keep the copy area clear so the wordmark never sits on a petal.
        const distance = Math.hypot(x - centerX, y - centerY);
        if (distance < coreRadius) continue;
        const edge = Math.min(1, (distance - coreRadius) / 34);
        const fade = Math.min(1, Math.min(y, height - y) / 30);
        const alpha = edge * fade * palette.alpha;
        if (alpha < 0.02) continue;

        /* tumble 独立于朝向，只用来算侧翻（横向压缩）。
           花瓣在白底上靠描边显形，压扁幅度大一点更立体。 */
        const tumble = elapsed * 0.0009 + petal.phase;
        const flip = Math.abs(Math.cos(tumble));
        context.save();
        context.translate(x, y);
        drawPetal(petal, alpha, flip);
        context.restore();
      }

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
      /* 关闭动画：清空画布但保留品牌文案，静态展示。 */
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
      petals.forEach((petal) => { petal.x = (petal.x + deltaX * 0.0009 + 1) % 1; });
      petals.forEach((petal) => { petal.phase += deltaY * 0.0004; });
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
  }, [theme, enabled]);

  return (
    <div className="conversationIdleAnimation" aria-label={theme === 'light' ? 'Suanlizi 空闲状态' : 'Suanlizi idle state'}>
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
          花瓣还在落，消息还没来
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