import { useEffect, useState, type CSSProperties, type RefObject } from 'react';
import './TranscriptTurnRail.css';

export interface TranscriptTurnRailEntry {
  id: string;
  userText: string;
  assistantText: string;
}

interface TranscriptTurnRailProps {
  entries: TranscriptTurnRailEntry[];
  transcriptRef: RefObject<HTMLElement | null>;
  onSelect: (turnId: string) => void;
}

const NEIGHBOR_WIDTHS = [17, 15, 13, 11, 10, 9];

/** 梯子最宽的一根线也不能越过消息列的左缘（gutter 只有 20px）。 */
const HOVERED_LINE_WIDTH = 18;

function displayText(text: string, fallback: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  return normalized || fallback;
}

export function TranscriptTurnRail({ entries, transcriptRef, onSelect }: TranscriptTurnRailProps) {
  const [hoveredTurnId, setHoveredTurnId] = useState<string | null>(null);
  const [trackHeight, setTrackHeight] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const hoveredIndex = entries.findIndex((entry) => entry.id === hoveredTurnId);

  /* 真正的滚动容器是 Virtuoso 插进来的 [data-virtuoso-scroller]，
     .transcript 自己从不滚动（实测 scrollHeight === clientHeight）。
     此前梯子监听 .transcript 的 scroll 事件，于是「当前轮次」指示
     永远停在第一格（用户反馈：梯子的功能像是被删了）。
     — Chinese: the scroller is Virtuoso's element, not .transcript; the rail
       was listening to a container that never scrolls. */
  const resolveScroller = (): HTMLElement | null => {
    const transcript = transcriptRef.current;
    if (!transcript) return null;
    /* 消息列表换成 assistant-ui 的 Viewport 后，真正的滚动器是它。
       旧 Virtuoso 的选择器留作回退，避免这段又变成"监听了一个不滚的容器"。 */
    return transcript.querySelector<HTMLElement>('.transcriptViewport')
      ?? transcript.querySelector<HTMLElement>('[data-virtuoso-scroller]')
      ?? transcript;
  };

  useEffect(() => {
    const scroller = resolveScroller();
    if (!scroller) return;
    const syncHeight = () => setTrackHeight(Math.max(0, scroller.clientHeight - 18));
    syncHeight();
    const observer = new ResizeObserver(syncHeight);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [transcriptRef]);

  useEffect(() => {
    const scroller = resolveScroller();
    if (!scroller) return;
    /* 快滚时一帧可能来好几个 scroll 事件，每次读 scrollHeight 都会强制
       reflow——把指示同步合批到 rAF，每帧最多读一次布局。
       — Chinese: a fast scroll batch fires several scroll events per frame;
       reading scrollHeight forces reflow each time, so the current-turn
       sync is coalesced into rAF, at most one layout read per frame. */
    let frame = 0;
    const syncCurrentTurn = () => {
      frame = 0;
      const scrollRange = scroller.scrollHeight - scroller.clientHeight;
      const progress = scrollRange > 0 ? scroller.scrollTop / scrollRange : 0;
      const nextIndex = Math.min(entries.length - 1, Math.max(0, Math.round(progress * Math.max(entries.length - 1, 0))));
      setCurrentIndex((current) => current === nextIndex ? current : nextIndex);
    };
    const onScroll = () => {
      if (frame === 0) frame = requestAnimationFrame(syncCurrentTurn);
    };
    onScroll();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [entries.length, transcriptRef]);

  if (entries.length === 0 || trackHeight === 0) return null;
  const markerStep = Math.min(18, Math.max(8, (trackHeight - 16) / Math.max(entries.length, 1)));
  const compactHeight = Math.min(trackHeight, 16 + Math.max(entries.length - 1, 0) * markerStep);

  return (
    <div className="turnRailAnchor" style={{ '--turn-rail-viewport-height': `${trackHeight}px` } as CSSProperties}>
      <nav
        className="turnRail"
        style={{ '--turn-rail-height': `${compactHeight}px` } as CSSProperties}
        aria-label="对话轮次"
        onMouseLeave={() => setHoveredTurnId(null)}
      >
        {entries.map((entry, index) => {
          const distance = hoveredIndex < 0 ? Number.POSITIVE_INFINITY : Math.abs(index - hoveredIndex);
          const lineWidth = distance === 0 ? HOVERED_LINE_WIDTH : index === currentIndex ? 16 : distance <= NEIGHBOR_WIDTHS.length ? NEIGHBOR_WIDTHS[distance - 1] : 8;
          const top = `${8 + index * markerStep}px`;
          const active = entry.id === hoveredTurnId;
          const current = index === currentIndex;
          return (
            <button
              key={entry.id}
              type="button"
              className={`${active ? 'turnRailMarker active' : 'turnRailMarker'}${current ? ' current' : ''}`}
              style={{ top, '--turn-rail-line-width': `${lineWidth}px` } as CSSProperties}
              aria-label={`定位到对话第 ${index + 1} 轮`}
              onClick={() => onSelect(entry.id)}
              onFocus={() => setHoveredTurnId(entry.id)}
              onBlur={() => setHoveredTurnId(null)}
              onMouseEnter={() => setHoveredTurnId(entry.id)}
            >
              <span className="turnRailLine" />
              <span className="turnRailTooltip" role="tooltip">
                <span className="turnRailTooltipRow">
                  <span className="turnRailTooltipLabel">你</span>
                  <span className="turnRailTooltipText">{displayText(entry.userText, '无文字消息')}</span>
                </span>
                <span className="turnRailTooltipRow">
                  <span className="turnRailTooltipLabel">回复</span>
                  <span className="turnRailTooltipText">{displayText(entry.assistantText, '正在生成回复…')}</span>
                </span>
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
