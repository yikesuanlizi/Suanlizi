import { cloneElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';

/**
 * 消息区窗口化（windowing）。
 *
 * transcript 只增不减：长会话里把全部行同时挂载，一次 SSE delta 会让整条列表重排。
 * 这里按“已测量的行高”做高度稳定的窗口 —— 视口上下各多留 OVERSCAN 行，
 * 窗口外的行用等高空��占位撑开，因此滚动条长度、scrollIntoView 锚定以及
 * handleTranscriptScroll 依赖的 scrollHeight 语义都保持不变。
 *
 * 行高不通过外层包装节点注入：包装会改变 `.messageBlock + .messageBlock`、
 * `.transcriptTurnAnchor` 这类兄弟/层级选择器的语义。改为用 cloneElement 把
 * data 属性打到每一行自己的根元素上，提交后按该属性回读窗口内已渲染行高，
 * 回读成本只与窗口大小成正比。
 *
 * — English: the transcript only ever grows, so rendering every turn makes a
 *   single delta repaint the whole list. This renders a measured window with
 *   height-preserving spacers, so scrollHeight, anchoring and the existing
 *   scroll handling keep their current semantics. Heights are read back by a
 *   data attribute stamped on each row's own root element — no wrapper node, so
 *   the transcript's sibling CSS selectors keep working.
 */

/** 视口之外额外渲染的行数，避免快速滚动露白。 */
export const OVERSCAN_ROWS = 6;
/** 尚未测量的行使用的估算高度（px）。 */
export const ESTIMATED_ROW_HEIGHT = 180;
/** 短于此高度的测量值视为异常（隐藏/未布局），保留估算值。 */
const MIN_PLAUSIBLE_ROW_HEIGHT = 24;
/** 超过此高度的单行不再计入窗口预算，避免一条巨型输出吞掉整屏。 */
const MAX_ROW_HEIGHT = 1200;
/** 低于此行数时不做窗口化，短会话保持零行为差异。 */
export const WINDOW_THRESHOLD = 40;
/** 视口高度在 scroller 尚未布局时的兜底值。 */
const FALLBACK_VIEWPORT_HEIGHT = 800;

/** 窗口内每行外层的 data 属性，回读行高时使用。 */
export const TRANSCRIPT_ROW_ATTRIBUTE = 'data-transcript-row';

export interface TranscriptWindowSlice {
  /** 是否处于窗口化模式（未达到阈值时为 false）。 */
  windowed: boolean;
  /** 渲染窗口的行下标，闭区间。 */
  start: number;
  end: number;
  /** 顶部占位高度，覆盖被裁掉的上方行。 */
  startSpacerHeight: number;
  /** 底部占位高度，覆盖被裁掉的下方行。 */
  endSpacerHeight: number;
  /** 把一行渲染进窗口；补上 data 属性供行高回读。 */
  renderRow: (index: number, element: React.ReactElement | null) => React.ReactElement | null;
  /**
   * 滚动到指定行。未测量过的行按估算高度定位，滚动事件会把它带进窗口。
   * — English: scroll to a row; unmeasured rows fall back to the estimate and the
   *   resulting scroll event brings them into the window.
   */
  scrollToRow: (index: number) => void;
}

/**
 * 计算给定滚动位置下的窗口切片。纯函数，便于测试。
 * — English: pure window-slice calculation, kept separate for testing.
 */
export function computeTranscriptWindow(params: {
  rowCount: number;
  scrollTop: number;
  viewportHeight: number;
  heights: ReadonlyMap<number, number>;
  overscan?: number;
  estimatedHeight?: number;
}): { start: number; end: number; startSpacerHeight: number; endSpacerHeight: number } {
  const {
    rowCount, scrollTop, viewportHeight, heights,
    overscan = OVERSCAN_ROWS, estimatedHeight = ESTIMATED_ROW_HEIGHT,
  } = params;
  if (rowCount <= 0) return { start: 0, end: -1, startSpacerHeight: 0, endSpacerHeight: 0 };
  const heightAt = (index: number) => heights.get(index) ?? estimatedHeight;
  const total = offsetOf(rowCount, heights, estimatedHeight);

  // 滚动到底部时直接贴住末尾：这是流式输出的默认视图，少算一行就会抖动。
  if (scrollTop + viewportHeight >= total - 1) {
    let consumed = 0;
    let rowsFromEnd = 0;
    for (let index = rowCount - 1; index >= 0 && consumed < viewportHeight; index -= 1) {
      consumed += heightAt(index);
      rowsFromEnd += 1;
    }
    const start = Math.max(0, rowCount - Math.max(1, rowsFromEnd) - overscan);
    return {
      start,
      end: rowCount - 1,
      startSpacerHeight: offsetOf(start, heights, estimatedHeight),
      endSpacerHeight: 0,
    };
  }

  let start = 0;
  let offset = 0;
  for (let index = 0; index < rowCount; index += 1) {
    const height = heightAt(index);
    if (offset + height < scrollTop) { start = index + 1; offset += height; }
    else break;
  }
  let cursor = start;
  let visibleHeight = 0;
  while (cursor < rowCount && visibleHeight < viewportHeight) {
    visibleHeight += heightAt(cursor);
    cursor += 1;
  }
  const end = Math.min(rowCount, cursor + overscan) - 1;
  const windowStart = Math.max(0, start - overscan);
  return {
    start: windowStart,
    end,
    startSpacerHeight: offsetOf(windowStart, heights, estimatedHeight),
    endSpacerHeight: Math.max(0, total - offsetOf(end + 1, heights, estimatedHeight)),
  };
}

function offsetOf(index: number, heights: ReadonlyMap<number, number>, estimatedHeight: number): number {
  let sum = 0;
  for (let position = 0; position < index; position += 1) sum += heights.get(position) ?? estimatedHeight;
  return sum;
}

/**
 * 窗口化 hook。`scrollerRef` 指向真正的滚动容器（.transcript 自身）。
 * `rowCount` 随 transcript 增长；低于阈值时 hook 完全退化为直接渲染。
 * — English: the windowing hook. `scrollerRef` is the real scroll container.
 */
export function useTranscriptWindow(
  scrollerRef: React.RefObject<HTMLElement | null>,
  rowCount: number,
): TranscriptWindowSlice {
  const heightsRef = useRef(new Map<number, number>());
  const [viewport, setViewport] = useState({ scrollTop: 0, height: FALLBACK_VIEWPORT_HEIGHT });
  const frameRef = useRef<number | null>(null);

  const measure = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const scrollTop = scroller.scrollTop;
    const height = scroller.clientHeight || FALLBACK_VIEWPORT_HEIGHT;
    setViewport((current) => (
      current.scrollTop === scrollTop && current.height === height ? current : { scrollTop, height }
    ));
  }, [scrollerRef]);

  // 提交后回读窗口内已渲染行高；只与窗口大小成正比，不扫描整条 transcript。
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const rows = scroller.querySelectorAll(`[${TRANSCRIPT_ROW_ATTRIBUTE}]`);
    const heights = heightsRef.current;
    let changed = false;
    rows.forEach((element) => {
      const raw = Number(element.getAttribute(TRANSCRIPT_ROW_ATTRIBUTE));
      if (!Number.isInteger(raw) || raw < 0) return;
      const measured = Math.round(element.getBoundingClientRect().height);
      if (!Number.isFinite(measured) || measured < MIN_PLAUSIBLE_ROW_HEIGHT || measured > MAX_ROW_HEIGHT) return;
      if (heights.get(raw) === measured) return;
      heights.set(raw, measured);
      changed = true;
    });
    if (changed) measure();
  });

  useEffect(() => {
    measure();
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const onScroll = () => {
      if (frameRef.current !== null) return;
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null;
        measure();
      });
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => measure()) : null;
    observer?.observe(scroller);
    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      scroller.removeEventListener('scroll', onScroll);
      observer?.disconnect();
    };
  }, [measure, scrollerRef]);

  const scrollToRow = useCallback((index: number) => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollTop = offsetOf(index, heightsRef.current, ESTIMATED_ROW_HEIGHT);
    measure();
  }, [measure, scrollerRef]);

  const slice = useMemo(() => {
    const renderAll = (index: number, element: React.ReactElement | null) => (
      element ? cloneElement(element, { [TRANSCRIPT_ROW_ATTRIBUTE]: String(index) } as Record<string, string>) : null
    );
    if (rowCount < WINDOW_THRESHOLD) {
      return { windowed: false, start: 0, end: rowCount - 1, startSpacerHeight: 0, endSpacerHeight: 0, renderRow: renderAll, scrollToRow };
    }
    const window = computeTranscriptWindow({
      rowCount,
      scrollTop: viewport.scrollTop,
      viewportHeight: viewport.height,
      heights: heightsRef.current,
    });
    // 空窗口只可能来自过期滚动位置；此时退回全量渲染，保证内容不会消失。
    if (window.end < window.start) {
      return { windowed: false, start: 0, end: rowCount - 1, startSpacerHeight: 0, endSpacerHeight: 0, renderRow: renderAll, scrollToRow };
    }
    return { windowed: true, ...window, renderRow: renderAll, scrollToRow };
  }, [rowCount, viewport.height, viewport.scrollTop, scrollToRow]);

  return slice;
}