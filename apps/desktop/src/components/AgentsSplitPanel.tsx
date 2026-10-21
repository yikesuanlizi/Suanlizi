// Agents panel split view: left agent cards, right chat, per prototype
// new-ui.html:2679-2691 (.agSplit) and new-ui.html:2664-2678 (.agCard).
// Replaces the earlier robot stage cards, which had no counterpart in the prototype.
// Chinese: 智能体面板分栏，左列表右聊天，对齐原型 new-ui.html 的 .agSplit。
//
// 两点与原型刻意不同（用户要求）：
//   1. 主 Agent 不在这里重复渲染对话 —— 中间主栏本来就是它的对话。
//      选中主 Agent 时右栏只给一句去处提示。
//   2. 子 Agent 名单默认折叠，点主 Agent 或「子 Agent」组头才展开。
// — English: the main agent's transcript is not duplicated here (the main
//   column already shows it), and the sub-agent list starts collapsed.

import { useState, type CSSProperties } from 'react';
import type { Locale } from '../config/config.js';
import type { ThreadItem } from '../shared/types.js';
import type { AgentWorkbenchNode, AgentNodeStatus } from '../features/agents/agentWorkbenchModel.js';
import { PxAgentIcon } from '../features/agents/pxAgentIcons.js';
import { isChildActivityItem } from '../features/agents/subagentActivity.js';
import { Icon } from './Icon.js';
import './agentsPanel.css';

/** Status -> badge label + tone, matching the prototype AGENT_STATUS_TONE. */
const STATUS_TONE: Record<AgentNodeStatus, { label: { zh: string; en: string }; tone: string }> = {
  idle: { label: { zh: '待命中', en: 'Idle' }, tone: 'muted' },
  queued: { label: { zh: '排队中', en: 'Queued' }, tone: 'muted' },
  running: { label: { zh: '运行中', en: 'Running' }, tone: 'running' },
  waiting: { label: { zh: '等待中', en: 'Waiting' }, tone: 'warning' },
  completed: { label: { zh: '已完成', en: 'Done' }, tone: 'success' },
  failed: { label: { zh: '失败', en: 'Failed' }, tone: 'danger' },
  interrupted: { label: { zh: '已停止', en: 'Stopped' }, tone: 'warning' },
};

/** One chat row: who spoke and what they said. */
interface ChatLine {
  who: 'u' | 'a' | 's';
  text: string;
}

