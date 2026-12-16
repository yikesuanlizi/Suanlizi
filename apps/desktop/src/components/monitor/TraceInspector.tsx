import { useEffect, useState } from 'react';
import { presentSuanliziError } from '@suanlizi/protocol';
import type { RunTraceEnvelope } from '@suanlizi/protocol';
import type { RunRecord, ThreadItem } from '../../shared/types.js';
import { toolCommand, toolExitCode, toolOutput } from '../../features/monitor/toolItemContent.js';
import {
  formatDuration,
  traceCategoryLabel,
  traceIcon,
  traceEventNameLabel,
} from '../../features/monitor/traceFormatters.js';

interface TraceInspectorProps {
  selectedTrace: RunTraceEnvelope | null;
  selectedRun: RunRecord | null;
  zh: boolean;
  onBack?(): void;
  onCopyJson(): void;
}

export function TraceInspector({
  selectedTrace,
  zh,
  onBack,
  onCopyJson,
}: TraceInspectorProps) {
  const [zhLabelsOverride, setZhLabelsOverride] = useState<boolean | null>(null);
  const zhLabels = zhLabelsOverride ?? zh;
  const fieldLabel = (key: string) => (zhLabels && FIELD_LABELS[key]) || key;

  /* item.* 事件本身只带「条目类型 / 状态」，看了等于没看。这里按 itemId 把
     运行时条目取回来，详情里才能给出实际跑的命令、参数、输出与错误。
     — English: item.* envelopes carry no content; fetch the runtime item so the
       inspector can show what actually ran. */
  const [item, setItem] = useState<ThreadItem | null>(null);
  const itemId = selectedTrace?.itemId ?? '';
  const runId = selectedTrace?.runId ?? '';
  useEffect(() => {
    if (!itemId || !runId) {
      setItem(null);
      return undefined;
    }
    const controller = new AbortController();
    setItem(null);
    void fetch(`/api/runs/${encodeURIComponent(runId)}/items?limit=500`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() as Promise<{ items?: ThreadItem[] }> : null))
      .then((data) => setItem(data?.items?.find((entry) => entry.id === itemId) ?? null))
      .catch(() => { /* 取不到就不显示这一节，详情退回到 trace 自带字段 */ });
    return () => controller.abort();
  }, [itemId, runId]);

  if (!selectedTrace) {
    return (
      <div className="traceInspector">
        <div className="traceInspector__empty">
          {zh ? '选择一个 trace 查看详情' : 'Select a trace to see details'}
        </div>
      </div>
    );
  }

  return (
    <div className="traceInspector">
      <div className="traceInspector__header">
        {onBack ? (
          <button
            type="button"
            className="traceInspector__back"
            onClick={onBack}
            aria-label={zh ? '返回' : 'Back'}
          >
            ←
          </button>
        ) : null}
        <span className="traceInspector__icon">{traceIcon(selectedTrace.category)}</span>
        <div className="traceInspector__titleWrap">
          <div className="traceInspector__category">{traceCategoryLabel(selectedTrace.category, zhLabels)}</div>
          <div className="traceInspector__name">{zhLabels ? traceEventNameLabel(selectedTrace.name, zhLabels) : selectedTrace.name}</div>
        </div>
        <div className="traceInspector__actions">
          <button type="button" className="traceInspector__copyBtn" onClick={onCopyJson} title="复制当前追踪事件的原始 JSON">
            {zhLabels ? '复制 JSON' : 'Copy JSON'}
          </button>
          <button type="button" className="traceInspector__copyBtn" onClick={() => setZhLabelsOverride(!zhLabels)}>
            {zhLabels ? 'EN' : '中文'}
          </button>
        </div>
      </div>
      <div className="traceInspector__body">
        {item ? <ItemContent item={item} zh={zhLabels} /> : null}
        {/* 条目内容已经给出的信息，不再用 trace 的「条目类型 / 状态」重复一遍
            （两者的状态还可能对不上：trace 是 item.completed，条目本身已 failed）。 */}
        {item && selectedTrace.category === 'item' ? null : (
          <div className="traceInspector__section">
            <h4 className="traceInspector__sectionTitle">{zh ? '详细信息' : 'Details'}</h4>
            <TypedFields trace={selectedTrace} zh={zhLabels} fieldLabel={fieldLabel} />
          </div>
        )}
        {/* 序号 / 事件 ID / Span ID 这些是排查链路时才要的，不该占着正文位置。
            折进一个默认收起的「技术字段」里，要看再点开。 */}
        <details className="traceInspector__section traceInspector__tech">
          <summary className="traceInspector__sectionTitle">
            {zh ? '技术字段（ID / Span / 序号）' : 'Technical fields (IDs, span, sequence)'}
          </summary>
          <div className="inspectorGrid">
            <Field label={fieldLabel('sequence')} value={String(selectedTrace.sequence)} mono />
            <Field label={fieldLabel('eventId')} value={selectedTrace.eventId} mono />
            {selectedTrace.spanId ? <Field label={fieldLabel('spanId')} value={selectedTrace.spanId} mono /> : null}
            {selectedTrace.parentSpanId ? <Field label={fieldLabel('parentSpanId')} value={selectedTrace.parentSpanId} mono /> : null}
            {selectedTrace.turnId ? <Field label={fieldLabel('turnId')} value={selectedTrace.turnId} mono /> : null}
            <Field label={fieldLabel('occurredAt')} value={new Date(selectedTrace.occurredAt).toLocaleString()} />
            <Field label={fieldLabel('level')} value={selectedTrace.level} />
            <Field label={fieldLabel('lifecycle')} value={selectedTrace.lifecycle} />
            {selectedTrace.durationMs != null ? (
              <Field label={fieldLabel('durationMs')} value={formatDuration(selectedTrace.durationMs)} />
            ) : null}
            {selectedTrace.itemId ? <Field label={fieldLabel('itemId')} value={selectedTrace.itemId} mono /> : null}
            {typeof (selectedTrace.payload as Record<string, unknown>).callId === 'string' ? (
              <Field label={fieldLabel('callId')} value={String((selectedTrace.payload as Record<string, unknown>).callId)} mono />
            ) : null}
            {typeof (selectedTrace.payload as Record<string, unknown>).approvalId === 'string' ? (
              <Field label={fieldLabel('approvalId')} value={String((selectedTrace.payload as Record<string, unknown>).approvalId)} mono />
            ) : null}
            {selectedTrace.runKind ? <Field label={fieldLabel('runKind')} value={selectedTrace.runKind} /> : null}
          </div>
        </details>

      </div>
    </div>
  );
}

