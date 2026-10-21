import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

const RIGHT_PANE_MAIN_MIN = 300;
const STANDARD_RIGHT_PANE_MIN = 220;
const SIDEBAR_WIDTH = 236;
const PANE_DIVIDER_WIDTH = 7;

export type RightPaneSizingMode = 'standard' | 'wide' | 'files' | 'browser' | 'terminal' | 'workflow';

/** 宽档倍率：宽档 = 紧凑档 × 该系数。 */
export const RIGHT_PANE_WIDE_FACTOR = 2.5;

/** 永远用 2.5 倍宽的面板：浏览器、文件预览、终端。 */
const PINNED_WIDE_TABS = new Set(['browser', 'files', 'terminal']);

export function isPinnedWideWorkbenchTab(tab: string): boolean {
  if (PINNED_WIDE_TABS.has(tab)) return true;
  /* 动态实例：files:<路径> / terminal:<id>。 */
  return tab.startsWith('files:') || tab.startsWith('terminal:');
}

/** 各工具标签的「紧凑档」需求宽度。侧边栏宽度取已开启标签里最宽的一个，
 *  这样打开终端再打开文件时，面板不会因为先开的窄而把后开的宽内容挤扁。
 *  — English: each tab declares a compact width; the pane adopts the widest
 *  requirement among the tabs currently open. */
/* 原型 new-ui.html:435-441 给每个面板定了宽度档：默认 --rp:300px，宽档
   .grid.wide 为 720px，而智能体面板单独再宽一档 .grid.wideAgents 为 900px
   （new-ui.html:3074 切到 agents 时无条件加上，与用户宽档开关无关）——
   因为它是左列表 + 右聊天并排，300px 装不下。之前这里把 agents 也写成 300，
   聊天列会被压到读不了。
   — Chinese: the prototype reserves 900px for the agents pane; it is applied
     unconditionally on tab switch, independent of the user's width toggle. */
export const RIGHT_PANE_TAB_WIDTH: Record<'activity' | 'agents' | 'files' | 'browser' | 'terminal', number> = {
  activity: 300,
  agents: 900,
  files: 620,
  browser: 640,
  terminal: 700,
};

/** 宽档的固定宽度：紧凑档 300px × 2.5 = 750px。
 *  原型 new-ui.html:440 的 .grid.wide 写死 --rp:720px，也是固定值 ——
 *  宽档不是「基准宽 × 倍率」而是「一个更大的固定档」。
 *  浏览器 / 文件预览 / 终端这三个面板永远停在这一档（用户要求）。
 *  — English: the wide tier is a fixed 750px, like the prototype's 720px. */
export const RIGHT_PANE_WIDE_WIDTH = Math.round(RIGHT_PANE_TAB_WIDTH.activity * RIGHT_PANE_WIDE_FACTOR);

export function compactWidthForOpenTabs(tabs: readonly string[], viewportWidth: number): number {
  let widest = RIGHT_PANE_TAB_WIDTH.activity;
  for (const tab of tabs) {
    const key = tab.startsWith('terminal:') ? 'terminal'
      : tab.startsWith('new-tab:') || tab === 'files' ? 'files'
        : tab === 'browser' ? 'browser'
          : tab === 'agents' ? 'agents' : 'activity';
    widest = Math.max(widest, RIGHT_PANE_TAB_WIDTH[key]);
  }
  /* 超过工作区一半时收敛，避免聊天列被压到读不了；宽档再乘WIDE_FACTOR。
     智能体是例外：原型 new-ui.html:441 的 .grid.wideAgents 硬写 --rp:900px，
     且 new-ui.html:3074 切到该标签时无条件生效，不受视口宽度约束。若在这里
     按一半视口收敛（1500px 窗口只剩 632px），分栏就退回单列，与原型不符。
     — Chinese: the agents pane keeps its prototype width; the half-viewport
       clamp applies to the other tabs. */
  const cap = Math.round((viewportWidth - SIDEBAR_WIDTH) * 0.5);
  if (widest === RIGHT_PANE_TAB_WIDTH.agents) return widest;
  return Math.min(widest, Math.max(RIGHT_PANE_TAB_WIDTH.activity, cap));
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
) {
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const wide = mode === 'wide';
  const base = Math.max(STANDARD_RIGHT_PANE_MIN, compactWidth ?? RIGHT_PANE_TAB_WIDTH.activity);
  /* 宽档是固定宽度（750px），但不得窄于「已开标签里最宽的那个需求宽度」——
     智能体要 900px（原型 .grid.wideAgents），否则会被裁。
     — English: the wide tier is a fixed 750px, floored by the widest open
       tab's requirement so the 900px agents pane is never clipped. */
  const wideBase = Math.max(RIGHT_PANE_WIDE_WIDTH, base);
  const [manualWidth, setManualWidth] = useState<{ wide: boolean; width: number } | null>(null);
  const width = manualWidth && manualWidth.wide === wide ? manualWidth.width : Math.round(wideBase);

  useEffect(() => {
    const updateViewport = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  const startResize = useCallback((event: React.PointerEvent<HTMLElement>) => {
    if (!visible) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = width;
    const currentLayout = rightPaneLayoutForViewport(width, window.innerWidth);
    const resizeMin = currentLayout.min;
    const max = currentLayout.max;
    function move(moveEvent: PointerEvent) {
      const next = startWidth - (moveEvent.clientX - startX);
      const nextWidth = Math.min(max, Math.max(resizeMin, next));
      /* 拖动结果按档位记住，不再按标签分别存——切标签时宽度应当只由
         「最宽的已开标签 × 当前档位」决定，否则打开顺序会影响最终宽度。 */
      localStorage.setItem(
        wide ? 'suanlizi.widePaneWidth' : 'suanlizi.compactPaneWidth',
        String(Math.round(nextWidth)),
      );
      setManualWidth({ wide, width: nextWidth });
    }
    function up() {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }, [visible, wide, width]);

  /* 恢复用户拖动过的宽度（按档位），未拖过则用基准宽度。 */
  const storedManual = manualWidth ?? (() => {
    const key = wide ? 'suanlizi.widePaneWidth' : 'suanlizi.compactPaneWidth';
    const stored = Number(localStorage.getItem(key) ?? 0);
    return stored > 0 ? { wide, width: stored } : null;
  })();
  const effectiveWidth = storedManual && storedManual.wide === wide
    ? storedManual.width
    : Math.round(wideBase);
  const layout = rightPaneLayoutForViewport(effectiveWidth, viewportWidth);

  return {
    rightPaneWidth: layout.width,
    rightPaneGridTemplateColumns: visible
      ? `minmax(${layout.mainMin}px, 1fr) ${PANE_DIVIDER_WIDTH}px minmax(${layout.min}px, ${layout.width}px)`
      : 'minmax(0, 1fr)',
    startRightPaneResize: startResize,
  };
}

function rightPaneLayoutForViewport(requestedWidth: number, viewportWidth: number): { min: number; max: number; width: number; mainMin: number } {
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
