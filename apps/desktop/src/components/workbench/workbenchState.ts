import {
  isFilesUtilityWorkbenchTab,
  isNewTabWorkbenchTab,
  isTerminalUtilityWorkbenchTab,
  type UtilityWorkbenchTab,
  type WorkbenchTab,
} from './WorkbenchTabs.js';

export const WORKBENCH_STATE_STORAGE_KEY = 'suanlizi.workbench.state.v1';
export const WORKBENCH_VISIBILITY_STORAGE_KEY = 'suanlizi.workbench.visibility.v1';

function storageKey(scope: string): string {
  return `${WORKBENCH_STATE_STORAGE_KEY}:${encodeURIComponent(scope)}`;
}

function visibilityStorageKey(scope: string): string {
  return `${WORKBENCH_VISIBILITY_STORAGE_KEY}:${encodeURIComponent(scope)}`;
}

export function readStoredWorkbenchVisibility(scope?: string, fallback = true): boolean {
  const normalized = scope?.trim();
  if (!normalized) return false;
  try {
    const stored = localStorage.getItem(visibilityStorageKey(normalized));
    return stored === null ? fallback : stored === '1';
  } catch {
    return fallback;
  }
}

export function writeStoredWorkbenchVisibility(visible: boolean, scope?: string): void {
  const normalized = scope?.trim();
  if (!normalized) return;
  try {
    localStorage.setItem(visibilityStorageKey(normalized), visible ? '1' : '0');
  } catch {
    // UI state persistence is best effort.
  }
}

export interface PersistedWorkbenchState {
  activeTab: WorkbenchTab;
  openUtilityTabs: UtilityWorkbenchTab[];
}

const DEFAULT_STATE: PersistedWorkbenchState = {
  activeTab: 'activity',
  openUtilityTabs: [],
};

function normalizeUtilityTab(tab: unknown): UtilityWorkbenchTab | null {
  if (tab === 'activity' || tab === 'agents' || tab === 'files' || tab === 'browser' || tab === 'knowledge') return tab;
  /* 文件预览标签（files:<路径>）也要能落盘 —— 刷新后双击开出的文件标签
     不该丢。 — English: file preview tabs survive a reload too. */
  return typeof tab === 'string'
    && (isTerminalUtilityWorkbenchTab(tab) || isNewTabWorkbenchTab(tab) || isFilesUtilityWorkbenchTab(tab))
    ? tab
    : null;
}

/* 模块级缓存：`readStoredWorkbenchState` 会被 App 每次渲染调用（用来算右栏
   宽度），而 `localStorage.getItem` + `JSON.parse` 都是同步开销。以前拖分隔线
   时每帧都要重新解析一次同一个字符串。这里同时记住**原始字符串**与解析结果，
   只有原始字符串变了才重新解析 —— RightPane 写入新状态时字符串自然变化，
   缓存自动失效，不需要显式清理。
   — English: module-level cache keyed by scope, holding both the raw stored
   string and its parsed form. App reads this on every render to size the right
   pane, so re-parsing per frame during a drag was wasted work. Invalidation is
   implicit: a write changes the raw string, so the cache simply misses. */
const stateCache = new Map<string, { raw: string; state: PersistedWorkbenchState }>();

export function readStoredWorkbenchState(scope?: string): PersistedWorkbenchState {
  const normalized = scope?.trim();
  // Workbench state is conversation state. Do not revive a global tab while no conversation is selected.
  if (!normalized) return { ...DEFAULT_STATE, openUtilityTabs: [] };
  try {
    const raw = localStorage.getItem(storageKey(normalized));
    if (!raw) {
      stateCache.delete(normalized);
      return { ...DEFAULT_STATE, openUtilityTabs: [] };
    }
    const cached = stateCache.get(normalized);
    if (cached && cached.raw === raw) return cached.state;
    const parsed = JSON.parse(raw) as Partial<PersistedWorkbenchState>;
    const openUtilityTabs = Array.isArray(parsed.openUtilityTabs)
      ? parsed.openUtilityTabs.map(normalizeUtilityTab).filter((tab): tab is UtilityWorkbenchTab => tab !== null)
      : [];
    const utilityActiveTab = normalizeUtilityTab(parsed.activeTab);
    const activeTab: WorkbenchTab = utilityActiveTab
      ?? (parsed.activeTab === 'agents' || parsed.activeTab === 'activity' || parsed.activeTab === 'ops' || parsed.activeTab === 'knowledge' ? parsed.activeTab : 'activity');
    const normalizedTabs = [...new Set(openUtilityTabs)];
    if (utilityActiveTab && !normalizedTabs.includes(utilityActiveTab)) normalizedTabs.push(utilityActiveTab);
    const state = { activeTab, openUtilityTabs: normalizedTabs };
    stateCache.set(normalized, { raw, state });
    return state;
  } catch {
    return { ...DEFAULT_STATE, openUtilityTabs: [] };
  }
}

export function writeStoredWorkbenchState(state: PersistedWorkbenchState, scope?: string): void {
  const normalized = scope?.trim();
  if (!normalized) return;
  try {
    localStorage.setItem(storageKey(normalized), JSON.stringify({
      activeTab: state.activeTab,
      openUtilityTabs: [...new Set(state.openUtilityTabs)],
    }));
    /* 写入后立刻让缓存指向最新字符串，避免同一帧内接着读又解析一遍。 */
    stateCache.delete(normalized);
  } catch {
    // UI state persistence is best effort.
  }
}