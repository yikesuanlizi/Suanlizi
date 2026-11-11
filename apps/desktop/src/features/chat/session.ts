/**
 * 会话簇共享逻辑（从 main.tsx 迁出）。
 *
 * 这里承载对话会话相关的函数：事件记录 addEvent、对话加载 loadThread、SSE 编排、
 * 发送/停止/回合操作等。函数之间相互调用形成闭环，集中在同一模块内以避免循环 import。
 *
 * state 一律通过 zustand 各 store 的 .getState() 读写（不经过 React hook）；
 * 共享的可变引用统一使用 sessionRefs.ts 的模块级单例。
 */
import type { AgentDecisionRequest } from '@suanlizi/protocol';
import { useShellStore } from '../shell/shellStore.js';
import { useComposerStore } from '../composer/composerStore.js';
import { useConfigStore } from '../config/configStore.js';
import { useTranscriptStore } from './transcriptStore.js';
import { useWorkflowStore } from '../workflow/workflowStore.js';
import type { ApprovalRequest, ThreadChildInfo, ThreadItem, ThreadMeta, ThreadUsage, TurnMeta } from '../../shared/types.js';
import type { RunConfig } from '../../config/config.js';
import { mergeThreadSnapshotConfig, pickAppearanceConfig } from '../../config/appearanceSync.js';
import { mergeIncomingItems } from './threadItems.js';
import { describeEvent, applyAgentMessageDelta, applyCommandOutputDelta, removeThreadItem, withSyntheticUserMessages, type EventDraft } from './threadView.js';
import { resolveSnapshotBusy } from '../thread/snapshotBusy.js';
import { loadThreadWorkflow } from '../workflow/workflow.js';
import { fetchThreadConfigOverrides } from '../../api/threadConfigClient.js';
import { isTaskRuntimeEvent } from '../monitor/taskRuntimeMonitor.js';
import { actionDetail, actionTitle } from './threadItems.js';
import { clearComposerDraftRemote } from '../../api/composerDraftClient.js';
import type { ComposerImage } from '../composer/composerStore.js';
import { fetchComposerDraft } from '../../api/composerDraftClient.js';
import { t } from '../../shared/i18n.js';
import { eventItemId, parseApiErrorMessage, runtimeConfigPayload } from '@suanlizi/app-core';
import {
  eventCounter,
  eventSourceRecoveryTimerRef,
  eventSourceRef,
  eventStreamRafRef,
  globalConfigRef,
  opsStartGenerationRef,
  opsStartLoadTargetRef,
  sendMessageGuardRef,
  activeTurnIdRef,
  activeTurnThreadIdRef,
  threadEventSourceGenerationRef,
  threadIdRef,
  threadLoadGuardRef,
  turnWatchEpochRef,
  turnWatchRef,
} from './sessionRefs.js';

/** main.tsx 原内联类型 — 运行时状态快照。 */
export type RuntimeStateSnapshot = { executionStatus?: string; decisionRequest?: AgentDecisionRequest | null };

/** 记录一条事件到活动流（带去重与 80 条上限）。等价于原 main.tsx 的 addEvent。 */
export function addEvent(event: EventDraft): void {
  const setEvents = useShellStore.getState().setEvents;
  eventCounter.current += 1;
  setEvents((current) => {
    const displayKey = [event.kind, event.title, event.detail, event.tone].join('\n');
    const next = {
      id: eventCounter.current,
      key: event.key ?? displayKey,
      kind: event.kind,
      title: event.title,
      detail: event.detail,
      tone: event.tone,
      timestamp: new Date().toISOString(),
    };
    const existingIndex = current.findIndex((item) => {
      if (item.key === next.key) return true;
      return [item.kind, item.title, item.detail, item.tone].join('\n') === displayKey;
    });
    if (existingIndex >= 0) {
      const updated = current.map((item, index) => (index === existingIndex ? { ...item, ...next } : item));
      return [updated[existingIndex], ...updated.filter((_, index) => index !== existingIndex)].slice(0, 80);
    }
    return [next, ...current].slice(0, 80);
  });
}
/** zustand setter 与 useState setter 兼容：refreshApprovals 供轮询 effect 复用。 */
export function mergeApproval(approval: ApprovalRequest): void {
  const setPendingApprovals = useShellStore.getState().setPendingApprovals;
  setPendingApprovals((current) =>
    current.some((item) => item.requestId === approval.requestId) ? current : [...current, approval],
  );
}

export async function refreshThreads(): Promise<void> {
  const response = await fetch('/api/threads');
  if (!response.ok) return;
  const data = (await response.json().catch(() => null)) as { threads?: ThreadMeta[] } | null;
  // 子 agent 线程只在右侧智能体面板展示，不进左侧对话栏
  // — Chinese: sub-agent threads surface in the right agents pane, never in the left conversation list
  useTranscriptStore.getState().setThreads((data?.threads ?? []).filter((thread) => !thread.parentThreadId));
}

export async function refreshApprovals(): Promise<void> {
  const response = await fetch('/api/approvals');
  if (!response.ok) return;
  const data = (await response.json()) as { approvals?: ApprovalRequest[] };
  useShellStore.getState().setPendingApprovals(data.approvals ?? []);
}

export async function refreshThreadChildren(id: string): Promise<void> {
  const setThreadChildren = useTranscriptStore.getState().setThreadChildren;
  if (!id) return setThreadChildren([]);
  const response = await fetch(`/api/threads/${id}/children?recursive=1`);
  if (!response.ok) return setThreadChildren([]);
  const data = (await response.json()) as { children?: ThreadChildInfo[] };
  setThreadChildren(data.children ?? []);
}

export type ThreadSnapshotGuard = {
  signal?: AbortSignal;
  isCurrent: () => boolean;
  preserveCurrentItems?: boolean;
  terminalTurnId?: string;
  reconcileBusy?: boolean;
  requestEpoch?: number;
  /** 对话切换时由 loadThread 统一释放骨架，避免快照、配置、草稿分几次露出来。 */
  deferLoadingRelease?: boolean;
};

/** 首屏载入的 items 条数（服务端 ?tail= 快路径）。 */
// — English: how many items the first screen loads via the ?tail= fast path
export const FIRST_PAGE_ITEMS = 120;
/** 「加载更早消息」每次向前取的条数。 */
// — English: how many items each "load earlier" step fetches
export const EARLIER_PAGE_ITEMS = 120;