const FIELD_LABELS: Record<string, string> = {
  provider: '提供商',
  model: '模型',
  attempt: '尝试',
  streaming: '流式',
  ttftMs: '首字耗时',
  inputTokens: '输入 Token',
  outputTokens: '输出 Token',
  cacheReadTokens: '缓存读取',
  cacheWriteTokens: '缓存写入',
  finishReason: '结束原因',
  duration: '耗时',
  durationMs: '耗时',
  resourceKind: '资源类型',
  server: '服务',
  tool: '工具',
  toolName: '工具名',
  skillName: '技能名',
  callId: '调用 ID',
  decision: '决策',
  approvalId: '审批 ID',
  exitCode: '退出码',
  outputBytes: '输出字节',
  itemType: '条目类型',
  itemId: '条目 ID',
  status: '状态',
  action: '动作',
  path: '路径',
  addedLines: '新增行',
  removedLines: '删除行',
  code: '错误码',
  message: '消息',
  retryable: '可重试',
  source: '来源',
  checkpointId: '检查点 ID',
  turnCount: '轮数',
  itemIndex: '条目序号',
  role: '角色',
  childRunId: '子运行 ID',
  agentThreadId: 'Agent 线程 ID',
  outcome: '结果',
  reason: '原因',
  inputItemCount: '输入条目数',
  index: '序号',
  phase: '阶段',
  recordCount: '记录数',
  omittedContent: '遗漏内容',
  estimatedTokens: '估算 Token',
  sequence: '序号',
  eventId: '事件 ID',
  spanId: 'Span ID',
  parentSpanId: '父 Span ID',
  turnId: '轮次 ID',
  occurredAt: '发生时间',
  level: '级别',
  lifecycle: '生命周期',
  runKind: '运行类型',
  access: '访问',
  agentRole: 'Agent 角色',
  grantId: '授权 ID',
  requestId: '请求 ID',
  scope: '范围',
  matchedRuleId: '匹配规则 ID',
  matchedRuleScope: '匹配规则范围',
  middlewareId: '中间件 ID',
  stage: '阶段',
  kind: '类型',
  label: '标签',
  passed: '是否通过',
};

