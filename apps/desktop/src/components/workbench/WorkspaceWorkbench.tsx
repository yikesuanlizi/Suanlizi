import { useEffect, useMemo, useRef, useState } from 'react';
import type { Locale, RunConfig } from '../../config/config.js';
import type { ThreadChildInfo, ThreadItem, ThreadMeta } from '../../shared/types.js';
import type { RunControlCapabilities, RunTraceEnvelope, RunTraceSummary } from '@suanlizi/protocol';
import type { ExternalPreviewRequest } from '../WorkspaceFilesPanel.js';
import { WorkspaceFilesPanel } from '../WorkspaceFilesPanel.js';
import { Icon } from '../Icon.js';
import { buildAgentWorkbench } from '../../features/agents/agentWorkbenchModel.js';
import { buildSubagentStatusRows } from '../../features/agents/subagents.js';
import {
  createFilesUtilityWorkbenchTab,
  isFilesUtilityWorkbenchTab,
  isNewTabWorkbenchTab,
  isTerminalUtilityWorkbenchTab,
  WorkbenchTabs,
  type UtilityWorkbenchTab,
  type UtilityWorkbenchTabKind,
  type WorkbenchTab,
} from './WorkbenchTabs.js';
import { LiveActivityHud } from './LiveActivityHud.js';
import { TaskObserverSection } from '../tasks/TaskObserverSection.js';
import { CommandTerminalPane } from './CommandTerminalPane.js';
import { AgentDetailPanel } from '../AgentDetailPanel.js';
import { BrowserWorkbench } from '../BrowserWorkbench.js';
import { TerminalPanel } from './TerminalPanel.js';
import { OpsTaskInspector, type OpsTaskTimelineEvent } from './OpsTaskInspector.js';
import { OpsKnowledgeStatus } from './OpsKnowledgeStatus.js';
import { KnowledgeWorkbench } from './KnowledgeWorkbench.js';
import type { KnowledgeScopeSelection } from '../../api/knowledgeClient.js';
import type { OpsTaskSession } from '@suanlizi/protocol';