/**
 * 向上翻页加载更早的消息。
 *
 * 首屏只取了尾部 `FIRST_PAGE_ITEMS` 条，历史靠这里按 `before` 游标逐页补回。
 * 三件事必须做对：
 *  1. 用 `withSyntheticUserMessages` 重新生成占位用户消息 —— 分页拿到的片段
 *     里可能没有 user_message（它属于更早的页），必须按 turns 补齐，否则
 *     加载更早的消息后会出现「没有用户提问的 Agent 回复」。
 *  2. 合并到现有 items 的**前面**，不是覆盖，也不是按 id 重排（重排会把
 *     已经渲染的流式内容顶走）。
 *  3. 失败时保留旧游标与 `hasEarlier`，让用户可以重试；成功后推进游标。
 * — English: page backwards through earlier messages. Rebuild the synthetic user
 * messages for the fetched slice, prepend rather than replace, and keep the old
 * cursor when the request fails so the user can retry.
 */
export async function loadEarlierItems(threadId: string): Promise<void> {
  const transcript = useTranscriptStore.getState();
  if (!threadId || threadId !== threadIdRef.current) return;
  if (!transcript.hasEarlierItems || transcript.loadingEarlier || transcript.earlierCursor <= 0) return;
  transcript.setLoadingEarlier(true);
  let response: Response;
  try {
    response = await fetch(
      `/api/threads/${encodeURIComponent(threadId)}?before=${transcript.earlierCursor}&limit=${EARLIER_PAGE_ITEMS}`,
    );
  } catch {
    useTranscriptStore.getState().setLoadingEarlier(false);
    return;
  }
  if (!response.ok) {
    useTranscriptStore.getState().setLoadingEarlier(false);
    return;
  }
  const data = (await response.json()) as {
    items?: ThreadItem[];
    turns?: TurnMeta[];
    firstSequence?: number;
    hasEarlier?: boolean;
  };
  // 翻页期间用户可能已经切走：绝不能把旧线程的历史写进新线程。
  if (threadIdRef.current !== threadId) {
    useTranscriptStore.getState().setLoadingEarlier(false);
    return;
  }
  const pageItems = (data.items ?? []) as ThreadItem[];
  /* 合并后按 turns 重新排一遍顺序：分页片段里通常没有 user_message（它在更早
     的页里），必须用 turns 补齐占位用户消息，否则会看到「没有用户提问的回复」。
     同时这也会把整个列表按 turn 顺序规范一遍，避免「前插的历史排在流式内容后面」。
     — English: after merging, re-normalise the order against `turns`. The page
     slice usually has no user_message (it lives on an earlier page), so the
     placeholder user messages must be rebuilt from turns; this also restores the
     canonical turn order instead of leaving prepended history out of order. */
  useTranscriptStore.getState().setItems((current) =>
    withSyntheticUserMessages(data.turns ?? [], mergeIncomingItems(current, pageItems)) as ThreadItem[],
  );
  const nextCursor = typeof data.firstSequence === 'number' ? data.firstSequence : 0;
  const store = useTranscriptStore.getState();
  store.setEarlierCursor(nextCursor);
  store.setHasEarlierItems(data.hasEarlier === true && nextCursor > 0);
  store.setLoadingEarlier(false);
}

export function updatePreparingTurnId(eventThreadId: string, turnId: string): void {
  useComposerStore.getState().setPreparingTurn((current) => current && current.threadId === eventThreadId
    ? { ...current, turnId }
    : current);
}

export function clearPreparingTurn(eventThreadId: string, eventTurnId?: unknown): void {
  useComposerStore.getState().setPreparingTurn((current) => {
    if (!current || current.threadId !== eventThreadId) return current;
    if (current.turnId && typeof eventTurnId === 'string' && current.turnId !== eventTurnId) return current;
    return null;
  });
}

