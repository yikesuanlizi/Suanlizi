/**
 * Ops 任务域 hook（从 App 搬迁）。
 *
 * 这里保持原有轮询 / SSE / 操作 / 启动流程，只把状态和回调通过参数注入；
 * 不改变请求路径、错误文案和状态更新顺序。
 */
import { useEffect } from 'react';
import type { RunConfig } from '../../config/config.js';
import type { ThreadItem, ThreadMeta } from '../../shared/types.js';
import type { LoadThreadHooks } from '../chat/session.js';
import type { EventDraft } from '../chat/threadView.js';
import type { SlashCommandOption } from '../slash/slashCommands.js';
import type { ComposerImage } from '../composer/composerStore.js';
import { mergeIncomingItems } from '../chat/threadItems.js';
import { formatSuanliziErrorMessage, type OpsTaskSession } from '@suanlizi/protocol';
import type { OpsAnchorAction, OpsTaskAnchor } from '../../components/OpsTaskAnchorCard.js';
import type { OpsTaskTimelineEvent } from '../../components/workbench/OpsTaskInspector.js';
import { opsActionOwnerRef, opsStartGenerationRef, opsStartLoadTargetRef, threadIdRef } from '../chat/sessionRefs.js';
import { useWorkflowStore } from '../workflow/workflowStore.js';

export type OpsTaskAction = OpsAnchorAction | 'pause' | 'resume' | 'propose_patch' | 'approve_patch' | 'reject_patch';

export type OpsTaskAttachments = { fileReferences?: string[]; imageNames?: string[] };
type SetState<T> = (next: T | ((current: T) => T)) => void;

export type UseOpsTaskInput = {
  threadId: string | undefined;
  config: RunConfig;
  activeWorkspaceRoot: string;
  threadApiConfig: Partial<RunConfig>;
  loadThreadHooks: LoadThreadHooks;
  requestTextDialog: (options: {
    title: string;
    message?: string;
    value: string;
    actionLabel: string;
    cancelLabel: string;
  }) => Promise<string | null>;
  setThreads: SetState<ThreadMeta[]>;
  setInput: SetState<string>;
  setItems: SetState<ThreadItem[]>;
  setActionBusy: SetState<boolean>;
  setStatus: SetState<string>;
  setActiveSlashOption: SetState<SlashCommandOption | null>;
  setComposerFileReferences: SetState<string[]>;
  setImages: SetState<ComposerImage[]>;
  clearComposerDraftNow: (threadId: string | undefined) => void;
  addEvent: (event: EventDraft) => void;
  refreshThreads: () => Promise<void>;
  loadThread: (threadId: string, hooks: LoadThreadHooks) => Promise<void>;
};

