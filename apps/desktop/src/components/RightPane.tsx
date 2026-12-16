import { useCallback, useEffect, useRef, useState } from 'react';
import type { Locale } from '../config/config.js';
import type { ThreadChildInfo, ThreadItem, ThreadMeta } from '../shared/types.js';
import type { TaskRuntimeMonitorState } from '../features/monitor/taskRuntimeMonitor.js';
import type { RunControlCapabilities, RunTraceEnvelope, RunTraceSummary } from '@suanlizi/protocol';
import type { ExternalPreviewRequest } from './WorkspaceFilesPanel.js';
import { WorkspaceWorkbench } from './workbench/WorkspaceWorkbench.js';
import {
  createFilesUtilityWorkbenchTab,
  createNewTabWorkbenchTab,
  createTerminalUtilityWorkbenchTab,
  filesUtilityWorkbenchTabPath,
  isFilesUtilityWorkbenchTab,
  isNewTabWorkbenchTab,
  isUtilityWorkbenchTab,
  isResidentWorkbenchTab,
  type UtilityWorkbenchTab,
  type UtilityWorkbenchTabKind,
  type WorkbenchTab,
} from './workbench/WorkbenchTabs.js';
import {
  readStoredFilesPreview,
  readStoredWorkbenchState,
  writeStoredFilesPreview,
  writeStoredWorkbenchState,
} from './workbench/workbenchState.js';
import type { RunConfig } from '../config/config.js';
import { showItemInSystemFolder } from '../api/desktopBridge.js';
import type { OpsTaskSession } from '@suanlizi/protocol';
import type { OpsTaskTimelineEvent } from './workbench/OpsTaskInspector.js';
import type { KnowledgeScopeSelection } from '../api/knowledgeClient.js';

export type RightPaneTab = WorkbenchTab;