export function AgentsSplitPanel({
  locale,
  mainNode,
  childNodes,
  selectedThreadId,
  onSelectAgent,
  selectedItems,
  selectedIsMain,
  tokenBudget,
}: {
  locale: Locale;
  mainNode: AgentWorkbenchNode;
  childNodes: AgentWorkbenchNode[];
  selectedThreadId: string | null;
  onSelectAgent(threadId: string): void;
  /** Items of the currently selected agent (main agent -> runtime items). */
  selectedItems: ThreadItem[];
  selectedIsMain: boolean;
  /** Context window for the card progress bars; 0 hides the meter. */
  tokenBudget: number;
}) {
  const zh = locale === 'zh';
  /* 子 Agent 默认不展开 —— 用户要求「默认不显示，点击才显示」。 */
  const [childrenOpen, setChildrenOpen] = useState(false);

  const selectedNode = selectedThreadId
    ? (selectedThreadId === mainNode.threadId
      ? mainNode
      : childNodes.find((node) => node.threadId === selectedThreadId) ?? mainNode)
    : mainNode;

  const chatLines = buildChatLines(selectedItems, zh);
  const runningChildren = childNodes.filter((node) => node.status === 'running' || node.status === 'waiting').length;

  return (
    <div className="agSplit">
      <div className="agList">
        <div className="agGroup">
          <div className="agGroupHead">
            <PxAgentIcon kind="main" size={18} />
            {zh ? '主 Agent' : 'Main Agent'}
            <span className="r">Suanlizi</span>
          </div>
          <div className="agGroupBody">
            <AgentCard
              node={mainNode}
              zh={zh}
              selected={selectedThreadId === mainNode.threadId}
              tokenBudget={tokenBudget}
              onSelect={() => {
                onSelectAgent(mainNode.threadId);
                // 点主 Agent 顺带把子智能体名单展开（用户要求：点击才显示）。
                setChildrenOpen(true);
              }}
            />
          </div>
        </div>

        <div className="agGroup">
          <button
            type="button"
            className="agGroupHead agGroupToggle"
            aria-expanded={childrenOpen}
            onClick={() => setChildrenOpen((open) => !open)}
          >
            <PxAgentIcon kind="agents" size={18} />
            {zh ? '子 Agent' : 'Sub Agents'}
            <span className="r">
              {childNodes.length}{zh ? ' 个' : ''}
              {runningChildren > 0 ? ` · ${runningChildren} ${zh ? '进行中' : 'running'}` : ''}
            </span>
            <Icon name={childrenOpen ? 'chevronDown' : 'chevronRight'} />
          </button>
          {childrenOpen ? (
            <div className="agGroupBody">
              {childNodes.length === 0 ? (
                <span className="agChatTitle">{zh ? '暂无子 Agent' : 'No sub-agents'}</span>
              ) : childNodes.map((node) => (
                <AgentCard
                  key={node.threadId}
                  node={node}
                  zh={zh}
                  selected={selectedThreadId === node.threadId}
                  tokenBudget={tokenBudget}
                  onSelect={() => onSelectAgent(node.threadId)}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="agChatCol">
        {selectedIsMain ? (
          /* 主 Agent 的对话在中间主栏，这里不再抄一遍（用户要求）。
             只留一句去处提示，避免右栏空成一块白板。 */
          <div className="agGroup agChat">
            <div className="agGroupHead">
              <PxAgentIcon kind="main" size={18} />
              {zh ? '主 Agent' : 'Main Agent'}
              <span className="r">Suanlizi</span>
            </div>
            <div className="agGroupBody">
              <div className="agMsg agMsg--s">
                <span className="agMsgWho">{zh ? '系统' : 'system'}</span>
                <span className="agMsgText">
                  {zh
                    ? '主 Agent 的对话就在中间主栏。点开子 Agent 可查看各自的记录。'
                    : 'The main agent conversation is the centre column. Open a sub-agent to read its log.'}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="agGroup agChat">
            <div className="agGroupHead">
              <PxAgentIcon kind={selectedNode.threadId} size={18} />
              {zh ? '子 Agent' : 'Sub Agent'}
              <span className="r">{selectedNode.threadId}</span>
            </div>
            <div className="agGroupBody">
              <div className="agChatTitle">{selectedNode.role}</div>
              {chatLines.length === 0 ? (
                <div className="agMsg agMsg--s">
                  <span className="agMsgWho">{zh ? '系统' : 'system'}</span>
                  <span className="agMsgText">
                    {zh ? '该 Agent 暂无对话记录' : 'No conversation yet'}
                  </span>
                </div>
              ) : chatLines.map((line, index) => (
                <div className={`agMsg agMsg--${line.who}`} key={`${index}-${line.who}`}>
                  <span className="agMsgWho">{speakerLabel(line, selectedNode, zh)}</span>
                  <span className="agMsgText">{line.text}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** One clickable agent card: badge, title/role/status, action line, token meter. */
function AgentCard({
  node,
  zh,
  selected,
  tokenBudget,
  onSelect,
}: {
  node: AgentWorkbenchNode;
  zh: boolean;
  selected: boolean;
  tokenBudget: number;
  onSelect(): void;
}) {
  const status = STATUS_TONE[node.status] ?? STATUS_TONE.idle;
  const pct = tokenBudget > 0 ? Math.min(100, Math.round(node.tokens / tokenBudget * 100)) : 0;
  const action = node.currentItem?.label || (zh ? '等待指令' : 'Awaiting command');
  /* 主 Agent 用固定徽记；子 Agent 按 threadId 取图，保证每个子智能体拿到
     自己那枚头像（按 role 取的话同名任务会撞成同一枚）。 */
  const badgeKind = node.depth === 0 ? 'main' : node.threadId;

  return (
    <button
      type="button"
      className={`agCard${selected ? ' sel' : ''}`}
      style={{ '--depth': node.depth } as CSSProperties}
      onClick={onSelect}
      title={zh ? `打开 ${node.role}` : `Open ${node.role}`}
      aria-current={selected || undefined}
    >
      <PxAgentIcon kind={badgeKind} size={22} />
      <span>
        <span className="agTop">
          <span className="agTitle">{node.role}</span>
          {node.roleDetail ? <span className="agRole">{node.roleDetail}</span> : null}
          <span className={`agBadge ${status.tone}`}>{status.label[zh ? 'zh' : 'en']}</span>
        </span>
        <span className="agAction">{action}</span>
        {tokenBudget > 0 ? (
          <span className="agFoot">
            <span>{node.tokens.toLocaleString()} / {tokenBudget.toLocaleString()}</span>
            <span className="agBar"><i style={{ width: `${pct}%` }} /></span>
            <span>{pct}%</span>
          </span>
        ) : null}
      </span>
    </button>
  );
}

/**
 * Flatten thread items into chat rows. User turns read as 主控, agent turns as the
 * agent itself, and everything else (tools, reasoning, errors) as 系统 — the three
 * speakers the prototype renders.
 * Chinese: 把 thread item 摊平成聊天行：用户轮次=主控，agent 轮次=agent 本人，
 * 其余（工具/推理/错误）=系统，对应原型的三类发言方。
 */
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

/** Speaker label: 主控 for user turns, the agent's own short name, or 系统. */
function speakerLabel(line: ChatLine, node: AgentWorkbenchNode, zh: boolean): string {
  if (line.who === 'u') return zh ? '主控' : 'control';
  if (line.who === 'a') return node.role.split(' ')[0];
  return zh ? '系统' : 'system';
}
