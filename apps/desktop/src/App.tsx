import { WindowControls } from './components/WindowControls.js';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RUN_CONFIG_STORAGE_KEY, mergeRunConfigDefaults, type RunConfig, type WebSearchMode } from './config/config.js';
import { Icon } from './components/Icon.js';
import { AppDialog, SettingsHelpDialog, SkillDraftDialog, type AppDialogState } from './components/Dialogs.js';
import { useModelActions } from './features/settings/useModelActions.js';
import { useOpsTask } from './features/ops/useOpsTask.js';
import { useSkillActions } from './features/settings/useSkillActions.js';
import { ComposerBar, type PaletteOption } from './components/ComposerBar.js';
import { AssistantTurnView, ItemView, TurnPreparingIndicator } from './components/ItemView.js';
import { Virtuoso, type VirtuosoHandle } from 'react-virtuoso';
import { TranscriptTurnRail, type TranscriptTurnRailEntry } from './components/TranscriptTurnRail.js';
import { ApprovalPanel } from './components/ApprovalPanel.js';
import { AgentDecisionCard } from './components/AgentDecisionCard.js';
import { ConversationIdleAnimation } from './components/ConversationIdleAnimation.js';
import { OpsTaskAnchorCard, type OpsAnchorAction, type OpsTaskAnchor } from './components/OpsTaskAnchorCard.js';
import type { OpsTaskTimelineEvent } from './components/workbench/OpsTaskInspector.js';
import { SettingsDrawer } from './components/SettingsDrawer.js';
import { WeixinConnectDialog } from './components/WeixinConnectDialog.js';
import { RightPane } from './components/RightPane.js';
import {
  readStoredWorkbenchState,
  readStoredWorkbenchVisibility,
  writeStoredWorkbenchVisibility,
} from './components/workbench/workbenchState.js';
import type { ExternalPreviewRequest } from './components/WorkspaceFilesPanel.js';
import { openInSystemEditor, pickComposerFiles, readLocalFilePath } from './api/desktopBridge.js';
import type { KnowledgeScopeSelection } from './api/knowledgeClient.js';
import { WorkflowPanel } from './components/WorkflowPanel.js';
import { RunMonitorDrawer } from './components/RunMonitorDrawer.js';
import { TaskCenterDrawer } from './components/tasks/TaskCenterDrawer.js';
import { WorkspaceThreadList } from './components/WorkspaceThreadList.js';
import { useBotControls, type WeixinLoginState } from './api/botClient.js';
import { resizeTextareaToContent } from './shared/composer.js';
import { useRightPaneSizing, useToastNotice, compactWidthForOpenTabs, isPinnedWideWorkbenchTab } from './shared/uiState.js';
import { defaultConfig, defaultMcps } from './config/defaults.js';
import { saveGlobalDefaults } from './features/settings/settingsClient.js';
import { contextTokensForSelectedModel } from './api/modelContextReferencesClient.js';
import { t } from './shared/i18n.js';
import { composerAttachmentKind, extractGitHubSkillInstallUrls } from './features/input/composerInput.js';
import { normalizeStoredMcps, resolveMcpDraftFromInput } from './features/settings/mcpConfig.js';
import { getSlashCommandOptions, parseSlashCommand, shouldShowSlashList, type SlashCommand, type SlashCommandOption } from './features/slash/slashCommands.js';
import { localizedSkillDescription } from './features/settings/skillDescriptions.js';
import { readStored } from './shared/storage.js';
import { buildChildActivityByThread, buildSubagentDirectory } from './features/agents/subagentActivity.js';
import { buildSubagentStatusRows } from './features/agents/subagents.js';
import { modeInstructionFor } from './config/taskModes.js';
import {
  buildTokenTooltip,
  buildTokenUsageSummary,
  contextUsagePercent,
  hasContextPressure,
  resolveDisplayContextPressure,
  resolveModelCapabilities,
} from './features/chat/usageDisplay.js';
import { resolveSnapshotBusy } from './features/thread/snapshotBusy.js';
import { rollbackCountForTurn } from './features/chat/rollback.js';
import { useRunMonitor } from './features/monitor/runMonitor.js';
import { useTaskRuntimeMonitor, isTaskRuntimeEvent } from './features/monitor/taskRuntimeMonitor.js';
import { useWebProviderSettings, type SettingsResponseWithWebProvider } from './api/webProviderClient.js';
import { fetchThreadConfigOverrides, patchThreadConfigOverrides, type ThreadConfigOverrides } from './api/threadConfigClient.js';
import { clearComposerDraftRemote, fetchComposerDraft, fetchComposerDraftText, patchComposerDraft, removeComposerDraftTextFile, saveComposerDraftTextFile, type ComposerDraftTextFile } from './api/composerDraftClient.js';
import { createTask, startTask } from './api/taskClient.js';
import { proposeWorkflowRun } from './api/workflowScriptClient.js';
import { HIGH_AUTONOMY_OVERRIDES, createInitialWorkflowScript, type ComposerExecutionMode, type ComposerThinkingMode } from './features/composer/executionMode.js';
import {
  nextTranscriptFollowState,
  TRANSCRIPT_FOLLOW_GAP_PX,
  TRANSCRIPT_FOLLOW_TOUCH_PX,
  type TranscriptFollowState,
} from './features/chat/transcriptFollow.js';
import { actionDetail, actionTitle, completeLocalSkillDraftItem, createLocalSkillDraftItems, mergeIncomingItems, removeLocalThreadItems } from './features/chat/threadItems.js';
import { optimisticDeleteThread } from './features/chat/threads.js';
import { compactWorkspaceRoots, forgetWorkspaceRoot, pickWorkspaceRoot, readRememberedWorkspaceRoots, rememberWorkspaceRoots, saveRememberedWorkspaceRoots, threadsInWorkspace, workspaceKey, workspacePickerNotice, workspacePickerStatus } from './features/workspaces/workspaces.js';
import { controlThreadWorkflow, createWorkflowDraftErrorItem, createWorkflowDraftReplyItem, createWorkflowDraftUserItem, createWorkflowThread, isUntitledWorkflowProjectTitle, isWorkflowProjectThread, loadThreadWorkflow, parseThreadWorkflow, parseWorkflowCheckpointItems, planWorkflowDraft, saveThreadWorkflow, workflowThreadTitleFromGoal, type WorkflowBlueprintCompileResult, type WorkflowComponentDefinition, type WorkflowPlanDraft, type WorkflowSnapshot, type WorkflowRuntimeAction } from './features/workflow/workflow.js';
import { applyAgentMessageDelta, applyCommandOutputDelta, describeEvent, groupTranscriptItems, removeThreadItem, withSyntheticUserMessages, type EventDraft } from './features/chat/threadView.js';
import { useTranscriptStore } from './features/chat/transcriptStore.js';
import { addEvent, clearPreparingTurn, loadThread, mergeApproval, probeThreadHealth, refreshApprovals, refreshThreadChildren, refreshThreads, reloadThreadSnapshot, sendMessage, stopTurn, threadAction, updatePreparingTurnId, type LoadThreadHooks, type SendMessageHooks } from './features/chat/session.js';
import { sendMessageGuardRef, threadLoadGuardRef, opsStartLoadTargetRef, activeTurnThreadIdRef, activeTurnIdRef, eventSourceRecoveryTimerRef, eventSourceRef, opsStartGenerationRef, opsActionOwnerRef, threadIdRef, globalConfigRef } from './features/chat/sessionRefs.js';
import { useComposerStore } from './features/composer/composerStore.js';
import { useWorkflowStore } from './features/workflow/workflowStore.js';
import { useConfigStore } from './features/config/configStore.js';
import { useShellStore } from './features/shell/shellStore.js';
import type { ApiKeyState, ApprovalRequest, EventLine, McpConfig, McpServerStatus, ModelPreset, ProviderEntry, SkillDraft, SkillEntry, ThreadChildInfo, ThreadItem, ThreadMeta, ThreadUsage, TurnMeta } from './shared/types.js';
import { formatSuanliziErrorMessage, type AgentDecisionRequest, type AgentDecisionResponse, type ModelPresetConfig, type OpsTaskSession, type PersistentAccessScope, type TemporaryAccessScope } from '@suanlizi/protocol';
import { resolveThemeShortcutMode, nextThemeMode, useSystemTheme, parseProviderEnvVarSaveFailure, parseApiErrorMessage, eventItemId, runtimeConfigPayload, mergeComposerFileReferences } from '@suanlizi/app-core';
type ComposerImage = { name: string; dataUrl: string; draftId?: string };
type ComposerTextFile = ComposerDraftTextFile;
type PreparingTurn = { threadId: string; turnId?: string };
type RuntimeStateSnapshot = { executionStatus?: string; decisionRequest?: AgentDecisionRequest | null };
type OpsTaskAction = OpsAnchorAction | 'pause' | 'resume' | 'propose_patch' | 'approve_patch' | 'reject_patch';
type BrowserDesktopRequestEvent = { type: 'agent-browser-requested'; taskId: string };
type BrowserDesktopRequestApi = {
  pendingAgentRequestTaskIds(): Promise<string[]>;
  subscribe(handler: (event: BrowserDesktopRequestEvent) => void): () => void;
};

