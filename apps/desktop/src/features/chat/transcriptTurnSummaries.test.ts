import { describe, expect, it } from 'vitest';
import { buildTranscriptTurnSummaries, latestRollbackTurnIdFor } from './transcriptTurnSummaries.js';
import type { TranscriptGroup } from './threadView.js';

describe('buildTranscriptTurnSummaries', () => {
  it('每个用户轮次对应一格，回复摘要取该轮最后一条 agent_message', () => {
    const groups: TranscriptGroup[] = [
      { kind: 'user', item: { id: 'u1', type: 'user_message', turnId: 't1', text: '第一问' } },
      {
        kind: 'assistant',
        id: 'assistant:t1',
        turnId: 't1',
        items: [
          { id: 'a1', type: 'agent_message', turnId: 't1', text: '先回答一部分' },
          { id: 'a2', type: 'tool_call', turnId: 't1', toolName: 'read_file' },
          { id: 'a3', type: 'agent_message', turnId: 't1', text: '最终回答' },
        ],
      },
      { kind: 'user', item: { id: 'u2', type: 'user_message', turnId: 't2', text: '第二问' } },
    ];
    expect(buildTranscriptTurnSummaries(groups)).toEqual([
      { id: 't1', userText: '第一问', assistantText: '最终回答' },
      { id: 't2', userText: '第二问', assistantText: '' },
    ]);
  });

  it('没有 turnId 的老数据退回 item.id，且不串别人的回复', () => {
    const groups: TranscriptGroup[] = [
      { kind: 'user', item: { id: 'legacy-u', type: 'user_message', text: '老消息' } },
      {
        kind: 'assistant',
        id: 'assistant:t9',
        turnId: 't9',
        items: [{ id: 'a9', type: 'agent_message', turnId: 't9', text: '别人的回答' }],
      },
    ];
    expect(buildTranscriptTurnSummaries(groups)).toEqual([
      { id: 'legacy-u', userText: '老消息', assistantText: '' },
    ]);
  });

  it('没有用户消息时返回空数组，不误把 assistant 组当成轮次', () => {
    const groups: TranscriptGroup[] = [
      { kind: 'assistant', id: 'assistant:item:x', items: [{ id: 'x', type: 'agent_message', text: '孤儿回复' }] },
    ];
    expect(buildTranscriptTurnSummaries(groups)).toEqual([]);
  });

  it('空输入返回空数组', () => {
    expect(buildTranscriptTurnSummaries([])).toEqual([]);
  });

  it('同一轮出现多条用户消息时按出现顺序各占一格（不合并、不覆盖）', () => {
    const groups: TranscriptGroup[] = [
      { kind: 'user', item: { id: 'u1', type: 'user_message', turnId: 't1', text: 'A' } },
      { kind: 'user', item: { id: 'u2', type: 'user_message', turnId: 't1', text: 'B' } },
    ];
    const summaries = buildTranscriptTurnSummaries(groups);
    expect(summaries.map((entry) => entry.id)).toEqual(['t1', 't1']);
    expect(summaries.map((entry) => entry.userText)).toEqual(['A', 'B']);
  });
});

describe('latestRollbackTurnIdFor', () => {
  it('取最后一个已完成且带 turnId 的用户消息', () => {
    const items = [
      { id: 'u1', type: 'user_message', turnId: 't1', status: 'completed' },
      { id: 'a1', type: 'agent_message', turnId: 't1', status: 'completed' },
      { id: 'u2', type: 'user_message', turnId: 't2', status: 'completed' },
      { id: 'a2', type: 'agent_message', turnId: 't2', status: 'in_progress' },
    ];
    expect(latestRollbackTurnIdFor(items)).toBe('t2');
  });

  it('进行中的用户消息不算可回滚轮次', () => {
    const items = [
      { id: 'u1', type: 'user_message', turnId: 't1', status: 'completed' },
      { id: 'u2', type: 'user_message', turnId: 't2', status: 'in_progress' },
    ];
    expect(latestRollbackTurnIdFor(items)).toBe('t1');
  });

  it('没有用户消息 / 用户消息没有 turnId 时返回 undefined', () => {
    expect(latestRollbackTurnIdFor([])).toBeUndefined();
    expect(latestRollbackTurnIdFor([{ id: 'a1', type: 'agent_message', turnId: 't1' }])).toBeUndefined();
    expect(latestRollbackTurnIdFor([{ id: 'u1', type: 'user_message', status: 'completed' }])).toBeUndefined();
  });
});