export async function reloadThreadSnapshot(id: string, guard?: ThreadSnapshotGuard): Promise<void> {
  const transcript = useTranscriptStore.getState();
  const composer = useComposerStore.getState();
  const signal = guard?.signal ? { signal: guard.signal } : undefined;
  /* 快照与运行时状态**并行**取。此前两者串行：先等整个 transcript 拉完
     （服务端要读整个 rollout 文件并逐行 JSON.parse），才发第二个请求 ——
     每次切对话至少多一个 RTT 的空白等待。两个请求互不依赖，没有理由
     排队。
     — English: fetch the snapshot and the runtime state concurrently; they
       are independent, so serialising them cost a round trip per switch. */
  let stateAborted = false;
  const runtimeStatePromise = fetch(`/api/threads/${id}/state`, signal)
    .then((stateResponse) => (stateResponse.ok
      ? stateResponse.json() as Promise<{ state?: RuntimeStateSnapshot | null }>
      : null))
    .catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'AbortError') stateAborted = true;
      return null;
    });
  let response: Response;
  try {
    /* 首屏只取尾部一页（`?tail=`）：改造前每次都让服务端全量读 rollout 并逐行
       JSON.parse，长对话（实测 rollout 可达 14MB+）切过去要等明显一段时间。
       拿到 `hasEarlier` 后由「加载更早消息」按需向前翻页，历史消息不会丢。
       — English: the first screen only reads a tail page (`?tail=`). Before, the
       server re-read the whole rollout and parsed every line — a real 14MB+
       rollout made thread switching visibly slow. `hasEarlier` drives on-demand
       paging, so no history is lost. */
    const snapshotUrl = `/api/threads/${id}?includeChildren=1&tail=${FIRST_PAGE_ITEMS}`;
    response = await fetch(snapshotUrl, signal);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return;
    throw error;
  }
  if (!response.ok) {
    if (!guard?.deferLoadingRelease) useTranscriptStore.getState().setLoading(false);
    return;
  }
  if (guard && !guard.isCurrent()) return;
  const data = (await response.json()) as {
    thread?: ThreadMeta;
    turns?: TurnMeta[];
    items: ThreadItem[];
    config?: RunConfig;
    usage?: ThreadUsage;
    itemsMode?: 'full' | 'tail' | 'before';
    firstSequence?: number;
    hasEarlier?: boolean;
  };
  let runtimeState: RuntimeStateSnapshot | null = null;
  {
    const stateData = await runtimeStatePromise;
    if (stateAborted) return;
    runtimeState = stateData?.state ?? null;
  }
  if (guard && !guard.isCurrent()) return;
  // Reconciliation can finish after the user switches away; it must never
  // write the old thread into the newly selected transcript.
  if (threadIdRef.current !== id) return;
  if (data.thread) {
    transcript.setThreads((current) => current.map((thread) => thread.threadId === id ? data.thread! : thread));
  }
  transcript.setTurns(data.turns ?? []);
  transcript.setThreadUsage(data.usage ?? null);
  const runningTurns = (data.turns ?? []).filter((turn) => turn.status === 'running');
  transcript.setRunningTurnIds(new Set(runningTurns.map((turn) => turn.turnId)));
  // Rehydrate the lightweight pre-first-event marker after a thread switch
  // or SSE reconnect. Preserve a locally-started turn until its first
  // persisted turn metadata arrives, but clear a known turn once the
  // snapshot reports it as terminal.
  composer.setPreparingTurn((current) => {
    const runningTurn = runningTurns[0];
    if (runningTurn) return { threadId: id, turnId: runningTurn.turnId };
    if (!current || current.threadId !== id || !current.turnId) return current?.threadId === id ? current : null;
    return (data.turns ?? []).some((turn) => turn.turnId === current.turnId) ? null : current;
  });
  const snapshotItems = withSyntheticUserMessages(data.turns ?? [], data.items ?? []) as ThreadItem[];
  // A failed turn can finish persisting just after the snapshot request was
  // read. Keep terminal error items already visible for turns that still
  // exist in this thread, so a refresh cannot make the failure disappear.
  const snapshotTurnIds = new Set((data.turns ?? []).map((turn) => turn.turnId));
  transcript.setItems((current) => {
    if (threadIdRef.current !== id) return snapshotItems;
    // A terminal event or SSE reconnect can race the storage write that
    // produced the snapshot. Keep the live stream first so a stale read
    // cannot make the beginning or middle of the answer disappear.
    if (guard?.preserveCurrentItems) return mergeIncomingItems(current, snapshotItems);
    const visibleErrors = current.filter((item) =>
      item.type === 'error' && typeof item.turnId === 'string' && snapshotTurnIds.has(item.turnId),
    );
    return mergeIncomingItems(snapshotItems, visibleErrors);
  });
  /* 快照落地。对话切换时先不撤骨架：配置覆盖、草稿和子线程元数据还在路上，
     等 loadThread 全部落地后一次性放开，避免界面一块块长出来。 */
  if (!guard?.deferLoadingRelease) useTranscriptStore.getState().setLoading(false);
  /* 分页游标：后端给了 `firstSequence` 就存下来，作为「加载更早消息」的
     before 参数；`itemsMode==='full'` 时自然没有更早消息。 */
  const windowed = data.itemsMode === 'tail' || data.itemsMode === 'before';
  const earlierCursor = windowed && typeof data.firstSequence === 'number' ? data.firstSequence : 0;
  const hasEarlier = windowed ? data.hasEarlier === true : false;
  transcript.setItemsWindowed(windowed);
  transcript.setEarlierCursor(earlierCursor);
  transcript.setHasEarlierItems(hasEarlier);
  transcript.setLoadingEarlier(false);
  useShellStore.getState().setPendingDecision(runtimeState?.decisionRequest ?? null);
  const busyDecision = resolveSnapshotBusy({
    turns: data.turns ?? [],
    runtimeStatus: runtimeState?.executionStatus,
    reconcileBusy: guard?.reconcileBusy,
    knownTurnIds: turnWatchRef.current?.threadId === id ? turnWatchRef.current.knownTurnIds : undefined,
    terminalTurnId: guard?.terminalTurnId,
    requestEpoch: guard?.requestEpoch,
    watchEpoch: turnWatchEpochRef.current,
  });
  if (busyDecision.applyLifecycle) {
    transcript.setRunningTurnIds(new Set(runningTurns.map((turn) => turn.turnId)));
    composer.setBusy(busyDecision.busy);
    if (busyDecision.clearPreparingTurn) composer.setPreparingTurn(null);
  }
  const snapshotConfig = data.config;
  if (snapshotConfig) {
    /* 线程快照里的配置是运行配置；本机外观（背景/主题/字号等）一律以当前
       live config 为准。历史版本可能把 customBackground 写进线程配置，直接
       展开会让背景跟着对话变，并在浅色主题下露出旧的深色画布。 */
    // — English: thread snapshots must never override local appearance.
    const live = useConfigStore.getState().config;
    const merged = mergeThreadSnapshotConfig(globalConfigRef.current, live, snapshotConfig);
    const hasWorkspace = snapshotConfig.hasWorkspace !== false;
    useConfigStore.getState().setConfig(() => ({
      ...merged,
      hasWorkspace,
      workspaceRoot: hasWorkspace ? snapshotConfig.workspaceRoot ?? merged.workspaceRoot : '',
    }));
  }
  if (guard && !guard.isCurrent()) return;
  try {
    const workflowData = await loadThreadWorkflow(id);
    if (guard && !guard.isCurrent()) return;
    const workflow = useWorkflowStore.getState();
    workflow.setWorkflowComponents(workflowData.components ?? []);
    workflow.setWorkflowBlueprint(workflowData.blueprint ?? null);
  } catch {
    if (guard && !guard.isCurrent()) return;
    const workflow = useWorkflowStore.getState();
    workflow.setWorkflowComponents([]);
    workflow.setWorkflowBlueprint(null);
  }
  if (guard && !guard.isCurrent()) return;
  await refreshThreadChildren(id);
}


// ---------------------------------------------------------------------------
// loadThread：SSE 编排 + 快照加载（从 main.tsx 迁出，逻辑原样保留）
// ---------------------------------------------------------------------------

export type LoadThreadHooks = {
  /** taskRuntimeMonitor.clear */
  taskRuntimeClear: () => void;
  /** taskRuntimeMonitor.applyEvent */
  taskRuntimeApplyEvent: (event: never) => void;
  /** 运行监控是否展开（决定是否随终态事件刷新） */
  runMonitorOpen: boolean;
  /** 运行监控刷新 */
  runMonitorRefresh: (runId?: string) => void | Promise<unknown>;
  /** 运行监控当前选中的 runId */
  runMonitorSelectedRunId: string | null;
  /** spawn_agent 后自动打开右侧 agent 详情（组件内 hook，DOM/右栏相关） */
  autoRevealAgentDetail: (item: ThreadItem) => void;
  /** agent 详情自动弹出抑制集合（组件内 ref，运行中手动收起后不再弹） */
  agentDetailSuppressedTurnIds: Set<string>;
  /** 草稿恢复后调整输入框高度（DOM ref 留在组件内） */
  resizeComposerInput: () => void;
};