export function WorkspaceWorkbench({
  activeThread,
  activeThreadId,
  busy,
  threadChildren,
  runtimeItems = [],
  recentTraces = [],
  traceSummary,
  currentRunId,
  controlCapabilities,
  runConfig,
  locale,
  workspaceRoot,
  terminalWorkspaceRoot,
  externalPreviewRequest,
  activeTab,
  onTabChange,
  openUtilityTabs,
  onOpenUtilityTab,
  onCloseUtilityTab,
  onJumpToMonitor,
  onInterrupt,
  onResume,
  onRollback,
  onOpenSystemLocation,
  onAddFileToConversation,
  responsiveMode,
  onCloseRequest,
  agentDetailRequest,
  onOpenCommandTerminal,
  suspendBrowser = false,
  showOps = false,
  wide = false,
  activeFilePath,
  fileTabPaths,
  onSelectFileTab,
  onCloseFileTab,
  onSelectFile,
  onOpenFileTab,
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
  activeThread?: ThreadMeta | null;
  activeThreadId: string;
  busy: boolean;
  threadChildren: ThreadChildInfo[];
  runtimeItems?: ThreadItem[];
  recentTraces?: RunTraceEnvelope[];
  traceSummary?: RunTraceSummary | null;
  currentRunId?: string;
  controlCapabilities?: RunControlCapabilities;
  runConfig?: RunConfig;
  locale: Locale;
  workspaceRoot: string;
  terminalWorkspaceRoot?: string;
  externalPreviewRequest?: ExternalPreviewRequest | null;
  activeTab: WorkbenchTab;
  onTabChange(tab: WorkbenchTab): void;
  openUtilityTabs: UtilityWorkbenchTab[];
  onOpenUtilityTab(tab: UtilityWorkbenchTabKind | UtilityWorkbenchTab): UtilityWorkbenchTab;
  onCloseUtilityTab(tab: UtilityWorkbenchTab): void;
  onJumpToMonitor?(opts: { runId?: string; eventId?: string; itemId?: string; threadId?: string }): void;
  onInterrupt?(): void;
  onResume?(): void;
  onRollback?(checkpointId?: string): void;
  onOpenSystemLocation?(path: string): void;
  onAddFileToConversation?(path: string): void;
  responsiveMode?: 'side' | 'overlay' | 'sheet';
  onCloseRequest?(): void;
  /** 气泡/卡片点击打开 agent 详情的请求；nonce 变化时选中对应 agent 进入详情视图 */
  // — Chinese: agent detail request; a nonce change selects the agent and opens the detail view
  agentDetailRequest?: { threadId: string; nonce: number } | null;
  /** 注册"打开命令终端面板"的回调，供气泡命令块调用 */
  // — Chinese: register the open-command-terminal handler for bubble command blocks
  onOpenCommandTerminal?(handler: (itemId: string) => void): void;
  suspendBrowser?: boolean;
  showOps?: boolean;
  /** 侧边栏档位：紧凑（1 倍）/ 宽（2.5 倍）。 */
  wide?: boolean;
  /** 当前标签预览的文件路径（文件标签的路径存在 id 里，常驻那枚由上层给）。 */
  activeFilePath?: string;
  /** 已打开的文件标签（文件面板自己那一行里的 tab）。 */
  fileTabPaths?: readonly string[];
  /** 切到某个文件标签。 */
  onSelectFileTab?(path: string): void;
  /** 关掉某个文件标签。 */
  onCloseFileTab?(path: string): void;
  /** 单击一个文件：替换当前标签的预览。 */
  onSelectFile?(path: string | null): void;
  /** 双击一个文件：新开一枚文件标签。 */
  onOpenFileTab?(path: string): void;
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
  const zh = locale === 'zh';
  const [terminalRoots, setTerminalRoots] = useState<Record<string, string>>({});
  // 命令终端预览：气泡命令块"终端"按钮选中的命令条目 id（null = 面板关闭）
  // — Chinese: command-terminal preview state — the selected command item id (null = closed)
  const [commandTerminalItemId, setCommandTerminalItemId] = useState<string | null>(null);
  const [browserNavigationRequest, setBrowserNavigationRequest] = useState<{ url: string; nonce: number; threadId: string } | null>(null);
  const browserNavigationNonceRef = useRef(0);
  const handledPreviewRequestKeyRef = useRef('');
  const hasActiveThread = Boolean(activeThreadId && activeThread);
  // A persisted thread mode is only historical metadata. Render Ops only
  // when the caller has an explicit active session or task detail.
  const opsVisible = hasActiveThread && (showOps || Boolean(opsTask));
  const mainAgentThreadId = activeThreadId || 'main';

  const selectedAgentId = agentDetailRequest?.threadId;
  const selectedChild = threadChildren.find(child => child.thread.threadId === selectedAgentId);
  const selectedRow = useMemo(() => selectedChild ? buildSubagentStatusRows([selectedChild], locale)[0] : null, [selectedChild, locale]);

  useEffect(() => {
    setTerminalRoots({});
    // Navigation and preview requests belong to one thread/workspace. Clear
    // both on every scope change so a new thread cannot consume stale work.
    setBrowserNavigationRequest(null);
    setCommandTerminalItemId(null);
    handledPreviewRequestKeyRef.current = '';
  }, [activeThreadId, hasActiveThread, terminalWorkspaceRoot, workspaceRoot]);

  // 气泡命令块"终端"按钮 → 打开右侧命令终端面板并选中该命令
  // — Chinese: bubble "Terminal" button → open the right command-terminal pane
  const handlePreviewCommand = (itemId: string): void => {
    if (!hasActiveThread) return;
    setCommandTerminalItemId(itemId);
  };

  // 把打开回调注册给上层（气泡里的命令块经此触发）
  // — Chinese: register the open handler upward so bubble command blocks can trigger it
  useEffect(() => {
    onOpenCommandTerminal?.(handlePreviewCommand);
  }, [onOpenCommandTerminal]);

  const handleOpenTerminalAt = (directory: string): void => {
    if (!hasActiveThread) return;
    const tabId = onOpenUtilityTab('terminal');
    setTerminalRoots((current) => ({
      ...current,
      [tabId]: directory || terminalWorkspaceRoot || workspaceRoot,
    }));
  };

  const handleOpenHtmlInBrowser = (path: string): void => {
    if (!hasActiveThread || !workspaceRoot || !path) return;
    const url = workspaceFileToUrl(workspaceRoot, path);
    browserNavigationNonceRef.current += 1;
    setBrowserNavigationRequest({ url, nonce: browserNavigationNonceRef.current, threadId: activeThreadId });
    onOpenUtilityTab('browser');
  };

  useEffect(() => {
    if (!hasActiveThread || !externalPreviewRequest?.path) return;
    if (externalPreviewRequest.threadId && externalPreviewRequest.threadId !== activeThreadId) return;
    const previewRequestKey = `${externalPreviewRequest.path}\u0000${externalPreviewRequest.nonce ?? ''}\u0000${externalPreviewRequest.pin ? '1' : '0'}`;
    if (handledPreviewRequestKeyRef.current === previewRequestKey) return;
    handledPreviewRequestKeyRef.current = previewRequestKey;
    if (activeTab !== 'files') {
      onOpenUtilityTab('files');
    }
  }, [externalPreviewRequest?.nonce, externalPreviewRequest?.path, externalPreviewRequest?.pin, externalPreviewRequest?.threadId, activeThreadId, activeTab, hasActiveThread, onOpenUtilityTab]);

  const workbench = useMemo(() => buildAgentWorkbench({
    mainThreadId: mainAgentThreadId,
    threadChildren,
    traceSummary,
    runtimeItems,
    recentTraces,
    busy,
    zh,
    currentRunId,
  }), [mainAgentThreadId, threadChildren, traceSummary, runtimeItems, recentTraces, busy, zh, currentRunId]);

  /* 文件变更完成后刷新文件树：新建文件写入结束时树会重新读根目录，
     顶部随之闪一下「读取中」。runtimeItems 是当前线程的实时条目，
     不会因为面板是否可见而丢事件。 */
  const workspaceRefreshKey = useMemo(() => {
    let completedChanges = 0;
    for (const item of runtimeItems) {
      if (item.type === 'file_change' && item.status !== 'in_progress' && item.status !== 'failed') completedChanges += 1;
    }
    return completedChanges;
  }, [runtimeItems]);


  const runningAgentCount = useMemo(() => {
    return workbench.nodes.filter(n => n.depth > 0 && (n.status === 'running' || n.status === 'waiting')).length;
  }, [workbench.nodes]);

  // 活动常驻；文件、浏览器和终端首次访问后保持挂载。
  const shouldRenderActivityPanel = hasActiveThread;
  const [visitedResidentTabs, setVisitedResidentTabs] = useState<ReadonlySet<string>>(
    () => new Set<string>(['activity']),
  );
  useEffect(() => {
    setVisitedResidentTabs((current) => {
      const resident = RESIDENT_TAB_IDS.find((id) => id === activeTab);
      if (!resident || current.has(resident)) return current;
      const next = new Set(current);
      next.add(resident);
      return next;
    });
  }, [activeTab]);
  const residentMounted = (id: UtilityWorkbenchTab): boolean => visitedResidentTabs.has(id);
  const shouldRenderAgentsPanel = hasActiveThread && activeTab === 'agents' && openUtilityTabs.includes('agents');
  const shouldRenderFilesPanel = hasActiveThread
    && (residentMounted('files') || openUtilityTabs.some(isFilesUtilityWorkbenchTab));
  /* files:<路径> 是文件面板的动态标签，与 'files' 共用同一块面板。 */
  const filesPanelActive = activeTab === 'files' || isFilesUtilityWorkbenchTab(activeTab);
  const shouldRenderBrowserWorkbench = hasActiveThread && residentMounted('browser');
  /* 知识不是常驻标签：从新标签页打开后进入 openUtilityTabs，
     激活或仍开着时保持挂载，关掉即卸载。 */
  const shouldRenderKnowledgePanel = hasActiveThread
    && (activeTab === 'knowledge' || openUtilityTabs.includes('knowledge'));
  /* 终端常驻那枚必须正好是 'terminal'，否则 workbenchPanelClassName 算出的
     class 与 activeTab 对不上，面板停在 inactive（实测 activeCount=0）。
     额外开的终端（terminal:<id>）仍由 openUtilityTabs 提供。 */
  const terminalTabs = hasActiveThread && residentMounted('terminal')
    ? [...new Set([
      'terminal' as UtilityWorkbenchTab,
      ...openUtilityTabs.filter(isTerminalUtilityWorkbenchTab),
    ])]
    : [];
  const newTabTabs = hasActiveThread ? openUtilityTabs.filter(isNewTabWorkbenchTab) : [];

  const handleTabChange = (tab: WorkbenchTab) => {
    onTabChange(tab);
  };


  const handleJumpToTrace = (opts: { itemId: string; runId: string; eventId?: string }) => {
    onJumpToMonitor?.({ itemId: opts.itemId, eventId: opts.eventId, runId: opts.runId, threadId: activeThreadId });
  };

  return (
    <aside className={`eventPane workbenchPane workbench-${responsiveMode ?? 'side'}`}>
      <WorkbenchTabs
        activeTab={activeTab}
        onTabChange={handleTabChange}
        openUtilityTabs={hasActiveThread ? openUtilityTabs : []}
        onOpenUtilityTab={onOpenUtilityTab}
        onCloseUtilityTab={onCloseUtilityTab}
        runningAgentCount={hasActiveThread ? runningAgentCount : 0}
        utilitiesEnabled={hasActiveThread}
        showOps={opsVisible}
        locale={locale}
      />

      {responsiveMode === 'overlay' || responsiveMode === 'sheet' ? (
        <button
          type="button"
          className="workbenchCloseBtn"
          onClick={onCloseRequest}
          aria-label={zh ? '关闭' : 'Close'}
        >
          <Icon name="x" />
        </button>
      ) : null}

      <div className="workbenchContent">
        {shouldRenderActivityPanel ? (
        <div
          className={workbenchPanelClassName('activity', activeTab)}
          data-state={activeTab === 'activity' ? 'active' : 'inactive'}
          aria-hidden={activeTab !== 'activity'}
          inert={activeTab !== 'activity'}
        >
          {hasActiveThread ? <LiveActivityHud
            traceSummary={traceSummary}
            runId={currentRunId}
            currentPhase={workbench.currentPhase}
            recentEvents={workbench.recentEvents}
            controlCapabilities={controlCapabilities}
            busy={busy}
            onInterrupt={onInterrupt}
            onResume={onResume}
            onRollback={onRollback}
            onJumpToTrace={handleJumpToTrace}
            locale={locale}
          /> : null}
          {/* 运行观察：原来是右上角菜单打开的独立浮层，六层信息叠在一起。
              现在是活动面板末尾的一节「Goal 与动态工作流」，一行一条、点开看详情。
              — English: the run observer now lives as a section at the bottom of
                the activity pane, instead of a separate overlay. */}
          <TaskObserverSection locale={locale} threadId={activeThreadId} />
        </div>
        ) : null}

        {shouldRenderAgentsPanel ? (
        <div
          className={workbenchPanelClassName('agents', activeTab)}
          data-state={activeTab === 'agents' ? 'active' : 'inactive'}
          aria-hidden={activeTab !== 'agents'}
          inert={activeTab !== 'agents'}
        >
          {selectedRow && selectedChild ? (
            <AgentDetailPanel key={selectedRow.threadId} row={selectedRow} items={selectedChild.items ?? []} locale={locale} />
          ) : <p>{zh ? '当前对话中没有该子智能体的记录' : 'Sub-agent unavailable in this chat'}</p>}
        </div>
        ) : null}

        {opsVisible ? (
          <div
            className={workbenchPanelClassName('ops', activeTab)}
            data-state={activeTab === 'ops' ? 'active' : 'inactive'}
            data-testid="ops-workbench-panel"
            aria-hidden={activeTab !== 'ops'}
            inert={activeTab !== 'ops'}
          >
            <OpsKnowledgeStatus locale={locale} mode="select" value={opsKnowledgeScope} onChange={onOpsKnowledgeScopeChange} />
            {hasActiveThread && opsTask ? (
              <OpsTaskInspector
                locale={locale}
                task={opsTask}
                events={opsTaskEvents}
                busy={opsTaskBusy}
                onAction={onOpsTaskAction}
                onRunTest={onOpsRunTest}
                onSaveIncident={onOpsSaveIncident}
              />
            ) : (
              <div className="opsWorkbenchEmpty">
                <Icon name="monitor" />
                <strong>{zh ? '运维工作台' : 'Ops workbench'}</strong>
                <span>{zh ? '启动一次 Ops 运维调查后，任务详情会显示在这里。' : 'Start an Ops investigation to see task details here.'}</span>
              </div>
            )}
          </div>
        ) : null}

        {commandTerminalItemId ? (
          <div className="workbenchCommandTerminal">
            <CommandTerminalPane
              locale={locale}
              items={runtimeItems}
              selectedItemId={commandTerminalItemId}
              onSelectItem={setCommandTerminalItemId}
              onClose={() => setCommandTerminalItemId(null)}
            />
          </div>
        ) : null}

        {shouldRenderFilesPanel ? (
          <div
            className={workbenchPanelClassName('files', activeTab)}
            /* files:<路径> 标签也是文件面板的激活态：它与 'files' 共用同一块
               面板，只是预览的文件不同。判成 inactive 的话面板会被 inert、
               预览区点不动（用户反馈：文件预览打不开）。 */
            data-state={filesPanelActive ? 'active' : 'inactive'}
            aria-hidden={!filesPanelActive}
            inert={!filesPanelActive}
          >
            <WorkspaceFilesPanel
              locale={locale}
              workspaceRoot={hasActiveThread ? workspaceRoot : ''}
              externalPreviewRequest={externalPreviewRequest}
              activeFilePath={activeFilePath}
              fileTabPaths={fileTabPaths}
              onSelectFileTab={onSelectFileTab}
              onCloseFileTab={onCloseFileTab}
              onSelectFile={onSelectFile}
              onOpenFileTab={onOpenFileTab ?? ((path) => onOpenUtilityTab(createFilesUtilityWorkbenchTab(path)))}
              onOpenTerminalAt={handleOpenTerminalAt}
              onOpenSystemLocation={onOpenSystemLocation}
              onOpenHtmlInBrowser={handleOpenHtmlInBrowser}
              onAddFileToConversation={onAddFileToConversation}
              refreshKey={workspaceRefreshKey}
            />
          </div>
        ) : null}

        {shouldRenderKnowledgePanel ? (
          <div
            className={workbenchPanelClassName('knowledge', activeTab)}
            data-state={activeTab === 'knowledge' ? 'active' : 'inactive'}
            aria-hidden={activeTab !== 'knowledge'}
            inert={activeTab !== 'knowledge'}
          >
            {runConfig && onSaveMemorySettings && onToggleThreadMemoryEnabled ? (
              <KnowledgeWorkbench
                locale={locale}
                config={runConfig}
                activeThread={activeThread}
                threads={threads}
                onSaveMemorySettings={onSaveMemorySettings}
                onToggleThreadMemoryEnabled={onToggleThreadMemoryEnabled}
              />
            ) : null}
          </div>
        ) : null}

        {shouldRenderBrowserWorkbench ? (
          <div
            className={workbenchPanelClassName('browser', activeTab)}
            data-state={activeTab === 'browser' ? 'active' : 'inactive'}
            aria-hidden={activeTab !== 'browser'}
            inert={activeTab !== 'browser'}
          >
            <BrowserWorkbench
              active={activeTab === 'browser' && !suspendBrowser}
              threadId={activeThreadId}
              navigationRequest={browserNavigationRequest}
            />
          </div>
        ) : null}

        {terminalTabs.map((tabId) => (
          <div
            className={workbenchPanelClassName(tabId, activeTab)}
            data-state={activeTab === tabId ? 'active' : 'inactive'}
            aria-hidden={activeTab !== tabId}
            inert={activeTab !== tabId}
            key={tabId}
          >
            <TerminalPanel
              active={activeTab === tabId}
              locale={locale}
              threadId={activeThreadId}
              workspaceRoot={terminalRoots[tabId] ?? (hasActiveThread ? terminalWorkspaceRoot ?? workspaceRoot : '')}
            />
          </div>
        ))}

        {newTabTabs.map((tabId) => (
          <div
            className={workbenchPanelClassName(tabId, activeTab)}
            data-state={activeTab === tabId ? 'active' : 'inactive'}
            aria-hidden={activeTab !== tabId}
            inert={activeTab !== tabId}
            key={tabId}
          >
            <div className="workbenchNewTabPage">
              {/* 中文注释：原型 .ntAddr（new-ui.html:826-830）顶部地址/搜索栏。
                  — Chinese: mirrors prototype .ntAddr address/search bar. */}
              <div className="ntAddr">
                <Icon name="search" />
                <span>{zh ? '搜索或输入网址' : 'Search or enter address'}</span>
              </div>
              <section className="ntSec">
                <h3>{zh ? '工具' : 'Tools'}</h3>
                <div className="workbenchNewTabGrid">
                  {([
                    // 中文注释：文案照搬原型 new-ui.html:2741（该卡 data-open="activity"，
                  // 但作者写的是「变更」）。标签条 new-ui.html:2017 对同一面板写的是「活动」，
                  // 原型本身即如此不一致，此处照搬不擅自统一。
                  // — Chinese: label copied from the prototype; it says 变更 here but 活动 on the tab strip.
                  { id: 'activity' as const, icon: 'pulse' as const, label: zh ? '变更' : 'Changes', desc: zh ? '运行轨迹与实时事件' : 'Run timeline and live events' },
                    { id: 'browser' as const, icon: 'browser' as const, label: zh ? '浏览器' : 'Browser', desc: zh ? '内置浏览器与页面操作' : 'Built-in browser and pages' },
                    { id: 'files' as const, icon: 'folderOpen' as const, label: zh ? '文件' : 'Files', desc: zh ? '工作区文件与预览' : 'Workspace files and preview' },
                    { id: 'knowledge' as const, icon: 'knowledge' as const, label: zh ? '知识' : 'Knowledge', desc: zh ? '记忆与个人知识库' : 'Memory and knowledge bases' },
                    { id: 'terminal' as const, icon: 'terminal' as const, label: zh ? '终端' : 'Terminal', desc: zh ? '在工作区打开终端' : 'Open a terminal in workspace' },
                  ]).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="workbenchNewTabItem"
                      onClick={() => onOpenUtilityTab(item.id)}
                    >
                      <span className="workbenchNewTabItemIcon">
                        <Icon name={item.icon} />
                      </span>
                      <span className="workbenchNewTabItemLabel">{item.label}</span>
                      <span className="workbenchNewTabItemDesc">{item.desc}</span>
                    </button>
                  ))}
                </div>
              </section>
              {/* 中文注释：原型 .ntRec 推荐区（new-ui.html:2754-2769），四个图标卡
                  对应本项目已有的 活动/智能体/浏览器/文件 入口，不新增业务功能。
                  — Chinese: prototype .ntRec recommendation grid, mapped onto
                  existing activity/agents/browser/files entries. */}
              <section className="ntSec">
                <h3>{zh ? '推荐' : 'Recommended'}</h3>
                <div className="ntRec">
                  {([
                    { id: 'activity' as const, glyph: '⌘', variant: 'ntRecIco--azure', name: zh ? '运行活动' : 'Activity' },
                    { id: 'browser' as const, glyph: '⬡', variant: 'ntRecIco--plum', name: zh ? '内置浏览器' : 'Built-in browser' },
                    { id: 'files' as const, glyph: '⌘', variant: 'ntRecIco--azure', name: zh ? '工作区文件' : 'Workspace files' },
                  ]).map((item) => (
                    <button
                      key={`rec-${item.id}`}
                      type="button"
                      className="ntRecCard"
                      onClick={() => onOpenUtilityTab(item.id)}
                    >
                      <span className={`ntRecIco ${item.variant}`}>{item.glyph}</span>
                      <span className="ntRecName">{item.name}</span>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          </div>
        ))}
      </div>

      {/* 「此线程不生成记忆」已挪到输入框下方的工具行（ComposerBar 的 chip），
          原先挂在这里的 workbenchFooter 是一枚孤立复选框，和标签条挤在一起、
          样式也乱（用户反馈）。 — English: the exclude-from-memory toggle now
          lives in the composer tool row. */}
    </aside>
  );
}

const RESIDENT_TAB_IDS: readonly UtilityWorkbenchTab[] = ['activity', 'browser', 'files', 'terminal'];

function workbenchPanelClassName(tab: WorkbenchTab, activeTab: WorkbenchTab): string {
  /* 常驻那枚终端的 id 就是字面量 'terminal'，而 isTerminalUtilityWorkbenchTab
     只认 'terminal:<id>' 的动态实例，漏掉它会落到最后的 workbenchFiles 分支 ——
     点「终端」时激活的是文件面板（实测 data-state=active 停在 workbenchFiles）。
     — Chinese: the resident terminal tab is literally 'terminal'; it must map
       to the terminal panel, not fall through to files. */
  const isTerminal = tab === 'terminal' || isTerminalUtilityWorkbenchTab(tab);
  /* files:<路径> 是文件预览的动态标签，同样落在文件面板上。
     — Chinese: a files:<path> tab opens the file panel too. */
  const isFiles = tab === 'files' || isFilesUtilityWorkbenchTab(tab);
  const base = tab === 'activity' ? 'workbenchActivity' : tab === 'agents' ? 'workbenchAgents' : tab === 'ops' ? 'workbenchOps' : tab === 'browser' ? 'workbenchBrowser' : tab === 'knowledge' ? 'workbenchKnowledge' : isTerminal ? 'workbenchTerminal' : isNewTabWorkbenchTab(tab) ? 'workbenchNewTab' : isFiles ? 'workbenchFiles' : 'workbenchFiles';
  /* 文件面板是共享的一块：'files' 与 files:<路径> 都指向它。激活态按
     「同一个面板」判定，不能按 id 字符串比 —— 否则 files:<路径> 激活时
     面板被判成 inactive（opacity:0），新标签不显示任何内容
     （用户反馈：双击新建的标签是空的，当前标签却显示新点击的文件）。
     — English: the files pane is shared; activeness compares panels, not ids. */
  const active = isFiles && (activeTab === 'files' || isFilesUtilityWorkbenchTab(activeTab))
    ? true
    : tab === activeTab;
  return `${base} workbenchPanel${active ? ' active' : ' inactive'}`;
}

/** Build a local file URL so the Electron WebContentsView can resolve relative assets. */
function workspaceFileToUrl(workspaceRoot: string, relativePath: string): string {
  const root = workspaceRoot.trim().replace(/[\\/]+$/, '');
  const safeRelativePath = relativePath
    .replace(/\\/g, '/')
    .split('/')
    .filter((segment) => segment !== '' && segment !== '.' && segment !== '..')
    .join('/');
  const absolutePath = `${root}/${safeRelativePath}`.replace(/\\/g, '/');
  const withLeadingSlash = absolutePath.startsWith('/') ? absolutePath : `/${absolutePath}`;
  const encodedPath = withLeadingSlash
    .split('/')
    .map((segment, index) => index === 0 ? '' : encodeURIComponent(segment).replace(/%3A/gi, ':'))
    .join('/');
  return `file://${encodedPath}`;
}
