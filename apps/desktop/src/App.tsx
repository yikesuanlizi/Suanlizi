import { WindowControls } from './components/WindowControls.js';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RUN_CONFIG_STORAGE_KEY, mergeRunConfigDefaults, type RunConfig, type WebSearchMode } from './config/config.js';
import {
  appearanceRecordsEqual,
  applyAppearanceRecord,
  flattenAppearanceConfig,
  followThemeCanvasColour,
  pickAppearanceConfig,
  repairLegacyBackgroundSource,
} from './config/appearanceSync.js';
import { createAppearanceRecordWriter } from './config/appearanceWriter.js';
import { Icon } from './components/Icon.js';
import { AppDialog, SettingsHelpDialog, SkillDraftDialog, type AppDialogState } from './components/Dialogs.js';
import { useModelActions } from './features/settings/useModelActions.js';
import { useOpsTask } from './features/ops/useOpsTask.js';
import { useSkillActions } from './features/settings/useSkillActions.js';
import { ComposerBar, type PaletteOption } from './components/ComposerBar.js';
import type { TranscriptTurnRailEntry } from './components/TranscriptTurnRail.js';
import { TranscriptRegion } from './components/TranscriptRegion.js';
import { ApprovalPanel } from './components/ApprovalPanel.js';
import { AgentDecisionCard } from './components/AgentDecisionCard.js';
import type { OpsAnchorAction } from './components/OpsTaskAnchorCard.js';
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
import { WorkspaceThreadList } from './components/WorkspaceThreadList.js';
import { useBotControls, type WeixinLoginState } from './api/botClient.js';
import { useRightPaneSizing, useToastNotice, compactWidthForOpenTabs } from './shared/uiState.js';
import { resolveCanvasColor } from './shared/theme.js';
import { applySurfacePalette, clearSurfacePalette, deriveSurfacePalette } from './shared/surfacePalette.js';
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
  appendPendingMessage,
  createPendingComposerMessage,
  markPendingSendNow,
  nextPendingMessageForThread,
  pendingMessagesForThread,
  removePendingMessage,
  type PendingComposerMessage,
} from './features/composer/pendingMessage.js';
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
import { clearComposerDraftRemote, fetchComposerDraftText, patchComposerDraft, removeComposerDraftTextFile, saveComposerDraftTextFile, type ComposerDraftTextFile } from './api/composerDraftClient.js';
import { createTask, startTask } from './api/taskClient.js';
import { proposeWorkflowRun } from './api/workflowScriptClient.js';
import { HIGH_AUTONOMY_OVERRIDES, createInitialWorkflowScript, type ComposerExecutionMode, type ComposerThinkingMode } from './features/composer/executionMode.js';
import {
  nextTranscriptFollowState,
  TRANSCRIPT_FOLLOW_GAP_PX,
  type TranscriptFollowState,
} from './features/chat/transcriptFollow.js';
import { actionDetail, actionTitle, completeLocalSkillDraftItem, createLocalSkillDraftItems, mergeIncomingItems, removeLocalThreadItems } from './features/chat/threadItems.js';
import { buildTranscriptTurnSummaries, latestRollbackTurnIdFor } from './features/chat/transcriptTurnSummaries.js';
import { optimisticDeleteThread } from './features/chat/threads.js';
import { captureConversationDraft, type LocalConversationDraft } from './features/chat/temporaryConversation.js';
import { compactWorkspaceRoots, forgetWorkspaceRoot, pickWorkspaceRoot, readRememberedWorkspaceRoots, readWorkspaceNames, rememberWorkspaceRoots, saveRememberedWorkspaceRoots, setWorkspaceName, threadsInWorkspace, workspaceKey, workspacePickerNotice, workspacePickerStatus } from './features/workspaces/workspaces.js';
import { controlThreadWorkflow, createWorkflowDraftErrorItem, createWorkflowDraftReplyItem, createWorkflowDraftUserItem, createWorkflowThread, isUntitledWorkflowProjectTitle, isWorkflowProjectThread, loadThreadWorkflow, parseThreadWorkflow, parseWorkflowCheckpointItems, planWorkflowDraft, saveThreadWorkflow, workflowThreadTitleFromGoal, type WorkflowBlueprintCompileResult, type WorkflowComponentDefinition, type WorkflowPlanDraft, type WorkflowSnapshot, type WorkflowRuntimeAction } from './features/workflow/workflow.js';
import { applyAgentMessageDelta, applyCommandOutputDelta, describeEvent, groupTranscriptItems, removeThreadItem, withSyntheticUserMessages, type EventDraft } from './features/chat/threadView.js';
import { useTranscriptStore } from './features/chat/transcriptStore.js';
import { addEvent, clearPreparingTurn, loadEarlierItems, loadThread, mergeApproval, probeThreadHealth, refreshApprovals, refreshThreadChildren, refreshThreads, reloadThreadSnapshot, sendMessage, stopTurn, threadAction, updatePreparingTurnId, type LoadThreadHooks, type SendMessageHooks } from './features/chat/session.js';
import { sendMessageGuardRef, threadLoadGuardRef, opsStartLoadTargetRef, activeTurnThreadIdRef, activeTurnIdRef, eventSourceRecoveryTimerRef, eventSourceRef, opsStartGenerationRef, opsActionOwnerRef, threadIdRef, globalConfigRef } from './features/chat/sessionRefs.js';
import { useComposerStore } from './features/composer/composerStore.js';
import { useWorkflowStore } from './features/workflow/workflowStore.js';
import { useConfigStore } from './features/config/configStore.js';
import { useShellStore } from './features/shell/shellStore.js';
import type { ApiKeyState, ApprovalRequest, EventLine, McpConfig, McpServerStatus, ModelPreset, ProviderEntry, SkillDraft, SkillEntry, ThreadChildInfo, ThreadItem, ThreadMeta, ThreadUsage, TurnMeta } from './shared/types.js';
import { formatSuanliziErrorMessage, type AgentDecisionRequest, type AgentDecisionResponse, type ModelPresetConfig, type OpsTaskSession, type PersistentAccessScope, type TemporaryAccessScope } from '@suanlizi/protocol';
import type { AppearanceSettingsRecord } from '@suanlizi/protocol';
import { resolveThemeShortcutMode, nextThemeMode, useSystemTheme, parseProviderEnvVarSaveFailure, parseApiErrorMessage, eventItemId, mergeComposerFileReferences } from '@suanlizi/app-core';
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

/** 把外观记录 PATCH 到服务端（write-through；失败静默，localStorage 仍是本地真源）。 */
async function patchAppearanceRecord(record: AppearanceSettingsRecord): Promise<void> {
  try {
    await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appearance: record }),
    });
  } catch {
    // 离线/API 不可用：本地值仍在 localStorage，下次 hydrate 或轮询会补上。
  }
}

/* 模块级单例：write-through 必须串行，且与轮询共享「是否仍在写」的信号。
   每次 App 挂载都新建会丢掉上一个实例尚未完成的队列。 */
// — English: one writer per window; serializes writes and gates the poll.
const appearanceWriter = createAppearanceRecordWriter(patchAppearanceRecord);
const BACKGROUND_SOURCE_REPAIR_KEY = 'suanlizi.desktop.background-source-repair.v1';

