import { useEffect, useRef } from 'react';
import plumPixelSwingUrl from '../assets/plum-pixel-swing.svg';

type IdleTheme = 'light' | 'dark';
/** 空闲状态的飘落动画模式：off=不绘制，leaf=落叶，petal=花瓣。 */
export type IdleAnimationMode = 'off' | 'leaf' | 'petal';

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

/* 单瓣：李子花瓣的圆弧顶 + 细爪基部。
 * 关键：爪（最下一行单个格子）必须正对花心，所以它固定在 x=3（正中列）。
 * 之前多瓣之所以对不齐，就是爪没落在中心列上。 */
const PETAL_SPRITE = [
  '..XXX..',
  '.XXXXX.',
  'XXXXXXX',
  'XXXXXXX',
  'XXXXXXX',
  '.XXXXX.',
  '...X...',
] as const;

const COUNT = 11;

/** Falling leaves / blossom petals behind the idle brand. Both modes share the
 *  pixel grid of plum-pixel-swing.svg so mark and background feel related.
 *  The petal claw sits on the sprite's centre column, which is what lets a
 *  petal be aimed at a flower centre without drifting off it. */
export function ConversationIdleAnimation({
  theme,
  mode = 'leaf',
}: {
  theme: IdleTheme;
  mode?: IdleAnimationMode;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);
  const dragPointRef = useRef({ x: 0, y: 0 });
  const enabled = mode !== 'off';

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
    const flitters: Flitter[] = Array.from({ length: COUNT }, () => spawn(Math.random()));

    const isPetal = mode === 'petal';
    const sprite = isPetal ? PETAL_SPRITE : LEAF_SPRITE;
    const spriteRows = sprite.length;
    const spriteCols = 7;
    /* 爪所在的行（花瓣模式才有）；叶片模式用底色渐深表示体积。 */
    const clawRow = isPetal ? spriteRows - 1 : spriteRows;

    /* 粉白瓣落在白底上要靠色相差区分；叶片则沿用原来的绿色阶。 */
    const palette = isPetal
      ? (theme === 'dark'
        ? { tints: ['#f6e3ea', '#eec9d7', '#fdf3f5'], deep: '#dfaebe', alpha: 0.92 }
        : { tints: ['#fdeef2', '#f8dde6', '#fffafc'], deep: '#eec3d1', alpha: 0.96 })
      : (theme === 'dark'
        ? { tints: ['#24361c', '#3c5c30', '#527a42'], deep: '#1b2a15', alpha: 0.62 }
        : { tints: ['#2f5623', '#4d8538', '#6db252'], deep: '#27481d', alpha: 0.48 });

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

    /* 花心是整朵花的锚点：每瓣的爪都精确落在它上面。 */
    /* 爪在点阵底端、中心轴上，距点阵中心 clawCells 格。 */
    const clawCells = (spriteRows - 1) / 2;

    const drawSprite = (item: Flitter, alpha: number, flip: number) => {
      const span = unit * (isPetal ? 6 : 5) * item.scale;
      const cell = span / spriteCols;
      const ox = (spriteCols - 1) / 2;
      const oy = (spriteRows - 1) / 2;
      context.save();
      /* 只有 ±0.12rad 的轻微摇摆，朝向本身固定。 */
      context.rotate(item.rotation + Math.sin(elapsed * 0.0006 + item.phase) * 0.12);
      context.scale(0.35 + flip * 0.65, 1);
      context.globalAlpha = alpha;
      for (let row = 0; row < spriteRows; row += 1) {
        const line = sprite[row];
        for (let column = 0; column < line.length; column += 1) {
          if (line[column] !== 'X') continue;
          /* 爪和下半部压深，做出向花心收拢的体积 */
          context.fillStyle = row >= clawRow || row > spriteRows * 0.55
            ? palette.deep
            : (palette.tints[item.tint] ?? palette.tints[1]);
          context.fillRect((column - ox) * cell, (row - oy) * cell, cell + 0.5, cell + 0.5);
        }
      }
      context.restore();
    };

    /* 画一朵花：所有瓣共用中心，爪逐瓣精确落在中心上。 */
    const drawBouquet = (cx: number, cy: number, sizePx: number, petalCount: number, alpha: number) => {
      const petalSpan = sizePx * 1.05;
      const petalCell = petalSpan / spriteCols;
      const ox = (spriteCols - 1) / 2;
      const oy = (spriteRows - 1) / 2;
      /* 对齐的关键：爪（点阵底端、中心轴上）必须精确落在花心。
         爪在局部坐标 (0, +clawCells)，旋转 rot=angle+π/2 后落到
         ((R-clawCells)·cos, (R-clawCells)·sin)。令其为零 ⟹ R = clawCells。
         换成像素就是 ringR = clawCells * cell —— 瓣心到花心的距离恰好等于爪长。
         旧代码用 ringR = targetR，爪停在半径外侧，整朵花因此「散」开。
         — English: the claw lands at (R-clawLen)·(cos,sin); zeroing it gives
         R = clawLen. Using a decorative target radius instead leaves every claw
         short of the centre, which is exactly the "petals not centred" look. */
      const ringR = clawCells * petalCell;
      /* 步长带抖动，避免排成正圆；瓣数也不固定 */
      const baseAngle = Math.random() * Math.PI * 2;
      let acc = 0;
      for (let i = 0; i < petalCount; i += 1) {
        acc += (Math.PI * 2 / petalCount) * (0.80 + Math.random() * 0.40);
        const angle = baseAngle + acc;
        /* 瓣心在花心之外 clawCells 格，爪正好落在花心上 */
        const px = cx + Math.cos(angle) * ringR;
        const py = cy + Math.sin(angle) * ringR;
        /* 点阵底端（爪）要指向花心，所以旋转 = angle + π/2 */
        const rot = angle + Math.PI / 2;
        const facing = 0.5 + 0.5 * Math.cos(angle);
        context.save();
        context.globalAlpha = alpha * (0.7 + 0.3 * facing);
        context.translate(px, py);
        context.rotate(rot);
        context.scale(0.9 + 0.1 * facing, 1);
        for (let row = 0; row < spriteRows; row += 1) {
          const line = sprite[row];
          for (let column = 0; column < line.length; column += 1) {
            if (line[column] !== 'X') continue;
            context.fillStyle = row > spriteRows * 0.55 ? palette.deep : (palette.tints[i % 3] ?? palette.tints[1]);
            context.fillRect((column - ox) * petalCell, (row - oy) * petalCell, petalCell + 0.5, petalCell + 0.5);
          }
        }
        context.restore();
      }
      /* 花心：绿萼 + 花蕊，让"对准中心"有可见的靶点 */
      context.save();
      context.globalAlpha = alpha * 0.9;
      context.fillStyle = isPetal ? (theme === 'dark' ? '#8fae5c' : '#7fa24e') : palette.tints[1];
      context.beginPath();
      context.arc(cx, cy, sizePx * 0.20, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = isPetal ? '#f6d76a' : '#f0c33c';
      for (let i = 0; i < 5; i += 1) {
        const a = baseAngle + i * 1.2566;
        context.beginPath();
        context.arc(cx + Math.cos(a) * sizePx * 0.10, cy + Math.sin(a) * sizePx * 0.10, sizePx * 0.05, 0, Math.PI * 2);
        context.fill();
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
        const item = flitters[index];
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
        const alpha = edge * fade * palette.alpha;
        if (alpha < 0.02) continue;

        /* 侧翻独立于朝向，只用来算横向压缩。
           花瓣在白底上靠描边显形，压扁幅度大一点更立体。 */
        const flip = Math.abs(Math.cos(elapsed * 0.0009 + item.phase));

        if (isPetal) {
          /* 花瓣模式：每个粒子是一整朵花，4~6 瓣共享一个中心，爪逐瓣精确落在中心。
             花瓣之间有抖动，所以不成正圆。 */
          drawBouquet(x, y, unit * 13 * item.scale, 4 + (index % 3), alpha);
        } else {
          context.save();
          context.translate(x, y);
          drawSprite(item, alpha, flip);
          context.restore();
        }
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
      /* off：完全不启动绘制循环，也不注册拖拽事件 */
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
      flitters.forEach((item) => { item.x = (item.x + deltaX * 0.0009 + 1) % 1; });
      flitters.forEach((item) => { item.phase += deltaY * 0.0004; });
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
  }, [theme, mode, enabled]);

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
          {mode === 'petal' ? '花瓣还在落，消息还没来' : mode === 'off' ? '消息还没来' : '叶子还在落，消息还没来'}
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