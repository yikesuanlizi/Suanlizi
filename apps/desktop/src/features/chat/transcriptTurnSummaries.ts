import type { TranscriptTurnRailEntry } from '../../components/TranscriptTurnRail.js';
import type { ThreadItemLike, TranscriptGroup } from './threadView.js';

/**
 * 从转录分组里派生轮次梯子的条目。
 *
 * 原先这段计算直接写在 App 的 useMemo 里：App 只该做接线，而它是一段
 * 跟界面状态无关的纯数据变换，放在入口文件里既挡住阅读，也没法单独测。
 *
 * — English: derive the turn-rail entries from transcript groups. This used to
 * live inline in an App useMemo — it is a pure data transform unrelated to UI
 * state, so it belongs in a module of its own where it can be tested.
 */
export function buildTranscriptTurnSummaries(groups: TranscriptGroup[]): TranscriptTurnRailEntry[] {
  /* 先按轮次收集「最后一条 agent_message」作为该轮的回复摘要。
     — English: first collect the last agent_message per turn as its reply summary. */
  const repliesByTurn = new Map<string, string>();
  for (const group of groups) {
    if (group.kind !== 'assistant' || !group.turnId) continue;
    const replies = group.items
      .filter((item) => item.type === 'agent_message')
      .map((item) => item.text ?? '')
      .filter(Boolean);
    repliesByTurn.set(group.turnId, replies[replies.length - 1] ?? '');
  }
  /* 梯子一格对应一个用户轮次；id 优先用 turnId，老数据没有 turnId 时退回 item.id。
     — English: one rail slot per user turn; prefer turnId, fall back to item id
       for older rows that predate turn ids. */
  return groups
    .filter((group): group is Extract<TranscriptGroup, { kind: 'user' }> => group.kind === 'user')
    .map((group) => {
      const id = group.item.turnId ?? group.item.id;
      return {
        id,
        userText: group.item.text ?? '',
        assistantText: group.item.turnId ? repliesByTurn.get(group.item.turnId) ?? '' : '',
      };
    });
}

/**
 * 找到「最近一个可回滚轮次」：从尾部往前，第一个已完成（非 in_progress）
 * 且带 turnId 的用户消息。没有则返回 undefined。
 *
 * — English: the most recent rollback-eligible turn — walking from the tail,
 * the first completed (not in_progress) user message carrying a turnId.
 */
export function latestRollbackTurnIdFor(items: readonly ThreadItemLike[]): string | undefined {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index];
    if (item.type === 'user_message' && item.turnId && item.status !== 'in_progress') {
      return item.turnId;
    }
  }
  return undefined;
}