export function App() {
  const isElectronShell = typeof (window as unknown as { suanliziDesktop?: unknown }).suanliziDesktop === 'object';
  useEffect(() => {
    if (isElectronShell) {
      document.body.classList.add('electron-shell');
    }
  }, [isElectronShell]);
  const hasStoredRunConfig = useConfigStore((s) => s.hasStoredRunConfig);
  const config = useConfigStore((s) => s.config); const setConfig = useConfigStore((s) => s.setConfig);
  // Thread-scoped model overrides are merged into `config` for the active
  // conversation, but they must not become the next global startup defaults.
  const persistedThreadIdRef = useRef('');
  const configHydrated = useConfigStore((s) => s.configHydrated); const setConfigHydrated = useConfigStore((s) => s.setConfigHydrated);
  const apiUnavailable = useConfigStore((s) => s.apiUnavailable); const setApiUnavailable = useConfigStore((s) => s.setApiUnavailable);
  const systemTheme = useSystemTheme();
  const threads = useTranscriptStore((s) => s.threads); const setThreads = useTranscriptStore((s) => s.setThreads);
  const rememberedWorkspaceRoots = useShellStore((s) => s.rememberedWorkspaceRoots); const setRememberedWorkspaceRoots = useShellStore((s) => s.setRememberedWorkspaceRoots);
  const threadId = useTranscriptStore((s) => s.threadId); const setThreadId = useTranscriptStore((s) => s.setThreadId);
  const turns = useTranscriptStore((s) => s.turns); const setTurns = useTranscriptStore((s) => s.setTurns);
  const items = useTranscriptStore((s) => s.items); const setItems = useTranscriptStore((s) => s.setItems);
  const transcriptLoading = useTranscriptStore((s) => s.loading);
  threadIdRef.current = threadId;
  const threadUsage = useTranscriptStore((s) => s.threadUsage); const setThreadUsage = useTranscriptStore((s) => s.setThreadUsage);
  const compactionPressure = useTranscriptStore((s) => s.compactionPressure); const setCompactionPressure = useTranscriptStore((s) => s.setCompactionPressure);
  const threadChildren = useTranscriptStore((s) => s.threadChildren); const setThreadChildren = useTranscriptStore((s) => s.setThreadChildren);
  const setEvents = useShellStore((s) => s.setEvents);
  const runningTurnIds = useTranscriptStore((s) => s.runningTurnIds); const setRunningTurnIds = useTranscriptStore((s) => s.setRunningTurnIds);
  const sidebarCollapsed = useShellStore((s) => s.sidebarCollapsed); const setSidebarCollapsed = useShellStore((s) => s.setSidebarCollapsed);
  const input = useComposerStore((s) => s.input); const setInput = useComposerStore((s) => s.setInput);
  const threadFilter = useTranscriptStore((s) => s.threadFilter); const setThreadFilter = useTranscriptStore((s) => s.setThreadFilter);
  const activeThread = threads.find((thread) => thread.threadId === threadId);
  const hasActiveThread = Boolean(threadId && activeThread);
  const composerFileReferences = useComposerStore((s) => s.composerFileReferences); const setComposerFileReferences = useComposerStore((s) => s.setComposerFileReferences);
  // 窄屏 sidebar 抽屉开关 — Chinese: narrow-screen sidebar drawer toggle
  const sidebarOpen = useShellStore((s) => s.sidebarOpen); const setSidebarOpen = useShellStore((s) => s.setSidebarOpen);
  const topbarMenuOpen = useShellStore((s) => s.topbarMenuOpen); const setTopbarMenuOpen = useShellStore((s) => s.setTopbarMenuOpen);
  const topbarMenuRef = useRef<HTMLDivElement | null>(null);
  const activeSlashOption = useComposerStore((s) => s.activeSlashOption); const setActiveSlashOption = useComposerStore((s) => s.setActiveSlashOption);
  const executionMode = useComposerStore((s) => s.executionMode); const setExecutionMode = useComposerStore((s) => s.setExecutionMode);
  // 跨 slice 惰性初始化（thinkingMode 初值取自 config.reasoningEffort）已在 composerStore 内等价实现。
  const thinkingMode = useComposerStore((s) => s.thinkingMode); const setThinkingMode = useComposerStore((s) => s.setThinkingMode);
  const images = useComposerStore((s) => s.images); const setImages = useComposerStore((s) => s.setImages);
  const composerTextFiles = useComposerStore((s) => s.composerTextFiles); const setComposerTextFiles = useComposerStore((s) => s.setComposerTextFiles);
  const composerDraftTextTimerRef = useRef<number | null>(null);
  const composerDraftImagesRef = useRef<ComposerImage[]>([]);
  const composerDraftFileReferencesRef = useRef<string[]>([]);
  const composerTextFilesRef = useRef<ComposerTextFile[]>([]);
  composerDraftImagesRef.current = images;
  composerDraftFileReferencesRef.current = composerFileReferences;
  composerTextFilesRef.current = composerTextFiles;
  const composerTextPreview = useComposerStore((s) => s.composerTextPreview); const setComposerTextPreview = useComposerStore((s) => s.setComposerTextPreview);
  const draggingImage = useComposerStore((s) => s.draggingImage); const setDraggingImage = useComposerStore((s) => s.setDraggingImage); const busy = useComposerStore((s) => s.busy); const setBusy = useComposerStore((s) => s.setBusy); const preparingTurn = useComposerStore((s) => s.preparingTurn); const setPreparingTurn = useComposerStore((s) => s.setPreparingTurn); const actionBusy = useComposerStore((s) => s.actionBusy); const setActionBusy = useComposerStore((s) => s.setActionBusy);
  const workflowPlanning = useWorkflowStore((s) => s.workflowPlanning); const setWorkflowPlanning = useWorkflowStore((s) => s.setWorkflowPlanning);
  const workflowSaving = useWorkflowStore((s) => s.workflowSaving); const setWorkflowSaving = useWorkflowStore((s) => s.setWorkflowSaving);
  const workflowRuntimeBusy = useWorkflowStore((s) => s.workflowRuntimeBusy); const setWorkflowRuntimeBusy = useWorkflowStore((s) => s.setWorkflowRuntimeBusy);
  const workflowComponents = useWorkflowStore((s) => s.workflowComponents); const setWorkflowComponents = useWorkflowStore((s) => s.setWorkflowComponents);
  const workflowBlueprint = useWorkflowStore((s) => s.workflowBlueprint); const setWorkflowBlueprint = useWorkflowStore((s) => s.setWorkflowBlueprint);
  const workflowPlanDraft = useWorkflowStore((s) => s.workflowPlanDraft); const setWorkflowPlanDraft = useWorkflowStore((s) => s.setWorkflowPlanDraft);
  const workflowSelectedNodeIds = useWorkflowStore((s) => s.workflowSelectedNodeIds); const setWorkflowSelectedNodeIds = useWorkflowStore((s) => s.setWorkflowSelectedNodeIds);
  const workspaceView = useWorkflowStore((s) => s.workspaceView); const setWorkspaceView = useWorkflowStore((s) => s.setWorkspaceView);
  const status = useTranscriptStore((s) => s.status); const setStatus = useTranscriptStore((s) => s.setStatus);
  const transcriptFollow = useTranscriptStore((s) => s.transcriptFollow); const setTranscriptFollow = useTranscriptStore((s) => s.setTranscriptFollow);
  const settingsOpen = useShellStore((s) => s.settingsOpen); const setSettingsOpen = useShellStore((s) => s.setSettingsOpen); const settingsHelpOpen = useShellStore((s) => s.settingsHelpOpen); const setSettingsHelpOpen = useShellStore((s) => s.setSettingsHelpOpen);
  const rightPaneVisible = useShellStore((s) => s.rightPaneVisible); const setRightPaneVisible = useShellStore((s) => s.setRightPaneVisible);
  // 中文注释：外部预览请求 — 从对话条目点击"预览"时驱动右侧文件面板加载该文件
  // — Chinese: external preview request — drives right file panel to load a file when "preview" is clicked from chat
  const previewRequest = useShellStore((s) => s.previewRequest); const setPreviewRequest = useShellStore((s) => s.setPreviewRequest);
  const rightPaneSizingMode = useShellStore((s) => s.rightPaneSizingMode); const setRightPaneSizingMode = useShellStore((s) => s.setRightPaneSizingMode);
  const browserRequest = useShellStore((s) => s.browserRequest); const setBrowserRequest = useShellStore((s) => s.setBrowserRequest);
  const pendingApprovals = useShellStore((s) => s.pendingApprovals); const setPendingApprovals = useShellStore((s) => s.setPendingApprovals);
  const pendingDecision = useShellStore((s) => s.pendingDecision); const setPendingDecision = useShellStore((s) => s.setPendingDecision);
  // 中文注释：气泡/卡片点击打开右侧 agent 详情的请求；nonce 触发 RightPane 联动
  // — Chinese: request to open an agent's detail view in the right pane; nonce drives RightPane linkage
  const agentDetailRequest = useShellStore((s) => s.agentDetailRequest); const setAgentDetailRequest = useShellStore((s) => s.setAgentDetailRequest);
  // 中文注释：命令终端面板的打开回调（由 RightPane 注入），主流程经 ref 转发
  // — Chinese: open-callback for the command-terminal pane (injected by RightPane), relayed via ref
  const openCommandTerminalRef = useRef<((itemId: string) => void) | null>(null);
  // 中文注释：运行中用户手动收起右侧栏后，同一回合内不再自动弹出
  // — Chinese: after the user manually closes the pane mid-run, do not auto-reopen within the same turn
  const agentDetailSuppressedTurnIdsRef = useRef<Set<string>>(new Set());
  const autoOpenedAgentItemIdsRef = useRef<Set<string>>(new Set());
  const agentDetailNonceRef = useRef(0);

  useEffect(() => {
    // A preview belongs to the thread that requested it. Do not carry its
    // path into an unselected or newly selected conversation.
    setPreviewRequest(null);
  }, [threadId]);
  useEffect(() => {
    setPreparingTurn((current) => current && current.threadId === threadId ? current : null);
  }, [threadId]);
  const taskRuntimeMonitor = useTaskRuntimeMonitor();
  const providers = useConfigStore((s) => s.providers); const setProviders = useConfigStore((s) => s.setProviders);
  const keyStates = useConfigStore((s) => s.keyStates); const setKeyStates = useConfigStore((s) => s.setKeyStates); const modelPresets = useConfigStore((s) => s.modelPresets); const setModelPresets = useConfigStore((s) => s.setModelPresets); const skillsList = useConfigStore((s) => s.skillsList); const setSkillsList = useConfigStore((s) => s.setSkillsList);
  const modelSelectionRef = useRef(0);
  const currentModelConfigRef = useRef(config);
  currentModelConfigRef.current = config;
  const mcps = useConfigStore((s) => s.mcps); const setMcps = useConfigStore((s) => s.setMcps);
  const mcpStatuses = useConfigStore((s) => s.mcpStatuses); const setMcpStatuses = useConfigStore((s) => s.setMcpStatuses); const mcpHydrated = useConfigStore((s) => s.mcpHydrated); const setMcpHydrated = useConfigStore((s) => s.setMcpHydrated); const pendingMcpDraft = useConfigStore((s) => s.pendingMcpDraft); const setPendingMcpDraft = useConfigStore((s) => s.setPendingMcpDraft);
  const skillDraft = useShellStore((s) => s.skillDraft); const setSkillDraft = useShellStore((s) => s.setSkillDraft); const dialog = useShellStore((s) => s.dialog); const setDialog = useShellStore((s) => s.setDialog); const weixinConnectState = useShellStore((s) => s.weixinConnectState); const setWeixinConnectState = useShellStore((s) => s.setWeixinConnectState);
  const eventCounter = useRef(0);
  const transcriptRef = useRef<HTMLElement | null>(null);
  const virtuosoRef = useRef<VirtuosoHandle | null>(null);
  const transcriptScrollParentRef = useRef<HTMLElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const transcriptTurnRefs = useRef(new Map<string, HTMLElement>());
  const transcriptAutoScrollFrameRef = useRef<number | null>(null);
  const transcriptFollowRef = useRef(transcriptFollow);
  transcriptFollowRef.current = transcriptFollow;
  const transcriptContentAnchorRef = useRef<number | null>(null);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);
  /* contentGrid 的引用：用来量输入框高度、给「回到底部」按钮定位。 */
  const contentGridRef = useRef<HTMLDivElement | null>(null);
  const isWorkflowView = workspaceView === 'workflow';
  const showRightPane = rightPaneVisible && hasActiveThread;
  /* 宽度基准取当前已开启标签里最宽的一个，而不是当前激活标签：
     先开文件再开终端时，终端不会被挤在文件的窄宽度里。
     这里刻意不用 useMemo：依赖是「已开启标签集合」，它由 RightPane 内部
     state 持有，App 侧拿不到引用变化信号，memo 会拿到过期结果。计算本身
     只是读一次 localStorage 加遍历，成本可忽略。
     — English: no useMemo — the dependency lives in RightPane's state, so a
     memo here would go stale; the computation is cheap enough to run inline. */
  const rightPaneCompactWidth = compactWidthForOpenTabs(
    readStoredWorkbenchState(threadId).openUtilityTabs,
    typeof window === 'undefined' ? 1440 : window.innerWidth,
  );
  const { rightPaneGridTemplateColumns, startRightPaneResize } = useRightPaneSizing(
    showRightPane,
    isWorkflowView ? 'workflow' : rightPaneSizingMode,
    rightPaneCompactWidth,
  );
  /* 侧边栏只有两档：紧凑（1 倍）与宽（2.5 倍）。 */
  const toggleRightPaneWidth = useCallback(() => {
    setRightPaneSizingMode((current) => (current === 'wide' ? 'standard' : 'wide') as typeof rightPaneSizingMode);
  }, [setRightPaneSizingMode]);
  const { toast, showToast } = useToastNotice();
  const { botConfig, botStatus, bindRemoteAssistant, refreshBotStatus, saveBotConfig, connectWeixin, logoutWeixin, startDingtalkStream, stopDingtalkStream, testDingtalkMessage } = useBotControls();
  const { applyWebProviderState, clearWebProviderKey, saveWebProviderKey, webProviderState } = useWebProviderSettings();

  useEffect(() => {
    if (!hasActiveThread) {
      // Idle UI must not retain visibility, utility width, or a browser-open
      // request from the conversation that was just closed or deleted.
      setRightPaneVisible(false);
      setRightPaneSizingMode('standard');
      setBrowserRequest(null);
      return;
    }
    setRightPaneVisible(readStoredWorkbenchVisibility(threadId));
    setRightPaneSizingMode(rightPaneSizingModeForTab(readStoredWorkbenchState(threadId).activeTab));
  }, [hasActiveThread, threadId]);

  const revealRightPaneForThread = useCallback((mode: 'standard' | 'files' | 'browser' | 'terminal' = 'standard'): boolean => {
    if (!hasActiveThread || !threadId) return false;
    writeStoredWorkbenchVisibility(true, threadId);
    setRightPaneVisible(true);
    setRightPaneSizingMode(mode);
    return true;
  }, [hasActiveThread, threadId]);

  // 中文注释：打开某子 agent 的右侧详情（气泡名字点击 / 卡片点击 / 自动弹出共用）
  // — Chinese: open an agent's right-pane detail (shared by bubble name / card click / auto-reveal)
  const openAgentDetail = useCallback((targetThreadId: string) => {
    if (!hasActiveThread || !threadId) return;
    agentDetailNonceRef.current += 1;
    setAgentDetailRequest({ threadId: targetThreadId, nonce: agentDetailNonceRef.current });
    writeStoredWorkbenchVisibility(true, threadId);
    setRightPaneVisible(true);
    setRightPaneSizingMode('standard');
  }, [hasActiveThread, threadId]);

  const toggleRightPane = useCallback(() => {
    if (!hasActiveThread || !threadId) return;
    setRightPaneVisible((current) => {
      const next = !current;
      writeStoredWorkbenchVisibility(next, threadId);
      return next;
    });
    // 运行中手动收起 → 本回合不再自动弹出 agent 详情
    // — Chinese: manual close mid-run → no auto agent-detail reveal for this turn
    if (busy && activeTurnIdRef.current) {
      agentDetailSuppressedTurnIdsRef.current.add(activeTurnIdRef.current);
    }
  }, [busy, hasActiveThread, threadId]);

  // 中文注释：spawn 后自动打开右侧详情；同一 item 只弹一次，用户收起后本回合不再弹
  // — Chinese: auto-open agent detail on spawn; once per item, suppressed within the turn after a manual close
  const autoRevealAgentDetail = useCallback((item: ThreadItem) => {
    const target = (item as ThreadItem & { newThreadId?: string }).newThreadId
      ?? (item as ThreadItem & { receiverThreadId?: string }).receiverThreadId;
    if (!target || !threadId || !activeTurnIdRef.current) return;
    if (item.tool !== 'spawn_agent' && item.tool !== 'spawn_remote_agent') return;
    if (autoOpenedAgentItemIdsRef.current.has(item.id)) return;
    autoOpenedAgentItemIdsRef.current.add(item.id);
    if (agentDetailSuppressedTurnIdsRef.current.has(activeTurnIdRef.current)) return;
    openAgentDetail(target);
  }, [openAgentDetail, threadId]);

  useEffect(() => {
    const browser = (window as unknown as { suanliziDesktop?: { browser?: BrowserDesktopRequestApi } }).suanliziDesktop?.browser;
    if (!browser) return undefined;
    const openBrowserWorkbench = (event: BrowserDesktopRequestEvent): void => {
      if (event.type !== 'agent-browser-requested') return;
      // Never surface an old browser waiter in another conversation.
      if (!hasActiveThread || !threadId || event.taskId !== threadId) return;
      setWorkspaceView('chat');
      if (!revealRightPaneForThread('browser')) return;
      setBrowserRequest((current) => ({
        threadId,
        version: current?.threadId === threadId ? current.version + 1 : 1,
      }));
    };
    const unsubscribe = browser.subscribe(openBrowserWorkbench);
    void browser.pendingAgentRequestTaskIds().then((taskIds) => {
      if (taskIds.includes(threadId)) {
        openBrowserWorkbench({ type: 'agent-browser-requested', taskId: threadId });
      }
    }).catch(() => undefined);
    return unsubscribe;
  }, [hasActiveThread, revealRightPaneForThread, threadId]);
  const activeWorkflow = useMemo(() => parseThreadWorkflow(activeThread) ?? parseWorkflowCheckpointItems(items), [activeThread, items]); const workflowTitle = isWorkflowView ? (config.locale === 'zh' ? '未命名工作流项目' : 'Untitled workflow project') : '';
  function resetWorkflowState() { setWorkflowPlanDraft(null); setWorkflowComponents([]); setWorkflowBlueprint(null); setWorkflowSelectedNodeIds([]); }
  const apiConfig = useMemo(() => {
    const patch: Partial<RunConfig> = {};
    for (const key of Object.keys(config) as Array<keyof RunConfig>) {
      const value = config[key];
      if (value !== '' && value !== undefined) {
        (patch as Record<string, unknown>)[key] = value;
      }
    }
    return patch;
  }, [config]);
  const threadApiConfig = useMemo(() => {
    const { themeMode, density, fontScale, userAvatarId, customUserAvatarDataUrl, ...threadConfig } = apiConfig;
    void themeMode;
    void density;
    void fontScale;
    void userAvatarId;
    void customUserAvatarDataUrl;
    return threadConfig;
  }, [apiConfig]);

  const modelActions = useModelActions({
    config, locale: config.locale, setConfig, setProviders, setKeyStates, setModelPresets, setMcpStatuses,
    currentModelConfigRef, modelSelectionRef, addEvent, requestTextDialog,
  });
  const {
    refreshProviders, refreshKeyStates, refreshModelPresets, refreshMcpStatus, requestModelPresetName,
    saveModelPreset, deleteModelPreset, deleteCustomProvider, applyModelPreset, saveProviderKey,
    clearProviderKey, saveProviderEnvVar, saveThreadModelOverrides, saveGlobalModelConfig,
  } = modelActions;

  const refreshSkills = useCallback(async (options: { forceReload?: boolean } = {}) => {
    const response = await fetch(options.forceReload ? '/api/skills?forceReload=1' : '/api/skills');
    if (!response.ok) return;
    const data = (await response.json()) as { skills?: SkillEntry[] };
    setSkillsList(data.skills ?? []);
  }, []);

  const transcriptGroups = useMemo(() => groupTranscriptItems(items, turns), [items, turns]);
  const transcriptGroupsRef = useRef(transcriptGroups);
  transcriptGroupsRef.current = transcriptGroups;
  const transcriptTurnSummaries = useMemo<TranscriptTurnRailEntry[]>(() => {
    const repliesByTurn = new Map<string, string>();
    for (const group of transcriptGroups) {
      if (group.kind !== 'assistant' || !group.turnId) continue;
      const replies = group.items
        .filter((item) => item.type === 'agent_message')
        .map((item) => item.text ?? '')
        .filter(Boolean);
      repliesByTurn.set(group.turnId, replies[replies.length - 1] ?? '');
    }
    return transcriptGroups
      .filter((group): group is Extract<typeof group, { kind: 'user' }> => group.kind === 'user')
      .map((group) => {
        const id = group.item.turnId ?? group.item.id;
        return {
          id,
          userText: group.item.text ?? '',
          assistantText: group.item.turnId ? repliesByTurn.get(group.item.turnId) ?? '' : '',
        };
      });
  }, [transcriptGroups]);
  const scrollToTranscriptTurn = useCallback((turnId: string) => {
    const index = transcriptGroupsRef.current.findIndex((group) =>
      (group.kind === 'user' ? (group.item.turnId ?? group.item.id) : group.turnId) === turnId);
    if (index < 0) return;
    virtuosoRef.current?.scrollToIndex({ index, align: 'start', behavior: 'smooth' });
  }, []);
  const latestRollbackTurnId = useMemo(() => {
    for (let index = items.length - 1; index >= 0; index -= 1) {
      const item = items[index];
      if (item.type === 'user_message' && item.turnId && item.status !== 'in_progress') {
        return item.turnId;
      }
    }
    return undefined;
  }, [items]);
  const subagentRows = useMemo(() => buildSubagentStatusRows(threadChildren, config.locale), [config.locale, threadChildren]);
  void subagentRows; // 保留以维持现有 import；新工作台直接消费 threadChildren
  // Agent 工作台直接消费 threadChildren + runtimeItems + busy，不再需要 buildAgentStageRows 派生
  const activeWorkspaceRoot = threadId
    ? (activeThread?.tags?.conversationKind === 'chat' ? '' : (activeThread?.workspaceRoot || ''))
    : '';
  // Personal knowledge selection is independent of the active project/thread.
  // A task freezes its own ids on creation; this is only the user's next-task
  // selection and must not disappear when they switch conversations.
  const childActivityByThread = useMemo(() => buildChildActivityByThread(threadChildren), [threadChildren]);
  // 气泡 Agent 行 + 右侧详情联动用的子 agent 目录（label/status/currentAction）
  // — Chinese: sub-agent directory for bubble agent rows and right-pane detail linkage
  const subagentDirectory = useMemo(() => buildSubagentDirectory(threadChildren), [threadChildren]);
  const tokenUsage = useMemo(() => {
    return buildTokenUsageSummary(threadUsage, config.locale);
  }, [config.locale, threadUsage]);
  const modelCapabilities = useMemo(() => resolveModelCapabilities({
    provider: config.provider,
    model: config.model,
    baseUrl: config.baseUrl,
    modelContextTokens: config.modelContextTokens,
    modelMaxOutputTokens: config.modelMaxOutputTokens,
  }), [config.baseUrl, config.model, config.modelContextTokens, config.modelMaxOutputTokens, config.provider]);
  const displayCompactionPressure = useMemo(
    () => hasActiveThread ? resolveDisplayContextPressure(compactionPressure, modelCapabilities) : null,
    [compactionPressure, hasActiveThread, modelCapabilities],
  );
  const transcriptContentSignature = useMemo(() => items.map((item) => [
    item.id,
    item.type,
    item.status ?? '',
    // Track every streaming item, not only the last array entry. Reasoning,
    // tool output, and an assistant answer can grow while another item is
    // appended after them; all of those changes may increase scrollHeight.
    item.text?.length ?? 0,
    item.toolName ?? '',
    JSON.stringify(item.result ?? item.error ?? '').length,
  ].join(':')).join('|'), [items]);
  const openRemoteAssistants = useCallback((platform: 'weixin' | 'dingtalk') => {
    const targetThreadId = threadId || undefined;
    void (async () => {
      if (platform === 'weixin') {
        await connectWeixin(targetThreadId, setWeixinConnectState);
        return;
      }
      const dingtalkConfigured = Boolean(botConfig?.dingtalk.enabled && botConfig.dingtalk.clientId && botConfig.dingtalk.clientSecret)
        || botStatus?.dingtalk?.configured === true;
      if (!dingtalkConfigured) {
        setWeixinConnectState({ dialogTitle: '绑定钉钉远程助手', polling: false, error: '请先在设置中配置钉钉机器人。' });
        return;
      }
      if (!targetThreadId) {
        setWeixinConnectState({ dialogTitle: '绑定钉钉远程助手', polling: false, error: '请先选择一个对话再绑定钉钉。' });
        return;
      }
      const bound = await bindRemoteAssistant('dingtalk', targetThreadId);
      setWeixinConnectState({
        dialogTitle: '绑定钉钉远程助手',
        polling: false,
        message: bound ? '钉钉已绑定到当前对话。' : undefined,
        error: bound ? undefined : '钉钉绑定当前对话失败。',
        successTitle: '钉钉已绑定',
      });
    })();
  }, [bindRemoteAssistant, botConfig?.dingtalk.clientId, botConfig?.dingtalk.clientSecret, botConfig?.dingtalk.enabled, botStatus?.dingtalk?.configured, connectWeixin, threadId]);
  /* 缓存/上下文面板：默认隐藏，由 /usage 命令唤起 */
  const [usagePanelVisible, setUsagePanelVisible] = useState(false);
  const slashVisible = shouldShowSlashList({
    workspaceView,
    hasActiveSlashOption: Boolean(activeSlashOption),
    input,
    busy,
    imageCount: images.length,
  });
  const slashCommandOptions = useMemo<PaletteOption[]>(() => getSlashCommandOptions(config.locale), [config.locale]);
  const filteredSlashOptions = useMemo<PaletteOption[]>(() => {
    if (!slashVisible) return [];
    const trimmed = input.trim().toLowerCase();
    if (trimmed.startsWith('/skills') && !trimmed.startsWith('/skills add')) {
      const query = trimmed.replace(/^\/skills/, '').trim();
      return skillsList
        .filter((skill) => {
          const text = [
            skill.name,
            skill.description,
            localizedSkillDescription(skill, config.locale),
          ].join('\n').toLowerCase();
          return !query || text.includes(query);
        })
        .map((skill) => ({
          id: `skill:${skill.name}`,
          command: `$${skill.name}`,
          title: skill.name,
          detail: localizedSkillDescription(skill, config.locale),
          action: 'insert_skill' as const,
          skillName: skill.name,
          hideCommand: true as const,
        }));
    }
    if (trimmed.startsWith('/mcp') && !trimmed.startsWith('/mcp add')) {
      const query = trimmed.replace(/^\/mcp/, '').trim();
      return mcps
        .filter((mcp) => {
          const text = [mcp.name, mcp.command, mcp.args].join('\n').toLowerCase();
          return !query || text.includes(query);
        })
        .map((mcp) => ({
          id: `mcp:${mcp.id}`,
          command: mcp.enabled
            ? (config.locale === 'zh' ? '已启用' : 'Enabled')
            : (config.locale === 'zh' ? '启用' : 'Enable'),
          title: mcp.name,
          detail: `${mcp.command} ${mcp.args}`.trim(),
          action: 'enable_mcp' as const,
          mcpId: mcp.id,
          hideCommand: true as const,
        }));
    }
    const query = input.slice(1).trim().toLowerCase();
    if (!query) return slashCommandOptions;
    return slashCommandOptions.filter((option) => (
      option.command.toLowerCase().includes(query)
      || option.title.toLowerCase().includes(query)
      || option.detail.toLowerCase().includes(query)
    ));
  }, [config.locale, input, mcps, skillsList, slashCommandOptions, slashVisible]);

  const runMonitor = useRunMonitor({ threadId, threadIds: threadChildren.map((child) => child.thread.threadId), locale: config.locale, addEvent });
  // 任务中心（P1 只读）：跨线程任务抽屉；打开时同监控一样暂停原生浏览器视图，避免被遮挡。
  const taskCenterOpen = useShellStore((s) => s.taskCenterOpen); const setTaskCenterOpen = useShellStore((s) => s.setTaskCenterOpen);
  const suspendNativeBrowser = settingsOpen || settingsHelpOpen || runMonitor.open || taskCenterOpen || dialog !== null || skillDraft !== null || weixinConnectState !== null;
  const monitorButtonActive = runMonitor.open;

  useEffect(() => {
    if (!topbarMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (topbarMenuRef.current && !topbarMenuRef.current.contains(event.target as Node)) setTopbarMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [topbarMenuOpen]);
  const openUnifiedMonitor = useCallback(() => {
    runMonitor.openDrawer();
  }, [runMonitor]);

  const workbenchCurrentRunId = useMemo(() => {
    if (runMonitor.selectedRunId) return runMonitor.selectedRunId;
    const runningRun = runMonitor.runs.find(r => r.threadId === threadId && r.status === 'running');
    return runningRun?.runId ?? runMonitor.runs.find(r => r.threadId === threadId)?.runId;
  }, [runMonitor.selectedRunId, runMonitor.runs, threadId]);

  const workbenchSelectedRun = useMemo(() => {
    return runMonitor.runs.find(r => r.runId === workbenchCurrentRunId) ?? null;
  }, [runMonitor.runs, workbenchCurrentRunId]);

  const workbenchTraceSummary = useMemo(() => {
    if (!workbenchSelectedRun) return null;
    const traces = runMonitor.traces;
    const modelCalls = traces.filter(t => t.category === 'model' && t.lifecycle !== 'started').length;
    const toolCalls = traces.filter(t => t.category === 'tool' && t.lifecycle !== 'started').length;
    const toolFailed = traces.filter(t => t.category === 'tool' && t.lifecycle === 'failed').length;
    const toolDenied = traces.filter(t => t.category === 'tool' && (t.payload as { decision?: string }).decision === 'deny').length;
    const errorTraces = traces.filter(t => t.category === 'error' || t.level === 'error');
    const lastError = errorTraces[errorTraces.length - 1];
    const checkpointTraces = traces.filter(t => t.category === 'checkpoint' && t.lifecycle === 'completed');
    const lastCheckpoint = checkpointTraces[checkpointTraces.length - 1];
    const runningSpan = traces.filter(t => t.lifecycle === 'started' && !traces.some(t2 => t2.spanId === t.spanId && t2.lifecycle !== 'started')).pop();
    const modelTraces = traces.filter(t => t.category === 'model' && t.lifecycle !== 'started') as Array<{ payload: { inputTokens?: number; outputTokens?: number; cacheReadTokens?: number; cacheWriteTokens?: number; ttftMs?: number } }>;
    const totalInput = modelTraces.reduce((s, t) => s + (t.payload.inputTokens ?? 0), 0);
    const totalOutput = modelTraces.reduce((s, t) => s + (t.payload.outputTokens ?? 0), 0);
    const totalCacheRead = modelTraces.reduce((s, t) => s + (t.payload.cacheReadTokens ?? 0), 0);
    const totalCacheWrite = modelTraces.reduce((s, t) => s + (t.payload.cacheWriteTokens ?? 0), 0);
    const maxTtft = Math.max(...modelTraces.map(t => t.payload.ttftMs ?? 0), 0);
    return {
      status: workbenchSelectedRun.status === 'blocked' ? 'running' : workbenchSelectedRun.status,
      startedAt: workbenchSelectedRun.startedAt,
      completedAt: workbenchSelectedRun.completedAt ?? undefined,
      durationMs: workbenchSelectedRun.completedAt
        ? new Date(workbenchSelectedRun.completedAt).getTime() - new Date(workbenchSelectedRun.startedAt).getTime()
        : Date.now() - new Date(workbenchSelectedRun.startedAt).getTime(),
      currentSpan: workbenchSelectedRun.status === 'running' && runningSpan
        ? { spanId: runningSpan.spanId, category: runningSpan.category, name: runningSpan.name }
        : undefined,
      model: {
        calls: modelCalls || workbenchSelectedRun.modelCallCount,
        inputTokens: totalInput || workbenchSelectedRun.inputTokens,
        outputTokens: totalOutput || workbenchSelectedRun.outputTokens,
        cacheReadTokens: totalCacheRead || workbenchSelectedRun.cachedInputTokens,
        cacheWriteTokens: totalCacheWrite,
        maxTtftMs: maxTtft > 0 ? maxTtft : undefined,
      },
      tools: { calls: toolCalls || workbenchSelectedRun.toolCallCount, failed: toolFailed, denied: toolDenied },
      items: { started: 0, completed: 0, failed: 0, byType: {} },
      agents: { spawned: workbenchSelectedRun.subagentCount, running: 0, failed: 0 },
      files: { reads: 0, changed: 0, addedLines: 0, removedLines: 0, extracted: 0, reused: 0, stale: 0, refreshed: 0 },
      lastError: lastError && lastError.category === 'error'
        ? { code: (lastError.payload as { code?: string })?.code ?? 'ERROR', message: (lastError.payload as { message?: string })?.message ?? lastError.name }
        : (workbenchSelectedRun.error ? { code: 'RUN_ERROR', message: workbenchSelectedRun.error } : undefined),
      lastCheckpointId: lastCheckpoint ? (lastCheckpoint.payload as { checkpointId?: string })?.checkpointId : undefined,
    };
  }, [workbenchSelectedRun, runMonitor.traces]);

  const jumpToMonitor = useCallback((opts: { runId?: string; eventId?: string; itemId?: string; threadId?: string }) => {
    const { runId, eventId, itemId, threadId } = opts;
    if (itemId && !runId && !eventId && !threadId) {
      const target = document.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(itemId)}"]`);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.classList.add('itemJumpHighlight');
        setTimeout(() => target.classList.remove('itemJumpHighlight'), 1800);
        return;
      }
    }
    let targetRunId = runId;
    if (!targetRunId && threadId) {
      const runForThread = runMonitor.runs.find(r => r.threadId === threadId && r.status === 'running')
        ?? runMonitor.runs.find(r => r.threadId === threadId);
      if (runForThread) {
        targetRunId = runForThread.runId;
      }
    }
    if (eventId || itemId) {
      if (threadId) {
        runMonitor.toggleThread(threadId);
      }
      runMonitor.focusTraceTarget({ runId: targetRunId, eventId, itemId });
      return;
    }
    if (threadId && !targetRunId) {
      runMonitor.focusThread(threadId);
      return;
    }
    runMonitor.openDrawer();
    if (threadId) {
      runMonitor.toggleThread(threadId);
    }
    if (targetRunId) {
      runMonitor.selectRun(targetRunId);
    }
  }, [runMonitor]);

  const handleControlInterrupt = useCallback(() => {
    if (workbenchSelectedRun) {
      void runMonitor.controlRun('interrupt', workbenchSelectedRun);
    } else {
      void stopTurn(sendMessageHooks);
    }
  }, [runMonitor, workbenchSelectedRun]);

  const handleControlResume = useCallback(() => {
    if (workbenchSelectedRun) {
      void runMonitor.controlRun('resume', workbenchSelectedRun);
    }
  }, [runMonitor, workbenchSelectedRun]);

  const handleControlRollback = useCallback((checkpointId?: string) => {
    if (workbenchSelectedRun) {
      void runMonitor.controlRun('rollback', workbenchSelectedRun, { checkpointId });
    } else {
      void threadAction(sendMessageHooks, 'rollback', 1);
    }
  }, [runMonitor, workbenchSelectedRun]);

  const responsiveMode = useShellStore((s) => s.responsiveMode); const setResponsiveMode = useShellStore((s) => s.setResponsiveMode);
  useEffect(() => {
    function update() {
      const w = window.innerWidth;
      if (w >= 1180) setResponsiveMode('side');
      else if (w >= 768) setResponsiveMode('overlay');
      else setResponsiveMode('sheet');
    }
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  const handleCloseWorkbench = useCallback(() => {
    if (hasActiveThread && threadId) writeStoredWorkbenchVisibility(false, threadId);
    setRightPaneVisible(false);
    // 运行中手动收起 → 本回合不再自动弹出 agent 详情
    // — Chinese: manual close mid-run → no auto agent-detail reveal for this turn
    if (busy && activeTurnIdRef.current) {
      agentDetailSuppressedTurnIdsRef.current.add(activeTurnIdRef.current);
    }
  }, [busy, hasActiveThread, threadId]);




  const requestWorkflowPlan = useCallback(async (goal: string) => {
      const trimmedGoal = goal.trim();
      if (!trimmedGoal) return;
      const draftTurnId = `workflow_draft_${Date.now()}`;
      const persistTranscript = Boolean(threadId);
      if (!persistTranscript) setItems((current) => mergeIncomingItems(current, [createWorkflowDraftUserItem(trimmedGoal, draftTurnId)]) as ThreadItem[]);
      setWorkflowPlanning(true);
      try {
      const editableWorkflow = activeWorkflow && activeWorkflow.definition.nodes.length > 0 ? activeWorkflow : null;
      const selectedScope = editableWorkflow?.definition.nodes.filter((node) => workflowSelectedNodeIds.includes(node.id)).map((node) => `${node.id}（${node.title}）`).join('、') ?? '';
      const effectiveGoal = editableWorkflow ? `${editableWorkflow.definition.goal}${selectedScope ? `\n\n修改范围：${selectedScope}` : ''}\n\n修改要求：${trimmedGoal}` : trimmedGoal;
      const draft = await planWorkflowDraft(effectiveGoal, threadId || undefined);
      setWorkflowPlanDraft(draft); setWorkflowComponents(draft.components); setWorkflowBlueprint(draft.blueprint ?? null);
      const nextItems = draft.items?.length ? draft.items : [createWorkflowDraftReplyItem(draft, config.locale, draftTurnId)];
      setItems((current) => mergeIncomingItems(current, nextItems) as ThreadItem[]);
      if (threadId && isUntitledWorkflowProjectTitle(activeThread?.title)) void renameConversation(threadId, workflowThreadTitleFromGoal(draft.workflow.definition.goal, config.locale === 'zh' ? '未命名工作流项目' : 'Untitled workflow project')).catch(() => undefined);
      if (threadId) void refreshThreads();
      addEvent({ kind: 'workflow', title: config.locale === 'zh' ? '计划草案已生成' : 'Plan draft ready', detail: draft.workflow.definition.goal, tone: 'success' });
    } catch (error) {
      setItems((current) => mergeIncomingItems(current, [createWorkflowDraftErrorItem(formatSuanliziErrorMessage(undefined, error instanceof Error ? error.message : String(error), config.locale), config.locale, draftTurnId)]) as ThreadItem[]);
      addEvent({ kind: 'workflow', title: config.locale === 'zh' ? '计划生成失败' : 'Plan failed', detail: error instanceof Error ? error.message : String(error), tone: 'danger' });
    } finally { setWorkflowPlanning(false); }
  }, [activeThread?.title, activeWorkflow, addEvent, config.locale, refreshThreads, threadId, workflowSelectedNodeIds]);
  const commitWorkflowPlan = useCallback(async () => {
    if (!workflowPlanDraft) return;
    setWorkflowSaving(true);
    try {
      let targetThreadId = threadId;
      if (!targetThreadId) {
        const thread = await createWorkflowThread(workflowPlanDraft.goal, config.workspaceRoot);
        targetThreadId = thread.threadId; opsStartGenerationRef.current += 1; setThreadId(targetThreadId);
        await refreshThreads();
      }
      const data = await saveThreadWorkflow(targetThreadId, workflowPlanDraft.workflow);
      if (data.thread) setThreads((current) => current.some((thread) => thread.threadId === targetThreadId)
        ? current.map((thread) => thread.threadId === targetThreadId ? data.thread! : thread)
        : [data.thread!, ...current]);
      setWorkflowComponents(data.components ?? workflowPlanDraft.components); setWorkflowBlueprint(data.blueprint ?? workflowPlanDraft.blueprint ?? null); setWorkflowPlanDraft(null);
      addEvent({ kind: 'workflow', title: config.locale === 'zh' ? '计划已保存' : 'Plan saved', detail: data.workflow?.definition.goal ?? workflowPlanDraft.goal, tone: 'success' });
    } catch (error) {
      addEvent({ kind: 'workflow', title: config.locale === 'zh' ? '保存失败' : 'Save failed', detail: error instanceof Error ? error.message : String(error), tone: 'danger' });
    } finally { setWorkflowSaving(false); }
  }, [addEvent, config.locale, config.workspaceRoot, refreshThreads, threadId, workflowPlanDraft]);
  const saveWorkflow = useCallback(async (workflow: WorkflowSnapshot) => {
    if (!threadId) return;
    setWorkflowSaving(true);
    try {
      const response = await fetch(`/api/threads/${threadId}/workflow`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workflow }),
      });
      const data = (await response.json()) as { thread?: ThreadMeta; workflow?: WorkflowSnapshot; components?: WorkflowComponentDefinition[]; blueprint?: WorkflowBlueprintCompileResult | null; error?: string };
      if (!response.ok) throw new Error(data.error ?? 'Workflow save failed');
      if (data.thread) setThreads((current) => current.map((thread) => thread.threadId === threadId ? data.thread! : thread));
      setWorkflowComponents(data.components ?? []); setWorkflowBlueprint(data.blueprint ?? null);
      addEvent({ kind: 'workflow', title: config.locale === 'zh' ? '节点已保存' : 'Workflow saved', detail: data.workflow?.definition.goal ?? '', tone: 'success' });
    } catch (error) {
      addEvent({ kind: 'workflow', title: config.locale === 'zh' ? '保存失败' : 'Save failed', detail: error instanceof Error ? error.message : String(error), tone: 'danger' });
    } finally { setWorkflowSaving(false); }
  }, [addEvent, config.locale, threadId]);
  const controlWorkflowRuntime = useCallback(async (action: WorkflowRuntimeAction, nodeId?: string) => { if (!threadId || !activeWorkflow) return; setWorkflowRuntimeBusy(true);
    try { const data = await controlThreadWorkflow(threadId, action, { nodeId, runId: activeWorkflow.run.id, input: { goal: activeWorkflow.definition.goal } }); if (data.thread) setThreads((current) => current.map((thread) => thread.threadId === threadId ? data.thread! : thread)); setWorkflowComponents(data.components ?? workflowComponents); setWorkflowBlueprint(data.blueprint ?? workflowBlueprint); addEvent({ kind: 'workflow', title: config.locale === 'zh' ? '工作流状态已更新' : 'Workflow updated', detail: data.workflow?.run.status ?? action, tone: data.workflow?.run.status === 'failed' ? 'danger' : data.workflow?.run.status === 'blocked' ? 'warning' : 'success' }); if (runMonitor.open) void runMonitor.refresh(runMonitor.selectedRunId || undefined); }
    catch (error) { addEvent({ kind: 'workflow', title: config.locale === 'zh' ? '工作流运行失败' : 'Workflow runtime failed', detail: error instanceof Error ? error.message : String(error), tone: 'danger' }); } finally { setWorkflowRuntimeBusy(false); }
  }, [activeWorkflow, addEvent, config.locale, runMonitor, threadId, workflowBlueprint, workflowComponents]);
  // 会话簇 hook 桥：loadThread 迁到 features/chat/session.ts，DOM/monitor 相关能力经此对象注入。
  const loadThreadHooks: LoadThreadHooks = {
    taskRuntimeClear: taskRuntimeMonitor.clear,
    taskRuntimeApplyEvent: taskRuntimeMonitor.applyEvent,
    runMonitorOpen: runMonitor.open,
    runMonitorRefresh: runMonitor.refresh,
    runMonitorSelectedRunId: runMonitor.selectedRunId,
    autoRevealAgentDetail,
    agentDetailSuppressedTurnIds: agentDetailSuppressedTurnIdsRef.current,
    resizeComposerInput: () => resizeTextareaToContent(composerInputRef.current),
  };
  const { createSkillDraft, installSkillsFromGitHub, saveSkillDraft, deleteSkill } = useSkillActions({
    locale: config.locale, threadId, threadApiConfig, loadThreadHooks, setInput, setItems, setBusy, setStatus,
    setActiveSlashOption, setSkillDraft, addEvent, refreshThreads, loadThread, clearComposerDraftNow,
    refreshSkills,
  });
  const opsTask = useOpsTask({
    threadId, config, activeWorkspaceRoot, threadApiConfig, loadThreadHooks, requestTextDialog, setThreads,
    setInput, setItems, setActionBusy, setStatus, setActiveSlashOption, setComposerFileReferences, setImages,
    clearComposerDraftNow, addEvent, refreshThreads, loadThread,
  });
  const {
    opsTaskAnchor, opsTaskAnchorBusy, opsTaskDetail, opsKnowledgeScope, setOpsKnowledgeScope,
    currentOpsTaskDetail, currentOpsTaskAnchor, opsSessionActive, handleOpsTaskAction, handleOpsRunTest,
    saveOpsIncident, startOpsTask,
  } = opsTask;
  const sendMessageHooks: SendMessageHooks = { ...loadThreadHooks, showToast, threadApiConfig };
  const selectThreadFromSidebar = useCallback((id: string) => {
    opsStartGenerationRef.current += 1;
    resetWorkflowState();
    setWorkspaceView(isWorkflowProjectThread(threads.find((thread) => thread.threadId === id)) ? 'workflow' : 'chat');
    void loadThread(id, loadThreadHooks);
  }, [loadThreadHooks, threads]); const createWorkflowProjectDraft = useCallback(async () => {
    if (eventSourceRecoveryTimerRef.current !== null) {
      window.clearTimeout(eventSourceRecoveryTimerRef.current);
      eventSourceRecoveryTimerRef.current = null;
    }
    eventSourceRef.current?.close(); eventSourceRef.current = null; setWorkspaceView('workflow'); setTurns([]); setItems([]); setThreadUsage(null); setThreadChildren([]); setRunningTurnIds(new Set());
    setEvents([]); resetWorkflowState(); setStatus(config.locale === 'zh' ? '正在创建工作流项目' : 'Creating workflow project');
    try { const title = config.locale === 'zh' ? '未命名工作流项目' : 'Untitled workflow project'; const thread = await createWorkflowThread(title, config.workspaceRoot); opsStartGenerationRef.current += 1; setThreadId(thread.threadId); setThreads((current) => current.some((candidate) => candidate.threadId === thread.threadId) ? current.map((candidate) => candidate.threadId === thread.threadId ? thread : candidate) : [thread, ...current]); setStatus(config.locale === 'zh' ? '准备创建工作流' : 'Ready to plan workflow'); }
    catch (error) { opsStartGenerationRef.current += 1; setThreadId(''); setStatus(t(config.locale, 'idle')); addEvent({ kind: 'workflow', title: config.locale === 'zh' ? '创建工作流失败' : 'Workflow create failed', detail: error instanceof Error ? error.message : String(error), tone: 'danger' }); }
  }, [addEvent, config.locale, config.workspaceRoot]);

  useEffect(() => {
    let disposed = false;
    let hydrated = false;
    const hydrate = async () => {
      try {
        const response = await fetch('/api/settings');
        if (!response.ok) throw new Error(`API unavailable (${response.status})`);
        const data = await response.json() as { config?: Partial<RunConfig>; stored?: boolean } & SettingsResponseWithWebProvider;
        if (disposed) return;
        setConfig((current) => {
          // 外观档位只存在浏览器 localStorage，服务端 config 里没有这些字段。
          // 直接展开 defaultConfig 会把它们重置成默认值、丢掉用户的选择，
          // 所以要把本地已存的值放在 defaultConfig 之后再覆盖一次。
          // — English: appearance tiers live only in localStorage; the server
          // payload has no such fields, so re-apply the local values last.
          const localAppearance = {
            themeMode: current.themeMode,
            density: current.density,
            fontScale: current.fontScale,
            userAvatarId: current.userAvatarId,
            customUserAvatarDataUrl: current.customUserAvatarDataUrl,
          };
          const next = data.stored || !hasStoredRunConfig
            ? { ...defaultConfig, ...data.config, ...localAppearance }
            : mergeRunConfigDefaults(data.config, current);
          globalConfigRef.current = next;
          return next;
        });
        applyWebProviderState(data);
        setApiUnavailable(false);
        setConfigHydrated(true);
        if (hydrated) return;
        hydrated = true;
        void refreshThreads();
        void refreshProviders();
        void refreshModelPresets();
        void refreshSkills();
        void refreshBotStatus();
        try {
          const mcpResponse = await fetch('/api/mcp');
          const mcpData = mcpResponse.ok ? await mcpResponse.json() as { servers?: McpConfig[] } : null;
          if (mcpData?.servers) setMcps(normalizeStoredMcps(mcpData.servers));
          setMcpHydrated(true);
          void refreshMcpStatus('light');
        } catch { setMcpHydrated(true); }
      } catch {
        if (!disposed) {
          setApiUnavailable(true);
          setConfigHydrated(false);
        }
      }
    };
    void hydrate();
    const retryTimer = window.setInterval(() => { if (!hydrated) void hydrate(); }, 1500);
    return () => {
      disposed = true;
      window.clearInterval(retryTimer);
      if (eventSourceRecoveryTimerRef.current !== null) {
        window.clearTimeout(eventSourceRecoveryTimerRef.current);
        eventSourceRecoveryTimerRef.current = null;
      }
      eventSourceRef.current?.close();
      threadLoadGuardRef.current.dispose();
      sendMessageGuardRef.current.dispose();
    };
  }, [applyWebProviderState, hasStoredRunConfig, refreshBotStatus, refreshMcpStatus, refreshModelPresets, refreshProviders, refreshSkills, refreshThreads]);
  useEffect(() => {
    void refreshApprovals();
    const timer = window.setInterval(() => void refreshApprovals(), 2000);
    return () => window.clearInterval(timer);
  }, [refreshApprovals]);
  useEffect(() => {
    if (!configHydrated) return;
    // Do not persist the effective config while a thread override is active.
    // When the thread is cleared, retain the last known global snapshot.
    if (!threadId && !persistedThreadIdRef.current) {
      globalConfigRef.current = config;
    }
    persistedThreadIdRef.current = threadId;
    localStorage.setItem(RUN_CONFIG_STORAGE_KEY, JSON.stringify(globalConfigRef.current));
  }, [config, configHydrated, threadId]);
  useEffect(() => {
    if (!configHydrated) return;
    (window as unknown as { suanliziDesktop?: { menu?: { setLocale(locale: 'zh' | 'en'): Promise<void> } } })
      .suanliziDesktop?.menu?.setLocale(config.locale === 'zh' ? 'zh' : 'en')
      .catch(() => undefined);
  }, [config.locale, configHydrated]);
  const visualThemeMode = config.themeMode === 'system' ? systemTheme : config.themeMode;
  // ⚠️ 主题切换时同步 Electron 窗口背景色和原生标题栏覆盖色（--nx-bg 对齐）。
  // 禁止擅自删除，否则顶部标题栏和客户区会出现颜色断层。
  // 浏览器（5178）下 suanliziDesktop 不存在，调用自然跳过。
  // — English: sync the native window appearance with the app shell --nx-bg
  //   token; a no-op in the browser where the preload bridge is absent.
  useEffect(() => {
    // 非 CSS 消费者（终端配色、文件图标）读这两个信号判断当前主题，
    // 不能只依赖 .appShell 上的类。
    // — English: non-CSS consumers (terminal palette, file icons) read these.
    const root = document.documentElement;
    const shell = document.querySelector<HTMLElement>('.appShell');

    // 抑制过渡，让新配色在同一帧一次性落地；再于下一帧恢复，
    // 否则各子元素按各自曲线插值，中间帧会出现色块。
    // — English: suppress transitions so the new palette lands in one frame,
    // then restore them; otherwise per-element curves produce mid-frame blotches.
    const apply = () => {
      root.dataset.suanliziTheme = visualThemeMode;
      root.style.colorScheme = visualThemeMode;
      // 外观页的字号/密度档位通过根元素 data 属性下发，CSS 侧据此缩放。
      // — English: font size and density ride on the root element.
      root.dataset.fontScale = config.fontScale ?? 'normal';
      root.dataset.density = config.density ?? 'comfortable';
    };

    const switching = 'true';
    const previousShellSwitch = shell?.dataset.themeSwitching;
    if (shell) shell.dataset.themeSwitching = switching;
    root.dataset.themeSwitching = switching;
    apply();

    const restore = () => {
      delete root.dataset.themeSwitching;
      if (!shell) return;
      if (previousShellSwitch === undefined) delete shell.dataset.themeSwitching;
      else shell.dataset.themeSwitching = previousShellSwitch;
    };
    const raf = requestAnimationFrame(() => { requestAnimationFrame(restore); });

    const appearance = (window as unknown as {
      suanliziDesktop?: {
        appearance?: {
          setTheme(input: { source: RunConfig['themeMode']; resolved: 'light' | 'dark'; canvasColor?: string }): Promise<void>;
        };
      };
    }).suanliziDesktop?.appearance;
    if (appearance?.setTheme) {
      /* 把页面最终的画布底色发给主进程：原生窗口底色必须与它一致，
         否则 Windows 11 的 DWM 圆角裁切处会露出原生底色，形成一条色缝
         （深色下原生是 #18191b，页面可能是 #0d0f11 —— 两者都不相等）。
         — English: the native window background must match the page, or
           the DWM-rounded corners show a seam. */
      void appearance.setTheme({
        source: config.themeMode,
        resolved: visualThemeMode,
        canvasColor: resolveCanvasColor(root),
      })
        .catch(() => undefined);
    }
    return () => { cancelAnimationFrame(raf); restore(); };
  }, [config.themeMode, visualThemeMode, config.fontScale, config.density]);
  useEffect(() => {
    // 只从真实线程和当前选择恢复工作区；删除后不要再把旧根写回 localStorage。
    // — English: restore roots only from real threads/current selection; never resurrect deleted roots.
    const realRoots = compactWorkspaceRoots([config.workspaceRoot, ...threads.map((thread) => thread.workspaceRoot)]);
    setRememberedWorkspaceRoots((current) => {
      const keys = new Set(realRoots.map((root) => workspaceKey(root)));
      return saveRememberedWorkspaceRoots([...realRoots, ...current.filter((root) => keys.has(workspaceKey(root)))]);
    });
  }, [config.workspaceRoot, threads]);
  useEffect(() => {
    if (!mcpHydrated) return;
    void fetch('/api/mcp', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ servers: mcps }),
    })
      .then((response) => response.ok ? response.json() : null)
      .then((data: { statuses?: McpServerStatus[] } | null) => {
        if (data?.statuses) setMcpStatuses(data.statuses);
      })
      .catch((error) => {
        addEvent({
          kind: 'error',
          title: config.locale === 'zh' ? 'MCP 配置保存失败' : 'MCP config save failed',
          detail: error instanceof Error ? error.message : String(error),
          tone: 'danger',
        });
      });
  }, [addEvent, config.locale, mcpHydrated, mcps]);
  function scheduleTranscriptFollow(force = false): void {
    if (!force && !transcriptFollowRef.current.following) return;
    if (transcriptAutoScrollFrameRef.current !== null) return;
    transcriptAutoScrollFrameRef.current = requestAnimationFrame(() => {
      transcriptAutoScrollFrameRef.current = null;
      if (!transcriptFollowRef.current.following) return;
      // Virtuoso renders only the visible window; use its API to pin the last row
      // to the bottom instead of measuring scrollHeight directly.
      virtuosoRef.current?.scrollToIndex({
        index: transcriptGroupsRef.current.length - 1,
        align: 'end',
        behavior: 'auto',
      });
    });
  }
  useEffect(() => {
    if (!transcriptFollow.following) {
      if (transcriptAutoScrollFrameRef.current !== null) {
        cancelAnimationFrame(transcriptAutoScrollFrameRef.current);
        transcriptAutoScrollFrameRef.current = null;
      }
      return;
    }
    scheduleTranscriptFollow();
  }, [transcriptContentSignature, transcriptFollow.following]);
  useEffect(() => {
    return () => {
      if (transcriptAutoScrollFrameRef.current !== null) {
        cancelAnimationFrame(transcriptAutoScrollFrameRef.current);
        transcriptAutoScrollFrameRef.current = null;
      }
    };
  }, []);
  function handleTranscriptScrollElement(transcript: HTMLElement) {
    const expectedAnchor = transcriptContentAnchorRef.current;
    if (transcriptFollowRef.current.following && expectedAnchor !== null) {
      // A resize or streamed item can increase scrollHeight before rAF runs.
      // Ignore that content displacement; the scheduled rAF will re-anchor to
      // the exact follow gap.
      if (transcript.scrollHeight - transcript.scrollTop > expectedAnchor + 1) return;
    }
    const distanceFromBottom = transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight;
    const nextFollow = nextTranscriptFollowState({
      following: transcriptFollowRef.current.following,
      distanceFromBottom,
      source: 'user',
    });
    transcriptFollowRef.current = nextFollow;
    setTranscriptFollow(nextFollow);
  }
  function handleReturnToBottom() {
    const nextFollow = nextTranscriptFollowState({
      following: false,
      distanceFromBottom: 0,
      source: 'return-action',
    });
    transcriptFollowRef.current = nextFollow;
    setTranscriptFollow(nextFollow);
    scheduleTranscriptFollow(true);
  }
  useEffect(() => { resizeTextareaToContent(composerInputRef.current); }, [activeSlashOption, images.length, input]);
  /* 把输入框的高度量出来写进 --composer-h：「回到底部」按钮靠它让出
     输入框的位置，落在输入框正上方。工具条换行时高度会变，所以用
     ResizeObserver 跟着量。
     — Chinese: publish the composer's height so the return-to-bottom button
       can sit just above it; the tool row wraps, so observe it. */
  useEffect(() => {
    const grid = contentGridRef.current;
    if (!grid) return undefined;
    const sync = (): void => {
      const composer = grid.querySelector<HTMLElement>('.composer');
      if (!composer) return;
      grid.style.setProperty('--composer-h', `${Math.round(composer.getBoundingClientRect().height)}px`);
    };
    sync();
    const observer = new ResizeObserver(sync);
    const composer = grid.querySelector<HTMLElement>('.composer');
    if (composer) observer.observe(composer);
    return () => observer.disconnect();
  }, [threadId, workspaceView]);
  // 窄屏下窗口变宽时自动收起 sidebar 抽屉 — Chinese: auto-close sidebar drawer when resizing to wide
  useEffect(() => {
    function onResize() { if (window.innerWidth >= 768) setSidebarOpen(false); }
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  async function createConversation(workspaceRoot = config.workspaceRoot, conversationKind: 'chat' | 'project' = 'project') {
    setBusy(true);
    setStatus(t(config.locale, 'creating'));
    try {
      const runConfig = { ...runtimeConfigPayload(globalConfigRef.current) };
      if (conversationKind === 'chat') {
        runConfig.hasWorkspace = false;
        runConfig.workspaceRoot = '';
      } else {
        /* 必须把 workspaceRoot 写进 runConfig。
           旧代码只设 hasWorkspace，workspaceRoot 沿用 globalConfig 里上一个线程的值
           （通常为空），后端因此回退到默认 dataDir——表现为在 rag 工作区点
           「新建对话」却弹出了 D:\nexus。
           — English: assigning only hasWorkspace left workspaceRoot stale, so the
           server fell back to the default dataDir. */
        runConfig.workspaceRoot = workspaceRoot;
        runConfig.hasWorkspace = Boolean(workspaceRoot.trim());
        /* accessPolicy 内也镜像一份，否则权限判定仍指向旧工作区 */
        if (runConfig.accessPolicy) {
          runConfig.accessPolicy = { ...runConfig.accessPolicy, workspaceRoot };
        }
      }
      if (conversationKind === 'project') {
        setRememberedWorkspaceRoots((current) => rememberWorkspaceRoots(current, [workspaceRoot]));
      }
      const response = await fetch('/api/threads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: t(config.locale, 'untitled'), config: runConfig, conversationKind }),
      });
      const data = (await response.json()) as { thread: ThreadMeta };
      await refreshThreads();
      await loadThread(data.thread.threadId, loadThreadHooks);
      setStatus(t(config.locale, 'ready'));
    } finally { setBusy(false); }
  }
  async function createPlainConversation() {
    await createConversation('', 'chat');
  }
  async function createConversationWithWorkspacePicker() {
    if (busy) return;
    setStatus(workspacePickerStatus(config.locale));
    try {
      const workspaceRoot = await pickWorkspaceRoot(); if (!workspaceRoot) { setStatus(t(config.locale, 'ready')); return; }
      setRememberedWorkspaceRoots((current) => rememberWorkspaceRoots(current, [workspaceRoot]));
      await createConversation(workspaceRoot, 'project');
    } catch (error) {
      setDialog(workspacePickerNotice(config.locale, error)); setStatus(t(config.locale, 'ready'));
    }
  }
  async function forgetWorkspace(workspaceRoot: string) {
    const normalize = (value?: string | null) => (value ?? '').trim().replace(/[\\/]+$/, '').replace(/\\/g, '/').toLowerCase();
    const target = normalize(workspaceRoot);
    if (!target) return;
    const merged = new Map<string, ThreadMeta>();
    const addThread = (thread?: ThreadMeta | null, parentThreadId?: string) => {
      if (!thread?.threadId) return;
      const next = parentThreadId && !thread.parentThreadId ? { ...thread, parentThreadId } : thread;
      const current = merged.get(next.threadId);
      if (!current) {
        merged.set(next.threadId, next);
        return;
      }
      if (!current.parentThreadId && next.parentThreadId) {
        merged.set(next.threadId, { ...current, parentThreadId: next.parentThreadId });
      }
    };
    for (const thread of threads) addThread(thread);
    for (const child of threadChildren) addThread(child.thread);
    try {
      const response = await fetch('/api/threads');
      if (response.ok) {
        const data = await response.json() as { threads?: ThreadMeta[] };
        for (const thread of data.threads ?? []) addThread(thread);
      }
    } catch {
      // 列表接口失败时仍用本地已经加载的对话。
    }
    const known = threadsInWorkspace([...merged.values()], workspaceRoot);
    await Promise.all(known.map(async (thread) => {
      try {
        const response = await fetch(`/api/threads/${encodeURIComponent(thread.threadId)}/children?recursive=1`);
        if (!response.ok) return;
        const data = await response.json() as { children?: Array<{ thread?: ThreadMeta }> };
        for (const child of data.children ?? []) addThread(child.thread, thread.threadId);
      } catch {
        // 子线程接口失败时至少删除已经识别到的对话。
      }
    }));
    const affected = threadsInWorkspace([...merged.values()], workspaceRoot);
    const zh = config.locale === 'zh';
    const accepted = await requestDecisionDialog({
      title: zh ? '移除工作区' : 'Remove workspace',
      message: affected.length > 0
        ? (zh
          ? `将删除其中 ${affected.length} 个对话和本地记录，且不可撤销。`
          : `This deletes ${affected.length} chats and their local records. It cannot be undone.`)
        : (zh ? '此工作区没有对话，只会从列表中移除。' : 'This workspace has no chats. It will only be removed from the list.'),
      actionLabel: zh ? '移除' : 'Remove',
      cancelLabel: t(config.locale, 'cancel'),
      tone: 'danger',
    });
    if (!accepted) return;
    const previousThreads = threads;
    const previousThreadId = threadId;
    const previousWorkspaceRoot = config.workspaceRoot;
    const previousRemembered = rememberedWorkspaceRoots;
    const removedIds = new Set(affected.map((thread) => thread.threadId));
    const remaining = threads.filter((thread) => !removedIds.has(thread.threadId));
    setThreads(remaining);
    setRememberedWorkspaceRoots(forgetWorkspaceRoot(previousRemembered, workspaceRoot));
    const clearingCurrent = normalize(previousWorkspaceRoot) === target;
    if (clearingCurrent) {
      setConfig((current) => {
        globalConfigRef.current = { ...globalConfigRef.current, hasWorkspace: false, workspaceRoot: '' };
        return { ...current, hasWorkspace: false, workspaceRoot: '' };
      });
      try {
        await saveGlobalDefaults({ hasWorkspace: false, workspaceRoot: '' });
      } catch {
        // 后端不可达时本地仍会清空；refreshThreads 后全局 effect 不会再恢复旧根。
      }
    }
    if (removedIds.has(threadId)) {
      const nextThreadId = remaining[0]?.threadId ?? '';
      if (eventSourceRecoveryTimerRef.current !== null) {
        window.clearTimeout(eventSourceRecoveryTimerRef.current);
        eventSourceRecoveryTimerRef.current = null;
      }
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
      setBusy(false);
      setStatus(t(config.locale, 'idle'));
      resetWorkflowState();
      const nextThread = remaining.find((thread) => thread.threadId === nextThreadId);
      setWorkspaceView(isWorkflowProjectThread(nextThread) ? 'workflow' : 'chat');
      if (nextThreadId) {
        setThreadId(nextThreadId);
        setTurns([]);
        setItems([]);
        setThreadUsage(null);
        setEvents([]);
        void loadThread(nextThreadId, loadThreadHooks);
      } else {
        opsStartGenerationRef.current += 1;
        setThreadId('');
        setTurns([]);
        setItems([]);
        setThreadUsage(null);
        setEvents([]);
      }
    }
    try {
      await Promise.all(affected.map(async (thread) => {
        const response = await fetch(`/api/threads/${encodeURIComponent(thread.threadId)}`, { method: 'DELETE' });
        if (response.status === 404) return;
        if (!response.ok) throw new Error(zh ? '删除失败' : 'Delete failed');
      }));
      await refreshThreads();
      await refreshBotStatus();
    } catch (error) {
      setThreads(previousThreads);
      setRememberedWorkspaceRoots(saveRememberedWorkspaceRoots(previousRemembered));
      if (clearingCurrent) {
        setConfig((current) => {
          globalConfigRef.current = { ...globalConfigRef.current, hasWorkspace: true, workspaceRoot: previousWorkspaceRoot };
          return { ...current, hasWorkspace: true, workspaceRoot: previousWorkspaceRoot };
        });
      }
      if (previousThreadId) await loadThread(previousThreadId, loadThreadHooks);
      addEvent({
        kind: 'error',
        title: zh ? '移除工作区失败' : 'Remove workspace failed',
        detail: error instanceof Error ? error.message : String(error),
        tone: 'danger',
      });
    }
  }
  async function handleComposerTextPaste(file: File): Promise<void> {
    const text = await file.text();
    if (text.length > 1000) {
      const converted = await convertLongComposerText(text, file.name || 'pasted-text.txt');
      if (converted) {
        setInput('');
        saveComposerDraftText('');
        return;
      }
      setInput(text);
      saveComposerDraftText(text);
      return;
    }
    const next = input + (input && !input.endsWith(('\n')) ? '\n' : '') + text;
    setInput(next);
    saveComposerDraftText(next);
  }

  function handlePaste(event: React.ClipboardEvent<HTMLTextAreaElement>) {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        event.preventDefault();
        const file = item.getAsFile();
        if (!file) continue;
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = reader.result as string;
          appendComposerImages([{ name: file.name || `paste-${Date.now()}.png`, dataUrl }]);
        };
        reader.readAsDataURL(file);
      }
    }
    const textFile = Array.from(event.clipboardData?.files ?? []).find((file) => file.type.startsWith('text/') || /\.(?:txt|md|json|csv|ya?ml)$/i.test(file.name));
    if (textFile) {
      event.preventDefault();
      void handleComposerTextPaste(textFile);
    }
  }
  function addImageFiles(files: FileList | File[]) {
    for (const file of Array.from(files)) {
      if (composerAttachmentKind(file) !== 'image') continue;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result;
        if (typeof dataUrl !== 'string' || !dataUrl) return;
        appendComposerImages([{ name: file.name, dataUrl }]);
      };
      reader.readAsDataURL(file);
    }
  }
  function attachComposerFiles(files: FileList | File[]) {
    const images: File[] = [];
    let skippedBinary = false;
    for (const file of Array.from(files)) {
      const kind = composerAttachmentKind(file);
      if (kind === 'image') {
        images.push(file);
        continue;
      }
      const localPath = readLocalFilePath(file);
      if (localPath) {
        addWorkspaceFileToComposer(localPath);
        continue;
      }
      if (kind === 'text') {
        void handleComposerTextPaste(file);
        continue;
      }
      skippedBinary = true;
    }
    if (images.length > 0) addImageFiles(images);
    if (skippedBinary) {
      showToast(config.locale === 'zh' ? '有文件读不到本地路径，没有加入对话。' : 'Some files had no local path and were not added.');
    }
  }
  async function pickLocalComposerFiles(): Promise<boolean> {
    const picked = await pickComposerFiles();
    if (picked === null) return false;
    const images = picked.flatMap((file) => (
      file.dataUrl ? [{ name: file.name || 'image', dataUrl: file.dataUrl }] : []
    ));
    if (images.length > 0) appendComposerImages(images);
    for (const file of picked) {
      if (file.dataUrl) continue;
      addWorkspaceFileToComposer(file.path);
    }
    return true;
  }
  function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (!files) return;
    attachComposerFiles(files);
    event.target.value = '';
  }
  function handleDrop(event: React.DragEvent<HTMLElement>) {
    event.preventDefault();
    setDraggingImage(false);
    attachComposerFiles(event.dataTransfer.files);
  }
  function removeComposerTextFile(fileId: string) {
    const currentThreadId = threadIdRef.current;
    const next = composerTextFilesRef.current.filter((file) => file.id !== fileId);
    composerTextFilesRef.current = next;
    setComposerTextFiles(next);
    setComposerTextPreview((current) => current?.fileId === fileId ? null : current);
    if (!currentThreadId) return;
    void removeComposerDraftTextFile(currentThreadId, fileId).then((draft) => {
      if (threadIdRef.current !== currentThreadId) return;
      composerTextFilesRef.current = draft.textFiles;
      setComposerTextFiles(draft.textFiles);
    }).catch(() => undefined);
  }

  function removeImage(index: number) {
    const next = composerDraftImagesRef.current.filter((_, i) => i !== index);
    setImages(next);
    saveComposerDraftImages(next);
  }
  function requestDecisionDialog(options: Omit<Extract<AppDialogState, { kind: 'decision' }>, 'kind' | 'resolve'>) {
    return new Promise<boolean>((resolve) => {
      setDialog({ ...options, kind: 'decision', resolve });
    });
  }
  function requestTextDialog(options: Omit<Extract<AppDialogState, { kind: 'text' }>, 'kind' | 'resolve'>) {
    return new Promise<string | null>((resolve) => {
      setDialog({ ...options, kind: 'text', resolve });
    });
  }
  function selectExecutionMode(mode: ComposerExecutionMode): void {
    setExecutionMode(mode);
    if (mode !== 'goal') return;
    setConfig((current) => ({ ...current, ...HIGH_AUTONOMY_OVERRIDES }));
    // Goal 入口采用最高自治配置；Dynamic Workflow 的同一配置由思考档位单独控制。
    void saveThreadModelOverrides(HIGH_AUTONOMY_OVERRIDES);
  }

  function clearExecutionMode(): void {
    setExecutionMode('chat');
  }
  async function selectThinkingMode(next: ComposerThinkingMode): Promise<void> {
    setThinkingMode(next);
    const overrides = next === 'workflow'
      ? HIGH_AUTONOMY_OVERRIDES
      : { reasoningEffort: next };
    setConfig((current) => ({ ...current, ...overrides }));
    await saveThreadModelOverrides(overrides);
  }

  function reportExecutionEntryError(mode: 'goal' | 'workflow', reason: unknown): void {
    const label = mode === 'goal'
      ? (config.locale === 'zh' ? 'Goal 创建失败' : 'Failed to create Goal')
      : (config.locale === 'zh' ? 'Dynamic Workflow 创建失败' : 'Failed to create Dynamic Workflow');
    const detail = reason instanceof Error ? reason.message : String(reason);
    setStatus(detail);
    showToast(detail);
    addEvent({ kind: 'error', title: label, detail, tone: 'danger' });
  }

  function reportThinkingModeError(reason: unknown): void {
    const detail = reason instanceof Error ? reason.message : String(reason);
    addEvent({
      kind: 'error',
      title: config.locale === 'zh' ? '思考程度保存失败' : 'Failed to save thinking level',
      detail,
      tone: 'warning',
    });
  }

  async function submitExecutionMode(
    mode: ComposerExecutionMode,
    rawObjective: string,
    attachments?: { fileReferences?: string[]; imageNames?: string[] },
  ): Promise<boolean> {
    const fileReferences = attachments?.fileReferences ?? composerFileReferences;
    let objective = mergeComposerFileReferences(rawObjective, fileReferences);
    if (!objective.trim()) return true;
    if ((mode === 'chat' || mode === 'plan') && !fileReferences.length && rawObjective.trim().length > 1000) {
      const converted = await convertLongComposerText(rawObjective.trim());
      if (converted) {
        const textFile = composerTextFilesRef.current.at(-1);
        if (!textFile) return false;
        setInput('');
        saveComposerDraftText('');
        objective = `@${textFile.path} `;
        setComposerTextPreview(null);
      }
    }
    const sentTextFile = /^@(?:.*)\/draft-attachments\/([^/]+)\/text\/[^/]+\.txt\s*$/.exec(objective.trim());
    const sentTextFileId = sentTextFile?.[1];

    if (mode === 'chat') {
      await sendMessage(sendMessageHooks, objective);
      if (sentTextFileId) {
        const threadIdForCleanup = threadIdRef.current;
        if (threadIdForCleanup) await removeComposerDraftTextFile(threadIdForCleanup, sentTextFileId).catch(() => undefined);
        composerTextFilesRef.current = composerTextFilesRef.current.filter((item) => item.id !== sentTextFileId);
        setComposerTextFiles(composerTextFilesRef.current);
      }
      setComposerFileReferences([]);
      return true;
    }
    if (mode === 'plan') {
      await sendMessage(sendMessageHooks, modeInstructionFor('plan', config.locale), objective);
      if (sentTextFileId) {
        const threadIdForCleanup = threadIdRef.current;
        if (threadIdForCleanup) await removeComposerDraftTextFile(threadIdForCleanup, sentTextFileId).catch(() => undefined);
        composerTextFilesRef.current = composerTextFilesRef.current.filter((item) => item.id !== sentTextFileId);
        setComposerTextFiles(composerTextFilesRef.current);
      }
      setComposerFileReferences([]);
      return true;
    }
    if (mode === 'ops') {
      return startOpsTask('ops', objective, attachments);
    }

    if (mode === 'goal' && (attachments?.imageNames?.length ?? 0) > 0) {
      const message = config.locale === 'zh'
        ? 'Goal 当前不支持图片作为任务上下文。请移除图片后提交，或先在对话中说明图片内容。'
        : 'Goal does not yet support images as task context. Remove the images or describe the image in chat first.';
      setStatus(message);
      showToast(message);
      return false;
    }

    const targetThreadId = threadIdRef.current;
    if (!targetThreadId) {
      const message = config.locale === 'zh'
        ? '请先打开一个会话，再创建 Goal。'
        : 'Open a conversation before creating a Goal.';
      setStatus(message);
      showToast(message);
      return false;
    }

    setActionBusy(true);
    try {
      const task = await createTask({
        threadId: targetThreadId,
        objective,
        acceptanceCriteria: [],
        entryMode: 'goal',
      });
      await startTask(task.id);
      setStatus(config.locale === 'zh' ? 'Goal 已启动' : 'Goal started');
      setInput('');
      setComposerFileReferences([]);
      setImages([]);
      clearComposerDraftNow(targetThreadId);
      setTaskCenterOpen(true);
      return true;
    } catch (reason) {
      reportExecutionEntryError(mode, reason);
      return false;
    } finally {
      setActionBusy(false);
    }
  }

  async function submitDynamicWorkflow(
    rawObjective: string,
    attachments?: { fileReferences?: string[]; imageNames?: string[] },
  ): Promise<boolean> {
    const objective = mergeComposerFileReferences(rawObjective, attachments?.fileReferences ?? []);
    if (!objective.trim()) return true;
    if (attachments?.imageNames?.length) {
      clearComposerDraftNow(threadIdRef.current);
      const message = config.locale === 'zh'
        ? 'Dynamic Workflow 当前不支持图片作为任务上下文。请先在对话中说明图片内容。'
        : 'Dynamic Workflow does not yet support images as task context. Describe the image in chat first.';
      setStatus(message);
      showToast(message);
      return false;
    }
    const targetThreadId = threadIdRef.current;
    if (!targetThreadId) {
      const message = config.locale === 'zh'
        ? '请先打开一个会话，再创建 Dynamic Workflow。'
        : 'Open a conversation before creating a Dynamic Workflow.';
      setStatus(message);
      showToast(message);
      return false;
    }

    setActionBusy(true);
    try {
      const task = await createTask({
        threadId: targetThreadId,
        objective,
        acceptanceCriteria: [],
        entryMode: executionMode === 'goal' ? 'goal' : 'workflow',
      });
      let goalRunId: string | undefined;
      if (executionMode === 'goal') {
        const started = await startTask(task.id);
        goalRunId = started.run?.id;
        if (!goalRunId) throw new Error('Goal 启动响应缺少 Goal Run');
      }
      // Dynamic Workflow 只生成待审阅脚本；批准和执行必须由任务中心完成。
      await proposeWorkflowRun(task.id, {
        objective,
        proposedScript: createInitialWorkflowScript(objective),
        ...(goalRunId ? { goalRunId } : {}),
      });
      setStatus(executionMode === 'goal'
        ? (config.locale === 'zh' ? 'Goal × Dynamic Workflow 等待审阅' : 'Goal × Dynamic Workflow awaits review')
        : (config.locale === 'zh' ? 'Dynamic Workflow 等待审阅' : 'Dynamic Workflow awaits review'));
      setInput('');
      setComposerFileReferences([]);
      setImages([]);
      setTaskCenterOpen(true);
      return true;
    } catch (reason) {
      reportExecutionEntryError('workflow', reason);
      return false;
    } finally {
      setActionBusy(false);
    }
  }

  async function runSlashCommand(command: SlashCommand, attachments?: { fileReferences?: string[]; imageNames?: string[] }) {
    switch (command.kind) {
      case 'skills.list':
        /* 清掉 activeSlashOption，否则 slashVisible 为 false，列表不会打开。 */
        setActiveSlashOption(null);
        setInput('/skills ');
        window.requestAnimationFrame(() => composerInputRef.current?.focus());
        return;
      case 'skills.add':
        {
          /* 参数已消费，命令码不该继续留在输入框里。 */
          setActiveSlashOption(null);
          setInput('');
          const installTargets = extractGitHubSkillInstallUrls(command.args);
          if (installTargets.length > 0) {
            await installSkillsFromGitHub(installTargets, command.args);
          } else {
            await createSkillDraft(command.args);
          }
        }
        return;
      case 'mcp.list':
        setActiveSlashOption(null);
        setInput('/mcp ');
        window.requestAnimationFrame(() => composerInputRef.current?.focus());
        return;
      case 'mcp.add':
        setActiveSlashOption(null);
        setInput('');
        setActionBusy(true);
        try {
          const { draft, sourceError } = await resolveMcpDraftFromInput(command.args);
          setPendingMcpDraft(draft);
          setSettingsOpen(true);
          if (sourceError) addEvent({ kind: 'config', title: config.locale === 'zh' ? 'MCP 来源读取失败' : 'MCP source read failed', detail: sourceError, tone: 'warning' });
        } finally {
          setActionBusy(false);
        }
        return;
      case 'web_search.mode':
        setWebSearchMode(command.mode);
        setInput('');
        return;
      case 'compact':
        setInput('');
        if (threadId && !busy && !actionBusy) await threadAction(sendMessageHooks, 'compact');
        return;
      case 'ops':
        selectExecutionMode('ops');
        if (!command.args.trim()) {
          setInput('');
          window.requestAnimationFrame(() => composerInputRef.current?.focus());
          return true;
        }
        return submitExecutionMode('ops', command.args, attachments);
      case 'goal':
        selectExecutionMode('goal');
        if (!command.args.trim()) {
          setInput('');
          window.requestAnimationFrame(() => composerInputRef.current?.focus());
          return true;
        }
        return submitExecutionMode('goal', command.args, attachments);
      case 'workflow':
        void selectThinkingMode('workflow').catch(reportThinkingModeError);
        if (!command.args.trim()) {
          setInput('');
          window.requestAnimationFrame(() => composerInputRef.current?.focus());
          return true;
        }
        return submitDynamicWorkflow(command.args, attachments);
      case 'task.mode':
        if (command.mode === 'plan') {
          selectExecutionMode('plan');
          if (!command.args.trim()) {
            setInput('');
            window.requestAnimationFrame(() => composerInputRef.current?.focus());
            return true;
          }
          return submitExecutionMode('plan', command.args, attachments);
        }
        if (!command.args.trim()) {
          setActiveSlashOption(null);
          setInput(`/${command.mode} `);
          window.requestAnimationFrame(() => composerInputRef.current?.focus());
          return;
        }
        await sendMessage(sendMessageHooks, modeInstructionFor(command.mode, config.locale), command.args);
        return;
      case 'none':
        return;
    }
  }
  function selectSlashOption(option: PaletteOption) {
    if (option.action === 'insert_skill') {
      setActiveSlashOption(null);
      setInput(`$${option.skillName} `);
      window.requestAnimationFrame(() => {
        composerInputRef.current?.focus();
        composerInputRef.current?.setSelectionRange(option.skillName.length + 2, option.skillName.length + 2);
      });
      return;
    }
    if (option.action === 'enable_mcp') {
      const selected = mcps.find((mcp) => mcp.id === option.mcpId);
      setMcps((current) => current.map((mcp) => (
        mcp.id === option.mcpId ? { ...mcp, enabled: true } : mcp
      )));
      setActiveSlashOption(null);
      setInput('');
      addEvent({
        kind: 'config',
        title: config.locale === 'zh' ? 'MCP 已启用' : 'MCP enabled',
        detail: selected?.name ?? option.title,
        tone: 'success',
      });
      return;
    }
    if (option.id === 'plan' || option.id === 'goal' || option.id === 'workflow' || option.id === 'ops') {
      setActiveSlashOption(null);
      setInput('');
      void runSlashCommand(parseSlashCommand(option.command));
      return;
    }
    /* /usage：只在底部展开缓存/上下文面板，不发送消息。
       旧实现把 usageStrip 常驻显示在输入框下方，占空间又一直碍眼。 */
    if (option.id === 'usage' || option.id === 'usage-cache' || option.id === 'usage-context') {
      setUsagePanelVisible(true);
      setActiveSlashOption(null);
      setInput('');
      window.requestAnimationFrame(() => composerInputRef.current?.focus());
      return;
    }
    if (option.command.endsWith(' ')) {
      setActiveSlashOption(option);
      setInput('');
      window.requestAnimationFrame(() => composerInputRef.current?.focus());
      return;
    }
    /* 续填型命令（/skills、/mcp）：runSlashCommand 会把输入框填成
       '/skills ' 之类的形式让列表接管。必须同时清掉 activeSlashOption，
       否则 slashVisible 里的 !activeSlashOption 会把列表整个关掉，
       表现就是「选完列表消失、只剩一个命令码」。
       — English: these commands hand the input box to the list, so the stale
       activeSlashOption has to be cleared or the list stays hidden. */
    if (option.id === 'skills' || option.id === 'mcp') {
      setActiveSlashOption(null);
      void runSlashCommand(parseSlashCommand(option.command));
      return;
    }
    setInput('');
    void runSlashCommand(parseSlashCommand(option.command));
  }
  async function submitComposer(): Promise<boolean> {
    if (workspaceView === 'workflow') {
      const goal = input.trim();
      if (!goal) return true;
      setInput('');
      setStatus(config.locale === 'zh' ? '正在更新工作流' : 'Updating workflow');
      await requestWorkflowPlan(goal);
      setStatus(t(config.locale, 'idle'));
      return true;
    }
    if (activeSlashOption) {
      if (!input.trim()) return true;
      const command = parseSlashCommand(activeSlashOption.command + input);
      setActiveSlashOption(null);
      return (await runSlashCommand(command, { fileReferences: composerFileReferences, imageNames: images.map((image) => image.name) })) !== false;
    }
    if (input.trim().startsWith('/')) {
      const command = parseSlashCommand(input);
      if (command.kind !== 'none') {
        return (await runSlashCommand(command, { fileReferences: composerFileReferences, imageNames: images.map((image) => image.name) })) !== false;
      }
    }
    if (slashVisible && images.length === 0 && composerFileReferences.length === 0) {
      if (filteredSlashOptions.length > 0) {
        const exactOption = filteredSlashOptions.find((option) => option.command.trim() === input.trim());
        selectSlashOption(exactOption ?? filteredSlashOptions[0]);
        return true;
      }
      const command = parseSlashCommand(input);
      if (command.kind !== 'none') {
        return (await runSlashCommand(command, { fileReferences: composerFileReferences, imageNames: images.map((image) => image.name) })) !== false;
      }
    }
    if (thinkingMode === 'workflow') {
      return submitDynamicWorkflow(input, {
        fileReferences: composerFileReferences,
        imageNames: images.map((image) => image.name),
      });
    }
    return submitExecutionMode(executionMode, input, {
      fileReferences: composerFileReferences,
      imageNames: images.map((image) => image.name),
    });
  }
  function setWebSearchMode(mode: WebSearchMode) {
    setConfig((current) => ({ ...current, webSearchMode: mode }));
    addEvent({
      kind: 'config',
      title: config.locale === 'zh' ? '联网搜索模式' : 'Web search mode',
      detail: mode,
      tone: 'success',
    });
  }
  
  
  
  
  function saveComposerDraftText(text: string): void {
    if (composerDraftTextTimerRef.current !== null) window.clearTimeout(composerDraftTextTimerRef.current);
    composerDraftTextTimerRef.current = window.setTimeout(() => {
      composerDraftTextTimerRef.current = null;
      const currentThreadId = threadIdRef.current;
      if (!currentThreadId) return;
      void patchComposerDraft(currentThreadId, { text }).catch(() => undefined);
    }, 300);
  }

  function clearComposerDraftNow(threadId: string | undefined): void {
    if (composerDraftTextTimerRef.current !== null) {
      window.clearTimeout(composerDraftTextTimerRef.current);
      composerDraftTextTimerRef.current = null;
    }
    const currentThreadId = threadId || threadIdRef.current;
    if (!currentThreadId) return;
    composerDraftImagesRef.current = [];
    composerDraftFileReferencesRef.current = [];
    composerTextFilesRef.current = [];
    setComposerTextFiles([]);
    setComposerTextPreview(null);
    void clearComposerDraftRemote(currentThreadId).catch(() => undefined);
  }

  async function openComposerTextFile(file: ComposerTextFile): Promise<void> {
    const currentThreadId = threadIdRef.current;
    if (!currentThreadId) return;
    try {
      const content = await fetchComposerDraftText(currentThreadId, file.id);
      setComposerTextPreview({ fileId: file.id, name: file.name, content });
    } catch {
      setComposerTextPreview({ fileId: file.id, name: file.name, content: config.locale === 'zh' ? '无法读取草稿文本。' : 'Unable to load draft text.' });
    }
  }

  async function convertLongComposerText(text: string, name = 'pasted-text.txt'): Promise<boolean> {
    const currentThreadId = threadIdRef.current;
    if (!currentThreadId) return false;
    try {
      const draft = await saveComposerDraftTextFile(currentThreadId, { name, content: text });
      setComposerTextFiles(draft.textFiles);
      composerTextFilesRef.current = draft.textFiles;
      return true;
    } catch {
      return false;
    }
  }

  function appendComposerImages(added: ComposerImage[]): void {
    const next = [...composerDraftImagesRef.current, ...added];
    saveComposerDraftImages(next);
  }

  function saveComposerDraftImages(next: ComposerImage[]): void {
    composerDraftImagesRef.current = next;
    const currentThreadId = threadIdRef.current;
    if (!currentThreadId) return;
    void patchComposerDraft(currentThreadId, { images: next }).then((draft) => {
      if (threadIdRef.current === currentThreadId) setImages(draft.images.map((image) => ({ name: image.name, dataUrl: image.url, draftId: image.id })));
    }).catch(() => undefined);
  }

  function saveComposerDraftFileReferences(next: string[]): void {
    composerDraftFileReferencesRef.current = next;
    const currentThreadId = threadIdRef.current;
    if (!currentThreadId) return;
    void patchComposerDraft(currentThreadId, { fileReferences: next }).catch(() => undefined);
  }

  async function submitAgentDecision(response: AgentDecisionResponse) {
    if (!threadId || !pendingDecision) return;
    try {
      const result = await fetch(`/api/threads/${encodeURIComponent(threadId)}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(response),
      });
      if (!result.ok) {
        const data = (await result.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? 'Decision request is no longer pending');
      }
      setStatus(config.locale === 'zh' ? '继续执行中' : 'Continuing');
    } catch (error) {
      addEvent({
        kind: 'error',
        title: config.locale === 'zh' ? '决策提交失败' : 'Decision failed',
        detail: error instanceof Error ? error.message : String(error),
        tone: 'danger',
      });
      await reloadThreadSnapshot(threadId);
    }
  }
  async function decideApproval(
    requestId: string,
    approved: boolean,
    temporaryScope: TemporaryAccessScope = 'tool_call',
    persistentScope?: PersistentAccessScope,
  ) {
    try {
      const response = await fetch(`/api/approvals/${requestId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approved,
          reason: approved ? 'approved from web' : 'denied from web',
          temporaryScope,
          persistentScope,
        }),
      });
      if (response.ok) {
        setPendingApprovals((current) => current.filter((item) => item.requestId !== requestId));
        return;
      }
      await refreshApprovals();
      addEvent({
        kind: 'approval',
        title: config.locale === 'zh' ? '授权已失效' : 'Approval expired',
        detail: config.locale === 'zh' ? '该请求已结束，请重新发起操作。' : 'This request has ended. Run the operation again.',
        tone: 'warning',
      });
    } catch {
      await refreshApprovals();
      addEvent({
        kind: 'approval',
        title: config.locale === 'zh' ? '授权提交失败' : 'Approval failed',
        detail: config.locale === 'zh' ? '无法提交授权决定。' : 'The approval decision could not be submitted.',
        tone: 'danger',
      });
    }
  }
  function rollbackToTurn(turnId: string) {
    if (turnId !== latestRollbackTurnId) return;
    const count = rollbackCountForTurn(turnId, turns, items);
    const userText = items.find((item) => item.type === 'user_message' && item.turnId === turnId)?.text;
    if (userText) {
      setInput(userText);
      window.requestAnimationFrame(() => {
        composerInputRef.current?.focus();
        resizeTextareaToContent(composerInputRef.current);
      });
    }
    void threadAction(sendMessageHooks, 'rollback', count);
  }
  async function regenerateFromTurn(turnId: string) {
    if (!threadId || busy || actionBusy || turnId !== latestRollbackTurnId) return;
    const userText = items.find((item) => item.type === 'user_message' && item.turnId === turnId)?.text?.trim();
    if (!userText) return;
    const count = rollbackCountForTurn(turnId, turns, items);
    const regenerateConfig = { ...threadApiConfig };
    setActionBusy(true);
    try {
      const response = await fetch(`/api/threads/${threadId}/rollback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: threadApiConfig, count }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error ?? 'Rollback failed');
      addEvent({
        kind: 'rollback',
        title: config.locale === 'zh' ? '正在重新回答' : 'Regenerating response',
        detail: config.locale === 'zh' ? '已回退最近一轮，正在重新发送。' : 'Rolled back the latest turn and is sending it again.',
        tone: 'success',
      });
      await loadThread(threadId, loadThreadHooks);
      setActionBusy(false);
      await sendMessage(sendMessageHooks, undefined, userText, { imagesOverride: [], clearComposerImages: false, configOverride: regenerateConfig });
    } catch (error) {
      addEvent({
        kind: 'error',
        title: config.locale === 'zh' ? '重新回答失败' : 'Regenerate failed',
        detail: error instanceof Error ? error.message : String(error),
        tone: 'danger',
      });
    } finally {
      setActionBusy(false);
    }
  }
  async function branchFromTurn(turnId: string) {
    if (!threadId) return;
    const index = turns.findIndex((turn) => turn.turnId === turnId);
    const trailingTurns = index >= 0 ? Math.max(0, turns.length - index - 1) : 0;
    setBusy(true);
    try {
      const forkResponse = await fetch(`/api/threads/${threadId}/fork`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: threadApiConfig }),
      });
      const forkData = await forkResponse.json() as { thread?: ThreadMeta };
      const nextThreadId = forkData.thread?.threadId;
      if (!forkResponse.ok || !nextThreadId) throw new Error('Fork failed');
      if (trailingTurns > 0) {
        await fetch(`/api/threads/${nextThreadId}/rollback`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ count: trailingTurns }),
        });
      }
      await refreshThreads();
      await loadThread(nextThreadId, loadThreadHooks);
      addEvent({
        kind: 'fork',
        title: actionTitle('fork', config.locale),
        detail: config.locale === 'zh' ? '已从这条回复创建分支对话。' : 'A branch was created from this reply.',
        tone: 'success',
      });
    } catch (error) {
      addEvent({
        kind: 'error',
        title: config.locale === 'zh' ? '分支失败' : 'Branch failed',
        detail: error instanceof Error ? error.message : String(error),
        tone: 'danger',
      });
    } finally {
      setBusy(false);
    }
  }
  async function copyMessage(text: string) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast(config.locale === 'zh' ? '已复制到剪贴板' : 'Copied to clipboard');
      addEvent({
        kind: 'copy',
        title: config.locale === 'zh' ? '已复制' : 'Copied',
        detail: config.locale === 'zh' ? '消息内容已复制到剪贴板。' : 'Message copied to clipboard.',
        tone: 'success',
      });
    } catch (error) {
      addEvent({
        kind: 'error',
        title: config.locale === 'zh' ? '复制失败' : 'Copy failed',
        detail: error instanceof Error ? error.message : String(error),
        tone: 'danger',
      });
    }
  }
  // 中文注释：点击工具条目"预览"按钮 → 切换右侧栏到文件标签并驱动预览
  // — Chinese: clicking "preview" on a tool item switches the right panel to Files tab and drives preview
  function previewFileFromItem(path: string) {
    if (!path) return;
    if (!revealRightPaneForThread('files')) return;
    setPreviewRequest({ path, threadId: threadId || undefined, pin: true, openedBy: 'user', nonce: Date.now() });
  }
  // 中文注释：点击命令块"终端"按钮 → 打开右侧命令终端面板实时观看该命令输出
  // — Chinese: clicking "Terminal" on a command block opens the right command-terminal pane
  function previewCommandInWorkbench(itemId: string) {
    if (!itemId || !hasActiveThread) return;
    revealRightPaneForThread('standard');
    openCommandTerminalRef.current?.(itemId);
  }
  function addWorkspaceFileToComposer(path: string) {
    const normalized = path.trim();
    if (!normalized) return;
    if (composerDraftFileReferencesRef.current.includes(normalized)) return;
    const next = [...composerDraftFileReferencesRef.current, normalized];
    setComposerFileReferences(next);
    saveComposerDraftFileReferences(next);
    window.requestAnimationFrame(() => composerInputRef.current?.focus());
  }
  // 中文注释：点击工具条目"打开"按钮 → 调用 Tauri 在系统编辑器中打开
  // — Chinese: clicking "open" on a tool item invokes Tauri to open in system editor
  async function openFileFromItem(path: string) {
    if (!path) return;
    const ok = await openInSystemEditor(path);
    if (!ok) {
      showToast(config.locale === 'zh' ? '无法打开文件，仅桌面端支持。' : 'Unable to open file (desktop only).');
    }
  }
  /* 意外中断恢复：探测驱动，而不是从 turn 状态推导。
   *
   *  关键约束：服务端不在发消息路径上改写状态（那会吞掉用户消息，见
   *  server.ts 的 409 分支），所以这里不能用 turns[].status === 'interrupted'
   *  判定。改为挂载/切换线程时问一次 GET /state：它会识别「runtime 声称在
   *  跑但本进程已无活动任务」的僵尸，并把 checkpoint 收敛成终态，正好拔掉
   *  后续 409 的根因。
   *  只有「继续本次」和「关闭」两个动作——「永久」需要真持久化偏好，
   *  在没有之前不摆一个点了不生效的按钮。
   *  — English: probe-driven via the existing /state endpoint, which detects
   *  zombies and converges the checkpoint. */
  const [staleTurnId, setStaleTurnId] = useState<string | null>(null);
  const [resumeBannerDismissedFor, setResumeBannerDismissedFor] = useState<string | null>(null);

  useEffect(() => {
    if (!hasActiveThread || !threadId || workspaceView !== 'chat') {
      setStaleTurnId(null);
      return;
    }
    let cancelled = false;
    void probeThreadHealth(threadId).then((health) => {
      if (cancelled) return;
      setStaleTurnId(health?.stale ? health.turnId ?? 'stale' : null);
    });
    return () => { cancelled = true; };
  }, [hasActiveThread, threadId, workspaceView, busy]);

  const showResumeBanner = Boolean(
    hasActiveThread
    && staleTurnId
    && staleTurnId !== resumeBannerDismissedFor
    && !busy
    && workspaceView === 'chat'
  );
  const handleResumeInterruption = useCallback(async () => {
    if (!threadId) return;
    setResumeBannerDismissedFor(staleTurnId ?? 'dismissed');
    try {
      const response = await fetch(`/api/threads/${encodeURIComponent(threadId)}/resume-running`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(typeof data.error === 'string' ? data.error : `HTTP ${response.status}`);
      }
      setStaleTurnId(null);
      setStatus(config.locale === 'zh' ? '正在继续回复' : 'Resuming reply');
      useComposerStore.getState().setBusy(true);
      addEvent({
        kind: 'agent',
        title: config.locale === 'zh' ? '已继续回复' : 'Reply resumed',
        detail: '',
        tone: 'success',
      });
    } catch (error) {
      addEvent({
        kind: 'error',
        title: config.locale === 'zh' ? '继续失败' : 'Resume failed',
        detail: error instanceof Error ? error.message : String(error),
        tone: 'danger',
      });
    }
  }, [threadId, staleTurnId, config.locale]);
  async function deleteConversation(id: string) {
    if (!id) return;
    const accepted = await requestDecisionDialog({
      title: t(config.locale, 'deleteConversation'),
      message: config.locale === 'zh' ? '此操作会删除这个对话和本地记录。' : 'This will delete the chat and its local records.',
      actionLabel: t(config.locale, 'remove'),
      cancelLabel: t(config.locale, 'cancel'),
      tone: 'danger',
    });
    if (!accepted) return;
    const previousThreads = threads;
    const previousThreadId = threadId;
    const nextState = optimisticDeleteThread(threads, id, threadId);
    setThreads(nextState.threads);
    if (id === threadId) {
      if (eventSourceRecoveryTimerRef.current !== null) {
        window.clearTimeout(eventSourceRecoveryTimerRef.current);
        eventSourceRecoveryTimerRef.current = null;
      }
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
      setBusy(false);
      setStatus(t(config.locale, 'idle'));
      resetWorkflowState();
      const nextThread = nextState.threads.find((thread) => thread.threadId === nextState.nextThreadId);
      setWorkspaceView(isWorkflowProjectThread(nextThread) ? 'workflow' : 'chat');
      if (nextState.nextThreadId) {
        setThreadId(nextState.nextThreadId);
        setTurns([]);
        setItems([]);
        setThreadUsage(null);
        setEvents([]);
        void loadThread(nextState.nextThreadId, loadThreadHooks);
      } else {
        opsStartGenerationRef.current += 1;
        setThreadId('');
        setTurns([]);
        setItems([]);
        setThreadUsage(null);
        setEvents([]);
      }
    }
    try {
      const response = await fetch(`/api/threads/${id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Delete failed');
      await refreshThreads();
      await refreshBotStatus();
    } catch (error) {
      setThreads(previousThreads);
      if (previousThreadId) {
        await loadThread(previousThreadId, loadThreadHooks);
      }
      addEvent({
        kind: 'error',
        title: config.locale === 'zh' ? '删除失败' : 'Delete failed',
        detail: error instanceof Error ? error.message : String(error),
        tone: 'danger',
      });
    }
  }
  async function renameConversation(id: string, title: string) {
    const response = await fetch(`/api/threads/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title }) });
    const data = (await response.json().catch(() => ({}))) as { thread?: ThreadMeta; error?: string };
    if (!response.ok || !data.thread) throw new Error(data.error ?? 'Rename failed');
    setThreads((current) => current.map((thread) => thread.threadId === id ? data.thread! : thread));
  }
  async function toggleThreadMemoryExcluded(excluded: boolean) {
    if (!threadId) return;
    const response = await fetch(`/api/threads/${threadId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tags: { memoryExcluded: excluded ? 'true' : 'false' } }),
    });
    const data = (await response.json().catch(() => ({}))) as { thread?: ThreadMeta; error?: string };
    if (!response.ok || !data.thread) {
      addEvent({
        kind: 'error',
        title: config.locale === 'zh' ? '记忆设置失败' : 'Memory setting failed',
        detail: data.error ?? 'Unable to update thread memory setting',
        tone: 'danger',
      });
      return;
    }
    setThreads((current) => current.map((thread) => thread.threadId === threadId ? data.thread! : thread));
  }
  // P2.3 拆分：requestModelPresetName 单独询问名称，saveModelPreset 只负责 POST
  
  
  
  
  
  
  
  
  
  
  
  const shortcutThemeMode = resolveThemeShortcutMode(config.themeMode);
  const themeShortcutLabel = shortcutThemeMode === 'dark'
    ? (config.locale === 'zh' ? '深色' : 'Dark')
    : (config.locale === 'zh' ? '浅色' : 'Light');
  const themeShortcutTitle = config.locale === 'zh'
    ? `主题：${themeShortcutLabel}，点击切换`
    : `Theme: ${themeShortcutLabel}. Click to switch`;
  const themeShortcutIcon = shortcutThemeMode === 'dark' ? 'moon' : 'sun';
  return (
    <main className={[
      'appShell',
      `theme-${shortcutThemeMode}`,
      `theme-source-${config.themeMode}`,
      sidebarCollapsed ? 'sidebarCollapsed' : '',
    ].filter(Boolean).join(' ')}
    style={{
      /* 壳层栅格与 base.css 的 main.appShell 同值：左栏 236px / 折叠 58px，
         行高 minmax(0,1fr) 防止内容把行撑大溢出视口。内联是给同值的冗余锁。 */
      gridTemplateColumns: sidebarCollapsed
        ? '58px minmax(0, 1fr)'
        : '236px minmax(0, 1fr)',
      gridTemplateRows: 'minmax(0, 1fr)',
      }}>
      {apiUnavailable ? (
        <div className="apiUnavailableNotice" role="status">
          <span>{config.locale === 'zh' ? 'API 正在启动或暂时不可用，界面会自动重试。' : 'The API is starting or temporarily unavailable. Retrying automatically.'}</span>
          <button type="button" onClick={() => window.location.reload()}>{config.locale === 'zh' ? '立即重试' : 'Retry now'}</button>
        </div>
      ) : null}
      {/* 窄屏 sidebar scrim 遮罩 — Chinese: narrow sidebar scrim */}
      <button type="button" className={`sidebarScrim${sidebarOpen ? ' mobileOpen' : ''}`} aria-label={config.locale === 'zh' ? '关闭侧栏' : 'Close sidebar'} onClick={() => setSidebarOpen(false)} />
      <aside className={[sidebarCollapsed ? 'conversationPane collapsed' : 'conversationPane', sidebarOpen ? 'mobileOpen' : ''].filter(Boolean).join(' ')}>
        <WorkspaceThreadList
          activeThreadId={threadId} busy={busy} currentWorkspaceRoot={config.workspaceRoot} locale={config.locale}
          rememberedRoots={rememberedWorkspaceRoots} runningTurnIds={runningTurnIds} searchQuery={threadFilter}
          sidebarCollapsed={sidebarCollapsed} threads={threads} weixinActiveThreadId={botConfig?.weixin.activeThreadId ?? ''} dingtalkActiveThreadId={botConfig?.dingtalk.activeThreadId ?? ''}
          onCreatePlainChat={() => void createPlainConversation()}
          onCreateInWorkspace={(workspaceRoot) => void createConversation(workspaceRoot, 'project')} onDeleteThread={(id) => void deleteConversation(id)}
          onCreateWorkflowProject={createWorkflowProjectDraft}
          onForgetWorkspace={(workspaceRoot) => { void forgetWorkspace(workspaceRoot); }}
          onOpenSettings={() => { setSettingsOpen(true); setSidebarOpen(false); }}
          onPickWorkspace={() => void createConversationWithWorkspacePicker()}
          onRenameThread={renameConversation}
          onSearchQueryChange={setThreadFilter} onSelectThread={(id) => { selectThreadFromSidebar(id); setSidebarOpen(false); }}
          onToggleSidebar={() => setSidebarCollapsed((value) => !value)}
          onToggleTheme={() => setConfig((current) => ({ ...current, themeMode: nextThemeMode(current.themeMode) }))}
          themeShortcutTitle={themeShortcutTitle}
        />
      </aside>
      <section
        className={[
          'workspace',
          showRightPane ? '' : 'rightPaneHidden',
          isWorkflowView ? 'workflowSplit' : '',
        ].filter(Boolean).join(' ')}
      >
        <header className="topbar">
          <div className="conversationTitle">
            <strong>{activeThread?.title || workflowTitle || t(config.locale, 'noConversation')}</strong>
            {hasActiveThread ? <span>{status}</span> : null}
          </div>
          <div className="actions">
            <button
              className={monitorButtonActive ? 'iconButton panelButton monitorToggleButton active' : 'iconButton panelButton monitorToggleButton'}
              onClick={openUnifiedMonitor}
              title={config.locale === 'zh' ? '监控' : 'Monitor'}
              aria-label={config.locale === 'zh' ? '监控' : 'Monitor'}
            >
              <Icon name="pulse" />
            </button>
            {/* 移动端菜单按钮，窄屏显示 — Chinese: mobile menu button, narrow-only */}
            <button type="button" className="iconButton mobileMenuButton" onClick={() => setSidebarOpen((value) => !value)} title={config.locale === 'zh' ? '菜单' : 'Menu'} aria-label={config.locale === 'zh' ? '菜单' : 'Menu'} aria-expanded={sidebarOpen}><Icon name="menu" /></button>
            <button
              className="iconButton themeQuickButton"
              onClick={() => setConfig((current) => ({ ...current, themeMode: nextThemeMode(current.themeMode) }))}
              title={themeShortcutTitle}
              aria-label={themeShortcutTitle}
            >
              <Icon name={themeShortcutIcon} />
            </button>
            <div className="topbarMenuWrap" ref={topbarMenuRef}>
              <button type="button" className={topbarMenuOpen ? 'iconButton active' : 'iconButton'} onClick={() => setTopbarMenuOpen((open) => !open)} title={config.locale === 'zh' ? '更多操作' : 'More actions'} aria-label={config.locale === 'zh' ? '更多操作' : 'More actions'} aria-haspopup="menu" aria-expanded={topbarMenuOpen}><Icon name="moreHorizontal" /></button>
              {topbarMenuOpen ? (
                <div className="topbarMenu" role="menu" aria-label={config.locale === 'zh' ? '更多操作' : 'More actions'}>
                  <button type="button" role="menuitem" onClick={() => { setTopbarMenuOpen(false); void threadAction(sendMessageHooks, 'compact'); }} disabled={!threadId || busy || actionBusy}><Icon name="refresh" /><span>{t(config.locale, 'compact')}</span></button>
                  {config.monitorPanelVisible !== false ? <button type="button" role="menuitem" onClick={() => { setTopbarMenuOpen(false); openUnifiedMonitor(); }}><Icon name="activity" /><span>{config.locale === 'zh' ? '任务监控' : 'Task monitor'}</span></button> : null}
                  <button type="button" role="menuitem" onClick={() => { setTopbarMenuOpen(false); setTaskCenterOpen(true); }}><Icon name="workflow" /><span>{config.locale === 'zh' ? '运行观察' : 'Run observer'}</span></button>
                  <button type="button" role="menuitem" onClick={() => { setTopbarMenuOpen(false); setSettingsHelpOpen(true); }}><Icon name="question" /><span>{config.locale === 'zh' ? '设置说明' : 'Settings guide'}</span></button>
                </div>
              ) : null}
            </div>
            <button className={showRightPane ? 'iconButton panelButton rightPaneToggleButton active' : 'iconButton panelButton rightPaneToggleButton'} onClick={toggleRightPane} disabled={!hasActiveThread} title={config.locale === 'zh' ? '显示/隐藏右侧栏' : 'Show/hide right panel'} aria-label={config.locale === 'zh' ? '显示/隐藏右侧栏' : 'Show/hide right panel'}><Icon name="panel" /></button>
          </div>
          <WindowControls />
        </header>
        {/* 中文注释：原型的三列（minmax(0,1fr) 7px var(--rp,300px)，new-ui.html:435）
            挂在 .workspace 内部的 .grid 上，而不是 .workspace 本身。
            之前这里把 rightPaneGridTemplateColumns 内联给了 .workspace，
            于是 .workspace 变成三列、其子元素 .contentGrid 又按三列排一次，
            两套三列互相打架——会话区被压到 650px、右栏内的卡片反叠到
            会话区上方。现改为挂在 .contentGrid 上，与原型层级一致。
            — Chinese: the three-column template belongs on .contentGrid, not .workspace. */}
        <div className="contentGrid" ref={contentGridRef} style={{ gridTemplateColumns: rightPaneGridTemplateColumns }}>
          <section className="transcript" ref={transcriptRef}>
            {/* 中文注释：原型的空态只有一种——落叶 canvas + 像素李子 + 文案
                （new-ui.html:466-470 的 .idle/.idleCopy/.idleBrand/.idleTag/.idleHint/
                .idleActions），对应 new-ui.html:2148-2167 渲染出的那一块。
                现状原先把「无线程」和「有线程但无消息」分成两套空态，后者只显示
                一行 .empty 文字，于是同一个位置在不同状态下长相完全不同。
                这里统一走原型那一种。

                currentOpsTaskAnchor 卡片保留：它是任务锚点的业务功能，
                叠在空态之上，不属于空态视觉。
                — Chinese: unify the empty state to the prototype's single idle
                view; the previous text-only branch made it look different. */}
            {!hasActiveThread || (!transcriptLoading && items.length === 0 && preparingTurn?.threadId !== threadId) ? (
              <>
                <ConversationIdleAnimation showLeaf={config.idleAnimationLeaf !== false} showPetal={config.idleAnimationPetal === true} theme={shortcutThemeMode === 'light' ? 'light' : 'dark'} />
                {hasActiveThread && currentOpsTaskAnchor ? <OpsTaskAnchorCard locale={config.locale} task={currentOpsTaskAnchor} busy={opsTaskAnchorBusy} onAction={handleOpsTaskAction} /> : null}
              </>
            ) : !transcriptLoading && items.length === 0 && preparingTurn?.threadId !== threadId ? (
              <>
                <div className="empty">{workspaceView === 'workflow'
                  ? (config.locale === 'zh' ? '从下方输入工作流目标，或描述节点修改要求。' : 'Describe a workflow goal or node change below.')
                  : t(config.locale, 'empty')}</div>
                {currentOpsTaskAnchor && hasActiveThread ? <OpsTaskAnchorCard locale={config.locale} task={currentOpsTaskAnchor} busy={opsTaskAnchorBusy} onAction={handleOpsTaskAction} /> : null}
              </>
            ) : (
              <>
                <TranscriptTurnRail entries={transcriptTurnSummaries} transcriptRef={transcriptRef} onSelect={scrollToTranscriptTurn} />
                <Virtuoso
                  ref={virtuosoRef}
                  scrollerRef={(element) => { transcriptScrollParentRef.current = element as HTMLElement | null; }}
                  data={transcriptGroups}
                  initialTopMostItemIndex={Math.max(0, transcriptGroups.length - 1)}
                  /* initialTopMostItemIndex 是把「最后一条」对齐到视口**顶部**。
                     对话只有一两轮时，顶部对齐会把前面的轮次顶到视口外，
                     只剩一条边露着（用户截图：当前对话就一轮，顶部却被遮住）。
                     alignToBottom 让「内容不足一屏」时贴着底排布，早先的轮次
                     完整可见；内容超过一屏时仍由 initialTopMostItemIndex 定位到底部。
                     — English: align short transcripts to the bottom so early
                       turns are not pushed out of view. */
                  alignToBottom
                  followOutput={(isAtBottom: boolean) => (isAtBottom || transcriptFollowRef.current.following ? 'auto' : false)}
                  atBottomStateChange={(atBottom: boolean) => {
                    if (atBottom && !transcriptFollowRef.current.following) {
                      const nextFollow = nextTranscriptFollowState({ following: false, distanceFromBottom: 0, source: 'user' });
                      transcriptFollowRef.current = nextFollow;
                      setTranscriptFollow(nextFollow);
                    } else if (!atBottom && transcriptFollowRef.current.following) {
                      const nextFollow = nextTranscriptFollowState({ following: true, distanceFromBottom: TRANSCRIPT_FOLLOW_TOUCH_PX + 1, source: 'user' });
                      transcriptFollowRef.current = nextFollow;
                      setTranscriptFollow(nextFollow);
                    }
                  }}
                  onScroll={(event) => { handleTranscriptScrollElement(event.currentTarget as HTMLElement); }}
                  itemContent={(index, group) => (
                    group.kind === 'user' ? (
                      <div className="transcriptTurnAnchor">
                        <ItemView item={group.item as ThreadItem} locale={config.locale} canRollback={Boolean(group.item.turnId && group.item.turnId === latestRollbackTurnId && !busy && !actionBusy)} onBranch={branchFromTurn} onCopy={copyMessage} onRollback={rollbackToTurn} onPreviewFile={previewFileFromItem} onOpenFile={openFileFromItem} userAvatarId={config.userAvatarId} customUserAvatarDataUrl={config.customUserAvatarDataUrl} />
                      </div>
                    ) : (
                      <AssistantTurnView
                        group={{ ...group, items: group.items as ThreadItem[], status: group.turnId && runningTurnIds.has(group.turnId) ? 'running' : group.status }}
                        locale={config.locale}
                        canRegenerate={Boolean(group.turnId && group.turnId === latestRollbackTurnId && !busy && !actionBusy)}
                        childActivityByThread={childActivityByThread}
                        directory={subagentDirectory}
                        onOpenAgent={openAgentDetail}
                        onPreviewCommand={previewCommandInWorkbench}
                        onBranch={branchFromTurn}
                        onCopy={copyMessage}
                        onRegenerate={regenerateFromTurn}
                        onPreviewFile={previewFileFromItem}
                        onOpenFile={openFileFromItem}
                        workspaceRoot={activeWorkspaceRoot}
                      />
                    )
                  )}
                  computeItemKey={(index, group) => (group.kind === 'user' ? group.item.id : group.id)}
                  components={{
                    Footer: () => (
                      <>
                        {currentOpsTaskAnchor && hasActiveThread ? (
                          <OpsTaskAnchorCard
                            locale={config.locale}
                            task={currentOpsTaskAnchor}
                            busy={opsTaskAnchorBusy}
                            onAction={handleOpsTaskAction}
                          />
                        ) : null}
                        {showResumeBanner ? (
                          <div className="resumeInterruptionBanner" role="group" aria-label={config.locale === 'zh' ? '回复意外中断' : 'Reply interrupted'}>
                            <div className="resumeInterruptionText">
                              <strong>{config.locale === 'zh' ? '回复意外中断' : 'Reply interrupted unexpectedly'}</strong>
                              <span>{config.locale === 'zh' ? '上一次回复没有正常结束，可以继续。' : 'The last reply did not finish. Continue it?'}</span>
                            </div>
                            <div className="resumeInterruptionActions">
                              <button
                                type="button"
                                className="resumeActionButton"
                                onClick={() => void handleResumeInterruption()}
                              >{config.locale === 'zh' ? '继续本次' : 'Continue'}</button>
                              <button
                                type="button"
                                className="resumeActionButton resumeDismissButton"
                                onClick={() => setResumeBannerDismissedFor(staleTurnId ?? 'dismissed')}
                              >{config.locale === 'zh' ? '关闭' : 'Dismiss'}</button>
                            </div>
                          </div>
                        ) : null}
                        {preparingTurn?.threadId === threadId ? <TurnPreparingIndicator locale={config.locale} /> : null}
                        <div ref={transcriptEndRef} className="transcriptEndSentinel" aria-hidden="true" />
                      </>
                    ),
                  }}
                />
              </>
            )}
          </section>
          {showRightPane ? (
            <>
              <button
                type="button"
                className="rightPaneDivider"
                aria-label={config.locale === 'zh' ? '调整右侧栏宽度' : 'Resize right panel'}
                title={config.locale === 'zh' ? '拖拽调整右侧栏宽度' : 'Drag to resize right panel'}
                onPointerDown={startRightPaneResize}
              />
              {workspaceView === 'workflow' ? (
                <section className="workflowSidePane">
                  <WorkflowPanel
                    locale={config.locale}
                    workflow={activeWorkflow}
                    blueprint={workflowBlueprint}
                    components={workflowComponents}
                    planDraft={workflowPlanDraft}
                    saving={workflowSaving}
                    runtimeBusy={workflowRuntimeBusy}
                    onSave={(workflow) => void saveWorkflow(workflow)}
                    onCancelPlan={() => setWorkflowPlanDraft(null)}
                    onCommitPlan={() => void commitWorkflowPlan()}
                    onSelectionChange={setWorkflowSelectedNodeIds}
                    onRunWorkflow={() => void controlWorkflowRuntime('run')}
                    onTestWorkflow={() => void controlWorkflowRuntime('test_run')}
                    onPublishWorkflow={() => void controlWorkflowRuntime('publish')}
                    onResumeWorkflow={() => void controlWorkflowRuntime('resume')}
                    onCancelWorkflow={() => void controlWorkflowRuntime('cancel')}
                    onRetryWorkflowNode={(nodeId) => void controlWorkflowRuntime('retry_node', nodeId)}
                    runEvents={runMonitor.events}
                  />
                </section>
              ) : (
                <RightPane
                  key={`${hasActiveThread ? threadId : 'no-thread'}:${activeWorkspaceRoot}`}
                  activeThread={hasActiveThread ? activeThread : null}
                  activeThreadId={hasActiveThread ? threadId : ''}
                  activeThreadTitle={hasActiveThread ? activeThread?.title ?? '' : ''}
                  busy={hasActiveThread && busy}
                  threadChildren={hasActiveThread ? threadChildren : []}
                  externalPreviewRequest={previewRequest}
                  config={config}
                  locale={config.locale}
                  runtimeItems={hasActiveThread ? items : []}
                  workspaceRoot={activeWorkspaceRoot}
                  browserRequestVersion={browserRequest?.threadId === threadId ? browserRequest.version : 0}
                  suspendBrowser={suspendNativeBrowser}
                  wide={rightPaneSizingMode === 'wide'}
                  onToggleWidth={toggleRightPaneWidth}
                  onTabChange={(tab) => setRightPaneSizingMode(rightPaneSizingModeForTab(tab))}
                  onJumpToMonitor={jumpToMonitor}
                  onAddFileToConversation={addWorkspaceFileToComposer}
                  traceSummary={hasActiveThread ? workbenchTraceSummary as Parameters<typeof RightPane>[0]['traceSummary'] : null}
                  currentRunId={hasActiveThread ? workbenchCurrentRunId : undefined}
                  controlCapabilities={hasActiveThread && workbenchSelectedRun?.controlCapabilities ? {
                    interrupt: workbenchSelectedRun.controlCapabilities.interrupt,
                    resume: workbenchSelectedRun.controlCapabilities.resume,
                    rollback: {
                      enabled: workbenchSelectedRun.controlCapabilities.rollback.enabled,
                      checkpointIds: workbenchSelectedRun.controlCapabilities.rollback.checkpointIds ?? [],
                      reason: workbenchSelectedRun.controlCapabilities.rollback.reason,
                    },
                  } : undefined}
                  recentTraces={hasActiveThread ? runMonitor.traces.slice(-10) : []}
                  onInterrupt={handleControlInterrupt}
                  onResume={handleControlResume}
                  onRollback={handleControlRollback}
                  responsiveMode={responsiveMode === 'side' ? undefined : responsiveMode}
                  agentDetailRequest={agentDetailRequest}
                  onOpenCommandTerminal={(handler) => { openCommandTerminalRef.current = handler; }}
                  onCloseRequest={handleCloseWorkbench}
                  showOps={hasActiveThread && opsSessionActive}
                  opsTask={hasActiveThread ? currentOpsTaskDetail?.task ?? null : null}
                  opsTaskEvents={hasActiveThread ? currentOpsTaskDetail?.events ?? [] : []}
                  opsTaskBusy={opsTaskAnchorBusy}
                  opsKnowledgeScope={opsKnowledgeScope}
                  onOpsKnowledgeScopeChange={setOpsKnowledgeScope}
                  onOpsTaskAction={handleOpsTaskAction}
                  onOpsRunTest={handleOpsRunTest}
                  onOpsSaveIncident={saveOpsIncident}
                />
              )}
            </>
          ) : null}
          <ComposerBar activeSlashOption={activeSlashOption} activeThreadId={threadId} actionBusy={actionBusy} addFileReference={addWorkspaceFileToComposer} applyModelPreset={applyModelPreset} botConfig={botConfig} botStatus={botStatus} busy={busy} composerInputRef={composerInputRef} config={config} executionMode={executionMode} thinkingMode={thinkingMode} onThinkingModeChange={(mode) => { void selectThinkingMode(mode).catch(reportThinkingModeError); }} onClearExecutionMode={clearExecutionMode} draggingImage={draggingImage} filteredSlashOptions={filteredSlashOptions} handleDrop={handleDrop} handleFileSelect={handleFileSelect} pickComposerFiles={pickLocalComposerFiles} handlePaste={handlePaste} images={images} input={input} fileReferences={composerFileReferences} composerTextFiles={composerTextFiles} composerTextPreview={composerTextPreview} onOpenTextFile={(file) => { void openComposerTextFile(file); }} onRemoveTextFile={removeComposerTextFile} modelPresets={modelPresets} providers={providers} openRemoteAssistants={openRemoteAssistants} persistThreadConfigOverrides={saveThreadModelOverrides} saveDraftText={saveComposerDraftText} saveDraftImages={saveComposerDraftImages} saveDraftFileReferences={saveComposerDraftFileReferences} removeImage={removeImage} removeFileReference={(path) => { const next = composerDraftFileReferencesRef.current.filter((item) => item !== path); setComposerFileReferences(next); saveComposerDraftFileReferences(next); }} rightPaneVisible={showRightPane} selectSlashOption={selectSlashOption} setActiveSlashOption={setActiveSlashOption} setConfig={setConfig} setDraggingImage={setDraggingImage} setInput={setInput} slashVisible={slashVisible} memoryExcluded={activeThread?.tags?.memoryExcluded === 'true'} onToggleMemoryExcluded={(excluded) => void toggleThreadMemoryExcluded(excluded)} stopTurn={() => stopTurn(sendMessageHooks)} submitComposer={submitComposer} workflowMode={workspaceView === 'workflow'} workflowPlanning={workflowPlanning} workspaceRoot={activeWorkspaceRoot} usageStrip={hasActiveThread && usagePanelVisible ? (
              <div className="usage-strip" title={buildTokenTooltip(tokenUsage, displayCompactionPressure, config.locale)}>
                <button className="usageClose" type="button" title={config.locale === 'zh' ? '关闭' : 'Close'} aria-label={config.locale === 'zh' ? '关闭' : 'Close'} onClick={() => setUsagePanelVisible(false)}>×</button>
                <span className={["usage-item", "cache", tokenUsage?.cacheReported !== true ? "unknown" : ""].filter(Boolean).join(' ')}>
                  <b>{tokenUsage?.cacheReported === true
                    ? `${config.locale === 'zh' ? '缓存命中' : 'Cache hit'} ${tokenUsage.hitRate ?? 0}%`
                    : (config.locale === 'zh' ? '缓存未上报' : 'Cache unavailable')}</b>
                  {tokenUsage?.cacheReported === true ? <i><span style={{ width: `${tokenUsage.hitRate ?? 0}%` }} /></i> : null}
                </span>
                {hasContextPressure(displayCompactionPressure) ? (
                  <span className="usage-item context">
                    <b>{config.locale === 'zh' ? '上下文' : 'Context'} {contextUsagePercent(displayCompactionPressure)}%</b>
                    <i><span style={{ width: `${contextUsagePercent(displayCompactionPressure)}%` }} /></i>
                  </span>
                ) : (
                  <span className="usage-item context unknown" title={config.locale === 'zh' ? '请在模型配置中填写上下文 Token 数' : 'Set context tokens in model settings'}>
                    <b>{config.locale === 'zh' ? '上下文未配置' : 'Context unset'}</b>
                  </span>
                )}
              </div>
            ) : null} />
        {/* 「回到底部」按钮必须挂在 .contentGrid 里：它靠 grid-column:1 /
            grid-row:1 落在聊天列这一格。此前它挂在 .workspace 下，而
            .workspace 的第 1 行是顶栏，于是按钮被排到屏幕顶端（实测 y=0），
            永远看不见（用户反馈：聊天区没有快速回到底部的箭头）。
            — Chinese: the button must live in .contentGrid so grid-row 1
              means the chat column, not the topbar row. */}
        {transcriptFollow.showReturnToBottom ? (
          <button type="button" className="returnToBottomButton" onClick={handleReturnToBottom} title={config.locale === 'zh' ? '回到底部' : 'Return to bottom'} aria-label={config.locale === 'zh' ? '回到底部' : 'Return to bottom'}>
            <Icon name="chevronDown" />
          </button>
        ) : null}
        </div>
        <ApprovalPanel locale={config.locale} approvals={pendingApprovals} onDecision={decideApproval} />
        {pendingDecision && pendingDecision.threadId === threadId ? (
          <AgentDecisionCard request={pendingDecision} locale={config.locale} busy={actionBusy} onSubmit={submitAgentDecision} />
        ) : null}
      </section>
      {settingsOpen ? (
        <SettingsDrawer
          botConfig={botConfig} botStatus={botStatus} config={config} keyStates={keyStates} locale={config.locale}
          mcps={mcps} mcpStatuses={mcpStatuses} modelPresets={modelPresets} providers={providers} skillsList={skillsList}
          refreshSkills={refreshSkills} refreshMcpStatus={refreshMcpStatus} refreshBotStatus={refreshBotStatus}
          refreshProviders={refreshProviders} refreshKeyStates={refreshKeyStates}
          clearProviderKey={clearProviderKey}
          deleteSkill={deleteSkill}
          requestModelPresetName={requestModelPresetName} saveModelPreset={saveModelPreset} deleteModelPreset={deleteModelPreset} deleteCustomProvider={deleteCustomProvider} saveProviderKey={saveProviderKey} saveProviderEnvVar={saveProviderEnvVar} saveBotConfig={saveBotConfig} saveSkillDraft={saveSkillDraft} logoutWeixin={logoutWeixin}
          webProviderState={webProviderState} saveWebProviderKey={saveWebProviderKey} clearWebProviderKey={clearWebProviderKey}
          setConfig={setConfig} setMcps={setMcps} setOpen={setSettingsOpen}
          pendingMcpDraft={pendingMcpDraft}
          consumePendingMcpDraft={() => setPendingMcpDraft(null)}
          startDingtalkStream={startDingtalkStream} stopDingtalkStream={stopDingtalkStream} testDingtalkMessage={testDingtalkMessage}
          activeThreadId={threadId}
          workspaceRoots={rememberedWorkspaceRoots}
          saveThreadModelOverrides={saveThreadModelOverrides}
          saveGlobalModelConfig={saveGlobalModelConfig}
        />
      ) : null}
      {settingsHelpOpen ? <SettingsHelpDialog locale={config.locale} onClose={() => setSettingsHelpOpen(false)} /> : null}
      <RunMonitorDrawer
        threadId={threadId}
        open={runMonitor.open}
        runs={runMonitor.runs}
        traces={runMonitor.traces}
        visibleTraces={runMonitor.visibleTraces}
        threads={runMonitor.threads}
        selectedRunId={runMonitor.selectedRunId}
        selectedRun={runMonitor.selectedRun}
        selectedEventId={runMonitor.selectedEventId}
        traceFocusVersion={runMonitor.traceFocusVersion}
        selectedTrace={runMonitor.selectedTrace}
        systemMonitorStatus={runMonitor.systemMonitorStatus}
        categoryFilter={runMonitor.categoryFilter}
        errorsOnly={runMonitor.errorsOnly}
        tracePage={runMonitor.tracePage}
        expandedThreadId={runMonitor.expandedThreadId}
        autoRefresh={runMonitor.autoRefresh}
        autoRefreshInterval={runMonitor.autoRefreshInterval}
        loading={runMonitor.loading}
        loadError={runMonitor.loadError}
        allCategories={runMonitor.allCategories}
        zh={runMonitor.zh}
        onClose={() => runMonitor.setOpen(false)}
        onRefresh={() => void runMonitor.refresh(runMonitor.selectedRunId || undefined)}
        onSelectRun={(runId) => void runMonitor.refresh(runId)}
        onControlRun={(action, opts) => {
          if (runMonitor.selectedRun) {
            void runMonitor.controlRun(action, runMonitor.selectedRun, opts);
          }
        }}
        onToggleThread={runMonitor.toggleThread}
        onSelectEvent={runMonitor.selectEvent}
        onToggleCategory={runMonitor.toggleCategory}
        onSetCategoryFilter={runMonitor.setCategoryFilter}
        onSetErrorsOnly={runMonitor.setErrorsOnly}
        onAutoRefreshChange={runMonitor.setAutoRefresh}
        onAutoRefreshIntervalChange={runMonitor.setAutoRefreshInterval}
        onLoadOlder={() => void runMonitor.loadOlder()}
      />
      <TaskCenterDrawer
        open={taskCenterOpen}
        locale={config.locale}
        onClose={() => setTaskCenterOpen(false)}
        onOpenThread={(jumpThreadId) => {
          setTaskCenterOpen(false);
          if (jumpThreadId !== threadId) void loadThread(jumpThreadId, loadThreadHooks);
        }}
      />
      {dialog ? <AppDialog dialog={dialog} onClose={() => setDialog(null)} /> : null}
      {toast ? <div className="toastNotice" key={toast.id} role="alert"><Icon name="alert" /><span>{toast.text}</span></div> : null}
      {weixinConnectState ? <WeixinConnectDialog locale={config.locale} state={weixinConnectState} onClose={() => setWeixinConnectState(null)} /> : null}
      {skillDraft ? (
        <SkillDraftDialog
          draft={skillDraft}
          locale={config.locale}
          onCancel={() => setSkillDraft(null)}
          onSave={saveSkillDraft}
        />
      ) : null}
    </main>
  );
}