function Field({
  label,
  value,
  mono = false,
  badge,
  badgeTone,
}: {
  label: string;
  value: string;
  mono?: boolean;
  badge?: string;
  badgeTone?: 'success' | 'danger' | 'warning' | 'info' | 'neutral';
}) {
  return (
    <div className="inspectorField">
      <span className={`inspectorField__label ${/^[A-Za-z][A-Za-z0-9]*$/.test(label) ? '' : 'inspectorField__label--zh'}`}>{label}</span>
      <span className={`inspectorField__value ${mono ? 'inspectorField__value--mono' : ''}`}>
        {badge ? (
          <span className={`inspectorBadge inspectorBadge--${badgeTone ?? 'neutral'}`}>{badge}</span>
        ) : null}
        {value}
      </span>
    </div>
  );
}

function PreBlock({ value, maxBytes = 2048 }: { value: unknown; maxBytes?: number }) {
  let text: string;
  try {
    text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  } catch {
    text = String(value);
  }
  const truncated = text.length > maxBytes;
  const display = truncated ? text.slice(0, maxBytes) + `… (${text.length} chars total)` : text;
  return <pre className="inspectorPre">{display}</pre>;
}

/** 条目内容：工具名 / 命令 / 退出码 / 错误 / 输出 —— 用户真正想看的东西。 */
function ItemContent({ item, zh }: { item: ThreadItem; zh: boolean }) {
  const command = toolCommand(item);
  const exitCode = toolExitCode(item);
  const output = toolOutput(item);
  const errorText = item.error?.message?.trim();
  const toolName = item.toolName || item.tool || item.type;
  const resultText = output
    ?? (item.result == null ? undefined : (typeof item.result === 'string' ? item.result : JSON.stringify(item.result, null, 2)));
  const argsText = item.arguments == null
    ? undefined
    : (typeof item.arguments === 'string' ? item.arguments : JSON.stringify(item.arguments, null, 2));
  return (
    <div className="traceInspector__section">
      <h4 className="traceInspector__sectionTitle">{zh ? '条目内容' : 'Item content'}</h4>
      <div className="inspectorGrid">
        <Field label={zh ? '类型' : 'type'} value={item.type} mono />
        {toolName ? <Field label={zh ? '工具' : 'tool'} value={toolName} /> : null}
        {item.status ? <Field label={zh ? '状态' : 'status'} value="" badge={item.status} badgeTone={item.status === 'failed' ? 'danger' : item.status === 'completed' ? 'success' : 'neutral'} /> : null}
        {exitCode != null ? <Field label={zh ? '退出码' : 'exit'} value="" badge={String(exitCode)} badgeTone={exitCode === 0 ? 'success' : 'danger'} /> : null}
      </div>
      {command ? <CommandBlock command={command} zh={zh} /> : null}
      {errorText ? (
        <div className="inspectorField inspectorField--full">
          <span className="inspectorField__label inspectorField__label--zh">{zh ? '错误' : 'error'}</span>
          <span className="inspectorField__value inspectorField__value--prewrap" style={{ color: '#ef4444' }}>{errorText}</span>
        </div>
      ) : null}
      {argsText && !command ? (
        <div className="inspectorField inspectorField--full">
          <span className="inspectorField__label">{zh ? '参数' : 'args'}</span>
          <PreBlock value={argsText} maxBytes={1600} />
        </div>
      ) : null}
      {resultText ? (
        <div className="inspectorField inspectorField--full">
          <span className="inspectorField__label">{zh ? '输出' : 'output'}</span>
          <PreBlock value={resultText} maxBytes={2400} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * 把散落的参数摊成一行一个的键值对。
 * 此前 argsSummary / resultSummary 直接以 JSON 块呈现，读的时候得自己在
 * 脑子里拆键；拆成行后才看得出「哪个参数是什么」。
 * — English: scattered arguments become one key per row instead of a JSON blob.
 */
function ParamRows({ value }: { value: unknown }) {
  if (value == null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) return <PreBlock value={value} />;
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return <PreBlock value={value} />;
  return (
    <div className="inspectorParamRows">
      {entries.map(([key, raw]) => (
        <div className="inspectorParamRow" key={key}>
          <span className="inspectorParamKey">{key}</span>
          <span className="inspectorParamValue">
            {typeof raw === 'string' ? raw : JSON.stringify(raw)}
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * 从载荷里拼出可读的命令行。
 * 载荷是散落的（command 与 args 分开、或者 command 藏在 argsSummary 里），
 * 这里尽量还原成一条能直接复制执行的命令；找不到就返回 null。
 * — English: rebuild a copy-pasteable command out of the scattered payload.
 */
function commandLineOf(payload: Record<string, unknown>): string | null {
  const pick = (value: unknown): string | null => {
    if (typeof value === 'string') return value.trim() || null;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const obj = value as Record<string, unknown>;
      for (const key of ['command', 'cmd', 'commandLine', 'script', 'args']) {
        const raw = obj[key];
        if (typeof raw === 'string' && raw.trim()) return raw.trim();
      }
    }
    return null;
  };

  const fromArgs = pick(payload.argsSummary);
  if (fromArgs) return fromArgs;

  const head = typeof payload.command === 'string' ? payload.command.trim() : '';
  if (!head) return null;
  const tail = pick(payload.args);
  return tail ? `${head} ${tail}` : head;
}

/** 命令行块：等宽、可整段复制；这是右栏里最该一眼看到的东西。 */
function CommandBlock({ command, zh }: { command: string; zh: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="inspectorField inspectorField--full inspectorCommand">
      <span className="inspectorField__label inspectorField__label--zh">
        {zh ? '命令行' : 'Command'}
        <button
          type="button"
          className="inspectorInlineCopy"
          onClick={() => {
            void navigator.clipboard?.writeText(command).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1200);
            });
          }}
        >
          {copied ? (zh ? '已复制' : 'Copied') : (zh ? '复制' : 'Copy')}
        </button>
      </span>
      <pre className="inspectorPre inspectorPre--cmd">{command}</pre>
    </div>
  );
}

function TypedFields({ trace, zh, fieldLabel }: {
  trace: RunTraceEnvelope;
  zh: boolean;
  fieldLabel(key: string): string;
}) {
  const p = trace.payload as Record<string, unknown>;
  const has = (k: string) => p[k] != null;
  const str = (k: string) => String(p[k] ?? '');
  const num = (k: string) => Number(p[k]);
  const bool = (k: string) => Boolean(p[k]);

  switch (trace.category) {
    case 'model':
      return (
        <div className="inspectorGrid">
          <Field label={fieldLabel('provider')} value={str('provider')} />
          <Field label={fieldLabel('model')} value={str('model')} />
          <Field label={fieldLabel('attempt')} value={str('attempt')} />
          <Field label={fieldLabel('streaming')} value="" badge={bool('streaming') ? (zh ? '是' : 'yes') : (zh ? '否' : 'no')} badgeTone={bool('streaming') ? 'info' : 'neutral'} />
          {has('ttftMs') ? <Field label={fieldLabel('ttftMs')} value={formatDuration(num('ttftMs'))} /> : null}
          {has('inputTokens') ? <Field label={fieldLabel('inputTokens')} value={str('inputTokens')} /> : null}
          {has('outputTokens') ? <Field label={fieldLabel('outputTokens')} value={str('outputTokens')} /> : null}
          {has('cacheReadTokens') ? <Field label={fieldLabel('cacheReadTokens')} value={str('cacheReadTokens')} /> : null}
          {has('cacheWriteTokens') ? <Field label={fieldLabel('cacheWriteTokens')} value={str('cacheWriteTokens')} /> : null}
          {has('finishReason') ? <Field label={fieldLabel('finishReason')} value={str('finishReason')} /> : null}
          {trace.durationMs != null ? <Field label={fieldLabel('duration')} value={formatDuration(trace.durationMs)} /> : null}
        </div>
      );
    case 'tool': {
      const decision = p.decision as string | undefined;
      const decisionTone = decision === 'allow' ? 'success' : decision === 'deny' ? 'danger' : decision === 'approval_required' ? 'warning' : 'neutral';
      const resource = traceResourceDetails(trace);
      /* 命令类事件（resourceKind: 'shell' 或 shell_command）先给一条还原好的命令行，
         再列参数 —— 用户要的「散落参数 + 合起来的命令」两种形态并存。 */
      const commandLine = commandLineOf(p);
      return (
        <div className="inspectorGrid">
          {commandLine ? <CommandBlock command={commandLine} zh={zh} /> : null}
          {resource ? <Field label={fieldLabel('resourceKind')} value="" badge={resource.kind} badgeTone={resource.kind === 'MCP' ? 'info' : resource.kind === 'Skill' ? 'success' : 'neutral'} /> : null}
          {resource?.server ? <Field label={fieldLabel('server')} value={resource.server} /> : null}
          {resource?.tool ? <Field label={fieldLabel('tool')} value={resource.tool} /> : null}
          {resource?.skillName ? <Field label={fieldLabel('skillName')} value={resource.skillName} /> : null}
          <Field label={fieldLabel('toolName')} value={str('toolName')} />
          {decision ? <Field label={fieldLabel('decision')} value="" badge={decision} badgeTone={decisionTone} /> : null}
          {has('exitCode') ? (
            <Field label={fieldLabel('exitCode')} value={str('exitCode')} badge={str('exitCode')} badgeTone={num('exitCode') === 0 ? 'success' : 'danger'} />
          ) : null}
          {has('outputBytes') ? <Field label={fieldLabel('outputBytes')} value={str('outputBytes')} /> : null}
          {trace.durationMs != null ? <Field label={fieldLabel('duration')} value={formatDuration(trace.durationMs)} /> : null}
          {has('argsSummary') ? (
            <div className="inspectorField inspectorField--full">
              <span className="inspectorField__label inspectorField__label--zh">{zh ? '参数' : 'args'}</span>
              <ParamRows value={p.argsSummary} />
            </div>
          ) : null}
          {has('resultSummary') ? (
            <div className="inspectorField inspectorField--full">
              <span className="inspectorField__label inspectorField__label--zh">{zh ? '结果' : 'result'}</span>
              <ParamRows value={p.resultSummary} />
            </div>
          ) : null}
        </div>
      );
    }
    case 'item':
      return (
        <div className="inspectorGrid">
          <Field label={fieldLabel('itemType')} value={str('itemType')} />
          {has('status') ? <Field label={fieldLabel('status')} value={str('status')} /> : null}
        </div>
      );
    case 'file': {
      const action = p.action as string | undefined;
      const actionTone = action === 'read' ? 'info' : action === 'write' || action === 'patch' ? 'warning' : action === 'delete' ? 'danger' : 'neutral';
      return (
        <div className="inspectorGrid">
          {action ? <Field label={fieldLabel('action')} value="" badge={action} badgeTone={actionTone} /> : null}
          <div className="inspectorField inspectorField--full">
            <span className="inspectorField__label">{fieldLabel('path')}</span>
            <span className="inspectorField__value inspectorField__value--mono">{str('path')}</span>
          </div>
          {has('addedLines') ? <Field label={fieldLabel('addedLines')} value={`+${p.addedLines}`} badge={`+${p.addedLines}`} badgeTone="success" /> : null}
          {has('removedLines') ? <Field label={fieldLabel('removedLines')} value={`-${p.removedLines}`} badge={`-${p.removedLines}`} badgeTone="danger" /> : null}
        </div>
      );
    }
    case 'error':
      return (
        <div className="inspectorGrid">
          <Field label={fieldLabel('code')} value={str('code')} mono badge={str('code')} badgeTone="danger" />
          <div className="inspectorField inspectorField--full">
            <span className="inspectorField__label inspectorField__label--zh">{zh ? '说明' : 'Summary'}</span>
            <span className="inspectorField__value" style={{ color: '#ef4444' }}>{presentSuanliziError(p as never, str('message'), zh ? 'zh' : 'en').summary}</span>
          </div>
          <div className="inspectorField inspectorField--full">
            <span className="inspectorField__label">{fieldLabel('message')}</span>
            <span className="inspectorField__value inspectorField__value--prewrap" style={{ color: '#ef4444' }}>{str('message')}</span>
          </div>
          <Field label={fieldLabel('retryable')} value="" badge={bool('retryable') ? (zh ? '可重试' : 'retryable') : (zh ? '不可重试' : 'not retryable')} badgeTone={bool('retryable') ? 'warning' : 'danger'} />
          {has('source') ? <Field label={fieldLabel('source')} value={str('source')} /> : null}
        </div>
      );
    case 'checkpoint': {
      const status = p.status as string | undefined;
      const statusTone = status === 'valid' ? 'success' : status === 'invalid' ? 'danger' : 'neutral';
      return (
        <div className="inspectorGrid">
          <Field label={fieldLabel('checkpointId')} value={str('checkpointId')} mono />
          <Field label={fieldLabel('turnCount')} value={str('turnCount')} />
          <Field label={fieldLabel('itemIndex')} value={str('itemIndex')} />
          {status ? <Field label={fieldLabel('status')} value="" badge={status} badgeTone={statusTone} /> : null}
        </div>
      );
    }
    case 'agent': {
      const action = p.action as string | undefined;
      const actionTone = action === 'spawn' || action === 'started' ? 'info' : action === 'joined' ? 'success' : action === 'failed' || action === 'interrupted' ? 'danger' : 'neutral';
      return (
        <div className="inspectorGrid">
          <Field label={fieldLabel('role')} value={str('role')} />
          {action ? <Field label={fieldLabel('action')} value="" badge={action} badgeTone={actionTone} /> : null}
          {has('childRunId') ? <Field label={fieldLabel('childRunId')} value={str('childRunId')} mono /> : null}
          {has('agentThreadId') ? <Field label={fieldLabel('agentThreadId')} value={str('agentThreadId')} mono /> : null}
        </div>
      );
    }
    case 'control': {
      const outcome = p.outcome as string | undefined;
      const outcomeTone = outcome === 'accepted' || outcome === 'completed' ? 'success' : outcome === 'rejected' ? 'danger' : outcome === 'requested' ? 'warning' : 'neutral';
      return (
        <div className="inspectorGrid">
          <Field label={fieldLabel('action')} value={str('action')} badge={str('action')} badgeTone="info" />
          {outcome ? <Field label={fieldLabel('outcome')} value="" badge={outcome} badgeTone={outcomeTone} /> : null}
          {has('checkpointId') ? <Field label={fieldLabel('checkpointId')} value={str('checkpointId')} mono /> : null}
          {has('reason') ? (
            <div className="inspectorField inspectorField--full">
              <span className="inspectorField__label">{fieldLabel('reason')}</span>
              <span className="inspectorField__value" style={{ color: outcome === 'rejected' ? '#ef4444' : undefined }}>{str('reason')}</span>
            </div>
          ) : null}
        </div>
      );
    }
    case 'turn':
      return (
        <div className="inspectorGrid">
          {has('status') ? <Field label={fieldLabel('status')} value={str('status')} /> : null}
          {has('inputItemCount') ? <Field label={fieldLabel('inputItemCount')} value={str('inputItemCount')} /> : null}
          {has('reason') ? <Field label={fieldLabel('reason')} value={str('reason')} /> : null}
        </div>
      );
    case 'iteration':
      return (
        <div className="inspectorGrid">
          <Field label={fieldLabel('index')} value={str('index')} />
          {has('outcome') ? <Field label={fieldLabel('outcome')} value={str('outcome')} /> : null}
        </div>
      );
    case 'context':
      return (
        <div className="inspectorGrid">
          <Field label={fieldLabel('phase')} value={str('phase')} />
          {has('estimatedTokens') ? <Field label={fieldLabel('estimatedTokens')} value={str('estimatedTokens')} /> : null}
          {trace.durationMs != null ? <Field label={fieldLabel('duration')} value={formatDuration(trace.durationMs)} /> : null}
          {p.sourceCounts && typeof p.sourceCounts === 'object' ? (
            <div className="inspectorField inspectorField--full">
              <span className="inspectorField__label inspectorField__label--zh">{zh ? '来源计数' : 'sourceCounts'}</span>
              <div className="inspectorSourceCounts">
                {Object.entries(p.sourceCounts as Record<string, number>).map(([k, v]) => (
                  <span key={k} className="inspectorSourceCount">
                    <span className="inspectorSourceCount__key">{k}</span>
                    <span className="inspectorSourceCount__value">{v}</span>
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          {has('omittedContent') ? (
            <div className="inspectorField inspectorField--full">
              <span className="inspectorField__label">{fieldLabel('omittedContent')}</span>
              <span className="inspectorField__value" style={{ color: '#f97316' }}>
                {zh ? '⚠ 部分内容已省略' : '⚠ Some content omitted'}
              </span>
            </div>
          ) : null}
        </div>
      );
    case 'memory':
      return (
        <div className="inspectorGrid">
          <Field label={fieldLabel('phase')} value={str('phase')} />
          {has('recordCount') ? <Field label={fieldLabel('recordCount')} value={str('recordCount')} /> : null}
          {trace.durationMs != null ? <Field label={fieldLabel('duration')} value={formatDuration(trace.durationMs)} /> : null}
          {p.scoreBuckets && typeof p.scoreBuckets === 'object' ? (
            <div className="inspectorField inspectorField--full">
              <span className="inspectorField__label inspectorField__label--zh">{zh ? '分数分布' : 'scoreBuckets'}</span>
              <div className="inspectorSourceCounts">
                {Object.entries(p.scoreBuckets as Record<string, number>).map(([k, v]) => (
                  <span key={k} className="inspectorSourceCount">
                    <span className="inspectorSourceCount__key">{k}</span>
                    <span className="inspectorSourceCount__value">{v}</span>
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      );
    case 'middleware':
      return (
        <div className="inspectorGrid">
          <Field label={fieldLabel('middlewareId')} value={str('middlewareId')} />
          <Field label={fieldLabel('stage')} value={str('stage')} />
          {has('attempt') ? <Field label={fieldLabel('attempt')} value={str('attempt')} /> : null}
        </div>
      );
    case 'evidence': {
      const passed = p.passed;
      const passedBool = typeof passed === 'boolean';
      return (
        <div className="inspectorGrid">
          <Field label={fieldLabel('kind')} value={str('kind')} />
          <Field label={fieldLabel('label')} value={str('label')} />
          {passedBool ? (
            <Field label={fieldLabel('passed')} value="" badge={passed ? '✓' : '✗'} badgeTone={passed ? 'success' : 'danger'} />
          ) : null}
        </div>
      );
    }
    case 'approval': {
      const decision = p.decision as string | undefined;
      const status = p.status as string | undefined;
      const tone = decision === 'allow' || status === 'granted'
        ? 'success'
        : decision === 'deny' || status === 'denied'
          ? 'danger'
          : 'warning';
      return (
        <div className="inspectorGrid">
          {decision ? <Field label={fieldLabel('decision')} value="" badge={decision} badgeTone={tone} /> : null}
          {status ? <Field label={fieldLabel('status')} value="" badge={status} badgeTone={tone} /> : null}
          {has('source') ? <Field label={fieldLabel('source')} value={str('source')} /> : null}
          {has('access') ? <Field label={fieldLabel('access')} value={str('access')} /> : null}
          {has('toolName') ? <Field label={fieldLabel('toolName')} value={str('toolName')} /> : null}
          {has('requestId') ? <Field label={fieldLabel('requestId')} value={str('requestId')} mono /> : null}
          {has('scope') ? <Field label={fieldLabel('scope')} value={str('scope')} /> : null}
          {has('grantId') ? <Field label={fieldLabel('grantId')} value={str('grantId')} mono /> : null}
          {has('matchedRuleId') ? <Field label={fieldLabel('matchedRuleId')} value={str('matchedRuleId')} mono /> : null}
          {has('matchedRuleScope') ? <Field label={fieldLabel('matchedRuleScope')} value={str('matchedRuleScope')} /> : null}
          {has('agentRole') ? <Field label={fieldLabel('agentRole')} value={str('agentRole')} /> : null}
          {has('agentThreadId') ? <Field label={fieldLabel('agentThreadId')} value={str('agentThreadId')} mono /> : null}
          {has('target') ? (
            <div className="inspectorField inspectorField--full">
              <span className="inspectorField__label inspectorField__label--zh">{zh ? '访问目标' : 'target'}</span>
              <PreBlock value={p.target} />
            </div>
          ) : null}
        </div>
      );
    }
    default:
      return (
        <div className="inspectorGrid">
          {Object.entries(p).map(([k, v]) => (
            <Field key={k} label={fieldLabel(k)} value={String(v)} />
          ))}
        </div>
      );
  }
}

function traceResourceDetails(trace: RunTraceEnvelope): { kind: 'MCP' | 'Skill' | 'Shell' | 'Tool'; server?: string; tool?: string; skillName?: string } | null {
  const p = trace.payload as Record<string, unknown>;
  const toolName = typeof p.toolName === 'string' ? p.toolName : '';
  const resourceKind = typeof p.resourceKind === 'string' ? p.resourceKind : '';
  const server = typeof p.server === 'string' ? p.server : '';
  const tool = typeof p.tool === 'string' ? p.tool : '';
  const skillName = typeof p.skillName === 'string' ? p.skillName : readStringFromObject(p.argsSummary, ['skillName', 'skill', 'name']);
  if (resourceKind === 'mcp' || server || toolName === 'mcp_call_tool') {
    return { kind: 'MCP', server: server || undefined, tool: tool || undefined };
  }
  if (resourceKind === 'skill' || skillName || /^(skill|skills)(?:_|$)/i.test(toolName) || trace.name.toLowerCase().includes('skill')) {
    return { kind: 'Skill', skillName: skillName || undefined };
  }
  if (resourceKind === 'shell' || toolName === 'shell_command' || toolName === 'command_execution' || toolName === 'exec_command') {
    return { kind: 'Shell', tool: toolName };
  }
  if (toolName) return { kind: 'Tool', tool: toolName };
  return null;
}

function readStringFromObject(value: unknown, keys: string[]): string {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return '';
  const record = value as Record<string, unknown>;
  for (const key of keys) {
    const next = record[key];
    if (typeof next === 'string' && next.trim()) return next.trim();
  }
  return '';
}