export function useOpsTask(input: UseOpsTaskInput) {
  const {
    threadId,
    config,
    activeWorkspaceRoot,
    threadApiConfig,
    loadThreadHooks,
    requestTextDialog,
    setThreads,
    setInput,
    setItems,
    setActionBusy,
    setStatus,
    setActiveSlashOption,
    setComposerFileReferences,
    setImages,
    clearComposerDraftNow,
    addEvent,
    refreshThreads,
    loadThread,
  } = input;

  const opsTaskAnchor = useWorkflowStore((s) => s.opsTaskAnchor);
  const setOpsTaskAnchor = useWorkflowStore((s) => s.setOpsTaskAnchor);
  const opsTaskAnchorBusy = useWorkflowStore((s) => s.opsTaskAnchorBusy);
  const setOpsTaskAnchorBusy = useWorkflowStore((s) => s.setOpsTaskAnchorBusy);
  const opsTaskDetail = useWorkflowStore((s) => s.opsTaskDetail);
  const setOpsTaskDetail = useWorkflowStore((s) => s.setOpsTaskDetail);
  const opsKnowledgeScope = useWorkflowStore((s) => s.opsKnowledgeScope);
  const setOpsKnowledgeScope = useWorkflowStore((s) => s.setOpsKnowledgeScope);

  const currentOpsTaskDetail = opsTaskDetail?.task.spec.threadId === threadId ? opsTaskDetail : null;
  const currentOpsTaskAnchor = opsTaskAnchor?.threadId === threadId ? opsTaskAnchor : null;
  const opsSessionActive = Boolean(currentOpsTaskDetail || currentOpsTaskAnchor);

  useEffect(() => {
    setOpsTaskAnchor(null);
    setOpsTaskDetail(null);
    if (!threadId) return undefined;
    let disposed = false;
    const refreshOpsAnchor = async (): Promise<void> => {
      try {
        const response = await fetch(`/api/ops/tasks?threadId=${encodeURIComponent(threadId)}&limit=20`);
        if (!response.ok || disposed) return;
        const data = await response.json() as { tasks?: Array<Record<string, unknown>> };
        // Only a live or blocked task reopens the Ops surface. Completed,
        // cancelled, and failed task history must remain ordinary thread
        // history until the user explicitly starts a new Ops task.
        const task = (data.tasks ?? []).find((candidate) => ['queued', 'running', 'paused', 'waiting_confirmation', 'verifying', 'blocked'].includes(String(candidate.state)));
        const taskSpec = task?.spec && typeof task.spec === 'object' ? task.spec as Record<string, unknown> : null;
        const taskId = typeof taskSpec?.taskId === 'string' ? taskSpec.taskId : '';
        if (!task || !taskId || !taskSpec) {
          setOpsTaskAnchor(null);
          setOpsTaskDetail(null);
          return;
        }
        const detailResponse = await fetch(`/api/ops/tasks/${encodeURIComponent(taskId)}`);
        if (disposed) return;
        if (!detailResponse.ok) {
          setOpsTaskDetail(null);
          setOpsTaskAnchor(null);
          return;
        }
        const detail = await detailResponse.json() as { task?: OpsTaskSession; events?: OpsTaskTimelineEvent[] };
        if (!detail.task || detail.task.spec.threadId !== threadId || disposed) {
          setOpsTaskDetail(null);
          setOpsTaskAnchor(null);
          return;
        }
        setOpsTaskDetail({ threadId, task: detail.task, events: detail.events ?? [] });
        const scope = detail.task.spec.knowledgeScope;
        if (scope?.knowledgeBaseIds?.length && scope.snapshotIds?.length) {
          setOpsKnowledgeScope({ knowledgeBaseIds: scope.knowledgeBaseIds, snapshotIds: scope.snapshotIds, indexVersion: scope.indexVersion });
        }
        if (disposed) return;
        if (task.state !== 'waiting_confirmation' && task.state !== 'blocked') {
          setOpsTaskAnchor(null);
          return;
        }
        const spec = taskSpec;
        const target = spec.target && typeof spec.target === 'object' ? spec.target as Record<string, unknown> : {};
        const targetLabel = [
          ...(Array.isArray(target.hostIds) ? target.hostIds : []),
          ...(Array.isArray(target.serviceNames) ? target.serviceNames : []),
          ...(Array.isArray(target.containerNames) ? target.containerNames : []),
        ].filter((value): value is string => typeof value === 'string' && Boolean(value.trim())).join(' / ');
        const payload = task.lastError ?? task.reason;
        setOpsTaskAnchor({
          threadId,
          taskId,
          state: task.state as OpsTaskAnchor['state'],
          phase: typeof task.currentPhase === 'string' ? task.currentPhase : undefined,
          target: targetLabel || undefined,
          reason: typeof payload === 'string' ? formatSuanliziErrorMessage(undefined, payload, config.locale) : undefined,
          summary: typeof task.finalConclusion === 'object' && task.finalConclusion && typeof (task.finalConclusion as Record<string, unknown>).summary === 'string'
            ? (task.finalConclusion as Record<string, string>).summary
            : undefined,
        });
      } catch {
        // Ops task polling is auxiliary; the regular thread remains usable if it is unavailable.
      }
    };
    void refreshOpsAnchor();
    const timer = window.setInterval(() => void refreshOpsAnchor(), 2000);
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, [threadId, config.locale]);

  useEffect(() => {
    const detailForThread = opsTaskDetail?.threadId === threadId ? opsTaskDetail : null;
    const taskId = detailForThread?.task.spec.taskId;
    if (!taskId) return undefined;
    let disposed = false;
    const source = new EventSource(`/api/ops/tasks/${encodeURIComponent(taskId)}/events?afterSequence=-1`);
    source.onmessage = () => {
      void fetch(`/api/ops/tasks/${encodeURIComponent(taskId)}`)
        .then((response) => response.ok ? response.json() : null)
        .then((detail: { task?: OpsTaskSession; events?: OpsTaskTimelineEvent[] } | null) => {
          const task = detail?.task;
          if (!disposed && task && task.spec.threadId === threadId) setOpsTaskDetail({ threadId, task, events: detail?.events ?? [] });
        })
        .catch(() => undefined);
    };
    return () => { disposed = true; source.close(); };
  }, [opsTaskDetail?.threadId, opsTaskDetail?.task.spec.taskId, threadId]);

  async function handleOpsTaskAction(action: OpsTaskAction): Promise<void> {
    const taskId = currentOpsTaskDetail?.task.spec.taskId ?? currentOpsTaskAnchor?.taskId;
    if (!taskId || opsTaskAnchorBusy) return;
    let actionBody: Record<string, unknown> = { action };
    if (action === 'update_scope') {
      const currentWorkspace = currentOpsTaskDetail?.task.spec.workspaceRoot ?? activeWorkspaceRoot ?? config.workspaceRoot;
      const scope = await requestTextDialog({
        title: config.locale === 'zh' ? '补充运维范围' : 'Update Ops scope',
        message: config.locale === 'zh'
          ? '输入工作区路径；留空则继续使用当前路径。'
          : 'Enter a workspace path, or leave it empty to keep the current path.',
        value: currentWorkspace,
        actionLabel: config.locale === 'zh' ? '重新排队' : 'Requeue task',
        cancelLabel: config.locale === 'zh' ? '取消' : 'Cancel',
      });
      if (scope === null) return;
      actionBody = {
        action,
        workspaceRoot: scope.trim() || currentWorkspace,
      };
    }
    setOpsTaskAnchorBusy(true);
    try {
      const response = await fetch(`/api/ops/tasks/${encodeURIComponent(taskId)}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': `desktop-${taskId}-${action}-${Date.now()}` },
        body: JSON.stringify(actionBody),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(detail || `HTTP ${response.status}`);
      }
      if (action === 'cancel' || action === 'confirm' || action === 'reject_continue') setOpsTaskAnchor(null);
      const detailResponse = await fetch(`/api/ops/tasks/${encodeURIComponent(taskId)}`);
      if (detailResponse.ok) {
        const detail = await detailResponse.json() as { task?: OpsTaskSession; events?: OpsTaskTimelineEvent[] };
        const task = detail.task;
        if (task && task.spec.threadId === threadId) setOpsTaskDetail({ threadId, task, events: detail.events ?? [] });
      }
    } catch (error) {
      addEvent({
        kind: 'ops',
        title: config.locale === 'zh' ? '运维任务操作失败' : 'Ops task action failed',
        detail: error instanceof Error ? error.message : String(error),
        tone: 'warning',
      });
    } finally {
      setOpsTaskAnchorBusy(false);
    }
  }

  async function handleOpsRunTest(testId: string): Promise<void> {
    const taskId = currentOpsTaskDetail?.task.spec.taskId;
    if (!taskId || opsTaskAnchorBusy) return;
    setOpsTaskAnchorBusy(true);
    try {
      const response = await fetch(`/api/ops/tasks/${encodeURIComponent(taskId)}/tests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `desktop-test-${taskId}-${testId}-${Date.now()}`,
        },
        body: JSON.stringify({ testId }),
      });
      const data = await response.json() as { task?: OpsTaskSession; error?: { message?: string } };
      if (!response.ok || !data.task) throw new Error(data.error?.message ?? `HTTP ${response.status}`);
      if (data.task.spec.threadId === threadId) {
        setOpsTaskDetail((current) => current?.threadId === threadId ? { ...current, task: data.task! } : { threadId, task: data.task!, events: [] });
      }
      addEvent({
        kind: 'ops',
        title: config.locale === 'zh' ? '本地测试已排队' : 'Local test queued',
        detail: testId,
        tone: 'neutral',
      });
    } catch (error) {
      addEvent({
        kind: 'ops',
        title: config.locale === 'zh' ? '本地测试启动失败' : 'Local test failed to start',
        detail: error instanceof Error ? error.message : String(error),
        tone: 'warning',
      });
    } finally {
      setOpsTaskAnchorBusy(false);
    }
  }

  async function saveOpsIncident(): Promise<void> {
    const taskId = currentOpsTaskDetail?.task.spec.taskId;
    if (!taskId || opsTaskAnchorBusy) return;
    setOpsTaskAnchorBusy(true);
    try {
      const response = await fetch(`/api/ops/tasks/${encodeURIComponent(taskId)}/incidents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': `desktop-incident-${taskId}` },
        body: JSON.stringify({}),
      });
      const data = await response.json() as { incident?: { incidentId: string }; error?: { message?: string } };
      if (!response.ok) throw new Error(data.error?.message ?? `HTTP ${response.status}`);
      addEvent({ kind: 'ops', title: config.locale === 'zh' ? '事故已保存' : 'Incident saved', detail: data.incident?.incidentId ?? taskId, tone: 'success' });
    } catch (error) {
      addEvent({ kind: 'ops', title: config.locale === 'zh' ? '事故保存失败' : 'Incident save failed', detail: error instanceof Error ? error.message : String(error), tone: 'warning' });
    } finally {
      setOpsTaskAnchorBusy(false);
    }
  }

  async function startOpsTask(preset: 'ops', args: string, attachments?: OpsTaskAttachments): Promise<boolean> {
    const startGeneration = ++opsStartGenerationRef.current;
    let requestThreadId = threadIdRef.current;
    const isCurrentStart = (): boolean => (
      opsStartGenerationRef.current === startGeneration
      && threadIdRef.current === requestThreadId
    );
    const reportStartError = (detail: string, tone: 'warning' | 'danger' = 'danger'): boolean => {
      if (!isCurrentStart()) return false;
      addEvent({ kind: 'error', title: config.locale === 'zh' ? '运维任务启动失败' : 'Ops task failed to start', detail, tone });
      setItems((current) => mergeIncomingItems(current, [{
        id: `ops_error_${Date.now()}`,
        type: 'error',
        text: detail,
        error: { message: detail },
        status: 'failed',
        timestamp: new Date().toISOString(),
      }]));
      return true;
    };
    const criteria = args.trim() || '持续收集工作区、目标环境和日志的只读证据并给出可复核结论';
    const workspaceRoot = requestThreadId ? activeWorkspaceRoot : config.workspaceRoot.trim();
    if (!workspaceRoot) {
      const detail = config.locale === 'zh' ? '当前对话没有工作区。请切换到项目对话或先选择工作区。' : 'The current chat has no workspace. Switch to a project chat or choose a workspace first.';
      reportStartError(detail, 'warning');
      return false;
    }
    if ((attachments?.imageNames?.length ?? 0) > 0) {
      const detail = config.locale === 'zh' ? '运维模式暂不支持图片附件，请切换对话模式或移除图片后重试。' : 'Ops mode does not support image attachments yet. Switch to chat mode or remove the images.';
      reportStartError(detail, 'warning');
      return false;
    }
    if (!opsKnowledgeScope?.knowledgeBaseIds.length) {
      const detail = config.locale === 'zh' ? '请先在右侧“知识依据”中选择至少一个个人知识库。' : 'Select at least one personal knowledge base in the Knowledge sources panel first.';
      reportStartError(detail, 'warning');
      return false;
    }
    const referencedFiles = attachments?.fileReferences?.filter(Boolean) ?? [];
    const effectiveCriteria = referencedFiles.length > 0
      ? `${criteria}\n\n${config.locale === 'zh' ? '参考文件：' : 'Referenced files:'}\n${referencedFiles.map((path) => `- ${path}`).join('\n')}`
      : criteria;
    setActionBusy(true);
    opsActionOwnerRef.current = startGeneration;
    setStatus(config.locale === 'zh' ? '正在启动运维调查' : 'Starting Ops investigation');
    try {
      let activeId = requestThreadId;
      if (!activeId) {
        const response = await fetch('/api/threads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: effectiveCriteria.slice(0, 60), config: threadApiConfig, conversationKind: 'project' }),
        });
        const data = await response.json() as { thread?: ThreadMeta; error?: string };
        if (!response.ok || !data.thread) throw new Error(data.error ?? 'Create thread failed');
        if (!isCurrentStart()) return false;
        activeId = data.thread.threadId;
        requestThreadId = activeId;
        threadIdRef.current = activeId;
        await refreshThreads();
        if (!isCurrentStart()) return false;
        opsStartLoadTargetRef.current = activeId;
        try {
          await loadThread(activeId, loadThreadHooks);
        } finally {
          if (opsStartLoadTargetRef.current === activeId) opsStartLoadTargetRef.current = null;
        }
      }
      if (!isCurrentStart() || !activeId) return false;
      const metadataResponse = await fetch(`/api/threads/${encodeURIComponent(activeId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'ops', taskPreset: preset }),
      });
      if (!metadataResponse.ok) throw new Error('Failed to persist Ops thread mode');
      const metadata = await metadataResponse.json().catch(() => ({})) as { thread?: ThreadMeta };
      if (!isCurrentStart()) return false;
      const updatedThread = metadata.thread;
      if (updatedThread) {
        setThreads((current) => current.some((thread) => thread.threadId === activeId)
          ? current.map((thread) => thread.threadId === activeId ? updatedThread : thread)
          : [updatedThread, ...current]);
      }
      const response = await fetch('/api/ops/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': `desktop-ops-${activeId}-${Date.now()}` },
        body: JSON.stringify({
          threadId: activeId,
          presetId: preset,
          workspaceRoot,
          environmentId: 'local',
          target: { hostIds: ['local'] },
          policyProfile: 'ops_readonly',
          acceptanceCriteria: [effectiveCriteria],
          allowLocalPatchProposal: false,
          // 本地验证只允许服务端注册的 testId，不会开放任意命令执行。
          allowLocalTest: true,
          knowledgeScope: opsKnowledgeScope,
          start: true,
        }),
      });
      const data = await response.json() as { task?: OpsTaskSession; events?: OpsTaskTimelineEvent[]; error?: { message?: string } };
      if (!response.ok || !data.task) throw new Error(data.error?.message ?? 'Create Ops task failed');
      if (!isCurrentStart()) return false;
      setOpsTaskDetail({ threadId: data.task.spec.threadId, task: data.task, events: data.events ?? [] });
      setInput('');
      setActiveSlashOption(null);
      setComposerFileReferences([]);
      setImages([]);
      clearComposerDraftNow(activeId);
      addEvent({ kind: 'ops', title: config.locale === 'zh' ? '运维任务已启动' : 'Ops task started', detail: effectiveCriteria, tone: 'success' });
      setStatus(config.locale === 'zh' ? '运维调查已启动' : 'Ops investigation started');
      await refreshThreads();
      if (!isCurrentStart()) return false;
      return true;
    } catch (error) {
      if (!isCurrentStart()) return false;
      const readableError = formatSuanliziErrorMessage(undefined, error instanceof Error ? error.message : String(error), config.locale);
      setStatus(readableError);
      const detail = error instanceof Error ? error.message : String(error);
      addEvent({ kind: 'error', title: config.locale === 'zh' ? '运维任务启动失败' : 'Ops task failed to start', detail, tone: 'danger' });
      setItems((current) => mergeIncomingItems(current, [{ id: `ops_error_${Date.now()}`, type: 'error', text: readableError, error: { message: readableError }, status: 'failed', timestamp: new Date().toISOString() }]));
      return false;
    } finally {
      if (opsActionOwnerRef.current === startGeneration) {
        opsActionOwnerRef.current = null;
        setActionBusy(false);
      }
    }
  }

  return {
    opsTaskAnchor,
    opsTaskAnchorBusy,
    opsTaskDetail,
    opsKnowledgeScope,
    setOpsKnowledgeScope,
    currentOpsTaskDetail,
    currentOpsTaskAnchor,
    opsSessionActive,
    handleOpsTaskAction,
    handleOpsRunTest,
    saveOpsIncident,
    startOpsTask,
  };
}