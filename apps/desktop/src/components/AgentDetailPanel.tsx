import { useEffect, useMemo, useState } from 'react';
import type { Locale } from '../config/config.js';
import type { SubagentStatusRow, ThreadItem } from '../shared/types.js';
import { isChildActivityItem } from '../features/agents/subagentActivity.js';
import './agentsPanel.css';

type ChatLine = { who: 'u' | 'a' | 's'; text: string };
type Pressure = { estimatedTokens: number; maxTokens: number };

// 只查询当前打开的子线程。累计账单和压缩释放量都不是当前窗口占用。
function AgentContext({ row, zh }: { row: SubagentStatusRow; zh: boolean }) {
  const [pressure, setPressure] = useState<Pressure | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch(`/api/threads/${encodeURIComponent(row.threadId)}/context-pressure`, { signal: controller.signal });
        if (!response.ok) return;
        const { pressure: next } = await response.json() as { pressure?: Pressure };
        if (!controller.signal.aborted && next && Number.isFinite(next.estimatedTokens) && next.estimatedTokens >= 0 && next.maxTokens > 0) setPressure(next);
      } catch { /* 上下文暂不可用时保留上次有效读数。 */ }
    };
    void load();
    const timer = row.status === 'running' ? window.setInterval(load, 10000) : undefined;
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [row.threadId, row.status]);
  const percent = pressure ? pressure.estimatedTokens / pressure.maxTokens * 100 : 0;
  return <div className="agentContext">
    <span>{zh ? '上下文' : 'Context'}</span>
    {pressure ? <>
      <span>{pressure.estimatedTokens.toLocaleString()} / {pressure.maxTokens.toLocaleString()}</span>
      <progress max={pressure.maxTokens} value={pressure.estimatedTokens} aria-label={zh ? '上下文占用' : 'Context usage'} />
      <span>{Number(percent.toFixed(1))}%</span>
    </> : <span>—</span>}
  </div>;
}

export function AgentDetailPanel({ row, items, locale }: {
  row: SubagentStatusRow;
  items: ThreadItem[];
  locale: Locale;
}) {
  const zh = locale === 'zh';
  const lines = useMemo(() => buildChatLines(items, zh), [items, zh]);
  return <section className="agentDetail" aria-label={row.title}>
    <header>
      <div><strong>{row.role || (zh ? '子智能体' : 'Sub-agent')}</strong><span className="agentState" data-tone={row.tone}>{row.statusLabel}</span></div>
      <p>{row.title}</p>
      <AgentContext key={row.threadId} row={row} zh={zh} />
    </header>
    {lines.length === 0 && <p>{zh ? '暂无执行记录' : 'No activity yet'}</p>}
    {lines.map((line, index) => <div className="agentDetailEntry" data-speaker={line.who} key={index}>
      <strong>{line.who === 'u' ? (zh ? '主控' : 'Main') : line.who === 'a' ? row.role || 'Agent' : (zh ? '系统' : 'System')}</strong>
      <div>{line.text}</div>
    </div>)}
  </section>;
}

function buildChatLines(items: ThreadItem[], zh: boolean): ChatLine[] {
  const lines: ChatLine[] = [];
  for (const item of items) {
    if (item.type === 'user_message') {
      const text = item.text?.trim();
      if (text) lines.push({ who: 'u', text });
      continue;
    }
    if (item.type === 'agent_message') {
      const text = item.text?.trim();
      if (text) lines.push({ who: 'a', text });
      continue;
    }
    if (!isChildActivityItem(item)) continue;
    const text = systemLineText(item, zh);
    if (text) lines.push({ who: 's', text });
  }
  return lines;
}

function systemLineText(item: ThreadItem, zh: boolean): string {
  if (item.type === 'reasoning') return item.text?.trim() ?? '';
  if (item.type === 'error') {
    return item.error?.message || (zh ? '执行出错' : 'Failed');
  }
  if (item.type === 'tool_call' || item.type === 'mcp_tool_call') {
    const name = item.toolName || [item.server, item.tool].filter(Boolean).join(':');
    return name ? (zh ? `调用工具 ${name}` : `tool ${name}`) : '';
  }
  if (item.type === 'command_execution') {
    return item.command?.trim() ?? '';
  }
  if (item.type === 'file_change') {
    const paths = (item.changes ?? []).map((change) => change.path);
    return paths.length > 0
      ? (zh ? `修改 ${paths.join('、')}` : `edit ${paths.join(', ')}`)
      : (zh ? '修改文件' : 'edited files');
  }
  if (item.type === 'context_compaction') {
    return zh ? '上下文已压缩' : 'Context compacted';
  }
  if (item.type === 'web_search') {
    return zh ? '检索资料' : 'Searched the web';
  }
  return typeof item.summary === 'string' ? item.summary : '';
}