export async function loadThread(id: string, hooks: LoadThreadHooks): Promise<void> {      if (!id) return;
      const switchingThread = threadIdRef.current !== id;
      if (switchingThread) {
        if (opsStartLoadTargetRef.current !== id) opsStartGenerationRef.current += 1;
      }
      const request = threadLoadGuardRef.current.begin();
      if (eventSourceRecoveryTimerRef.current !== null) {
        window.clearTimeout(eventSourceRecoveryTimerRef.current);
        eventSourceRecoveryTimerRef.current = null;
      }
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
      if (eventStreamRafRef.current !== null) {
        cancelAnimationFrame(eventStreamRafRef.current);
        eventStreamRafRef.current = null;
      }
      /* 切换对话时立即清掉上一条线程的转录和输入框草稿，再显示骨架。
         旧实现保留了上一条线程的 items，快照返回前会先看到旧内容；随后
         turns、items、配置、草稿分几次落地，界面就像一块块加载出来。
         — English: clear the previous thread immediately and show one buffered
         skeleton; hold it until the whole snapshot is ready. */
      if (switchingThread) {
        useTranscriptStore.setState({
          loading: true,
          turns: [],
          items: [],
          threadUsage: null,
          threadChildren: [],
          runningTurnIds: new Set<string>(),
          itemsWindowed: false,
          earlierCursor: 0,
          hasEarlierItems: false,
          loadingEarlier: false,
        });
        const switchingComposer = useComposerStore.getState();
        switchingComposer.setInput('');
        switchingComposer.setImages([]);
        switchingComposer.setComposerFileReferences([]);
        switchingComposer.setComposerTextFiles([]);
        switchingComposer.setComposerTextPreview(null);
      }
      useTranscriptStore.getState().setThreadId(id);
      threadIdRef.current = id;
      useWorkflowStore.getState().setWorkflowPlanDraft(null);
      useShellStore.getState().setEvents([]);
      useTranscriptStore.getState().setCompactionPressure(null);
      useTranscriptStore.getState().setTranscriptFollow({ following: true, showReturnToBottom: false });
      hooks.taskRuntimeClear();
      const isCurrent = () => threadLoadGuardRef.current.isCurrent(request.generation);
      const sourceGeneration = request.generation;
      threadEventSourceGenerationRef.current = sourceGeneration;
      const source = new EventSource(`/api/events/${id}`);
      // Subscribe before the snapshot request. Events can arrive while the
      // thread payload is loading; replay them after the initial state is set.
      const preSnapshotMessages: MessageEvent[] = [];
      let lastEventSequence = 0;
      let connectionFailedBeforeSubscription = false;
      const cfg = useConfigStore.getState().config;
      const locale = cfg.locale;
      const reconnectLimit = Math.max(0, Math.floor(cfg.eventStreamReconnectLimit ?? 5));
      const offlineReconnectLimit = Math.max(0, Math.floor(cfg.offlineReconnectLimit ?? 5));
      const offlineBackoffMs = Math.max(500, cfg.streamIdleTimeoutSeconds ? 1_000 : 1_000);
      let preSubscriptionReconnects = 0;
      let offlineTimer: number | null = null;
      const closeForOfflineRetry = () => {
        if (offlineTimer !== null) return;
        if (eventStreamRafRef.current !== null) {
          cancelAnimationFrame(eventStreamRafRef.current);
          eventStreamRafRef.current = null;
        }
        source.close();
        eventSourceRef.current = null;
        offlineTimer = window.setTimeout(() => {
          offlineTimer = null;
          void loadThread(id, hooks);
        }, offlineBackoffMs);
      };
      source.onmessage = (message) => {
        if (isCurrent()) preSnapshotMessages.push(message);
      };
      source.onerror = () => {
        if (navigator.onLine === false) {
          if (preSubscriptionReconnects < offlineReconnectLimit) {
            preSubscriptionReconnects += 1;
            closeForOfflineRetry();
            return;
          }
          connectionFailedBeforeSubscription = true;
          return;
        }
        if (preSubscriptionReconnects < reconnectLimit) {
          preSubscriptionReconnects += 1;
          return;
        }
        connectionFailedBeforeSubscription = true;
      };
      source.addEventListener('thread.replay.gap', () => {
        if (!isCurrent()) return;
        void reloadThreadSnapshot(id, { isCurrent, preserveCurrentItems: true }).catch(() => undefined);
      });
      eventSourceRef.current = source;
      try {
        await reloadThreadSnapshot(id, { signal: request.signal, isCurrent, deferLoadingRelease: switchingThread });
      } catch {
        if (isCurrent()) useTranscriptStore.getState().setLoading(false);
        return;
      }
      if (!isCurrent()) return;
      try {
        const overrides = await fetchThreadConfigOverrides(id);
        if (!isCurrent()) return;
        // Thread overrides are scoped to the selected conversation. Always
        // rebuild from the global snapshot so an older conversation cannot
        // leak its context window into the next one.
        // 开发分支同理：它只属于当前线程，没选过就必须清空，不能沿用上一条线程。
        // — Chinese: the branch is thread-scoped; clear it when the thread has none.
        /* 外观是全局的：从当前 config 取最新值再合并，避免用 globalConfigRef
           里上一次「无对话」时的旧快照把背景/主题重置回旧状态。
           — English: appearance is global; carry the live values over so the
           stale global snapshot cannot reset the background on thread switch. */
        const live = useConfigStore.getState().config;
        const merged = mergeThreadSnapshotConfig(globalConfigRef.current, live, overrides as unknown as Partial<RunConfig>);
        useConfigStore.getState().setConfig(() => ({
          ...merged,
          ...pickAppearanceConfig(useConfigStore.getState().config),
          developmentBranch: overrides.developmentBranch ?? '',
        }));
      } catch {
        if (!isCurrent()) return;
      }
      try {
        const draft = await fetchComposerDraft(id);
        if (!isCurrent() || threadIdRef.current !== id) return;
        useComposerStore.getState().setInput(draft.text);
        useComposerStore.getState().setComposerFileReferences(draft.fileReferences);
        useComposerStore.getState().setComposerTextFiles(draft.textFiles);
        const draftImages = draft.images.map((image) => ({ name: image.name, dataUrl: image.url, draftId: image.id }));
        useComposerStore.getState().setImages(draftImages);
        window.requestAnimationFrame(() => hooks.resizeComposerInput());
      } catch {
        // Draft loading is non-blocking for the transcript, but it must finish
        // before the switch buffer is released so the composer appears with
        // the rest of the thread state instead of popping in later.
      }
      void (async () => {
        try {
          const response = await fetch(`/api/threads/${id}/context-pressure`, request.signal ? { signal: request.signal } : undefined);
          if (!response.ok) return;
          const data = await response.json() as { pressure?: { estimatedTokens?: number; maxTokens?: number; softThreshold?: number; hardThreshold?: number; ratio?: number; status?: string } };
          if (!isCurrent()) return;
          if (data.pressure) {
            useTranscriptStore.getState().setCompactionPressure(data.pressure as never);
          }
        } catch {
          // 主动查询失败时不阻断，后续 SSE 事件仍可更新
        }
      })();
      // 流式 delta 事件按动画帧批量提交，避免每个 token 触发整棵树重渲染。
      // Chinese: batch streaming events per animation frame.
      const pendingEvents: Record<string, unknown>[] = [];
      const processThreadEvent = (event: Record<string, unknown>) => {
        try {
          if ((event.type === 'ops.task.updated' || event.type === 'ops.task.state.updated') && event.threadId === id && typeof event.taskId === 'string') {
            const nextState = event.state === 'waiting_confirmation' || event.state === 'blocked' ? event.state : null;
            useWorkflowStore.getState().setOpsTaskAnchor(nextState ? {
              threadId: id,
              taskId: event.taskId,
              state: nextState,
              phase: typeof event.currentPhase === 'string' ? event.currentPhase : undefined,
              target: typeof event.targetLabel === 'string' ? event.targetLabel : undefined,
              reason: typeof event.reason === 'string' ? event.reason : undefined,
              summary: typeof event.summary === 'string' ? event.summary : undefined,
            } : null);
          }
          const described = describeEvent(event, locale);
          if (described) addEvent(described);
          if (event.type === 'turn.started' && typeof event.turnId === 'string') {
            activeTurnIdRef.current = event.turnId;
            updatePreparingTurnId(id, event.turnId);
            useTranscriptStore.getState().setRunningTurnIds((current) => new Set([...current, event.turnId as string]));
          }
          if (
            (event.type === 'turn.completed' || event.type === 'turn.failed')
            && typeof event.turnId === 'string'
          ) {
            useTranscriptStore.getState().setRunningTurnIds((current) => {
              const next = new Set(current);
              next.delete(event.turnId as string);
              return next;
            });
            if (!activeTurnIdRef.current || activeTurnIdRef.current === event.turnId) {
              useComposerStore.getState().setBusy(false);
              activeTurnIdRef.current = '';
              activeTurnThreadIdRef.current = '';
            }
            clearPreparingTurn(id, event.turnId);
            useShellStore.getState().setPendingDecision(null);
            useTranscriptStore.getState().setStatus(event.type === 'turn.failed' ? (locale === 'zh' ? '回复失败' : 'Turn failed') : t(locale, 'idle'));
             void reloadThreadSnapshot(id, { isCurrent, preserveCurrentItems: true, terminalTurnId: event.turnId });
            void refreshThreadChildren(id);
            if (hooks.runMonitorOpen) void hooks.runMonitorRefresh(hooks.runMonitorSelectedRunId || undefined);
          }
          if (event.type === 'agent.decision.requested' && event.request && typeof event.request === 'object') {
            useShellStore.getState().setPendingDecision(event.request as AgentDecisionRequest);
            useComposerStore.getState().setBusy(true);
            useTranscriptStore.getState().setStatus(locale === 'zh' ? '等待你的选择' : 'Waiting for your decision');
          }
          if (event.type === 'agent.decision.resolved' && typeof event.requestId === 'string') {
            useShellStore.getState().setPendingDecision((current: AgentDecisionRequest | null) => current?.requestId === event.requestId ? null : current);
          }
          if (event.type === 'thread.runtime.updated' && typeof event.status === 'string') {
            if (event.status === 'waiting_user_input' && event.decisionRequest && typeof event.decisionRequest === 'object') {
              useShellStore.getState().setPendingDecision(event.decisionRequest as AgentDecisionRequest);
              useComposerStore.getState().setBusy(true);
              useTranscriptStore.getState().setStatus(locale === 'zh' ? '等待你的选择' : 'Waiting for your decision');
            } else if (event.status === 'stopping') {
              useComposerStore.getState().setBusy(true);
              useTranscriptStore.getState().setStatus(locale === 'zh' ? '停止中' : 'Stopping');
            } else if (event.status === 'terminal') {
              useShellStore.getState().setPendingDecision(null);
              const terminalTurnId = typeof event.turnId === 'string' ? event.turnId : undefined;
              const belongsToActiveTurn = activeTurnThreadIdRef.current === id
                && (!activeTurnIdRef.current || !terminalTurnId || activeTurnIdRef.current === terminalTurnId);
              if (belongsToActiveTurn) {
                useComposerStore.getState().setBusy(false);
                activeTurnIdRef.current = '';
                activeTurnThreadIdRef.current = '';
                useTranscriptStore.getState().setStatus(event.terminalStatus === 'failed' ? (locale === 'zh' ? '回复失败' : 'Turn failed') : t(locale, 'idle'));
                if (terminalTurnId) clearPreparingTurn(id, terminalTurnId);
              }
            }
          }
          if (event.type === 'approval.required' && typeof event.requestId === 'string') {
            mergeApproval(event as unknown as ApprovalRequest);
          }
          if (event.type === 'approval.resolved' && typeof event.requestId === 'string') {
            useShellStore.getState().setPendingApprovals((current) => current.filter((item) => item.requestId !== event.requestId));
          }
          if (event.type === 'thread.token_usage.updated' && event.usage) {
            useTranscriptStore.getState().setThreadUsage(event.usage as ThreadUsage);
          }
          /* Agent 主动打开右侧栏：只接收当前线程的请求，避免旧线程的迟到事件
             把新对话的面板顶开。真正的 UI 切换由 App 的消费 effect 完成。
             — English: accept only the current thread's panel request; App owns
             the actual reveal so thread switching cannot leak a stale panel. */
          if (
            event.type === 'panel.requested'
            && event.threadId === id
            && (event.panel === 'files' || event.panel === 'browser' || event.panel === 'terminal')
          ) {
            useShellStore.getState().setAgentPanelRequest({
              threadId: id,
              panel: event.panel,
              path: typeof event.path === 'string' && event.path ? event.path : undefined,
              nonce: Date.now(),
            });
          }
          if (event.type === 'thread.metadata.updated' && typeof event.threadId === 'string') {
            useTranscriptStore.getState().setThreads((current) =>
              current.map((t) => {
                if (t.threadId !== event.threadId) return t;
                const updated: ThreadMeta = { ...t };
                if (typeof event.title === 'string') updated.title = event.title;
                if (typeof event.status === 'string') updated.status = event.status as ThreadMeta['status'];
                return updated;
              }),
            );
          }
          if (event.type === 'context.compaction_pressure' && event.pressure) {
            useTranscriptStore.getState().setCompactionPressure(event.pressure as never);
          }
          if (event.type === 'thread.compacted.v2' && event.trigger === 'auto' && typeof event.turnId === 'string') {
            const compactionItemId = eventItemId(event) ?? `${event.turnId}:auto`;
            const progressItemId = `compaction-progress:${compactionItemId}`;
            const failed = event.phase === 'failed';
            const completed = event.phase === 'completed';
            const errorMessage = event.error && typeof event.error === 'object' && typeof (event.error as { message?: unknown }).message === 'string'
              ? (event.error as { message: string }).message
              : '';
            useTranscriptStore.getState().setItems((current) => mergeIncomingItems(current, [{
              id: progressItemId,
              type: 'reasoning',
              turnId: event.turnId as string,
              status: failed ? 'failed' : completed ? 'completed' : 'in_progress',
              text: failed
                ? `上下文压缩失败：${errorMessage || '未能生成摘要。'}`
                : completed ? '上下文压缩完成。' : '上下文正在压缩…',
              timestamp: new Date().toISOString(),
              ...(completed || failed ? { completedAt: new Date().toISOString() } : {}),
            } as ThreadItem]));
            clearPreparingTurn(id, event.turnId);
          }
          if (event.type === 'child_agent.event') {
            void refreshThreadChildren(id);
          }
          if (event.type === 'harness.state.updated' && typeof event.harnessRunId === 'string') {
            if ((event.status as string) !== 'active') void refreshThreadChildren(id);
          }
          // 回合结束清空 agent 详情自动弹出的抑制标记
          // — Chinese: clear auto-reveal suppression when the turn ends
          if ((event.type === 'turn.completed' || event.type === 'turn.failed') && typeof event.turnId === 'string') {
            hooks.agentDetailSuppressedTurnIds.delete(event.turnId);
          }
          if (isTaskRuntimeEvent(event)) hooks.taskRuntimeApplyEvent(event as never);
          if (event.type === 'agent_message.delta') {
            clearPreparingTurn(id, event.turnId);
            useTranscriptStore.getState().setItems((current) => applyAgentMessageDelta(current, event as never) as ThreadItem[]);
          }
          if (event.type === 'command_output.delta' && typeof event.itemId === 'string' && typeof event.delta === 'string') {
            clearPreparingTurn(id, event.turnId);
            // 命令输出的流式增量：实时追加到对应 command_execution/tool_call 条目的
            // 实时输出缓冲，前端命令块随即呈现"终端式"滚动输出。
            // — Chinese: append streaming command output to the item's live buffer.
            useTranscriptStore.getState().setItems((current) => applyCommandOutputDelta(current, {
              itemId: event.itemId as string,
              delta: event.delta as string,
            }));
          }
          if (event.type === 'item.discarded' && typeof event.itemId === 'string') {
            const itemId = event.itemId;
            useTranscriptStore.getState().setItems((current) => removeThreadItem(current, itemId) as ThreadItem[]);
          }
          if (
            (event.type === 'item.started' || event.type === 'item.updated' || event.type === 'item.completed')
            && event.item
          ) {
            useTranscriptStore.getState().setItems((current) => mergeIncomingItems(current, [event.item as ThreadItem]));
            const item = event.item as ThreadItem;
            if (item.type !== 'user_message') clearPreparingTurn(id, event.turnId ?? item.turnId);
            if (item.type === 'collab_tool_call') {
              void refreshThreadChildren(id);
              hooks.autoRevealAgentDetail(item);
            }
          }
        } catch {
          addEvent({
            kind: 'event',
            title: locale === 'zh' ? '事件解析失败' : 'Event parse failed',
            detail: locale === 'zh' ? '服务器事件格式无效，已重新同步当前对话。' : 'The server event was malformed; the current conversation will be resynced.',
            tone: 'warning',
          });
          void reloadThreadSnapshot(id, { isCurrent, preserveCurrentItems: true }).catch(() => undefined);
        }
      };
      const flushPendingEvents = () => {
        eventStreamRafRef.current = null;
        const events = pendingEvents.splice(0);
        for (const event of events) processThreadEvent(event);
      };
      const enqueueThreadEvent = (event: Record<string, unknown>) => {
        pendingEvents.push(event);
        if (eventStreamRafRef.current === null) {
          eventStreamRafRef.current = requestAnimationFrame(flushPendingEvents);
        }
      };
      source.onmessage = (message) => {
        if (!threadLoadGuardRef.current.isCurrent(sourceGeneration)) return;
        try {
          const event = JSON.parse(message.data) as Record<string, unknown>;
          if (event.type === 'connected') return;
          // 去重保留在同步路径，保证 lastEventSequence 立即更新、重复事件不入队。
          // Chinese: dedupe stays synchronous so repeats never enter the queue.
          if (typeof event.sequence === 'number' && Number.isSafeInteger(event.sequence)) {
            if (event.sequence <= lastEventSequence) return;
            lastEventSequence = event.sequence;
          }
          enqueueThreadEvent(event);
        } catch {
          addEvent({
            kind: 'event',
            title: locale === 'zh' ? '事件解析失败' : 'Event parse failed',
            detail: locale === 'zh' ? '服务器事件格式无效，已重新同步当前对话。' : 'The server event was malformed; the current conversation will be resynced.',
            tone: 'warning',
          });
          void reloadThreadSnapshot(id, { isCurrent, preserveCurrentItems: true }).catch(() => undefined);
        }
      };
      let recovering = connectionFailedBeforeSubscription;
      let reconnectAttempts = 0;
      source.onopen = () => {
        if (!threadLoadGuardRef.current.isCurrent(sourceGeneration) || eventSourceRef.current !== source) return;
        const wasRecovering = recovering;
        recovering = false;
        reconnectAttempts = 0;
        if (wasRecovering) {
          void reloadThreadSnapshot(id, {
            isCurrent: () => threadLoadGuardRef.current.isCurrent(sourceGeneration),
            preserveCurrentItems: true,
          }).catch(() => undefined);
        }
      };
      source.onerror = () => {
        if (!threadLoadGuardRef.current.isCurrent(sourceGeneration) || eventSourceRef.current !== source) return;
        reconnectAttempts += 1;
        if (eventStreamRafRef.current !== null) {
          cancelAnimationFrame(eventStreamRafRef.current);
          eventStreamRafRef.current = null;
        }
        if (navigator.onLine === false && reconnectAttempts <= offlineReconnectLimit) {
          closeForOfflineRetry();
          return;
        }
        if (reconnectAttempts > reconnectLimit) {
          source.close();
          eventSourceRef.current = null;
          addEvent({
            kind: 'events',
            title: locale === 'zh' ? '连接已停止重试' : 'Reconnect stopped',
            detail: locale === 'zh' ? `事件连接重试 ${reconnectLimit} 次后停止；刷新或重新选择对话可恢复。` : `Stopped after ${reconnectLimit} reconnect attempts. Reload or reopen the thread.`,
            tone: 'danger',
          });
          return;
        }
        if (!recovering) {
          recovering = true;
          addEvent({
            kind: 'events',
            title: locale === 'zh' ? '连接恢复中' : 'Reconnecting',
            detail: locale === 'zh' ? '事件连接断开，正在重新拉取当前对话。' : 'The event stream disconnected; reloading the current thread.',
            tone: 'warning',
          });
        }
        if (eventSourceRecoveryTimerRef.current !== null) return;
        eventSourceRecoveryTimerRef.current = window.setTimeout(() => {
          eventSourceRecoveryTimerRef.current = null;
          if (!threadLoadGuardRef.current.isCurrent(sourceGeneration) || eventSourceRef.current !== source) return;
          void reloadThreadSnapshot(id, {
            isCurrent: () => threadLoadGuardRef.current.isCurrent(sourceGeneration),
            preserveCurrentItems: true,
          }).catch(() => undefined);
        }, 700);
      };
      // Apply messages received between subscription and snapshot completion.
      // Keep this after the full handler is installed so no lifecycle event is lost.
      const pendingMessages = preSnapshotMessages.splice(0);
      for (const message of pendingMessages) source.onmessage?.(message);
      /* 所有首屏数据（快照、运行配置、草稿、工作流、子线程）与预订阅事件
         都已落地，此时才撤掉骨架，切换对话一次成型。 */
      if (isCurrent() && threadIdRef.current === id) useTranscriptStore.getState().setLoading(false);
}