export function RightPane({
  activeTab: initialActiveTab,
  activeThreadId,
  activeThreadTitle,
  activeThread,
  busy,
  threadChildren,
  locale,
  config,
  workspaceRoot,
  terminalWorkspaceRoot,
  onTabChange,
  externalPreviewRequest,
  taskRuntimeState,
  runtimeItems = [],
  onJumpToMonitor,
  traceSummary,
  currentRunId,
  controlCapabilities,
  recentTraces,
  onInterrupt,
  onResume,
  onRollback,
  responsiveMode,
  onCloseRequest,
  agentDetailRequest,
  onOpenCommandTerminal,
  onAddFileToConversation,
  browserRequestVersion = 0,
  terminalRequestVersion = 0,
  observerRequestVersion = 0,
  suspendBrowser = false,
  showOps = false,
  opsTask = null,
  opsTaskEvents = [],
  opsTaskBusy = false,
  threads = [],
  onSaveMemorySettings,
  onToggleThreadMemoryEnabled,
  opsKnowledgeScope = null,
  onOpsKnowledgeScopeChange,
  onOpsTaskAction,
  onOpsRunTest,
  onOpsSaveIncident,
}: {
  activeTab?: RightPaneTab;
  activeThreadId: string;
  activeThreadTitle: string;
  activeThread?: ThreadMeta | null;
  busy: boolean;
  threadChildren: ThreadChildInfo[];
  locale: Locale;
  config?: RunConfig;
  workspaceRoot: string;
  terminalWorkspaceRoot?: string;
  onTabChange?(tab: RightPaneTab): void;
  onToggleMemoryExcluded?(excluded: boolean): void;
  externalPreviewRequest?: ExternalPreviewRequest | null;
  taskRuntimeState?: TaskRuntimeMonitorState;
  runtimeItems?: ThreadItem[];
  onJumpToMonitor?(opts: { runId?: string; eventId?: string; itemId?: string; threadId?: string }): void;
  traceSummary?: RunTraceSummary | null;
  currentRunId?: string;
  controlCapabilities?: RunControlCapabilities;
  recentTraces?: RunTraceEnvelope[];
  onInterrupt?(): void;
  onResume?(): void;
  onRollback?(checkpointId?: string): void;
  responsiveMode?: 'side' | 'overlay' | 'sheet';
  onCloseRequest?(): void;
  /** 气泡/卡片点击打开 agent 详情的请求；nonce 变化触发 agents tab + 选中联动 */
  // — Chinese: request to open an agent detail; a nonce change switches to the agents tab
  agentDetailRequest?: { threadId: string; nonce: number } | null;
  /** 注册"打开命令终端面板"的回调，供气泡命令块调用 */
  // — Chinese: register the open-command-terminal handler for bubble command blocks
  onOpenCommandTerminal?(handler: (itemId: string) => void): void;
  onAddFileToConversation?(path: string): void;
  browserRequestVersion?: number;
  /** 终端面板请求：version 自增即切到终端标签（agent 主动打开 / 用户点击）。 */
  terminalRequestVersion?: number;
  /** 运行观察请求：version 自增即切到活动标签（右上角菜单「运行观察」）。
      运行观察不再是独立浮层，它是活动面板末尾的一节。
      — English: bump to switch to the activity tab (the run observer now
        lives inside it). */
  observerRequestVersion?: number;
  suspendBrowser?: boolean;
  showOps?: boolean;
  opsTask?: OpsTaskSession | null;
  opsTaskEvents?: OpsTaskTimelineEvent[];
  opsTaskBusy?: boolean;
  threads?: ThreadMeta[];
  onSaveMemorySettings?(patch: Partial<RunConfig>): Promise<void>;
  onToggleThreadMemoryEnabled?(enabled: boolean): void;
  opsKnowledgeScope?: KnowledgeScopeSelection | null;
  onOpsKnowledgeScopeChange?(selection: KnowledgeScopeSelection | null): void;
  onOpsTaskAction?(action: 'pause' | 'resume' | 'cancel' | 'confirm' | 'reject_continue' | 'propose_patch' | 'approve_patch' | 'reject_patch'): void;
  onOpsRunTest?(testId: string): void;
  onOpsSaveIncident?(): void;
}) {
  void activeThreadTitle;
  void taskRuntimeState;
  const hasActiveThread = Boolean(activeThreadId && activeThread);
  const threadScope = hasActiveThread ? activeThreadId.trim() : '';
  const initialWorkbenchState = threadScope
    ? readStoredWorkbenchState(threadScope)
    : { activeTab: 'activity' as RightPaneTab, openUtilityTabs: [] as UtilityWorkbenchTab[] };
  const [activeTab, setActiveTab] = useState<RightPaneTab>(() => (
    hasActiveThread ? (initialActiveTab ?? initialWorkbenchState.activeTab) : 'activity'
  ));
  const [openUtilityTabs, setOpenUtilityTabs] = useState<UtilityWorkbenchTab[]>(() => {
    if (!hasActiveThread) return [];
    const stored = initialWorkbenchState;
    const initialUtility = initialActiveTab && isUtilityWorkbenchTab(initialActiveTab) ? [initialActiveTab] : [];
    // A resident tab in the utility list is stale state from an older build that
    // drew the five fixed tabs twice. Drop it on read so the duplicate cannot come
    // back on reload.
    // Chinese: 工具列表里的常驻标签是旧版本重复渲染留下的脏数据，读取时清掉。
    const merged = [...new Set([...stored.openUtilityTabs, ...initialUtility])]
      .filter((tab) => !isResidentWorkbenchTab(tab));
    /* 用户要求：不要默认塞一枚「新标签页」进去 —— 标签条默认只列常驻标签，
       需要新标签时点右上角 ＋。此前这里无打开项时回落成 createNewTabWorkbenchTab()，
       于是每次进对话都白挂一个空标签。 */
    return merged;
  });
  /* 常驻「文件」标签当前预览的文件。文件标签的路径存在标签 id 里
     （files:<路径>），常驻那枚没有 id 可存，单独放一份。
     初值从会话存储里取：只开一个文件时没有标签兜底，不读回来预览就是空的
     （用户原话：「打开的文件预览没有记忆啊……两个的话有记忆」）。
     — Chinese: the resident Files tab's previewed file, restored from the
       per-conversation store on mount. */
  const [filesPreviewPath, setFilesPreviewPath] = useState<string | null>(() => (
    threadScope && workspaceRoot ? readStoredFilesPreview(threadScope, workspaceRoot) : null
  ));
  const contextKey = `${activeThreadId}::${workspaceRoot}::${terminalWorkspaceRoot ?? ''}`;
  const previousContextKeyRef = useRef<string | null>(null);
  const contextChanged = previousContextKeyRef.current !== null && previousContextKeyRef.current !== contextKey;
  const handledBrowserRequestVersion = useRef(0);
  // Ops is an explicit task surface. Historical thread metadata must not
  // open the workbench when the user merely opens or switches conversations.
  const opsVisible = hasActiveThread && (showOps || Boolean(opsTask));

  useEffect(() => {
    const previous = previousContextKeyRef.current;
    previousContextKeyRef.current = contextKey;
    // `initialActiveTab` belongs to the first mounted context. Reusing it
    // after a thread/workspace switch would inject the previous thread's
    // browser/files/terminal tab into the new scope.
    if (previous === contextKey) return;
    const stored = threadScope
      ? readStoredWorkbenchState(threadScope)
      : { activeTab: 'activity' as RightPaneTab, openUtilityTabs: [] as UtilityWorkbenchTab[] };
    /* 同上：切换对话时也不补一枚空的新标签页。 */
    const storedTabs = stored.openUtilityTabs as UtilityWorkbenchTab[];
    setActiveTab(stored.activeTab);
    setOpenUtilityTabs(storedTabs);
    /* 切对话时把常驻文件预览换成这个会话自己记着的那个文件，
       而不是一律清成 null —— 否则走开再回来预览就丢了。
       — Chinese: restore each conversation's own resident preview instead of
         always clearing it. */
    setFilesPreviewPath(
      threadScope && workspaceRoot ? readStoredFilesPreview(threadScope, workspaceRoot) : null,
    );
    onTabChange?.(stored.activeTab);
  }, [contextKey, onTabChange, threadScope, workspaceRoot]);

  useEffect(() => {
    if (hasActiveThread) return;
    setActiveTab('activity');
    setOpenUtilityTabs([]);
  }, [hasActiveThread]);

  useEffect(() => {
    if (opsVisible || activeTab !== 'ops') return;
    setActiveTab('activity');
    const stored = readStoredWorkbenchState(threadScope);
    writeStoredWorkbenchState({ ...stored, activeTab: 'activity' }, threadScope);
    onTabChange?.('activity');
  }, [activeTab, onTabChange, opsVisible, threadScope]);

  const handleTabChange = useCallback((tab: RightPaneTab) => {
    if (!hasActiveThread && isUtilityWorkbenchTab(tab)) return;
    /* 常驻标签（活动/浏览器/文件/终端）只切换视图，不能进
       openUtilityTabs —— 那里是动态标签的名单，进去就会在固定标签后面
       再复制出一枚同名、带关闭按钮的标签（用户报告的图四）。
       它们的可见性由 WorkspaceWorkbench 的 shouldRender*Panel 决定，
       不依赖这里。面板显隐为 true 的常驻标签再从名单里剔除，
       兼容此前已落盘的重复条目。 */
    if (isUtilityWorkbenchTab(tab) && !isResidentWorkbenchTab(tab)) {
      setOpenUtilityTabs((tabs) => tabs.includes(tab) ? tabs : [...tabs, tab]);
    }
    setActiveTab(tab);
    const stored = readStoredWorkbenchState(threadScope);
    const storedBase = stored.openUtilityTabs.filter((item) => !isResidentWorkbenchTab(item));
    writeStoredWorkbenchState({
      activeTab: tab,
      openUtilityTabs: isUtilityWorkbenchTab(tab) && !isResidentWorkbenchTab(tab)
        ? [...new Set([...storedBase, tab])]
        : storedBase,
    }, threadScope);
    onTabChange?.(tab);
  }, [hasActiveThread, onTabChange, threadScope]);

  /* 常驻「文件」标签的预览路径：状态和会话存储一起更新。
     只写状态的话，刷新或切走再切回来就还原不出来（用户反馈的那个
     「只开一个文件没有记忆」正是这条路径没落盘）。
     — Chinese: keep component state and the per-conversation store in sync. */
  const rememberFilesPreview = useCallback((path: string | null) => {
    setFilesPreviewPath(path);
    writeStoredFilesPreview({ scope: threadScope, workspaceRoot, path });
  }, [threadScope, workspaceRoot]);

  /* 单击一个文件：把「当前标签」的预览换成这个文件。
     当前标签是文件标签（files:<路径>）→ 就地换掉它的路径（位置不变，
     文件名只由文件面板第二行的文件 tab 显示）；当前标签是常驻「文件」→
     记在 filesPreviewPath 上。
     — Chinese: a single click replaces the current tab's preview. */
  const handleSelectWorkspaceFile = useCallback((path: string | null) => {
    if (!hasActiveThread) return;
    if (isFilesUtilityWorkbenchTab(activeTab)) {
      const previousTab = activeTab;
      const nextTab = path ? createFilesUtilityWorkbenchTab(path) : null;
      /* 就地替换：标签的位置不变（用户要求「把当前 tab 预览替换」，
         标签跑到末尾去就变成另一回事了）。
         — Chinese: replace in place; the tab keeps its position. */
      setOpenUtilityTabs((tabs) => {
        const withoutPrevious = tabs.filter((item) => item !== previousTab);
        if (!nextTab) return withoutPrevious;
        if (withoutPrevious.includes(nextTab)) return withoutPrevious;
        const index = tabs.indexOf(previousTab);
        const next = [...withoutPrevious];
        next.splice(index < 0 ? next.length : index, 0, nextTab);
        return next;
      });
      const stored = readStoredWorkbenchState(threadScope);
      const storedBase = stored.openUtilityTabs.filter((item) => item !== previousTab);
      writeStoredWorkbenchState({
        activeTab: nextTab ?? 'files',
        openUtilityTabs: nextTab ? [...new Set([...storedBase, nextTab])] : storedBase,
      }, threadScope);
      if (nextTab) {
        setActiveTab(nextTab);
        onTabChange?.(nextTab);
      }
      return;
    }
    rememberFilesPreview(path);
    if (path && activeTab !== 'files') handleTabChange('files');
  }, [activeTab, handleTabChange, hasActiveThread, onTabChange, rememberFilesPreview, threadScope]);

  /* 当前标签预览哪个文件：文件标签的路径存在 id 里，常驻那枚存在状态里。 */
  const activeFilePath = isFilesUtilityWorkbenchTab(activeTab)
    ? filesUtilityWorkbenchTabPath(activeTab)
    : activeTab === 'files'
      ? filesPreviewPath ?? undefined
      : undefined;
  /* 已打开的文件标签（文件面板自己那一行里的 tab）。
     文件标签不再出现在顶部的动态导航条上，改由文件面板的第一行承载
     （用户要求）。 — Chinese: the open file tabs, rendered in the file
       panel's own first row instead of the top navigation strip. */
  const openFileTabPaths = openUtilityTabs
    .filter(isFilesUtilityWorkbenchTab)
    .map(filesUtilityWorkbenchTabPath);
  /* 重启后恢复的是「常驻文件标签的预览路径」，它可能还没进 openUtilityTabs；
     不把 activeFilePath 并进来，文件面板第一行就是空的（用户截图：有预览、无 tab）。
     — English: after a restart the restored preview path may not be in
       openUtilityTabs yet; include it so the file tab strip is never empty. */
  const fileTabPaths = activeFilePath && !openFileTabPaths.includes(activeFilePath)
    ? [activeFilePath, ...openFileTabPaths]
    : openFileTabPaths;

  /* 切到某个文件标签。 */
  const handleSelectFileTab = useCallback((path: string) => {
    const tab = createFilesUtilityWorkbenchTab(path);
    handleTabChange(tab);
  }, [handleTabChange]);


  const handledTerminalRequestVersion = useRef(0);
  useEffect(() => {
    if (terminalRequestVersion === 0 || terminalRequestVersion === handledTerminalRequestVersion.current) return;
    handledTerminalRequestVersion.current = terminalRequestVersion;
    handleTabChange('terminal');
  }, [terminalRequestVersion, handleTabChange]);

  useEffect(() => {
    if (browserRequestVersion === 0 || browserRequestVersion === handledBrowserRequestVersion.current) return;
    handledBrowserRequestVersion.current = browserRequestVersion;
    handleTabChange('browser');
  }, [browserRequestVersion, handleTabChange]);

  const handledObserverRequestVersion = useRef(0);
  useEffect(() => {
    if (observerRequestVersion === 0 || observerRequestVersion === handledObserverRequestVersion.current) return;
    handledObserverRequestVersion.current = observerRequestVersion;
    handleTabChange('activity');
  }, [observerRequestVersion, handleTabChange]);

  // agent 详情请求（气泡名字或输入框上方的子任务点击）→ 切到智能体 tab 并下传选中请求
  // — Chinese: agent detail request → switch to the agents tab and pass the selection down
  const handledAgentDetailNonceRef = useRef(0);
  useEffect(() => {
    if (!agentDetailRequest || agentDetailRequest.nonce === handledAgentDetailNonceRef.current) return;
    handledAgentDetailNonceRef.current = agentDetailRequest.nonce;
    if (hasActiveThread) handleTabChange('agents');
  }, [agentDetailRequest, handleTabChange, hasActiveThread]);

  /* kind 可以是五类入口之一，也可以直接给一枚完整的动态标签 id
     （如 files:<路径>）—— 文件面板多开文件时走的是后者。
     — Chinese: callers may pass a kind or a full dynamic tab id. */
  const handleOpenUtilityTab = useCallback((kind: UtilityWorkbenchTabKind | UtilityWorkbenchTab): UtilityWorkbenchTab => {
    const tab = kind === 'terminal'
      ? createTerminalUtilityWorkbenchTab()
      : kind === 'new-tab'
        ? createNewTabWorkbenchTab()
        : kind;
    if (!hasActiveThread) return tab;
    // A new-tab placeholder is transient: opening a real tool from it replaces it.
    const replaceNewTab = kind !== 'new-tab';
    /* 同 handleTabChange：常驻五标签不是「打开一个新标签」，
       进名单就会在固定标签后面多出一枚可关闭的副本。 */
    const resident = isResidentWorkbenchTab(tab);
    setOpenUtilityTabs((tabs) => {
      const base = replaceNewTab ? tabs.filter((t) => !isNewTabWorkbenchTab(t)) : tabs;
      if (resident) return base;
      return base.includes(tab) ? base : [...base, tab];
    });
    setActiveTab(tab);
    const stored = readStoredWorkbenchState(threadScope);
    const storedBase = replaceNewTab
      ? stored.openUtilityTabs.filter((t) => !isNewTabWorkbenchTab(t))
      : stored.openUtilityTabs;
    writeStoredWorkbenchState({
      activeTab: tab,
      openUtilityTabs: resident
        ? storedBase.filter((item) => !isResidentWorkbenchTab(item))
        : [...new Set([...storedBase, tab])],
    }, threadScope);
    onTabChange?.(tab);
    return tab;
  }, [hasActiveThread, onTabChange, threadScope]);

  /* 双击一个文件：在顶部标签条上新开一枚文件标签。 */
  const handleOpenWorkspaceFileTab = useCallback((path: string) => {
    if (!hasActiveThread) return;
    handleOpenUtilityTab(createFilesUtilityWorkbenchTab(path));
  }, [handleOpenUtilityTab, hasActiveThread]);

  const handleCloseUtilityTab = useCallback((tab: UtilityWorkbenchTab) => {
    if (!hasActiveThread || !threadScope) return;
    const tabIndex = openUtilityTabs.indexOf(tab);
    const remainingUtilityTabs = openUtilityTabs.filter((item) => item !== tab);
    /* 允许关到零个标签。之前这里在关空时立刻补一个 createNewTabWorkbenchTab()，
       于是「关掉最后一个标签」总是紧跟着冒出一个新的「新标签页」，
       表现为该标签怎么点 × 都关不掉。右侧栏本来就带活动/文件等入口，
       关空是合法状态，不需要占位。工具栏的 + 按钮随时可以再开新标签。
       — English: allow closing down to zero. Auto-creating a new-tab here made
       the last tab impossible to close; an empty strip is a valid state. */
    const nextActiveTab: RightPaneTab = activeTab === tab
      ? remainingUtilityTabs[tabIndex] ?? remainingUtilityTabs[tabIndex - 1] ?? 'activity'
      : activeTab;

    setOpenUtilityTabs(remainingUtilityTabs);
    writeStoredWorkbenchState({
      activeTab: nextActiveTab,
      openUtilityTabs: remainingUtilityTabs
    }, threadScope);
    if (activeTab !== tab) return;
    setActiveTab(nextActiveTab);
    onTabChange?.(nextActiveTab);
  }, [activeTab, hasActiveThread, onTabChange, openUtilityTabs, threadScope]);

  /* 关掉某个文件标签（文件面板自己那一行里的 tab）。 */
  const handleCloseFileTab = useCallback((path: string) => {
    /* 关掉的正好是常驻「文件」标签正在预览的那个文件时，只把它从标签
       名单里删掉不够 —— 预览路径还在，`fileTabPaths` 下一帧又把它补回来，
       表现为「这个标签怎么点 × 都关不掉」（用户截图：两个标签永远在）。
       必须连预览一起清掉，关闭才是真的关闭。
       — English: closing the tab of the file the resident Files tab is
         previewing must also clear that preview, otherwise the tab is
         re-added from `activeFilePath` and never actually closes. */
    if (filesPreviewPath === path) rememberFilesPreview(null);
    handleCloseUtilityTab(createFilesUtilityWorkbenchTab(path));
  }, [filesPreviewPath, handleCloseUtilityTab, rememberFilesPreview]);

  return (
    <WorkspaceWorkbench
      activeThread={activeThread}
      activeThreadId={activeThreadId}
      busy={busy}
      threadChildren={threadChildren}
      runtimeItems={runtimeItems}
      recentTraces={recentTraces}
      traceSummary={traceSummary}
      currentRunId={currentRunId}
      runConfig={config ?? undefined}
      controlCapabilities={controlCapabilities}
      locale={locale}
      workspaceRoot={hasActiveThread ? workspaceRoot : ''}
      terminalWorkspaceRoot={hasActiveThread ? terminalWorkspaceRoot : undefined}
      externalPreviewRequest={externalPreviewRequest}
      activeTab={contextChanged ? 'activity' : activeTab}
      onTabChange={handleTabChange}
      openUtilityTabs={hasActiveThread && !contextChanged ? openUtilityTabs : []}
      onOpenUtilityTab={handleOpenUtilityTab}
      onCloseUtilityTab={handleCloseUtilityTab}
      onOpenSystemLocation={(path) => { void showItemInSystemFolder(path); }}
      onAddFileToConversation={onAddFileToConversation}
      onJumpToMonitor={onJumpToMonitor}
      onInterrupt={onInterrupt}
      onResume={onResume}
      onRollback={onRollback}
      responsiveMode={responsiveMode}
      onCloseRequest={onCloseRequest}
      agentDetailRequest={agentDetailRequest}
      onOpenCommandTerminal={onOpenCommandTerminal}
      suspendBrowser={suspendBrowser}
      showOps={opsVisible}
      activeFilePath={activeFilePath}
      fileTabPaths={fileTabPaths}
      onSelectFileTab={handleSelectFileTab}
      onCloseFileTab={handleCloseFileTab}
      onSelectFile={handleSelectWorkspaceFile}
      onOpenFileTab={handleOpenWorkspaceFileTab}
      opsTask={opsTask}
      opsTaskEvents={opsTaskEvents}
      opsTaskBusy={opsTaskBusy}
      threads={threads}
      onSaveMemorySettings={onSaveMemorySettings}
      onToggleThreadMemoryEnabled={onToggleThreadMemoryEnabled}
      opsKnowledgeScope={opsKnowledgeScope}
      onOpsKnowledgeScopeChange={onOpsKnowledgeScopeChange}
      onOpsTaskAction={onOpsTaskAction}
      onOpsRunTest={onOpsRunTest}
      onOpsSaveIncident={onOpsSaveIncident}
    />
  );
}
