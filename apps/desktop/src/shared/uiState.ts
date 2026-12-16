import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

const RIGHT_PANE_MAIN_MIN = 300;
const STANDARD_RIGHT_PANE_MIN = 220;
const SIDEBAR_WIDTH = 236;
const PANE_DIVIDER_WIDTH = 7;

export type RightPaneSizingMode = 'standard' | 'wide' | 'files' | 'browser' | 'terminal' | 'workflow';

/** 宽档倍率：宽档 = 紧凑档 × 该系数。 */
export const RIGHT_PANE_WIDE_FACTOR = 2.5;

/** 右栏统一宽度：所有面板共用同一个值 —— 用户明确选定「全部统一到宽档 602px」。
 *  历史：先前按标签给宽度（活动/智能体 300、文件 620、浏览器 640、终端 700），
 *  并且文件/终端/浏览器还被钉在 2.5 倍宽档上；于是切一次 tab，右栏在 300px
 *  与 777px 之间横跳，中间正文列从 897px 被挤到 420px，读正文的人眼前一黑。
 *  现在宽度与标签无关，切 tab 纹丝不动；用户仍可拖分隔条或用右上角宽档按钮改。
 *  — English: one width for every tab. Switching tabs must not resize the
 *    pane; dragging and the width toggle stay available. */
export const RIGHT_PANE_UNIFIED_WIDTH = 602;

/** 右栏宽度基准。参数保留是为了兼容旧调用点（App 传「已开启标签」），
 *  实际不再读取标签集合 —— 宽度只跟视口有关。
 *  视口过窄时按「工作区一半」收敛，保证正文列还读得下去。
 *  — English: the tab list is ignored; only the viewport can shrink the base. */
export function compactWidthForOpenTabs(_tabs: readonly string[], viewportWidth: number): number {
  const cap = Math.round((viewportWidth - SIDEBAR_WIDTH) * 0.5);
  return Math.max(STANDARD_RIGHT_PANE_MIN, Math.min(RIGHT_PANE_UNIFIED_WIDTH, cap));
}

export interface ToastNotice {
  id: number;
  text: string;
}

export function useToastNotice(timeoutMs = 1800) {
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [timerId, setTimerId] = useState<number | null>(null);
  const lastToastRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });

  const showToast = useCallback((text: string) => {
    const normalized = text.trim();
    if (!normalized) return;
    const now = Date.now();
    if (lastToastRef.current.text === normalized && now - lastToastRef.current.at < timeoutMs) return;
    lastToastRef.current = { text: normalized, at: now };
    if (timerId) window.clearTimeout(timerId);
    setToast({ id: now, text: normalized });
    setTimerId(window.setTimeout(() => setToast(null), timeoutMs));
  }, [timerId, timeoutMs]);

  useEffect(() => () => {
    if (timerId) window.clearTimeout(timerId);
  }, [timerId]);

  return { toast, showToast };
}

/** 侧边栏宽度模型：紧凑档（1 倍）与宽档（2.5 倍）两档。
 *  基准是「当前已开启标签里最宽的那个」——先开窄标签再开宽标签时，面板不会
 *  因为先开的窄而把后开的宽内容挤扁。用户手动拖动过的宽度按档位分别记住。
 *  — English: two tiers only. The base is the widest requirement among the
 *  tabs currently open; a manual drag is remembered per tier. */
