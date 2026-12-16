import type { Locale } from '../../config/config.js';
import { mergeThreadItems } from './threadView.js';
import type { ThreadItem } from '../../shared/types.js';

export function upsertById<T extends { id: string }>(items: T[], next: T): T[] {
  return items.some((item) => item.id === next.id)
    ? items.map((item) => (item.id === next.id ? next : item))
    : [...items, next];
}

export function mergeIncomingItems(current: ThreadItem[], incoming: ThreadItem[]): ThreadItem[] {
  const normalized = incoming.filter((item) => item.type !== 'user_message' || item.text?.trim());
  const hasRealUserMessage = normalized.some((item) => item.type === 'user_message' && !item.id.startsWith('pending_user'));
  const base = hasRealUserMessage
    ? current.filter((item) => !(item.type === 'user_message' && item.id.startsWith('pending_user')))
    : current;
  return orderTurnItems(mergeThreadItems(base, normalized) as ThreadItem[]);
}

/**
 * 重启 / 切换对话后收敛悬挂条目（根因修复，非补丁）。
 *
 * 问题：快照里 item 的 status 与 turn 的终态是各自持久化的。进程重启后
 * 回合已经终止（completed / failed / interrupted），但工具卡、思考块、
 * agent 回复仍带着重启前最后一次 item.started 写下的 in_progress。
 * UI 的实时计时器（useElapsedMs）只在 status==='in_progress' 时用
 * Date.now() - item.timestamp 跑计时，于是把「重启后至今」算成了
 * 「该工具运行了 16 分钟」。
 *
 * 修复：快照落地前，把「已终态回合里仍为 in_progress 的条目」收敛成
 * 终态。只动非活跃回合（活跃回合的 live item 交给 merge 保留）。
 * — English: converge in_progress items that belong to a terminal turn.
 *   Their status and completedAt were never written because the process
 *   died between item.started and the terminal event, so the UI kept a
 *   live elapsed timer running across the restart gap.
 */
export function finalizeSnapshotItems<T extends ThreadItem>(items: T[], turnById: Map<string, { status?: string }>): T[] {
  return items.map((item) => {
    if (item.status !== 'in_progress') return item;
    const turnStatus = item.turnId ? turnById.get(item.turnId)?.status : undefined;
    // 没有回合信息时不收敛：可能是刚发出的 pending item，回合事件还没到。
    if (!turnStatus || turnStatus === 'running') return item;
    const terminal = turnStatus === 'interrupted' ? 'interrupted' : 'completed';
    if (item.type === 'tool_call' || item.type === 'mcp_tool_call' || item.type === 'collab_tool_call') {
      return { ...item, status: terminal, completedAt: (item as ThreadItem & { completedAt?: string }).completedAt ?? new Date().toISOString() } as T;
    }
    if (item.type === 'reasoning' || item.type === 'command_execution') {
      return { ...item, status: terminal } as T;
    }
    if (item.type === 'agent_message') {
      // 终态回合里仍 streaming 的 agent 回复是断流残留，清空而非留半句。
      return { ...item, status: terminal } as T;
    }
    return item;
  });
}

export function removeLocalThreadItems(current: ThreadItem[], localItems: ThreadItem[]): ThreadItem[] {
  const localIds = new Set(localItems.map((item) => item.id));
  return current.filter((item) => !localIds.has(item.id));
}

function orderTurnItems(items: ThreadItem[]): ThreadItem[] {
  return [...items].sort((a, b) => {
    if (!a.turnId || a.turnId !== b.turnId) return 0;
    if (a.type === 'user_message' && b.type !== 'user_message') return -1;
    if (b.type === 'user_message' && a.type !== 'user_message') return 1;
    return 0;
  });
}

export function createLocalSkillDraftItems(
  args: string,
  locale: Locale,
  timestamp = new Date().toISOString(),
  mode: 'draft' | 'install' = 'draft',
): { items: ThreadItem[]; statusItemId: string } {
  const id = `skill_draft_${Date.now()}`;
  const statusItemId = `${id}_status`;
  const statusText = mode === 'install'
    ? (locale === 'zh' ? '正在下载并安装 Skill...' : 'Downloading and installing Skill...')
    : (locale === 'zh' ? '正在读取内容并生成 Skill 草稿...' : 'Reading content and drafting Skill...');
  return {
    statusItemId,
    items: [
      {
        id: `${id}_user`,
        type: 'user_message',
        text: `/skills add ${args}`.trim(),
        timestamp,
      },
      {
        id: statusItemId,
        type: 'tool_call',
        toolName: 'skills_add',
        arguments: { input: args, mode },
        result: statusText,
        status: 'in_progress',
        timestamp,
      },
    ],
  };
}

export function completeLocalSkillDraftItem(
  items: ThreadItem[],
  statusItemId: string,
  status: 'completed' | 'failed',
  output: string,
): ThreadItem[] {
  return items.map((item) => {
    if (item.id !== statusItemId) return item;
    const completedAt = new Date().toISOString();
    return {
      ...item,
      status,
      result: output,
      timestamp: new Date().toISOString(),
      completedAt,
    };
  });
}

export function actionTitle(action: 'compact' | 'fork' | 'rollback', locale: Locale): string {
  if (locale !== 'zh') {
    if (action === 'compact') return 'Context compacted';
    if (action === 'fork') return 'Chat forked';
    return 'Rolled back';
  }
  if (action === 'compact') return '上下文压缩完成';
  if (action === 'fork') return '已创建分支对话';
  return '已回退一轮';
}

export function actionDetail(action: 'compact' | 'fork' | 'rollback', data: unknown, locale: Locale): string {
  const zh = locale === 'zh';
  if (action === 'fork' && data && typeof data === 'object' && 'thread' in data) {
    return zh ? '新对话已从当前上下文分支出来。' : 'A new chat was forked from the current context.';
  }
  if (action === 'compact') {
    const result = data && typeof data === 'object' ? data as Record<string, unknown> : {};
    const before = Number(result.tokensBefore ?? 0);
    const after = Number(result.tokensAfter ?? 0);
    const turns = Number(result.compactedTurns ?? 0);
    if (before > 0 || after > 0 || turns > 0) {
      const released = Math.max(0, before - after);
      return zh
        ? `已压缩 ${turns} 轮，上下文 ${before.toLocaleString()} -> ${after.toLocaleString()} tokens，释放 ${released.toLocaleString()} tokens。`
        : `Compacted ${turns} turns: ${before.toLocaleString()} -> ${after.toLocaleString()} tokens, releasing ${released.toLocaleString()} tokens.`;
    }
    return zh ? '已生成压缩摘要并写回对话。' : 'A compacted summary was written back to the chat.';
  }
  return zh ? '最近一轮已从对话中移除。' : 'The latest turn was removed from the chat.';
}