// ---------------------------------------------------------------------------
// 消息发送 / 停止 / 回合操作（从 main.tsx 迁出，逻辑原样保留）
// ---------------------------------------------------------------------------

export type SendMessageHooks = LoadThreadHooks & {
  /** 停止操作的用户提示（useToastNotice 的 showToast，React hook 返回值） */
  showToast: (message: string) => void;
  /** 当前线程生效的 API 配置（App 内 useMemo 派生） */
  threadApiConfig: Partial<RunConfig>;
};
/** 意外中断探测结果。stale=true 表示 runtime 还声称在跑但本进程已没有对应
 *  活动任务，也就是上一轮回复没来得及发终态就断了（崩溃/ 强杀/ SSE 断线）。 */
export type ThreadHealth = {
  status: string;
  executionStatus: string;
  stale: boolean;
  resumable: boolean;
  turnId: string | null;
};

/** 探测某线程是否处于悬挂状态。
 *
 *  走既有的 GET /api/threads/:id/state——它已经有完整的僵尸判定
 *  （runtime 声称 busy 但 activeRunRegistry 无条目），而且会把 checkpoint
 *  收敛成 interrupted + executionStatus: terminal，从而真正拔掉后续 409 的
 *  根因。曾另起POST /health 是重复实现，且缺少 checkpoint 收敛，已移除。
 *  注意这里 GET 本身不幂等无害：收敛只写 checkpoint 终态，不丢消息。
 *  — English: reuses the existing /state endpoint, which already detects
 *  zombies and converges the checkpoint. A separate /health endpoint was a
 *  duplicate that lacked the convergence step. */