export function useRightPaneSizing(
  visible: boolean,
  mode: RightPaneSizingMode = 'standard',
  compactWidth?: number,
  gridRef?: React.RefObject<HTMLElement | null>,
  /* overlay/sheet modes float the pane as `position: fixed`, removing it from
     grid flow. Returning the three-column template there compresses the chat
     column while the fixed pane overlaps it — so the grid collapses to a
     single column and lets the pane float free. */
  responsiveMode?: 'side' | 'overlay' | 'sheet',
) {
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const wide = mode === 'wide';
  const base = Math.max(STANDARD_RIGHT_PANE_MIN, compactWidth ?? RIGHT_PANE_UNIFIED_WIDTH);
  /* 宽档 = 基准宽 × 2.5，只由用户显式切换（右上角宽度按钮），切标签不会触发。
     用户拖过的宽度按档位单独记住（manualWidth），拖拽随时生效。
     基准宽默认就是统一档 602px —— 所有面板同一个宽度，切 tab 不跳。
     — English: the wide tier is user-initiated only; the base is the unified
       602px, so switching tabs never resizes the pane. */
  const [manualWidth, setManualWidth] = useState<{ wide: boolean; width: number } | null>(null);
  /* 拖拽中的实时宽度。拖拽期间刻意不 setState（见 startResize），但期间
     任何别的 state 更新（SSE 流式事件、模型状态、窗口 resize）仍会让 React
     重新渲染 .contentGrid，它的 inline style 会用「上一帧的宽度」覆盖掉
     直接写进 DOM 的值 —— 肉眼看到的就是竖线弹回去。这里记住拖拽中的最新
     宽度，渲染时优先取它：中途重渲染算出的 inline style 与 DOM 里已经写好
     的值一致，不会跳变；松手 setState 之后再清空。
     — English: nothing calls setState while dragging, but any other state
       update still re-renders .contentGrid and its inline style would
       overwrite the value written straight to the DOM, snapping the divider
       back. Rendering from this live width keeps inline style in sync with
       the DOM; it is cleared once the release-time setState has run. */
  const liveWidthRef = useRef<number | null>(null);
  /* 拖拽途中右栏可能被快捷键/按钮收起。这时分隔条本身已卸载，但仍要
     停掉 window 上的监听，否则会继续往一个「应为单列」的栅格写三列模板。
     — English: the pane can be hidden mid-drag (shortcut/button). The divider
       unmounts, but the window listeners must still stop — otherwise a
       three-column template keeps being written to a grid that should be a
       single column. */
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  /* 组件卸载时（例如热更新、切到别的布局）必须把 window 上的监听收干净，
     否则会留下一直往已卸载节点写样式的 handler。
     — English: unmount must remove the window listeners, or a handler keeps
       writing styles to a detached node. */
  const detachResizeRef = useRef<(() => void) | null>(null);
  useEffect(() => () => detachResizeRef.current?.(), []);

  useEffect(() => {
    const updateViewport = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  /* 恢复用户拖动过的宽度（按档位），未拖过则用基准宽度。 */
  const storedManual = manualWidth ?? (() => {
    const key = wide ? 'suanlizi.widePaneWidth' : 'suanlizi.compactPaneWidth';
    const stored = Number(localStorage.getItem(key) ?? 0);
    return stored > 0 ? { wide, width: stored } : null;
  })();
  const effectiveWidth = storedManual && storedManual.wide === wide
    ? storedManual.width
    : Math.round(base * (wide ? RIGHT_PANE_WIDE_FACTOR : 1));
  /* 拖拽中优先读 liveWidthRef：松手之前 manualWidth 还是拖拽开始时的旧值。 */
  const layout = rightPaneLayoutForViewport(liveWidthRef.current ?? effectiveWidth, viewportWidth);

  const startResize = useCallback((event: React.PointerEvent<HTMLElement>) => {
    if (!visible) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    /* 起点取「当前真正渲染出来的宽度」，而不是档位基准宽：上次拖过的宽度
       记在 localStorage 里，从基准宽起算第一次移动就会跳一下。
       — English: start from the width actually on screen, not the tier base —
         a previously persisted drag would jump on the first move otherwise. */
    const startWidth = layout.width;
    const currentLayout = rightPaneLayoutForViewport(startWidth, window.innerWidth);
    const resizeMin = currentLayout.min;
    const max = currentLayout.max;
    const storageKey = wide ? 'suanlizi.widePaneWidth' : 'suanlizi.compactPaneWidth';
    const grid = gridRef?.current ?? null;
    /* 拖动结果按档位记住，不再按标签分别存——切标签时宽度应当只由
       「最宽的已开标签 × 当前档位」决定，否则打开顺序会影响最终宽度。 */
    let frame = 0;
    /* 拖拽期间不 setState、也不写 localStorage：
       1）setState 会让 App 每帧重渲染一次，RightPane 整棵子树（Virtuoso
          列表、文件树、终端）跟着重渲染 —— 这是拖竖线卡顿的第二个来源；
       2）localStorage.setItem 是同步磁盘写，鼠标移动频率可达 1000Hz，
          等于每秒 1000 次同步写盘。
       改为：拖拽中只把新宽度直接写进 .contentGrid 的 DOM（inline style 的
       gridTemplateColumns），松手时才 setState 一次 + 落盘一次。
       — English: no setState and no localStorage writes while dragging —
         one re-render per frame would re-render the whole RightPane subtree,
         and setItem is a synchronous disk write. Write the new
         gridTemplateColumns straight to the DOM instead; hand the final
         width to React (and storage) once on release. */
    const applyWidth = (nextWidth: number): void => {
      liveWidthRef.current = nextWidth;
      /* 右栏已收起时不写三列模板：此刻栅格应当是单列，写进去会闪一下。
         — English: skip the DOM write once the pane is hidden — the grid must
           be single-column then, and writing three columns would flicker. */
      if (grid && visibleRef.current) {
        grid.style.gridTemplateColumns = rightPaneGridTemplate(rightPaneLayoutForViewport(nextWidth, window.innerWidth));
      }
    };
    let pendingWidth = startWidth;
    function move(moveEvent: PointerEvent) {
      /* 拖拽中右栏被收起：立刻收尾，不要继续写三列模板。
         — English: the pane got hidden mid-drag — settle and stop writing the
           three-column template. */
      if (!visibleRef.current) {
        finish(pendingWidth);
        return;
      }
      const next = startWidth - (moveEvent.clientX - startX);
      pendingWidth = Math.min(max, Math.max(resizeMin, next));
      if (frame !== 0) return;
      /* rAF 合并：pointermove 的频率可能高于屏幕刷新率，同一帧内只取
         最后一个位置。仓库里已有同样的惯例（session.ts 的 SSE 批量
         flush、ThinkingEffortSlider 的拖拽循环）。
         — English: merge pointermove events into one update per frame,
           always applying the latest position seen in that frame. */
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        applyWidth(pendingWidth);
      });
    }
    function finish(finalWidth: number) {
      if (frame !== 0) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
      applyWidth(finalWidth);
      /* 落盘一次最终宽度，并同步一次 React 状态供后续布局与持久化读取。
         先 setState 再清 live ref：下次渲染拿到的仍是同一个宽度，无跳变。
         — English: persist once, then sync React once; setState first and
           clear the live ref after, so the next render reads the same width. */
      localStorage.setItem(storageKey, String(Math.round(finalWidth)));
      setManualWidth({ wide, width: finalWidth });
      liveWidthRef.current = null;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      detachResizeRef.current = null;
    }
    /* 松开的位置才是最终宽度：最后一帧可能还压在 rAF 里没落地。
       — English: the pointer-up position is the final width — the last frame
         may still be queued in rAF. */
    function onUp(upEvent: PointerEvent) {
      finish(Math.min(max, Math.max(resizeMin, startWidth - (upEvent.clientX - startX))));
    }
    /* 手势被系统打断（触控取消、窗口失焦）时按最后一次移动的位置收尾，
       不能把 pointermove 监听留在 window 上。
       — English: on pointercancel settle at the last moved position instead
         of leaking the window listener. */
    function onCancel() {
      finish(pendingWidth);
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    detachResizeRef.current = () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      liveWidthRef.current = null;
    };
  }, [visible, wide, layout.width, layout.min, layout.max, gridRef]);

  return {
    rightPaneWidth: layout.width,
    /* overlay/sheet modes float the pane as position: fixed — it does not
       participate in grid flow, so collapsing to a single column avoids
       compressing the chat area only to have the fixed pane overlap it. */
    rightPaneGridTemplateColumns:
      visible && responsiveMode !== 'side'
        ? 'minmax(0, 1fr)'
        : visible
          ? rightPaneGridTemplate(layout)
          : 'minmax(0, 1fr)',
    startRightPaneResize: startResize,
  };
}

