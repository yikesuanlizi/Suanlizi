import {
  isFilesUtilityWorkbenchTab,
  isNewTabWorkbenchTab,
  isTerminalUtilityWorkbenchTab,
  type UtilityWorkbenchTab,
  type WorkbenchTab,
} from './WorkbenchTabs.js';

export const WORKBENCH_STATE_STORAGE_KEY = 'suanlizi.workbench.state.v1';
export const WORKBENCH_VISIBILITY_STORAGE_KEY = 'suanlizi.workbench.visibility.v1';
export const WORKBENCH_FILES_PREVIEW_STORAGE_KEY = 'suanlizi.workbench.filesPreview.v1';

function storageKey(scope: string): string {
  return `${WORKBENCH_STATE_STORAGE_KEY}:${encodeURIComponent(scope)}`;
}

function visibilityStorageKey(scope: string): string {
  return `${WORKBENCH_VISIBILITY_STORAGE_KEY}:${encodeURIComponent(scope)}`;
}

function filesPreviewStorageKey(scope: string): string {
  return `${WORKBENCH_FILES_PREVIEW_STORAGE_KEY}:${encodeURIComponent(scope)}`;
}

/* 常驻「文件」标签上次预览的是哪个文件，按会话单独存。
   ── 为什么不能塞进 openUtilityTabs：那儿只记标签 id。
   双击开出来的文件标签自带路径（`files:<路径>`），刷新后天然能还原；
   而单击文件是「就地替换常驻标签的预览」，路径只活在 RightPane 的
   useState 里，刷新或切走再切回来就没了。用户原话：
   「打开的文件预览没有记忆啊，是我只打开了一个的问题吗，两个的话有记忆」
   —— 少的那份记忆就是这条常驻预览路径。
   — English: the resident Files tab's previewed path lives only in component
     state, so a single opened file is forgotten while a second file opened as
     its own tab survives. Persist it per conversation. */
export function readStoredFilesPreview(scope?: string, workspaceRoot?: string): string | null {
  const normalized = scope?.trim();
  if (!normalized || !workspaceRoot) return null;
  try {
    const raw = localStorage.getItem(filesPreviewStorageKey(normalized));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { workspaceRoot?: unknown; path?: unknown };
    /* 工作区换了就不认旧路径：同一个会话可以切工作区，
       旧工作区的相对/绝对路径在新根下没有意义。 */
    if (parsed.workspaceRoot !== workspaceRoot) return null;
    return typeof parsed.path === 'string' && parsed.path.trim() ? parsed.path : null;
  } catch {
    return null;
  }
}

export function writeStoredFilesPreview(input: {
  scope?: string;
  workspaceRoot?: string;
  path: string | null;
}): void {
  const normalized = input.scope?.trim();
  if (!normalized || !input.workspaceRoot) return;
  try {
    const key = filesPreviewStorageKey(normalized);
    if (!input.path) {
      localStorage.removeItem(key);
      return;
    }
    localStorage.setItem(key, JSON.stringify({ workspaceRoot: input.workspaceRoot, path: input.path }));
  } catch {
    // UI state persistence is best effort.
  }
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
  if (tab === 'activity' || tab === 'files' || tab === 'browser' || tab === 'knowledge') return tab;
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
      ?? (parsed.activeTab === 'activity' || parsed.activeTab === 'ops' || parsed.activeTab === 'knowledge' ? parsed.activeTab : 'activity');
    const normalizedTabs = [...new Set(openUtilityTabs)];
    if (utilityActiveTab && utilityActiveTab !== 'activity' && !normalizedTabs.includes(utilityActiveTab)) normalizedTabs.push(utilityActiveTab);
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
      // 子智能体详情依赖当次点击的子线程，不能恢复成空的固定页面。
      activeTab: state.activeTab === 'agents' ? 'activity' : state.activeTab,
      openUtilityTabs: [...new Set(state.openUtilityTabs)].filter((tab) => tab !== 'agents'),
    }));
    /* 写入后立刻让缓存指向最新字符串，避免同一帧内接着读又解析一遍。 */
    stateCache.delete(normalized);
  } catch {
    // UI state persistence is best effort.
  }
}