/** 拉取服务端外观记录（轮询用）；返回 undefined 表示「本次没拿到」（网络失败）。 */
async function fetchAppearanceRecord(): Promise<AppearanceSettingsRecord | null | undefined> {
  try {
    const response = await fetch('/api/settings');
    if (!response.ok) return undefined;
    const data = await response.json() as { appearance?: AppearanceSettingsRecord | null };
    return data.appearance ?? null;
  } catch {
    return undefined;
  }
}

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
  /* 工作区显示名：localStorage 持久化，路径仍是唯一键。 */
  const [workspaceNames, setWorkspaceNames] = React.useState<Record<string, string>>(() => readWorkspaceNames());
  const threadId = useTranscriptStore((s) => s.threadId); const setThreadId = useTranscriptStore((s) => s.setThreadId);
  const turns = useTranscriptStore((s) => s.turns); const setTurns = useTranscriptStore((s) => s.setTurns);
  const items = useTranscriptStore((s) => s.items); const setItems = useTranscriptStore((s) => s.setItems);
  const transcriptLoading = useTranscriptStore((s) => s.loading);
  /* 「加载更早消息」的分页状态：首屏只取尾部一页，更早的历史按需向前补。
     三个都是窄选择器返回的原始布尔值，store 其他字段变化不会额外触发 App 渲染。
     — English: paging state for "load earlier". These are narrow boolean
     selectors, so unrelated store writes do not re-render App. */
  const hasEarlierItems = useTranscriptStore((s) => s.hasEarlierItems);
  const loadingEarlier = useTranscriptStore((s) => s.loadingEarlier);
  const itemsWindowed = useTranscriptStore((s) => s.itemsWindowed);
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
  const [draftOpen, setDraftOpen] = useState(false);
  const localDraft = useRef<LocalConversationDraft | null>(null);
  const draftGeneration = useRef(0);
  const creatingDraft = useRef(false);
  const isLocalDraft = draftOpen && !threadId;
  const composerDraftTextTimersRef = useRef(new Map<string, number>());
  const composerDraftImagesRef = useRef<ComposerImage[]>([]);
  const composerDraftFileReferencesRef = useRef<string[]>([]);
  const composerTextFilesRef = useRef<ComposerTextFile[]>([]);
  /* 外观同步（与 agent 共享的 app.appearance.v1 记录）：
     · appearanceRecordRef —— 当前已应用的外观记录（本地写上去的或远端拉下来的）；
     · appearanceEchoRef —— 最后一次写往服务端的记录，用于回显守卫：
       本地变化 → 与 echo 不同才 PATCH；轮询拉到远端变化 → 先更新 record 再
       apply，随后 write-through 看到「与 echo 不同」会把同样的值再写一次
       （幂等，不会环），可以接受。
     — English: refs for the shared appearance record; the echo ref keeps the
       write-through effect from fighting the poll that applies remote changes. */
  const appearanceRecordRef = useRef<AppearanceSettingsRecord | null>(null);
  const appearanceEchoRef = useRef<AppearanceSettingsRecord | null>(null);
  composerDraftImagesRef.current = images;
  composerDraftFileReferencesRef.current = composerFileReferences;
  composerTextFilesRef.current = composerTextFiles;
  const composerTextPreview = useComposerStore((s) => s.composerTextPreview); const setComposerTextPreview = useComposerStore((s) => s.setComposerTextPreview);
  const draggingImage = useComposerStore((s) => s.draggingImage); const setDraggingImage = useComposerStore((s) => s.setDraggingImage); const busy = useComposerStore((s) => s.busy); const setBusy = useComposerStore((s) => s.setBusy);
  /* 中文注释：Agent 执行期间回车输入进入待发送队列，显示在输入框上方；
     回合结束自动发出，不打断任务。 — English: pending user messages queued
     while the agent is busy, shown above the composer and auto-sent when idle. */
  const [pendingMessages, setPendingMessages] = React.useState<PendingComposerMessage[]>([]);
  const pendingMessagesRef = useRef<PendingComposerMessage[]>([]);
  pendingMessagesRef.current = pendingMessages;
  const deliveringPendingRef = useRef<Set<string>>(new Set());
  const preparingTurn = useComposerStore((s) => s.preparingTurn); const setPreparingTurn = useComposerStore((s) => s.setPreparingTurn); const actionBusy = useComposerStore((s) => s.actionBusy); const setActionBusy = useComposerStore((s) => s.setActionBusy);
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
  const responsiveMode = useShellStore((s) => s.responsiveMode); const setResponsiveMode = useShellStore((s) => s.setResponsiveMode);
  const browserRequest = useShellStore((s) => s.browserRequest); const setBrowserRequest = useShellStore((s) => s.setBrowserRequest);
  const terminalRequest = useShellStore((s) => s.terminalRequest); const setTerminalRequest = useShellStore((s) => s.setTerminalRequest);
  const pendingApprovals = useShellStore((s) => s.pendingApprovals); const setPendingApprovals = useShellStore((s) => s.setPendingApprovals);
  const pendingDecision = useShellStore((s) => s.pendingDecision); const setPendingDecision = useShellStore((s) => s.setPendingDecision);
  // 中文注释：气泡/卡片点击打开右侧 agent 详情的请求；nonce 触发 RightPane 联动
  // — Chinese: request to open an agent's detail view in the right pane; nonce drives RightPane linkage
  const agentDetailRequest = useShellStore((s) => s.agentDetailRequest); const setAgentDetailRequest = useShellStore((s) => s.setAgentDetailRequest);
  const agentPanelRequest = useShellStore((s) => s.agentPanelRequest); const setAgentPanelRequest = useShellStore((s) => s.setAgentPanelRequest);
  // 中文注释：命令终端面板的打开回调（由 RightPane 注入），主流程经 ref 转发
  // — Chinese: open-callback for the command-terminal pane (injected by RightPane), relayed via ref
  const openCommandTerminalRef = useRef<((itemId: string) => void) | null>(null);
  const [agentDetailVisible, setAgentDetailVisible] = useState(false);
  const trackWorkbenchTab = useCallback((tab: string) => setAgentDetailVisible(tab === 'agents'), []);
  const agentDetailNonceRef = useRef(0);

  useEffect(() => {
    // A preview belongs to the thread that requested it. Do not carry its
    // path into an unselected or newly selected conversation.
    setPreviewRequest(null);
  }, [threadId]);
  useEffect(() => {
    setPreparingTurn((current) => current && current.threadId === threadId ? current : null);
  }, [threadId]);
  useEffect(() => {
    if (threadId) setDraftOpen(false);
  }, [threadId]);
  useEffect(() => {
    if (isLocalDraft) localDraft.current = captureConversationDraft(config, useComposerStore.getState());
    // 草稿只保留未发送的内容；清空后再次新建按默认选项开始。
  }, [isLocalDraft, config, input, images, composerFileReferences, activeSlashOption, executionMode, thinkingMode]);
  const taskRuntimeMonitor = useTaskRuntimeMonitor();
  const providers = useConfigStore((s) => s.providers); const setProviders = useConfigStore((s) => s.setProviders);
  const keyStates = useConfigStore((s) => s.keyStates); const setKeyStates = useConfigStore((s) => s.setKeyStates); const modelPresets = useConfigStore((s) => s.modelPresets); const setModelPresets = useConfigStore((s) => s.setModelPresets); const skillsList = useConfigStore((s) => s.skillsList); const setSkillsList = useConfigStore((s) => s.setSkillsList);
  const modelSelectionRef = useRef(0);
  /* 记录上一次真正生效的明暗主题：切换动画只在「主题真的变了」时播，
     不能因为字号/密度/背景变化触发同一个 effect 就闪一下。
     — English: remembers the last effective light/dark mode so the cross-fade
     only plays on a real theme change, not on font/density/background edits. */
  const observedThemeModeRef = useRef<'light' | 'dark' | null>(null);
  const currentModelConfigRef = useRef(config);
  currentModelConfigRef.current = config;
  const mcps = useConfigStore((s) => s.mcps); const setMcps = useConfigStore((s) => s.setMcps);
  const mcpStatuses = useConfigStore((s) => s.mcpStatuses); const setMcpStatuses = useConfigStore((s) => s.setMcpStatuses); const mcpHydrated = useConfigStore((s) => s.mcpHydrated); const setMcpHydrated = useConfigStore((s) => s.setMcpHydrated); const pendingMcpDraft = useConfigStore((s) => s.pendingMcpDraft); const setPendingMcpDraft = useConfigStore((s) => s.setPendingMcpDraft);
  const skillDraft = useShellStore((s) => s.skillDraft); const setSkillDraft = useShellStore((s) => s.setSkillDraft); const dialog = useShellStore((s) => s.dialog); const setDialog = useShellStore((s) => s.setDialog); const weixinConnectState = useShellStore((s) => s.weixinConnectState); const setWeixinConnectState = useShellStore((s) => s.setWeixinConnectState);
  const eventCounter = useRef(0);
  const transcriptRef = useRef<HTMLElement | null>(null);
  const transcriptScrollParentRef = useRef<HTMLElement | null>(null);
  /* 滚动条只在滚动时显形，停下 700ms 后隐去；用它来取消上一条计时。 */
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const transcriptTurnRefs = useRef(new Map<string, HTMLElement>());
  const transcriptFollowRef = useRef(transcriptFollow);
  transcriptFollowRef.current = transcriptFollow;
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
    /* 拖拽期不 setState：hook 直接把新的 gridTemplateColumns 写进这个元素，
       松手才回到 React 状态。 — English: the hook writes the live column
       template straight to this element while dragging; React takes over
       again only on release. */
    contentGridRef,
    responsiveMode,
  );
  /* 侧边栏只有两档：紧凑（1 倍）与宽（2.5 倍）。 */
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
      setTerminalRequest(null);
      return;
    }
    setRightPaneVisible(readStoredWorkbenchVisibility(threadId));
  }, [hasActiveThread, threadId]);

  const revealRightPaneForThread = useCallback((mode: 'standard' | 'files' | 'browser' | 'terminal' = 'standard'): boolean => {
    if (!hasActiveThread || !threadId) return false;
    writeStoredWorkbenchVisibility(true, threadId);
    setRightPaneVisible(true);
    setRightPaneSizingMode(mode);
    return true;
  }, [hasActiveThread, threadId]);
  /* 消费 agent 的「打开右侧栏」请求：文件面板可带目标路径，浏览器面板复用
     既有的 browserRequest 通道，终端面板只切换尺寸模式。
     请求自带 threadId，切对话后迟到的旧请求会被丢弃，不会顶开新对话的面板。
     — English: consume the agent's panel request; stale requests from another
     thread are dropped instead of revealing a panel in the new conversation. */
  useEffect(() => {
    if (!agentPanelRequest) return;
    setAgentPanelRequest(null);
    if (!threadId || agentPanelRequest.threadId !== threadId) return;
    if (agentPanelRequest.panel === 'browser') {
      setWorkspaceView('chat');
      if (!revealRightPaneForThread('browser')) return;
      setBrowserRequest((current) => ({
        threadId,
        version: current?.threadId === threadId ? current.version + 1 : 1,
      }));
      return;
    }
    if (agentPanelRequest.panel === 'terminal') {
      if (!revealRightPaneForThread('terminal')) return;
      /* 尺寸模式只管宽度，真正切标签要靠 terminalRequest（与 browserRequest 同范式）。 */
      setTerminalRequest((current) => ({
        threadId,
        version: current?.threadId === threadId ? current.version + 1 : 1,
      }));
      return;
    }
    if (!revealRightPaneForThread('files')) return;
    if (agentPanelRequest.path) {
      setPreviewRequest({
        path: agentPanelRequest.path,
        threadId,
        pin: true,
        openedBy: 'agent',
        nonce: Date.now(),
      });
    }
  }, [agentPanelRequest, revealRightPaneForThread, setAgentPanelRequest, setBrowserRequest, setPreviewRequest, setTerminalRequest, setWorkspaceView, threadId]);

  // 详情只响应点击，不因后台委派自动展开工作台。
  useEffect(() => { setAgentDetailRequest(null); }, [threadId, setAgentDetailRequest]);
  useEffect(() => {
    if (!rightPaneVisible) {
      setAgentDetailRequest(null);
      setAgentDetailVisible(false);
    }
  }, [rightPaneVisible, setAgentDetailRequest]);
  const openAgentDetail = useCallback((targetThreadId: string) => {
    if (!hasActiveThread || !threadId) return;
    agentDetailNonceRef.current += 1;
    setAgentDetailRequest({ ownerThreadId: threadId, threadId: targetThreadId, nonce: agentDetailNonceRef.current });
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
  }, [hasActiveThread, threadId]);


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
      /* 开发分支是线程级字段：它只经由 /api/threads/:id/config 的覆盖存储
         往返。跟着回合请求体上行会带上上一条线程的残留分支。
         — English: the branch is thread-scoped and travels through the
           thread override store only. */
      if (key === 'developmentBranch') continue;
      const value = config[key];
      if (value !== '' && value !== undefined) {
        (patch as Record<string, unknown>)[key] = value;
      }
    }
    return patch;
  }, [config]);
  const threadApiConfig = useMemo(() => {
    /* customBackground 必须一起剔出去：背景图是 data URL，动辄几 MB，
       留在 threadConfig 里会被当成「线程运行配置」整份 PATCH 给 API 落库 ——
       既撑爆线程配置存储，也没有任何意义（它是本机外观，不是线程属性）。
       — English: the background image is a multi-MB data URL; leaving it in
       threadConfig would PATCH it to the API as if it were thread runtime config.
       It is local appearance, not a thread property. */
    const {
      themeMode, density, fontScale, userAvatarId, customUserAvatarDataUrl,
      customBackground, transitionAnimations,
      ...threadConfig
    } = apiConfig;
    void themeMode;
    void density;
    void fontScale;
    void userAvatarId;
    void customUserAvatarDataUrl;
    void customBackground;
    void transitionAnimations;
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
  /* 梯子条目与「最近可回滚轮次」都是纯数据变换，实现已移到
     features/chat/transcriptTurnSummaries.ts，App 这边只接线。
     — English: both are pure data transforms; the implementations live in
       features/chat/transcriptTurnSummaries.ts and App just wires them. */
  const transcriptTurnSummaries = useMemo<TranscriptTurnRailEntry[]>(
    () => buildTranscriptTurnSummaries(transcriptGroups),
    [transcriptGroups],
  );
  const scrollToTranscriptTurn = useCallback((turnId: string) => {
    const scroller = transcriptScrollParentRef.current;
    if (!scroller) return;
    const anchor = [...scroller.querySelectorAll<HTMLElement>('[data-turn-id]')]
      .find((element) => element.dataset.turnId === turnId);
    if (!anchor) return;
    scroller.scrollTo({ top: anchor.offsetTop - 12, behavior: 'smooth' });
  }, []);
  const latestRollbackTurnId = useMemo(() => latestRollbackTurnIdFor(items), [items]);
  const subagentRows = useMemo(() => buildSubagentStatusRows(threadChildren, config.locale), [config.locale, threadChildren]);
  const activeWorkspaceRoot = threadId
    ? (activeThread?.tags?.conversationKind === 'chat' ? '' : (activeThread?.workspaceRoot || ''))
    : isLocalDraft ? config.workspaceRoot : '';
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
  /* 运行观察请求：自增即让右栏切到活动标签（观察栏在那里，不再是浮层）。 */
  const [observerRequestVersion, setObserverRequestVersion] = useState(0);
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
  }, [hasActiveThread, threadId]);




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
    draftGeneration.current += 1;
    setDraftOpen(false);
    opsStartGenerationRef.current += 1;
    resetWorkflowState();
    setWorkspaceView(isWorkflowProjectThread(threads.find((thread) => thread.threadId === id)) ? 'workflow' : 'chat');
    void loadThread(id, loadThreadHooks);
  }, [loadThreadHooks, threads]);
  const createWorkflowProjectDraft = useCallback(async () => {
    draftGeneration.current += 1;
    setDraftOpen(false);
    setInput(''); setImages([]); setComposerFileReferences([]); setComposerTextFiles([]);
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
        const data = await response.json() as { config?: Partial<RunConfig>; stored?: boolean; appearance?: AppearanceSettingsRecord | null } & SettingsResponseWithWebProvider;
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
            /* 自定义背景与切换动画同样只存本地（服务端 config 里没有这两个字段）。
               漏进这里的话，服务器 hydrate 会把它们覆盖回默认值 —— 表现就是
               「设置里选了背景图，刷新就没了」；而背景图是 data URL，体积大、
               丢了又没有任何报错，比丢字号档位更难查。
               — English: the custom background and animation switches are
               localStorage-only too; omitting them here lets the server hydrate
               silently reset them. A dropped background image is harder to notice
               than a dropped font scale. */
            customBackground: current.customBackground,
            transitionAnimations: current.transitionAnimations,
          };
          const next = data.stored || !hasStoredRunConfig
            ? { ...defaultConfig, ...data.config, ...localAppearance }
            : mergeRunConfigDefaults(data.config, current);
          /* 服务端外观记录（agent 也能改的那份）盖在本地值之上：记录存在即
             以服务端为准，本地 localStorage 只是离线兜底。深合并 —— 记录里
             可能只有 customBackground.color，不能把本地背景图整个替换掉。
             — English: the server-side appearance record (the one the agent can
               also write) wins over local values whenever it exists; deep-merge
               so a colour-only record cannot drop the local background image. */
          const nextWithAppearance = data.appearance
            ? applyAppearanceRecord(next, data.appearance)
            : next;
          globalConfigRef.current = nextWithAppearance;
          return nextWithAppearance;
        });
        // 外观记录引用与上行：有记录 → 记为已应用；无记录 → 把本地外观上行
        // 成服务端首条记录，之后 agent 的改动才有基线可比。
        // — English: seed the appearance record refs; upload the local snapshot
        //   as the first server record when none exists yet.
        if (data.appearance) {
          appearanceRecordRef.current = data.appearance;
          appearanceEchoRef.current = data.appearance;
        } else {
          const localRecord = flattenAppearanceConfig(useConfigStore.getState().config);
          appearanceRecordRef.current = localRecord;
          appearanceEchoRef.current = localRecord;
          void patchAppearanceRecord(localRecord);
        }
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
  /* 外观 write-through：本地外观一变化就 PATCH 到服务端记录，让 agent 的
     read_app_settings 看到的值与用户界面一致。回显守卫：与最后一次写出去的
     记录相同就跳过（包括轮询 apply 远端值后本 effect 的必然跟随，幂等无害）。
     — English: mirror local appearance changes to the server record; the echo
       ref suppresses no-op rewrites of values we just wrote (or just applied). */
  useEffect(() => {
    if (!configHydrated) return;
    const record = flattenAppearanceConfig(config);
    if (appearanceRecordsEqual(record, appearanceEchoRef.current)) return;
    appearanceEchoRef.current = record;
    appearanceWriter.patch(record);
  }, [config, configHydrated]);
  /* 外观是全局的，对话是局部的：线程打开期间 globalConfigRef 不再整体刷新
     （它保存的是全局运行配置，不能混入该线程的模型/权限覆盖），但外观字段
     必须实时同步进去。否则切换对话时会从「上次无对话时」的旧快照重建，
     用户看到的就是「当前对话关了自定义背景，切个对话又自己开了」。
     — English: while a thread is open the global snapshot is intentionally not
       rebuilt from the effective config (that would leak thread overrides), but
       appearance fields are global and must be synced, or switching threads
       resurrects the old background state. */
  useEffect(() => {
    if (!configHydrated) return;
    globalConfigRef.current = { ...globalConfigRef.current, ...pickAppearanceConfig(config) };
  }, [config, configHydrated]);
  /* 外观轮询：每 2s 比对外观记录，agent（或别处）改了就 apply 到本地 config。
     与 approvals 轮询同范式；fetch 失败（undefined）不碰任何状态。
     — English: poll the shared appearance record every 2s so agent-side
       changes reach this window live; failed fetches are ignored. */
  useEffect(() => {
    if (!configHydrated) return;
    let disposed = false;
    const poll = async () => {
      /* 本地写入还没落盘时不要拉远端：否则读到的是旧记录，应用回去会把用户
         刚关掉的背景又点亮。队列清空后的下一次轮询会补上比对。 */
      // — English: do not compare against a server state we know is stale.
      if (appearanceWriter.busy) return;
      const remote = await fetchAppearanceRecord();
      if (disposed || remote === undefined) return;
      if (appearanceRecordsEqual(remote, appearanceRecordRef.current)) return;
      appearanceRecordRef.current = remote;
      appearanceEchoRef.current = remote;
      if (remote) {
        setConfig((current) => applyAppearanceRecord(current, remote));
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 2000);
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, [configHydrated, setConfig]);
  useEffect(() => {
    if (!configHydrated) return;
    // Do not persist the effective config while a thread override is active.
    // When the thread is cleared, retain the last known global snapshot.
    if (!threadId && !isLocalDraft && !persistedThreadIdRef.current) {
      /* 开发分支是线程级字段：不能进全局快照，否则下一个对话会莫名
         继承上一条线程选过的分支。
         — English: the branch is thread-scoped and must not enter the global
           snapshot, or a new conversation would inherit it. */
      const { developmentBranch: _developmentBranch, ...globalSnapshot } = config;
      void _developmentBranch;
      globalConfigRef.current = globalSnapshot as typeof config;
    }
    persistedThreadIdRef.current = threadId;
    localStorage.setItem(RUN_CONFIG_STORAGE_KEY, JSON.stringify(globalConfigRef.current));
  }, [config, configHydrated, threadId, isLocalDraft]);
  useEffect(() => {
    if (!configHydrated) return;
    (window as unknown as { suanliziDesktop?: { menu?: { setLocale(locale: 'zh' | 'en'): Promise<void> } } })
      .suanliziDesktop?.menu?.setLocale(config.locale === 'zh' ? 'zh' : 'en')
      .catch(() => undefined);
  }, [config.locale, configHydrated]);
  const visualThemeMode = config.themeMode === 'system' ? systemTheme : config.themeMode;
  /* 自定义背景色在首次开启时是「当前主题画布色」的副本；切主题后如果不跟着换，
     浅色主题会继续铺深色画布，而空态转录区是透明的 —— 聊天区整块变黑。
     只迁移仍是另一主题哨兵值的颜色，用户自己选过的背景色不受影响。
     — English: carry an auto-seeded solid canvas across theme switches; without
     it a dark canvas stays behind in light mode and the transparent idle
     transcript reads as a black chat area. User-picked colours are untouched. */
  useEffect(() => {
    if (!configHydrated) return;
    const followed = followThemeCanvasColour(config.customBackground, visualThemeMode);
    if (!followed) return;
    setConfig((current) => ({ ...current, customBackground: followed }));
  }, [config.customBackground, configHydrated, setConfig, visualThemeMode]);
  /* 旧版外观记录把自动播种的深色画布误标成 user：升级后只修一次，
     否则用户切到浅色主题时这块画布仍是 #18191b，空态转录区看起来就是黑的。
     — English: one-time repair for legacy records that marked an auto-seeded
     dark canvas as user-chosen. */
  useEffect(() => {
    if (!configHydrated) return;
    try {
      if (localStorage.getItem(BACKGROUND_SOURCE_REPAIR_KEY)) return;
      localStorage.setItem(BACKGROUND_SOURCE_REPAIR_KEY, '1');
    } catch {
      return;
    }
    setConfig((current) => {
      const repaired = repairLegacyBackgroundSource(current.customBackground);
      return repaired === current.customBackground ? current : { ...current, customBackground: repaired };
    });
  }, [configHydrated, setConfig]);
  /* 切对话时给转录区打一次 data-thread-switching，CSS 据此播一次淡入
     （styles/customBackground.css）。刻意用 ref 直接改 DOM 而不是加 state：
     加 state 会让 App 每切一次对话多渲染一轮，而任务A 刚把拖拽路径上的
     多余渲染清掉，不该在这儿又加回来。
     ⚠️ 摘除时机必须晚于动画时长，而不是「两帧后」：属性一消失，CSS 规则就不
     再命中，animation 回退成 none 并把正在播的动画直接中止 —— 实测两帧（约
     9ms）摘除时，200ms 的淡入根本来不及被看见。所以按 --sl-motion-base 加一点
     余量定时摘除。
     — English: the flag must outlive the animation, not just two frames. Removing
     it un-matches the CSS rule, which cancels the running animation mid-flight —
     measured: with a two-frame removal the 200ms fade was never visible. */
  useEffect(() => {
    if (!threadId) return;
    const transcript = transcriptRef.current;
    if (!transcript) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    transcript.dataset.threadSwitching = 'true';
    const timer = window.setTimeout(() => { delete transcript.dataset.threadSwitching; }, 240);
    return () => { window.clearTimeout(timer); delete transcript.dataset.threadSwitching; };
  }, [threadId]);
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
      /* 自定义背景：把派生调色板写成行内 CSS 变量，侧栏/卡片/边框/文字一起跟着变。
         关闭时清除行内覆盖，回到 variables.css 的内置主题色板。
         有背景图时才允许内容层毛玻璃（见下面的 data 属性）：照片直接压在
         不透明面板下会让内容读不清，而纯色背景下毛玻璃没有意义 —— 这与
         AGENTS.md「默认禁毛玻璃」一致，限定在自定义图片场景。

         ⚠️ 调色板必须同时写到 `.appShell` 上，不能只写 html：整套 `--nx-*`
         主题 token 是声明在 `.appShell` / `.appShell.theme-*` 自己身上的
         （components.css:22477、25146、25355），html 上的行内值只会被它自己的
         声明盖掉，传不下去 —— 那正是「背景只在容器里生效、侧栏还是黑的」的原因。
         行内样式优先级高于同元素的样式表声明，写在 .appShell 上才真正接管全站。
         — English: the palette must land on .appShell as well as html, because
         the --nx-* theme tokens are declared on .appShell itself; an html-level
         inline value is shadowed by that declaration and never reaches the
         subtree. Inline styles beat same-element stylesheet rules, so writing
         them on .appShell is what makes it genuinely global.
         深浅一律跟随当前主题模式，不按背景亮度判：按亮度判会让一个中明度蓝
         把整套浅色界面翻成黑面板（用户实测截图就是这样）。
         — English: light/dark follows the theme mode, not the background
         luminance; luminance flipped a mid-blue into an all-black UI. */
      /* 先按主题校正自动播种的画布色，再派生调色板 —— 不能等下面那个
         setConfig effect 再改：否则首帧会用上一个主题的深色画布先画一遍，
         空态转录区透明，用户看到的正是「浅色模式里一块黑聊天背景」。 */
      // — English: apply the theme-following colour in the same paint, not one
      // render later; a late correction shows one frame of the old dark canvas.
      const background = followThemeCanvasColour(config.customBackground, visualThemeMode)
        ?? config.customBackground
        ?? defaultConfig.customBackground;
      if (background.enabled) {
        /* 纯色与图片是**两种独立模式**，不是叠加：早期版本把图压在纯色上、纯色
           同时当图片遮罩，于是换了图却改不动颜色（颜色仍是遮罩）。现在按模式分流 ——
           纯色模式画布 = color，图片模式画布 = image，界面表面的染色源分别是
           color 与 imageTint（从图采样的主色调），两者互不参与。
           — English: solid and image are exclusive modes. The surface tint comes
           from `color` in solid mode and from the sampled `imageTint` in image
           mode; neither one leaks into the other. */
        const mode = background.mode === 'image' ? 'image' : 'solid';
        const image = mode === 'image' && typeof background.image === 'string' ? background.image.trim() : '';
        /* 切到图片模式但还没选图时按纯色渲染 —— 否则整窗只剩一张中性遮罩。 */
        const effectiveMode = mode === 'image' && !image ? 'solid' : mode;
        const tint = effectiveMode === 'image'
          ? (background.imageTint || background.color)
          : background.color;
        /* 有没有背景图决定界面带的半透明度（有图要更透，图才看得见），所以必须在
           派生之前就知道 —— 调色板里 band/bandStrong 就是按这个算出来的。 */
        const palette = deriveSurfacePalette(tint, {
          isDark: visualThemeMode === 'dark',
          imagePresent: effectiveMode === 'image',
        });
        applySurfacePalette(shell ? [root, shell] : [root], palette);
        root.dataset.customBackground = 'on';
        root.dataset.customBackgroundMode = effectiveMode;
        root.dataset.backgroundGlass = effectiveMode === 'image' ? 'on' : 'off';
        /* 图片模式的遮罩必须是**中性色**：用纯色当遮罩等于又把两种模式混在一起，
           而用界面的卡片色会让整张图蒙上一层灰绿/灰蓝。这里按主题基色给中性遮罩，
           浓度 = 1 - 图片可见度。纯色模式不需要遮罩。 */
        const opacity = Math.min(1, Math.max(0, background.imageOpacity ?? 0.85));
        const veilBase = visualThemeMode === 'dark' ? '#0b0c0e' : '#ffffff';
        root.style.setProperty('--nx-custom-bg-image', effectiveMode === 'image' ? `url("${image}")` : 'none');
        root.style.setProperty('--nx-custom-bg-veil', effectiveMode === 'image'
          ? `color-mix(in srgb, ${veilBase} ${Math.round((1 - opacity) * 100)}%, transparent)`
          : 'transparent');
        root.style.setProperty('--nx-custom-bg-fit', background.imageFit ?? 'cover');
        root.style.setProperty('--nx-custom-bg-color', palette.canvas);
      } else {
        clearSurfacePalette(shell ? [root, shell] : [root]);
        delete root.dataset.customBackground;
        delete root.dataset.customBackgroundMode;
        delete root.dataset.backgroundGlass;
        for (const token of ['--nx-custom-bg-image', '--nx-custom-bg-veil', '--nx-custom-bg-fit', '--nx-custom-bg-color']) {
          root.style.removeProperty(token);
        }
      }
      /* 切换动画的三个开关也下发到根元素，CSS 用属性选择器决定是否启用过渡。 */
      const animations = config.transitionAnimations ?? defaultConfig.transitionAnimations;
      root.dataset.animConversation = animations.conversation ? 'on' : 'off';
      root.dataset.animPanel = animations.panel ? 'on' : 'off';
      root.dataset.animTheme = animations.theme ? 'on' : 'off';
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

    /* 整屏交叉淡化用一个独立属性触发，不能复用 data-theme-switching：
       那个属性的寿命只有两帧（上面就是双 rAF 摘掉的），120ms 的动画会被
       当场中止 —— 实测进度到 13.9% 就归零。这里按动画时长加余量定时摘除，
       与对话切换动画的做法保持一致（见上面的 240ms）。
       只在明暗主题真正变化时播，首次挂载与其他外观项变化都不播。
       — English: the cross-fade needs its own attribute; data-theme-switching
       only lives two frames, which cancelled the animation at ~14% (measured).
       Timed removal, and only when the effective mode actually changed. */
    const previousMode = observedThemeModeRef.current;
    const themeActuallyChanged = previousMode !== null && previousMode !== visualThemeMode;
    observedThemeModeRef.current = visualThemeMode;
    let fadeTimer: number | null = null;
    if (shell && themeActuallyChanged && (config.transitionAnimations?.theme ?? true)
      && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      shell.dataset.themeFading = 'true';
      fadeTimer = window.setTimeout(() => { delete shell.dataset.themeFading; }, 160);
    }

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
    return () => {
      cancelAnimationFrame(raf);
      restore();
      if (fadeTimer !== null) window.clearTimeout(fadeTimer);
      if (shell) delete shell.dataset.themeFading;
    };
  }, [
    config.themeMode,
    visualThemeMode,
    config.fontScale,
    config.density,
    /* 自定义背景与切换动画也在这个 effect 里落地，必须进依赖数组，
       否则设置页改了背景/动画后界面不刷新（要等下一次主题变化才生效）。 */
    config.customBackground,
    config.transitionAnimations,
  ]);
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
  /* 自动跟随（吸底、锚定、用户上滚后不拽回）已交给 assistant-ui 的
     ThreadPrimitive.Viewport，App 这里只保留「回到底部按钮显不显示」。
     原先那一套 rAF 贴底 + wheel/touch 意图锁 + distance 状态机，正是
     "刚贴底又弹回、上滚被拽回" 的来源。
     — English: auto-follow now belongs to assistant-ui's viewport; App only
       keeps the return-to-bottom affordance. */
  function handleTranscriptScrollElement(transcript: HTMLElement): void {
    /* 正文不再有滑块（见 transcriptVisual.css 的 scrollbar-width:none），
       所以这里只维护「回到底部」按钮的显隐，不再打 data-scrolling。
       — English: no scrollbar to reveal anymore; only the return-to-bottom
         affordance is tracked here. */
    const distanceFromBottom = transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight;
    const next = {
      following: distanceFromBottom <= 24,
      showReturnToBottom: distanceFromBottom > 64,
    };
    if (transcriptFollowRef.current.following === next.following
      && transcriptFollowRef.current.showReturnToBottom === next.showReturnToBottom) return;
    transcriptFollowRef.current = next;
    setTranscriptFollow(next);
  }

  function handleReturnToBottom(): void {
    const scroller = transcriptScrollParentRef.current;
    if (!scroller) return;
    scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
    const next = { following: true, showReturnToBottom: false };
    transcriptFollowRef.current = next;
    setTranscriptFollow(next);
  }

  /* 输入框独占 .contentGrid 的第二行；观察它的高度变化，在工具条换行、
     文字变多或待发送卡片出现时，如果用户仍在跟随最新输出，就重新贴到
     转录区底部。
     — Chinese: the composer owns its own grid row now; when its height
       changes, re-pin following transcripts to the bottom. */
  // 窄屏下窗口变宽时自动收起 sidebar 抽屉 — Chinese: auto-close sidebar drawer when resizing to wide
  useEffect(() => {
    function onResize() { if (window.innerWidth >= 768) setSidebarOpen(false); }
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  // 新建只打开本地编辑页。切走无需 DELETE，更不会误删已有对话或正在提交的回合。
  function createConversation(workspaceRoot = '', conversationKind: 'chat' | 'project' = 'project') {
    if (creatingDraft.current || busy) return;
    draftGeneration.current += 1;
    opsStartGenerationRef.current += 1;
    threadLoadGuardRef.current.dispose();
    if (eventSourceRecoveryTimerRef.current !== null) {
      window.clearTimeout(eventSourceRecoveryTimerRef.current);
      eventSourceRecoveryTimerRef.current = null;
    }
    eventSourceRef.current?.close();
    eventSourceRef.current = null;
    const root = conversationKind === 'project' ? workspaceRoot.trim() : '';
    const draft = localDraft.current;
    const defaults = globalConfigRef.current;
    const next = draft?.config ?? {
      ...defaults, workspaceRoot: root, hasWorkspace: Boolean(root), developmentBranch: '',
      accessPolicy: defaults.accessPolicy ? { ...defaults.accessPolicy, workspaceRoot: root } : defaults.accessPolicy,
    };
    setConfig(current => ({ ...next, ...pickAppearanceConfig(current) }));
    if (root) setRememberedWorkspaceRoots(current => rememberWorkspaceRoots(current, [root]));
    threadIdRef.current = '';
    setDraftOpen(true);
    setWorkspaceView('chat');
    resetWorkflowState();
    setEvents([]);
    setPendingDecision(null);
    setRightPaneVisible(false);
    useTranscriptStore.setState({
      threadId: '', loading: false, turns: [], items: [], threadUsage: null, threadChildren: [],
      runningTurnIds: new Set(), compactionPressure: null, itemsWindowed: false, earlierCursor: 0,
      hasEarlierItems: false, loadingEarlier: false, status: t(config.locale, 'ready'),
    });
    useComposerStore.setState({
      input: '', images: [], composerFileReferences: [], composerTextFiles: [], composerTextPreview: null,
      activeSlashOption: null, preparingTurn: null, busy: false, executionMode: 'chat', thinkingMode: next.reasoningEffort,
      ...draft?.composer,
    });
    window.requestAnimationFrame(() => composerInputRef.current?.focus());
  }

  async function commitLocalDraft(): Promise<boolean> {
    if (!isLocalDraft) return true;
    if (creatingDraft.current || threadIdRef.current) return false;
    const generation = draftGeneration.current;
    creatingDraft.current = true;
    setActionBusy(true);
    try {
      const root = activeWorkspaceRoot.trim();
      const response = await fetch('/api/threads', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: t(config.locale, 'untitled'), conversationKind: root ? 'project' : 'chat',
          config: { ...threadApiConfig, workspaceRoot: root, hasWorkspace: Boolean(root), developmentBranch: config.developmentBranch ?? '' },
        }),
      });
      if (!response.ok) throw new Error('Create thread failed');
      const { thread } = await response.json() as { thread: ThreadMeta };
      if (!thread?.threadId) throw new Error('Create thread failed');
      if (generation !== draftGeneration.current || threadIdRef.current) return false;
      writeStoredWorkbenchVisibility(false, thread.threadId);
      setThreads(current => [thread, ...current.filter(t => t.threadId !== thread.threadId)]);
      localDraft.current = null;
      await loadThread(thread.threadId, loadThreadHooks, { preserveComposer: true });
      return threadIdRef.current === thread.threadId;
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error));
      return false;
    } finally {
      creatingDraft.current = false;
      setActionBusy(false);
    }
  }
  function createPlainConversation() {
    if (!busy) createConversation('', 'chat');
  }

  /* 输入框底部的工作区切换：写回当前线程元信息与全局默认。 */
  async function selectComposerWorkspace(root: string): Promise<void> {
    const target = root.trim();
    const hasWorkspace = Boolean(target);
    if (isLocalDraft) {
      setConfig(current => ({
        ...current, hasWorkspace, workspaceRoot: target, developmentBranch: '',
        accessPolicy: current.accessPolicy ? { ...current.accessPolicy, workspaceRoot: target } : current.accessPolicy,
      }));
      if (target) setRememberedWorkspaceRoots(current => rememberWorkspaceRoots(current, [target]));
      return;
    }
    setConfig((current) => {
      globalConfigRef.current = { ...globalConfigRef.current, hasWorkspace, workspaceRoot: target };
      return { ...current, hasWorkspace, workspaceRoot: target };
    });
    try {
      await saveGlobalDefaults({ hasWorkspace, workspaceRoot: target });
    } catch {
      // 后端不可达时本地状态仍然生效，下次启动以服务端为准。
    }
    if (hasWorkspace) {
      setRememberedWorkspaceRoots((current) => rememberWorkspaceRoots(current, [target]));
    }
    const targetThreadId = threadIdRef.current;
    if (!targetThreadId) return;
    try {
      const response = await fetch(`/api/threads/${encodeURIComponent(targetThreadId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        // 中文注释：工作区一旦选定，线程就必须从「对话」组移到对应工作区/项目组；
        // 只改 hasWorkspace/workspaceRoot 不够，tags.conversationKind 仍是 chat
        // 时 buildPlainChatThreads 会继续把它当纯对话。 — English: also flip the
        // conversation kind so the sidebar regroups the thread immediately.
        body: JSON.stringify({
          hasWorkspace,
          workspaceRoot: target,
          tags: { conversationKind: hasWorkspace ? 'project' : 'chat' },
        }),
      });
      if (!response.ok) throw new Error('patch workspace failed');
      await refreshThreads();
      if (threadIdRef.current === targetThreadId) await loadThread(targetThreadId, loadThreadHooks);
    } catch {
      addEvent({
        kind: 'error',
        title: config.locale === 'zh' ? '工作区切换未保存' : 'Workspace change not saved',
        detail: config.locale === 'zh' ? '界面已切换，但线程元信息写入失败。' : 'UI switched but thread metadata was not persisted.',
        tone: 'danger',
      });
    }
  }

  async function pickComposerWorkspaceFolder(): Promise<string | null> {
    if (busy) return null;
    try {
      return await pickWorkspaceRoot();
    } catch (error) {
      setDialog(workspacePickerNotice(config.locale, error));
      return null;
    }
  }

  /* 新建工作区：写入显示名（留空则用文件夹名）并把当前线程切过去。 */
  async function createComposerWorkspace(root: string, name: string): Promise<void> {
    const trimmedRoot = root.trim();
    if (!trimmedRoot) return;
    if (name.trim()) {
      setWorkspaceNames((current) => setWorkspaceName(current, trimmedRoot, name));
    }
    await selectComposerWorkspace(trimmedRoot);
  }
  async function createConversationWithWorkspacePicker() {
    if (busy) return;
    setStatus(workspacePickerStatus(config.locale));
    try {
      const workspaceRoot = await pickWorkspaceRoot(); if (!workspaceRoot) { setStatus(t(config.locale, 'ready')); return; }
      setRememberedWorkspaceRoots((current) => rememberWorkspaceRoots(current, [workspaceRoot]));
      createConversation(workspaceRoot, 'project');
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
    const pickedImages = picked.flatMap((file) => (
      file.dataUrl ? [{ name: file.name || 'image', dataUrl: file.dataUrl }] : []
    ));
    if (pickedImages.length > 0) appendComposerImages(pickedImages);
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

  async function selectThinkingMode(next: ComposerThinkingMode): Promise<void> {
    setThinkingMode(next);
    const overrides = next === 'workflow'
      ? HIGH_AUTONOMY_OVERRIDES
      : { reasoningEffort: next };
    setConfig((current) => ({ ...current, ...overrides }));
    await saveThreadModelOverrides(overrides);
  }

  /**
   * 选定开发分支：写进线程覆盖（随线程保存），并更新本地状态。
   * 分支切换本身已由服务端完成并校验（见 /api/workspaces/branches/activate）。
   */
  async function selectDevelopmentBranch(branch: string): Promise<void> {
    if (isLocalDraft) { setConfig(current => ({ ...current, developmentBranch: branch })); return; }
    const targetThreadId = threadIdRef.current;
    if (!targetThreadId) {
      throw new Error(config.locale === 'zh' ? '当前对话尚未创建，无法保存开发分支' : 'No active conversation to store the branch');
    }
    const previous = config.developmentBranch ?? '';
    setConfig((current) => ({ ...current, developmentBranch: branch }));
    try {
      const persisted = await patchThreadConfigOverrides(targetThreadId, { developmentBranch: branch });
      if (threadIdRef.current !== targetThreadId) return;
      setConfig((current) => ({ ...current, ...persisted }));
    } catch (error) {
      // 持久化失败就回滚本地状态；调用方会把原因写进事件流并尽量切回原分支。
      // — English: roll back local state on persistence failure.
      if (threadIdRef.current === targetThreadId) {
        setConfig((current) => ({ ...current, developmentBranch: previous }));
      }
      throw error;
    }
    addEvent({
      kind: 'config',
      title: config.locale === 'zh' ? '已选择开发分支' : 'Development branch selected',
      detail: branch,
      tone: 'success',
    });
  }

  function reportDevelopmentBranchError(reason: unknown): void {
    const detail = reason instanceof Error ? reason.message : String(reason);
    addEvent({
      kind: 'error',
      title: config.locale === 'zh' ? '开发分支操作失败' : 'Development branch failed',
      detail,
      tone: 'warning',
    });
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
    const imageOnlyTurn = (mode === 'chat' || mode === 'plan') && images.length > 0;
    if (!objective.trim() && !imageOnlyTurn) return false;
    if ((mode === 'chat' || mode === 'plan') && !await commitLocalDraft()) return false;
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
      await sendMessage(sendMessageHooks, undefined, objective);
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

    if (!(await commitLocalDraft())) return false;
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
    if (!await commitLocalDraft()) return false;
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
        if (!await commitLocalDraft()) return false;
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
  /** 把当前输入放进待发送队列。忙时回车、以及用户主动暂存都走这里。 */
  function queueComposerMessage(): boolean {
    const targetThreadId = threadIdRef.current;
    if (!targetThreadId) return false;
    const foldedFileRefs = composerTextFiles.map((file) => file.path).filter(Boolean);
    const mergedRefs = [...new Set([...composerFileReferences, ...foldedFileRefs])];
    const message = createPendingComposerMessage({
      threadId: targetThreadId,
      text: input,
      // 队列消息自带 dataUrl，不依赖已被清空的草稿 id。
      images: images.map((image) => ({ name: image.name, dataUrl: image.dataUrl })),
      fileReferences: mergedRefs,
      mode: executionMode,
    });
    if (!message) return false;
    setPendingMessages((current) => appendPendingMessage(current, message).slice(-20));
    setInput('');
    setImages([]);
    setComposerFileReferences([]);
    clearComposerDraftNow(targetThreadId);
    showToast(config.locale === 'zh' ? '消息已暂存，回合结束后自动发送' : 'Message queued; it will send after this turn');
    return true;
  }

  /** 编辑：把待发送消息放回输入框，并从队列中移除。 */
  function editPendingMessage(id: string): void {
    const message = pendingMessagesRef.current.find((item) => item.id === id);
    if (!message) return;
    setPendingMessages((current) => removePendingMessage(current, message.threadId, id));
    setInput(message.text);
    setImages(message.images);
    setComposerFileReferences(message.fileReferences);
    saveComposerDraftText(message.text);
    saveComposerDraftImages(message.images);
    saveComposerDraftFileReferences(message.fileReferences);
    window.requestAnimationFrame(() => composerInputRef.current?.focus());
  }

  function deletePendingMessage(id: string): void {
    const message = pendingMessagesRef.current.find((item) => item.id === id);
    if (!message) return;
    setPendingMessages((current) => removePendingMessage(current, message.threadId, id));
    showToast(config.locale === 'zh' ? '待发送消息已删除' : 'Pending message deleted');
  }

  /**
   * 立即发送：空闲时马上发出；本回合仍在执行时标记为优先，
   * 在该回合自然结束后第一时间发出，绝不为了发消息而强行中断任务。
   */
  function sendPendingMessageNow(id: string): void {
    const message = pendingMessagesRef.current.find((item) => item.id === id);
    if (!message) return;
    if (busy || actionBusy) {
      setPendingMessages((current) => markPendingSendNow(current, message.threadId, id));
      showToast(config.locale === 'zh'
        ? '当前任务执行中：本回合结束后立即发送，不中断任务'
        : 'Task is running: will send right after this turn without interrupting it');
      return;
    }
    void deliverPendingMessage(id);
  }

  /** 真正把队列消息交出去。只在当前线程空闲时调用。 */
  async function deliverPendingMessage(id: string): Promise<void> {
    if (deliveringPendingRef.current.has(id)) return;
    const message = pendingMessagesRef.current.find((item) => item.id === id);
    if (!message) return;
    if (message.threadId !== threadIdRef.current) return;
    if (busy || actionBusy) return;
    deliveringPendingRef.current.add(id);
    setPendingMessages((current) => removePendingMessage(current, message.threadId, id));
    try {
      const objective = mergeComposerFileReferences(message.text, message.fileReferences);
      await sendMessage(sendMessageHooks, message.mode === 'plan' ? modeInstructionFor('plan', config.locale) : undefined, objective, {
        imagesOverride: message.images,
        clearComposerImages: false,
      });
      addEvent({
        kind: 'config',
        title: config.locale === 'zh' ? '待发送消息已发出' : 'Pending message sent',
        detail: message.text.slice(0, 160),
        tone: 'success',
      });
    } catch (reason) {
      // 发送失败就把消息放回队首，下一次空闲再试，绝不静默吞掉。
      setPendingMessages((current) => [message, ...current]);
      addEvent({
        kind: 'error',
        title: config.locale === 'zh' ? '待发送消息发送失败' : 'Pending message failed',
        detail: reason instanceof Error ? reason.message : String(reason),
        tone: 'danger',
      });
    } finally {
      deliveringPendingRef.current.delete(id);
    }
  }

  const deliverPendingMessageRef = useRef(deliverPendingMessage);
  deliverPendingMessageRef.current = deliverPendingMessage;

  // 回合结束（busy 变 false）后自动发出队首消息；留 600ms 让状态落定。
  useEffect(() => {
    if (!threadId || busy || actionBusy || pendingMessages.length === 0) return undefined;
    const next = nextPendingMessageForThread(pendingMessages, threadId);
    if (!next) return undefined;
    let cancelled = false;
    let timer = 0;

    /* 中文注释：不能只看客户端的 busy 标志。Goal / 任务型 agent 可能在
       后台 harness 里继续跑，此时发消息会被服务端以 409 拒绝。这里在真正
       发送前做一次只读健康探测；仍在执行就每 3 秒重试，等任务自然停下
       的第一个安全窗口再发，绝不主动中断任务。
       — English: probe thread health before delivering; retry while the
         background harness is still running so we never interrupt it. */
    const attempt = async (): Promise<void> => {
      if (cancelled) return;
      const health = await probeThreadHealth(next.threadId);
      if (cancelled) return;
      if (health && (health.executionStatus === 'running' || health.executionStatus === 'stopping' || health.executionStatus === 'waiting_user_input')) {
        timer = window.setTimeout(() => void attempt(), 3000);
        return;
      }
      void deliverPendingMessageRef.current(next.id);
    };

    timer = window.setTimeout(() => void attempt(), next.sendNow ? 0 : 600);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [threadId, busy, actionBusy, pendingMessages]);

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
    /* 防抖定时器必须按线程分开，并在调度时锁定目标线程。否则在 A 输入后
       立刻切到 B，旧定时器要么被 B 取消，要么把 A 的草稿写到 B 上。 */
    const targetThreadId = threadIdRef.current;
    if (!targetThreadId) return;
    const timers = composerDraftTextTimersRef.current;
    const previous = timers.get(targetThreadId);
    if (previous !== undefined) window.clearTimeout(previous);
    const timer = window.setTimeout(() => {
      timers.delete(targetThreadId);
      void patchComposerDraft(targetThreadId, { text }).catch(() => undefined);
    }, 300);
    timers.set(targetThreadId, timer);
  }

  function clearComposerDraftNow(threadId: string | undefined): void {
    const currentThreadId = threadId || threadIdRef.current;
    if (!currentThreadId) return;
    const timers = composerDraftTextTimersRef.current;
    const pending = timers.get(currentThreadId);
    if (pending !== undefined) {
      window.clearTimeout(pending);
      timers.delete(currentThreadId);
    }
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
    if (!currentThreadId) { setImages(next); return; }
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
      window.requestAnimationFrame(() => composerInputRef.current?.focus());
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
    /* busy 从 true 收敛到 false（回合结束 / 失败 / 中断）时也要重新探测：
       服务端异常让回合卡死后，用户不再切对话，旧的「只在挂载时探测一次」
       就永远不会点亮「继续」横幅，用户看到的是卡死。探测是只读的，
       busy 本身不进探测条件，只作为「回合刚结束」的重探触发器。
       — English: re-probe when busy settles to false. A server-side failure
         can leave a turn wedged; without re-probing the resume banner never
         lights up because the user never switches threads. */
  }, [hasActiveThread, threadId, workspaceView, busy]);

  const showResumeBanner = Boolean(
    hasActiveThread
    && staleTurnId
    && staleTurnId !== resumeBannerDismissedFor
    /* busy 不再拦截：staleTurnId 来自服务端 /state 探测，比本地 busy 更可信。
       服务端异常让 busy 卡死时，横幅必须能出现，否则用户永远等不到「继续」。 */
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
  async function saveMemorySettings(patch: Partial<RunConfig>) {
    const next = { ...config, ...patch };
    setConfig(next);
    const response = await fetch('/api/memories/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        settings: {
          memoryEnabled: next.memoryEnabled,
          autoExtractMemories: next.autoExtractMemories,
          useColdMemories: next.useColdMemories,
          memoryInjectLimit: next.memoryInjectLimit,
          memoryTokenBudget: next.memoryTokenBudget,
          episodeMemoryEnabled: next.episodeMemoryEnabled,
          episodeInjectLimit: next.episodeInjectLimit,
          episodeTokenBudget: next.episodeTokenBudget,
          episodeSwitchCooldownTurns: next.episodeSwitchCooldownTurns,
          episodeSealIdleMinutes: next.episodeSealIdleMinutes,
          episodeColdAfterDays: next.episodeColdAfterDays,
          episodeFtsCandidateLimit: next.episodeFtsCandidateLimit,
        },
      }),
    });
    if (!response.ok) {
      addEvent({
        kind: 'error',
        title: config.locale === 'zh' ? '记忆设置失败' : 'Memory setting failed',
        detail: 'Unable to save memory settings',
        tone: 'danger',
      });
    }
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
            <strong>{activeThread?.title || workflowTitle || t(config.locale, isLocalDraft ? 'untitled' : 'noConversation')}</strong>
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
                  {/* 运行观察不再是独立浮层：它是右栏「活动」面板末尾的一节
                      （Goal 与动态工作流，一行一条、点开看详情）。这里只负责把
                      右栏打开并切到活动标签。
                      — English: the run observer now lives inside the activity
                        pane; this entry just opens that tab. */}
                  <button type="button" role="menuitem" onClick={() => { setTopbarMenuOpen(false); setRightPaneVisible(true); setObserverRequestVersion((n) => n + 1); }}><Icon name="workflow" /><span>{config.locale === 'zh' ? '运行观察' : 'Run observer'}</span></button>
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
        {/* overlay/sheet mode lifts RightPane out of the grid: it is a fixed
           sibling positioned outside .contentGrid so the transcript column
           stays full width without being compressed by a phantom third grid
           track. In side mode, RightPane stays inside .contentGrid as a normal
           grid cell. */}
        <div className={['contentGrid', showRightPane && responsiveMode !== 'side' ? 'narrowPaneOpen' : ''].filter(Boolean).join(' ')} ref={contentGridRef} style={{ gridTemplateColumns: rightPaneGridTemplateColumns }}>
          <section className="transcript" ref={transcriptRef}>
                {/* 转录区四屏（空闲 / 骨架 / 空态 / 内容）的分支判定已收进
                    TranscriptRegion 的 resolveTranscriptView；这里只做布局接线。
                    — English: branch resolution lives in TranscriptRegion; this is layout wiring. */}
                <TranscriptRegion
                  hasActiveThread={hasActiveThread}
              loading={transcriptLoading}
              itemCount={items.length}
              preparing={preparingTurn?.threadId === threadId}
              workflowView={workspaceView === 'workflow'}
              emptyMessage={workspaceView === 'workflow'
                ? (config.locale === 'zh' ? '从下方输入工作流目标，或描述节点修改要求。' : 'Describe a workflow goal or node change below.')
                : t(config.locale, 'empty')}
              locale={config.locale}
              idleAnimationLeaf={config.idleAnimationLeaf !== false}
              idleAnimationPetal={config.idleAnimationPetal === true}
              idleTheme={shortcutThemeMode === 'light' ? 'light' : 'dark'}
              turnEntries={transcriptTurnSummaries}
              groups={transcriptGroups}
              runningTurnIds={runningTurnIds}
              transcriptRef={transcriptRef}
              scrollerRef={transcriptScrollParentRef}
              endRef={transcriptEndRef}
              onSelectTurn={scrollToTranscriptTurn}
              onScroll={handleTranscriptScrollElement}
              opsAnchor={currentOpsTaskAnchor}
              opsAnchorBusy={opsTaskAnchorBusy}
              onOpsAction={handleOpsTaskAction}
              showResumeBanner={showResumeBanner}
              onResumeInterruption={() => void handleResumeInterruption()}
              onDismissResumeBanner={() => setResumeBannerDismissedFor(staleTurnId ?? 'dismissed')}
              rollbackTurnId={latestRollbackTurnId}
              busy={busy}
              actionBusy={actionBusy}
              childActivityByThread={childActivityByThread}
              subagentDirectory={subagentDirectory}
              workspaceRoot={activeWorkspaceRoot}
              userAvatarId={config.userAvatarId}
              customUserAvatarDataUrl={config.customUserAvatarDataUrl}
              onBranch={branchFromTurn}
              onCopy={copyMessage}
              onRollback={rollbackToTurn}
              onRegenerate={regenerateFromTurn}
              onPreviewFile={previewFileFromItem}
              onOpenFile={openFileFromItem}
              onOpenAgent={openAgentDetail}
              onPreviewCommand={previewCommandInWorkbench}
              hasEarlierItems={hasEarlierItems}
              loadingEarlier={loadingEarlier}
              itemsWindowed={itemsWindowed}
              onLoadEarlier={() => void loadEarlierItems(threadId)}
            />
          </section>
          {showRightPane ? (
            <>
              {responsiveMode === 'side' ? (
              <button
                type="button"
                className="rightPaneDivider"
                aria-label={config.locale === 'zh' ? '调整右侧栏宽度' : 'Resize right panel'}
                title={config.locale === 'zh' ? '拖拽调整右侧栏宽度' : 'Drag to resize right panel'}
                onPointerDown={startRightPaneResize}
              />
              ) : null}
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
                  observerRequestVersion={observerRequestVersion}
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
                  terminalRequestVersion={terminalRequest?.threadId === threadId ? terminalRequest.version : 0}
                  suspendBrowser={suspendNativeBrowser}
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
                  responsiveMode={responsiveMode}
                  onTabChange={trackWorkbenchTab}
                  agentDetailRequest={agentDetailRequest?.ownerThreadId === threadId ? agentDetailRequest : null}
                  onOpenCommandTerminal={(handler) => { openCommandTerminalRef.current = handler; }}
                  onCloseRequest={handleCloseWorkbench}
                  showOps={hasActiveThread && opsSessionActive}
                  opsTask={hasActiveThread ? currentOpsTaskDetail?.task ?? null : null}
                  opsTaskEvents={hasActiveThread ? currentOpsTaskDetail?.events ?? [] : []}
                  opsTaskBusy={opsTaskAnchorBusy}
                  threads={threads}
                  onSaveMemorySettings={saveMemorySettings}
                  onToggleThreadMemoryEnabled={(enabled) => void toggleThreadMemoryExcluded(!enabled)}
                  opsKnowledgeScope={opsKnowledgeScope}
                  onOpsKnowledgeScopeChange={setOpsKnowledgeScope}
                  onOpsTaskAction={handleOpsTaskAction}
                  onOpsRunTest={handleOpsRunTest}
                  onOpsSaveIncident={saveOpsIncident}
                />
              )}
            </>
          ) : null}
          <ComposerBar
            subagents={hasActiveThread ? subagentRows : []}
            selectedSubagentId={agentDetailVisible && agentDetailRequest?.ownerThreadId === threadId ? agentDetailRequest.threadId : undefined}
            onOpenSubagent={openAgentDetail}
            activeSlashOption={activeSlashOption} activeThreadId={threadId} actionBusy={actionBusy} addFileReference={addWorkspaceFileToComposer} applyModelPreset={applyModelPreset} botConfig={botConfig} botStatus={botStatus} busy={busy} pendingMessages={pendingMessagesForThread(pendingMessages, threadId ?? '')} onQueueMessage={queueComposerMessage} onSendPendingMessage={(id) => sendPendingMessageNow(id)} onEditPendingMessage={editPendingMessage} onDeletePendingMessage={deletePendingMessage} composerInputRef={composerInputRef} config={config} executionMode={executionMode} thinkingMode={thinkingMode} onThinkingModeChange={(mode) => { void selectThinkingMode(mode).catch(reportThinkingModeError); }} onExecutionModeChange={selectExecutionMode} draggingImage={draggingImage} filteredSlashOptions={filteredSlashOptions} handleDrop={handleDrop} handleFileSelect={handleFileSelect} pickComposerFiles={pickLocalComposerFiles} handlePaste={handlePaste} images={images} input={input} fileReferences={composerFileReferences} composerTextFiles={composerTextFiles} composerTextPreview={composerTextPreview} onOpenTextFile={(file) => { void openComposerTextFile(file); }} onRemoveTextFile={removeComposerTextFile} modelPresets={modelPresets} providers={providers} openRemoteAssistants={openRemoteAssistants} persistThreadConfigOverrides={saveThreadModelOverrides} saveDraftText={saveComposerDraftText} saveDraftImages={saveComposerDraftImages} saveDraftFileReferences={saveComposerDraftFileReferences} removeImage={removeImage} removeFileReference={(path) => { const next = composerDraftFileReferencesRef.current.filter((item) => item !== path); setComposerFileReferences(next); saveComposerDraftFileReferences(next); }} rightPaneVisible={showRightPane} selectSlashOption={selectSlashOption} setActiveSlashOption={setActiveSlashOption} setConfig={setConfig} setDraggingImage={setDraggingImage} setInput={setInput} slashVisible={slashVisible} stopTurn={() => stopTurn(sendMessageHooks)} submitComposer={submitComposer} workflowMode={workspaceView === 'workflow'} workflowPlanning={workflowPlanning} workspaceRoot={activeWorkspaceRoot} workspaceOptions={rememberedWorkspaceRoots} workspaceNames={workspaceNames} onSelectWorkspace={(root) => void selectComposerWorkspace(root)} onPickWorkspaceFolder={pickComposerWorkspaceFolder} onCreateWorkspace={(root, name) => void createComposerWorkspace(root, name)} developmentBranch={config.developmentBranch ?? ''} onSelectDevelopmentBranch={selectDevelopmentBranch} onDevelopmentBranchError={reportDevelopmentBranchError} usageStrip={hasActiveThread && usagePanelVisible ? (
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


/* resolveCanvasColor 已外移到 shared/theme.ts —— 入口文件只接线，不写实现。
   — English: the implementation moved to shared/theme.ts; App only wires it. */