interface RightPaneLayout {
  min: number;
  max: number;
  width: number;
  mainMin: number;
}

/* 三列栅格：主区 | 7px 分隔条 | 右侧面板。拖拽期直接写 DOM、渲染期拼
   inline style 都走这里，保证两条路径的字符串完全一致，不会互相覆盖。
   — English: one place builds the three-column template so the direct DOM
     write and the rendered inline style can never disagree. */
function rightPaneGridTemplate(layout: RightPaneLayout): string {
  return `minmax(${layout.mainMin}px, 1fr) ${PANE_DIVIDER_WIDTH}px minmax(${layout.min}px, ${layout.width}px)`;
}

function rightPaneLayoutForViewport(requestedWidth: number, viewportWidth: number): RightPaneLayout {
  const workspaceWidth = Math.max(0, viewportWidth - SIDEBAR_WIDTH);
  const mainMin = Math.min(420, Math.max(RIGHT_PANE_MAIN_MIN, Math.round(workspaceWidth * 0.42)));
  const max = Math.max(180, workspaceWidth - mainMin - PANE_DIVIDER_WIDTH);
  const min = Math.min(STANDARD_RIGHT_PANE_MIN, max);
  return {
    min,
    max,
    width: Math.min(max, Math.max(min, requestedWidth)),
    mainMin,
  };
}
