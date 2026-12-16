import { useState } from 'react';
import { presentSuanliziError } from '@suanlizi/protocol';
import type { Locale } from '../../config/config.js';
import { formatDuration, runStatusColor, runStatusLabel } from '../../features/monitor/traceFormatters.js';
import { formatListTimestamp } from '../../shared/i18n.js';
import type { CurrentPhase, RecentTraceEvent } from '../../features/agents/agentWorkbenchModel.js';
import type { RunControlCapabilities, RunTraceSummary } from '@suanlizi/protocol';

/* 原型 new-ui.html:50 的 svg 统一 `fill:none; stroke:currentColor;
   stroke-width:1.4; stroke-linecap:round`，活动栏的卡片头、工具行、
   阶段图标都用它，不是 emoji。emoji 在中文界面里字形不一、色值不可控，
   与 1px 低对比描边的整体风格冲突。 */
function OutlineIcon({ d, className }: { d: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const PULSE_PATH = 'M3 12h4l3-8 4 16 3-8h4';
const LIST_PATH = 'M4 6h16M4 12h16M4 18h10';
const PHASE_PATHS: Record<string, string> = {
  model: 'M12 3a4 4 0 0 1 4 4v1a4 4 0 0 1-8 0V7a4 4 0 0 1 4-4Zm-8 9h16v3a5 5 0 0 1-5 5h-6a5 5 0 0 1-5-5Z',
  tool: 'M14.7 6.3a4 4 0 0 0 5 5l-9.4 9.4a2.1 2.1 0 0 1-3-3Zm-3 6.6-2.4.5.5-2.4',
  approval: 'M12 4 3.5 7v5c0 4.4 3.6 8.5 8.5 9.6 4.9-1.1 8.5-5.2 8.5-9.6V7Zm-2.5 8 1.9 1.9 3.6-3.7',
  file: 'M6 3h7l5 5v13H6Zm7 0v5h5',
  checkpoint: 'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Zm0-8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  idle: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z',
  error: 'M12 8v5m0 3.5v.5M12 3 2.5 20.5h19Z',
};

export function LiveActivityHud({
  traceSummary,
  runId,
  currentPhase,
  recentEvents,
  controlCapabilities,
  busy,
  onInterrupt,
  onResume,
  onRollback,
  onJumpToTrace,
  locale,
}: {
  traceSummary?: RunTraceSummary | null;
  runId?: string;
  currentPhase: CurrentPhase;
  recentEvents: RecentTraceEvent[];
  controlCapabilities?: RunControlCapabilities;
  busy: boolean;
  onInterrupt?(): void;
  onResume?(): void;
  onRollback?(checkpointId?: string): void;
  onJumpToTrace?(opts: { itemId: string; runId: string; eventId?: string }): void;
  locale: Locale;
}) {
  const zh = locale === 'zh';
  const [errorExpanded, setErrorExpanded] = useState(false);
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);

  const runStatus = traceSummary?.status ?? (busy ? 'running' : 'idle');
  const statusColor = runStatusColor(runStatus);
  const statusLabel = runStatusLabel(runStatus, zh);
  const duration = traceSummary?.durationMs;

  const model = traceSummary?.model;
 const tools = traceSummary?.tools;
  const presentedError = traceSummary?.lastError
    ? presentSuanliziError(undefined, `${traceSummary.lastError.code}: ${traceSummary.lastError.message}`, locale)
    : undefined;
  const errorSummary = presentedError?.summary ?? '';
  const errorDetail = presentedError?.detail;

  const interruptCap = controlCapabilities?.interrupt;
  const resumeCap = controlCapabilities?.resume;
  const rollbackCap = controlCapabilities?.rollback;

  const isColdIdle = !busy
    && runStatus === 'idle'
    && !traceSummary
    && recentEvents.length === 0
    && currentPhase.kind === 'idle'
    && !currentPhase.detail;

  const visibleEvents = recentEvents.slice(-8).reverse();

  /* 原型 .bar 是「已完成 / 已开始」比例（new-ui.html:2652 的 width:62%）。
     RunTraceSummary.items 同时给出两数，直接取比值即可。 */
  const progressPercent = traceSummary?.items
    ? Math.min(100, Math.round((traceSummary.items.completed / Math.max(1, traceSummary.items.started)) * 100))
    : 0;

  return (
    <div className="liveActivityHud">
      {/* 原型 new-ui.html:2649-2652：第一张卡 = cardHead(本轮运行 + run id)
          + cardBody(状态/阶段 两行 kv + 一条进度条)，三者是同一张卡的
          头与身，不能拆成两个独立卡片。 */}
      <div className="liveActivityRunCard">
        <div className="liveActivityHeader">
          <OutlineIcon className="liveActivityHeaderIcon" d={PULSE_PATH} />
          <strong>{zh ? '本轮运行' : 'Current run'}</strong>
          {/* 没有 run id 时不要留一个孤零零的破折号 —— 它看着像渲染错误。 */}
          {runId ? <span className="liveActivityHeaderRun">{runId.slice(0, 8)}</span> : null}
        </div>

        <div className="liveActivityRunBody">
          <div className="liveActivityKv">
            <b>{zh ? '状态' : 'Status'}</b>
            <span style={{ color: statusColor }}>{statusLabel}{duration != null ? ` · ${formatDuration(duration)}` : ''}</span>
          </div>
          <div className="liveActivityKv">
            <b>{zh ? '阶段' : 'Phase'}</b>
            <span>{currentPhase.label}</span>
          </div>
          <div className="liveActivityBar">
            <i className={`bar-${runStatus}`} style={{ width: `${progressPercent}%` }} />
          </div>
        </div>
      </div>

      {isColdIdle ? (
        <div className="liveActivityIdle">
          <p>{zh ? '等待开始…' : 'Waiting to start…'}</p>
          <span>{zh ? '发送消息后，活动将显示在这里' : 'Activity will appear here after you send a message'}</span>
        </div>
      ) : (
        <>
          <div className={`liveActivityPhase phase-${currentPhase.kind}`}>
            <OutlineIcon className="liveActivityPhaseIcon" d={PHASE_PATHS[currentPhase.kind] ?? PHASE_PATHS.idle} />
            <div className="liveActivityPhaseText">
              <strong>{currentPhase.label}</strong>
              {currentPhase.detail ? <span>{currentPhase.detail}</span> : null}
            </div>
          </div>

          {traceSummary?.lastError ? (
            <div className="liveActivityError">
              <button
                type="button"
                className="liveActivityErrorToggle"
                onClick={() => setErrorExpanded(v => !v)}
                aria-expanded={errorExpanded}
              >
                <OutlineIcon className="liveActivityErrorIcon" d={PHASE_PATHS.error} />
                <span>{errorSummary}</span>
                <span className="liveActivityErrorExpand">{errorExpanded ? '▾' : '▸'}</span>
              </button>
              {errorExpanded ? (
                <div className="liveActivityErrorDetail">
                  {errorDetail}
                </div>
              ) : null}
            </div>
          ) : null}

          {traceSummary?.lastCheckpointId ? (
            <div className="liveActivityCheckpoint">
              <OutlineIcon className="liveActivityCheckpointIcon" d={PHASE_PATHS.checkpoint} />
              <span>{zh ? '检查点' : 'Checkpoint'}</span>
              <code>{traceSummary.lastCheckpointId.slice(0, 16)}</code>
            </div>
          ) : null}

          <div className="liveActivityMetrics">
            {model && model.calls > 0 ? (
              <div className="liveActivityMetricGroup">
                <h4>{zh ? '模型' : 'Model'}</h4>
                <div className="liveActivityMetricGrid">
                  <MetricCell label={zh ? '调用' : 'Calls'} value={model.calls} />
                  <MetricCell label={zh ? '输入' : 'Input'} value={formatCompactNum(model.inputTokens)} />
                  <MetricCell label={zh ? '输出' : 'Output'} value={formatCompactNum(model.outputTokens)} />
                  {model.cacheReadTokens > 0 ? <MetricCell label={zh ? '缓存' : 'Cache'} value={formatCompactNum(model.cacheReadTokens)} /> : null}
                  {model.maxTtftMs != null ? <MetricCell label="TTFT" value={formatDuration(model.maxTtftMs)} /> : null}
                </div>
              </div>
            ) : null}

            {tools && tools.calls > 0 ? (
              <div className="liveActivityMetricGroup">
                <h4>{zh ? '工具' : 'Tools'}</h4>
                <div className="liveActivityMetricGrid">
                  <MetricCell label={zh ? '调用' : 'Calls'} value={tools.calls} />
                  {tools.failed > 0 ? <MetricCell label={zh ? '失败' : 'Failed'} value={tools.failed} danger /> : null}
                  {tools.denied > 0 ? <MetricCell label={zh ? '拒绝' : 'Denied'} value={tools.denied} warning /> : null}
                </div>
              </div>
            ) : null}
          </div>


          {recentEvents.length > 0 ? (
            <div className="liveActivityRecent">
              <div className="liveActivityRecentHead">
                <OutlineIcon className="liveActivityHeaderIcon" d={LIST_PATH} />
                <strong>{zh ? '最近事件' : 'Recent events'}</strong>
                <span className="liveActivityHeaderRun">{zh ? `${visibleEvents.length} 条` : `${visibleEvents.length}`}</span>
              </div>
              <div className="liveActivityEventList">
                {visibleEvents.map((event) => {
                  const eventKey = event.eventId ?? event.itemId;
                  const expanded = expandedEventId === eventKey;
                  const subject = event.resource?.label ?? event.name;
                  /* 摘要经常与主体同名（工具名在 resource.label 与 summary 各写一次），
                     同名就不再重复第二遍。 */
                  const summary = event.summary
                    && event.summary !== subject
                    && event.summary !== event.agent.label
                    ? event.summary
                    : '';
                  /* 主 agent 是这一栏的隐含主体，标题里已写明；只有子 agent 才逐行标注，
                     否则八行里会重复八次「Suanlizi 主控 Agent」。 */
                  const owner = event.agent.depth > 0 ? event.agent.label : '';
                  return (
                    <div key={eventKey} className={`liveActivityEvent level-${event.level}${expanded ? ' expanded' : ''}`}>
                      <span className={`liveActivityEventKind kind-${event.category}`}>{eventKindLabel(event, zh)}</span>
                      <span className="liveActivityEventText" title={summary ? `${subject} · ${summary}` : subject}>
                        {owner ? <span className="liveActivityEventOwner" title={owner}>{owner}</span> : null}
                        <span className="liveActivityEventSubject">{subject}</span>
                        <span
                          className={`liveActivityEventPill${event.status ? ` pill-${event.status}` : ' pill-none'}`}
                          title={event.status ? statusDescription(event.status, zh) : undefined}
                        >
                          {event.status ? statusPillLabel(event.status, zh) : ''}
                        </span>
                      </span>
                      <span className="liveActivityEventTime" title={event.occurredAt}>{formatListTimestamp(event.occurredAt, locale)}</span>
                      <span className="liveActivityEventActions">
                        <button
                          type="button"
                          className="liveActivityEventJump"
                          onClick={() => onJumpToTrace?.({ itemId: event.itemId, runId: event.runId, eventId: event.eventId })}
                        >
                          {zh ? '定位' : 'Go'}
                        </button>
                        <button
                          type="button"
                          className="liveActivityEventDetailToggle"
                          title={event.detail ? (expanded ? (zh ? '收起原始数据' : 'Hide raw data') : (zh ? '查看原始数据' : 'Raw data')) : undefined}
                          onClick={() => { if (event.detail) setExpandedEventId(current => current === eventKey ? null : eventKey); }}
                          aria-expanded={expanded}
                          disabled={!event.detail}
                        >
                          {event.detail ? (expanded ? (zh ? '收起' : 'Hide') : (zh ? '详情' : 'Detail')) : ''}
                        </button>
                      </span>
                      {expanded && event.detail ? <pre className="liveActivityEventRaw">{event.detail}</pre> : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

function MetricCell({ label, value, danger, warning }: { label: string; value: string | number; danger?: boolean; warning?: boolean }) {
  return (
    <div className="liveActivityMetric">
      <span className="liveActivityMetricLabel">{label}</span>
      <strong className={danger ? 'liveActivityMetricDanger' : warning ? 'liveActivityMetricWarning' : ''}>{value}</strong>
    </div>
  );
}

function formatCompactNum(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

/* 原型 .pill 的文案就是状态词（完成 / 1 错误 / 运行中，new-ui.html:2655-2658），
   不是 ✓ ! × 这类裸符号。药丸靠语义色区分，文字说清状态。
   — Chinese: pills carry the status word, not a bare glyph. */
function statusPillLabel(status: RecentTraceEvent['status'], zh: boolean): string {
  if (status === 'completed') return zh ? '完成' : 'Done';
  if (status === 'failed') return zh ? '错误' : 'Error';
  if (status === 'cancelled' || status === 'canceled') return zh ? '已取消' : 'Cancelled';
  if (status === 'in_progress') return zh ? '运行中' : 'Running';
  return '';
}


/* 事件类型只留一种表达：文字。旧版是「14px 图标 + TOOL 徽标」两套并存，
   图标还小到看不清 —— 现在统一成一个小号灰字，图标不再出现。 */
function eventKindLabel(event: RecentTraceEvent, zh: boolean): string {
  const kind = (event.resource?.kind ?? event.category).toLowerCase();
  const labels: Record<string, [string, string]> = {
    tool: ['工具', 'Tool'],
    model: ['模型', 'Model'],
    approval: ['审批', 'Approve'],
    file: ['文件', 'File'],
    checkpoint: ['断点', 'Break'],
    mcp: ['MCP', 'MCP'],
    skill: ['技能', 'Skill'],
    shell: ['命令', 'Shell'],
  };
  const hit = labels[kind] ?? labels[event.category];
  return hit ? hit[zh ? 0 : 1] : (zh ? '事件' : 'Event');
}

function statusDescription(status: RecentTraceEvent['status'], zh: boolean): string {
  if (status === 'completed') return zh ? '已完成' : 'Completed';
  if (status === 'failed') return zh ? '失败' : 'Failed';
  if (status === 'cancelled' || status === 'canceled') return zh ? '已取消' : 'Cancelled';
  if (status === 'in_progress') return zh ? '进行中' : 'In progress';
  return zh ? '事件状态' : 'Event status';
}