export async function probeThreadHealth(threadId: string): Promise<ThreadHealth | null> {
  if (!threadId) return null;
  let response: Response;
  try {
    response = await fetch(`/api/threads/${encodeURIComponent(threadId)}/state`);
  } catch {
    return null;
  }
  if (!response.ok) return null;
  const data = (await response.json().catch(() => null)) as { state?: Record<string, unknown> } | null;
  const state = data?.state;
  if (!state || typeof state !== 'object') return null;
  const checkpoint = (state.checkpoint ?? null) as Record<string, unknown> | null;
  return {
    status: typeof state.status === 'string' ? state.status : 'terminal',
    executionStatus: typeof state.executionStatus === 'string' ? state.executionStatus : 'terminal',
    stale: state.stale === true,
    resumable: state.resumable === true,
    turnId: typeof checkpoint?.turnId === 'string' ? checkpoint.turnId : null,
  };
}

export function stopTurnWatch(epoch: number): void {
  const watch = turnWatchRef.current;
  if (!watch || watch.epoch !== epoch) return;
  if (watch.timer !== null) window.clearInterval(watch.timer);
  turnWatchRef.current = null;
}

export async function sendMessage(
  hooks: SendMessageHooks,
  modeInstruction?: string,
  forcedText?: string,
  options: { imagesOverride?: ComposerImage[]; clearComposerImages?: boolean; configOverride?: Partial<RunConfig> } = {},
): Promise<void> {
  const composer = useComposerStore.getState();
  const transcript = useTranscriptStore.getState();
  const cfg = useConfigStore.getState().config;
  const locale = cfg.locale;
  const input = composer.input;
  const images = composer.images;
  const threadId = transcript.threadId;
  const turns = transcript.turns;
  const threadApiConfig = hooks.threadApiConfig;
    const text = (forcedText ?? input).trim();
    const outgoingImages = options.imagesOverride ?? images;
    const hasImages = outgoingImages.length > 0;
    if (!text && !hasImages) return;
    const sendReq = sendMessageGuardRef.current.begin();
    const isSendCurrent = () => sendMessageGuardRef.current.isCurrent(sendReq.generation);
    let activeThreadId = threadId;
    const requestConfig = options.configOverride
      ?? (activeThreadId ? threadApiConfig : runtimeConfigPayload(globalConfigRef.current));
    if (!activeThreadId) {
      const response = await fetch('/api/threads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: (text || 'Image').slice(0, 60),
          config: { ...requestConfig, workspaceRoot: '' },
          conversationKind: 'chat',
        }),
      });
      if (!response.ok) {
        const error = (await response.json()) as { error?: string };
        throw new Error(error.error ?? 'Create thread failed');
      }
      const data = (await response.json()) as { thread: ThreadMeta };
      if (!data.thread?.threadId) throw new Error('Create thread failed');
      activeThreadId = data.thread.threadId;
      if (!isSendCurrent()) return;
      activeTurnThreadIdRef.current = activeThreadId;
      await loadThread(activeThreadId, hooks);
      if (!isSendCurrent()) return;
      await refreshThreads();
      if (!isSendCurrent()) return;
    }
    composer.setBusy(true);
    activeTurnThreadIdRef.current = activeThreadId;
    activeTurnIdRef.current = '';
    composer.setPreparingTurn({ threadId: activeThreadId });
    const turnWatchEpoch = turnWatchEpochRef.current + 1;
    turnWatchEpochRef.current = turnWatchEpoch;
    const turnWatch = {
      epoch: turnWatchEpoch,
      timer: null as number | null,
      threadId: activeThreadId,
      knownTurnIds: new Set(turns.map((turn) => turn.turnId)),
    };
    const isTurnWatchCurrent = () => threadIdRef.current === activeThreadId
      && turnWatchEpochRef.current === turnWatchEpoch;
    turnWatch.timer = window.setInterval(() => {
      void reloadThreadSnapshot(activeThreadId, {
        isCurrent: isTurnWatchCurrent,
        reconcileBusy: true,
        requestEpoch: turnWatchEpoch,
      }).catch(() => {});
    }, 2500);
    turnWatchRef.current = turnWatch;
    composer.setInput('');
    const sentImages = [...outgoingImages];
    if (options.clearComposerImages ?? !options.imagesOverride) {
      composer.setImages([]);
      void clearComposerDraftRemote(activeThreadId);
    }
    transcript.setStatus(t(cfg.locale, 'running'));
    const pendingUserItem: ThreadItem = {
      id: `pending_user_${Date.now()}`,
      type: 'user_message',
      text: text || (cfg.locale === 'zh' ? '见附件图片。' : 'See attached image(s).'),
      status: 'in_progress',
      timestamp: new Date().toISOString(),
    };
    if (!isSendCurrent()) {
      composer.setBusy(false);
      activeTurnThreadIdRef.current = '';
      return;
    }
    transcript.setItems((current) => mergeIncomingItems(current, [pendingUserItem]));
    let failureItems: ThreadItem[] = [];
    const requestedModelConfig = {
      provider: requestConfig.provider ?? cfg.provider,
      model: requestConfig.model ?? cfg.model,
      baseUrl: requestConfig.baseUrl ?? cfg.baseUrl,
      modelContextTokens: requestConfig.modelContextTokens,
      modelMaxOutputTokens: requestConfig.modelMaxOutputTokens,
    };
    try {
      const body: Record<string, unknown> = { input: text || 'See attached image(s).', config: requestConfig };
      if (modeInstruction) body.modeInstruction = modeInstruction;
      if (sentImages.length > 0) {
        if (sentImages.every((image) => image.draftId)) {
          body.draftImageIds = sentImages.map((image) => image.draftId!);
        } else {
          body.images = sentImages.map((img) => ({ name: img.name, dataUrl: img.dataUrl }));
        }
      }
      const response = await fetch(`/api/threads/${activeThreadId}/turn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: sendReq.signal,
      });
      if (!isSendCurrent()) return;
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { error?: unknown; items?: unknown } | null;
        if (Array.isArray(payload?.items)) failureItems = payload.items as ThreadItem[];
        throw new Error(parseApiErrorMessage(payload, 'Turn failed', cfg.locale));
      }
      const data = (await response.json()) as { items: ThreadItem[] };
      if (!isSendCurrent()) return;
      transcript.setItems((current) => mergeIncomingItems(current, data.items ?? []));
      if ((data.items ?? []).some((item) => item.type !== 'user_message')) clearPreparingTurn(activeThreadId);
      transcript.setRunningTurnIds(new Set());
      await refreshThreads();
      if (!isSendCurrent()) return;
      transcript.setStatus(t(cfg.locale, 'idle'));
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      if (!isSendCurrent()) return;
      clearPreparingTurn(activeThreadId);
      // Keep the long gateway diagnostic in the persisted error item; the
      // top bar is a compact lifecycle status and must never become the title.
      transcript.setStatus(cfg.locale === 'zh' ? '回复失败' : 'Turn failed');
      if (activeThreadId) {
        if (failureItems.length > 0) {
          transcript.setItems((current) => mergeIncomingItems(current, failureItems));
        } else {
          // `loadThread` rehydrates the terminal error item written by the
          // runtime. Do not append an unscoped synthetic item here: it would
          // render as a second assistant group beside the persisted error.
          await loadThread(activeThreadId, hooks);
          // A failed-turn snapshot can lag behind the just-applied model
          // selection. Preserve the request model instead of reverting it.
          if (isSendCurrent()) {
            useConfigStore.getState().setConfig((current) => ({ ...current, ...requestedModelConfig }));
            globalConfigRef.current = { ...globalConfigRef.current, ...requestedModelConfig };
          }
        }
      }
      addEvent({
        kind: 'error',
        title: cfg.locale === 'zh' ? '发送失败' : 'Send failed',
        detail: error instanceof Error ? error.message : String(error),
        tone: 'danger',
      });
    } finally {
      if (isSendCurrent()) {
        stopTurnWatch(turnWatchEpoch);
        composer.setBusy(false);
        activeTurnIdRef.current = '';
        activeTurnThreadIdRef.current = '';
      }
    }
  }

export async function stopTurn(hooks: SendMessageHooks): Promise<void> {
  const composer = useComposerStore.getState();
  const transcript = useTranscriptStore.getState();
  const cfg = useConfigStore.getState().config;
  const locale = cfg.locale;
  const threadApiConfig = hooks.threadApiConfig;
  const threadId = transcript.threadId;
  const showToast = hooks.showToast;
    const targetThreadId = activeTurnThreadIdRef.current || threadId; if (!targetThreadId) return;
    const activeWatch = turnWatchRef.current;
    if (activeWatch) stopTurnWatch(activeWatch.epoch);
    turnWatchEpochRef.current += 1;
    composer.setBusy(false);
    clearPreparingTurn(targetThreadId);
    transcript.setStatus(locale === 'zh' ? '停止中' : 'Stopping');
    showToast(locale === 'zh' ? '已请求停止当前回复' : 'Stop requested');
    try {
      const response = await fetch(`/api/threads/${targetThreadId}/interrupt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: threadApiConfig }),
      });
      const data = (await response.json()) as { interrupted?: boolean; accepted?: boolean; status?: string };
      if (!response.ok || (!data.interrupted && !data.accepted)) {
        await reloadThreadSnapshot(targetThreadId);
      }
    } catch {
      await reloadThreadSnapshot(targetThreadId);
    } finally {
      addEvent({
        kind: 'interrupt',
        title: locale === 'zh' ? '正在停止' : 'Stopping',
        detail: locale === 'zh' ? '等待服务端确认当前回合已收口。' : 'Waiting for the server to confirm the turn has stopped.',
        tone: 'warning',
      });
    }
  }

export async function threadAction(hooks: SendMessageHooks, action: 'compact' | 'fork' | 'rollback', count = 1): Promise<void> {
  const composer = useComposerStore.getState();
  const transcript = useTranscriptStore.getState();
  const cfg = useConfigStore.getState().config;
  const locale = cfg.locale;
  const threadId = transcript.threadId;
  const threadApiConfig = hooks.threadApiConfig;
  const busy = composer.busy;
  const actionBusy = composer.actionBusy;
    if (!threadId || busy || actionBusy) return;
    composer.setActionBusy(true);
    try {
      const response = await fetch(`/api/threads/${threadId}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: threadApiConfig, count }),
      });
      const data = await response.json();
      addEvent({
        kind: action,
        title: actionTitle(action, locale),
        detail: actionDetail(action, data, locale),
        tone: response.ok ? 'success' : 'danger',
      });
      if (action === 'fork' && data.thread?.threadId) {
        await refreshThreads();
        await loadThread(data.thread.threadId, hooks);
      } else {
        await loadThread(threadId, hooks);
      }
    } finally {
      composer.setActionBusy(false);
    }
  }
