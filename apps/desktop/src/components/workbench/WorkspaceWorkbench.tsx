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
import { CommandTerminalPane } from './CommandTerminalPane.js';
import { AgentsSplitPanel } from '../AgentsSplitPanel.js';
import { resolveModelCapabilities } from '../../features/chat/usageDisplay.js';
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
  onRestoreFile,
  onToggleWidth,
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
  /** 运行配置；卡片 token 进度条的分母由它解析（已配置值优先，其次已知模型规则）。 */
  // — Chinese: run config; the card token meter's denominator resolves from it
  //   (configured value first, then known-model capability rules).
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
  /** 恢复上次预览的文件（只影响常驻「文件」标签）。 */
  onRestoreFile?(path: string | null): void;
  onToggleWidth?(): void;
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
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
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

  useEffect(() => {
    setSelectedAgentId(null);
  }, [activeThreadId]);

  // agent 详情请求 → 若该 agent 在节点树中，选中并进入详情视图
  // — Chinese: agent detail request → select the agent (if present) and open its detail view
  const handledAgentDetailNonceRef = useRef(0);
  useEffect(() => {
    if (!agentDetailRequest || agentDetailRequest.nonce === handledAgentDetailNonceRef.current) return;
    handledAgentDetailNonceRef.current = agentDetailRequest.nonce;
    if (!hasActiveThread) return;
    setSelectedAgentId((current) => current === agentDetailRequest.threadId ? current : agentDetailRequest.threadId);
  }, [agentDetailRequest, hasActiveThread]);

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


  const runningAgentCount = useMemo(() => {
    return workbench.nodes.filter(n => n.status === 'running' || n.status === 'waiting').length;
  }, [workbench.nodes]);

  /* 分栏左列需要一棵主 Agent 节点：workbench.nodes 的根。未选中时用根节点，
     选中子 agent 时仍是同一棵根，只是右列换人。
     — Chinese: the split's left column needs the root node. */
  /* 原型 new-ui.html:2291-2311 每张卡的分母来自真实模型上下文（30000/16000 等），
     不是固定值。已配置值优先，其次走已知模型能力规则；两者都没有时才为 0，
     此时卡片不画进度条。resolveModelCapabilities 就是这条既有链路，
     不另造默认值。
     — Chinese: the prototype's denominators come from the real model context
       window; reuse the existing capability resolution rather than inventing one. */
  const agentTokenBudget = useMemo(() => {
    if (!runConfig) return 0;
    const caps = resolveModelCapabilities({
      provider: runConfig.provider,
      model: runConfig.model,
      baseUrl: runConfig.baseUrl,
      modelContextTokens: runConfig.modelContextTokens,
      modelMaxOutputTokens: runConfig.modelMaxOutputTokens,
    });
    return caps.contextTokens ?? 0;
  }, [runConfig]);

  const mainWorkbenchNode = useMemo(
    () => workbench.nodes.find((node) => node.depth === 0) ?? workbench.nodes[0] ?? null,
    [workbench.nodes],
  );


  // 详情视图数据：子 agent 取 child.items，主 agent 取 runtimeItems
  // — Chinese: detail-view data — child.items for sub-agents, runtimeItems for the primary agent
  const selectedAgentItems = useMemo<ThreadItem[]>(() => {
    if (!selectedAgentId) return [];
    if (selectedAgentId === mainAgentThreadId) return runtimeItems;
    return threadChildren.find((child) => child.thread.threadId === selectedAgentId)?.items ?? [];
  }, [selectedAgentId, mainAgentThreadId, runtimeItems, threadChildren]);


  /* 用户指示：活动栏一点没改、右侧只见「新建标签页」。
     根因：选中对话后 openUtilityTabs 从空数组回退成一个
     createNewTabWorkbenchTab()，而活动面板的渲染条件要求
     openUtilityTabs.includes('activity')，于是永不挂载（实测右栏内
     只有 workbenchNewTab 一个节点）。原型里「活动」是右栏的常驻
     首个标签，选中对话就该能看到它。
     同理，智能体 / 浏览器 / 文件 / 终端也是原型 .tabRow 固定组的五枚
     常驻标签：它们不进 openUtilityTabs（那是动态标签名单），否则点击
     常驻标签就会在固定组后面复制出一枚同名、可关闭的副本。

     但不能五枚常驻面板一上来全部挂载：浏览器与文件面板初始化就碰
     localStorage / Electron WebContentsView（SSR 与 Node 下直接抛错），
     而且没必要。改为「活动」常驻挂载，其余四枚首次被点开才挂载，
     之后一直保留 —— 与原型一致：切到过的面板不会被卸载。
     — Chinese: activity stays mounted; the other four mount on first
       activation and are then kept alive. */
  const shouldRenderActivityPanel = hasActiveThread;
  const [visitedResidentTabs, setVisitedResidentTabs] = useState<ReadonlySet<string>>(
    // 首屏若就落在「智能体」，必须立刻挂载：服务端渲染不跑 useEffect，
    // 只靠 effect 补种会让首帧缺少面板内容。
    // 只预置 activity 与 agents —— 浏览器/文件/终端的初始化会碰
    // localStorage 与 Electron WebContentsView，在无 DOM 环境下会抛错。
    () => new Set<string>(['activity', 'agents']),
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
  const shouldRenderAgentsPanel = hasActiveThread && residentMounted('agents');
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

  const handleSelectAgent = (threadId: string) => {
    setSelectedAgentId((current) => current === threadId ? null : threadId);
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
        wide={wide}
        onToggleWidth={onToggleWidth}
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
        </div>
        ) : null}

        {shouldRenderAgentsPanel ? (
        <div
          className={workbenchPanelClassName('agents', activeTab)}
          data-state={activeTab === 'agents' ? 'active' : 'inactive'}
          aria-hidden={activeTab !== 'agents'}
          inert={activeTab !== 'agents'}
        >
          {hasActiveThread && mainWorkbenchNode ? (
            /* 原型 new-ui.html:2679-2691 是左右分栏：左边 agent 卡列表，右边该
               agent 的对话。旧的机器人舞台卡（AgentStagePanel）在原型里没有对
               应物，已由 AgentsSplitPanel 取代。选中 agent 时右列换内容，左列
               保持不动 —— 不再有"卡片视图 / 详情视图"互斥切换。
               — Chinese: the prototype's agents panel is a two-column split (agent
               cards left, that agent's chat right); selecting an agent only swaps
               the right column, the card list stays put. */
            <div className="workbenchAgentTreeWrap">
              <AgentsSplitPanel
                locale={locale}
                mainNode={mainWorkbenchNode}
                childNodes={workbench.nodes.filter((node) => node.depth > 0)}
                selectedThreadId={selectedAgentId}
                onSelectAgent={handleSelectAgent}
                selectedItems={selectedAgentId === null ? runtimeItems : selectedAgentItems}
                selectedIsMain={selectedAgentId === null || selectedAgentId === mainAgentThreadId}
                tokenBudget={agentTokenBudget}
              />
            </div>
          ) : null}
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
              onRestoreFile={onRestoreFile}
              onOpenFileTab={onOpenFileTab ?? ((path) => onOpenUtilityTab(createFilesUtilityWorkbenchTab(path)))}
              onOpenTerminalAt={handleOpenTerminalAt}
              onOpenSystemLocation={onOpenSystemLocation}
              onOpenHtmlInBrowser={handleOpenHtmlInBrowser}
              onAddFileToConversation={onAddFileToConversation}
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
                    { id: 'agents' as const, icon: 'agentGroup' as const, label: zh ? '智能体' : 'Agents', desc: zh ? '子智能体状态与对话' : 'Sub-agent status and chats' },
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
                    { id: 'agents' as const, glyph: '◎', variant: 'ntRecIco--plain', name: zh ? '智能体' : 'Agents' },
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

/* 原型 new-ui.html:2016-2025 固定组的五枚常驻标签。 */
const RESIDENT_TAB_IDS: readonly UtilityWorkbenchTab[] = ['activity', 'agents', 'browser', 'files', 'terminal'];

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