/** 侧边栏只有两档宽度：紧凑（1 倍）与宽（2.5 倍）。标签类型不再决定档位——
 *  基准宽度由「已开启标签里最宽的那个」提供（见 compactWidthForOpenTabs），
 *  档位只由用户显式选择。保留旧标签名分支只为读取历史存储时兼容。
 *  例外：浏览器 / 文件预览 / 终端这三个面板永远停在 2.5 倍（用户要求），
 *  它们的宽度开关是锁住的。
 *  — English: two tiers, but browser/files/terminal are pinned to 2.5x. */
function rightPaneSizingModeForTab(tab: string): 'standard' | 'wide' {
  return isPinnedWideWorkbenchTab(tab) ? 'wide' : 'standard';
}

/**
 * 解析页面最终的画布底色，发给主进程设置原生窗口底色。
 *
 * Electron 的窗口原生底色与页面底色必须一致：`.electron-shell .appShell`
 * 有 16px 留边 + 16px 圆角，那圈留边里透出的就是原生底色；深色下两者
 * 只要不等就是一条色缝（浅色下都接近白，所以看不出来）。
 * 此前深色并存着 7 个底值，原生那个跟谁都不相等。
 *
 * 读的是 `--nx-window-bg` 这个唯一真源，而不是去猜页面画了什么。
 * — English: resolve the single canvas token and hand it to the main
 *   process so the native window background matches the page.
 */
function resolveCanvasColor(root: HTMLElement): string | undefined {
  const value = getComputedStyle(root).getPropertyValue('--nx-window-bg').trim();
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : undefined;
}

