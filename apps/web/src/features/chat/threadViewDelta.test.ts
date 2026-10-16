import { describe, expect, it } from 'vitest';
import { applyAgentMessageDelta, groupTranscriptItems, groupTranscriptItemsIncremental, itemIndexById, type TranscriptGroup } from './threadView.js';

/** 测试里只关心 assistant 分组，统一取出以便访问 status/completedAt。 */
function assistantGroup(grouping: { groups: TranscriptGroup[] }, index: number) {
  const group = grouping.groups[index];
  if (group.kind !== 'assistant') throw new Error(`expected assistant group at ${index}`);
  return group;
}

describe('applyAgentMessageDelta index lookup', () => {
  it('appends to the target item and leaves every other reference untouched', () => {
    const items = [
      { id: 'a', type: 'agent_message' as const, turnId: 't1', status: 'in_progress' as const, text: 'he' },
      { id: 'b', type: 'agent_message' as const, turnId: 't1', status: 'in_progress' as const, text: 'other' },
    ];
    const next = applyAgentMessageDelta(items, { itemId: 'a', delta: 'llo', turnId: 't1' });
    expect(next).not.toBe(items);
    expect(next[0]).not.toBe(items[0]);
    expect(next[0].text).toBe('hello');
    expect(next[1]).toBe(items[1]);
    expect(items[0].text).toBe('he');
  });

  it('updates a late item without rebuilding earlier entries', () => {
    const items = Array.from({ length: 50 }, (_, index) => ({
      id: `item-${index}`, type: 'agent_message' as const, turnId: 't1', status: 'in_progress' as const, text: `x${index}`,
    }));
    const next = applyAgentMessageDelta(items, { itemId: 'item-40', delta: '!', turnId: 't1' });
    expect(next[40].text).toBe('x40!');
    for (let index = 0; index < items.length; index += 1) {
      if (index !== 40) expect(next[index]).toBe(items[index]);
    }
  });

  it('creates the streaming item when the id is unknown', () => {
    const items = [{ id: 'a', type: 'agent_message' as const, turnId: 't1', status: 'in_progress' as const, text: 'hi' }];
    const next = applyAgentMessageDelta(items, { itemId: 'new', delta: 'he', turnId: 't9' });
    expect(next).toHaveLength(2);
    expect(next[1]).toMatchObject({ id: 'new', turnId: 't9', status: 'in_progress', text: 'he' });
    expect(next[0]).toBe(items[0]);
  });

  it('returns the same array reference for error items and non in_progress items', () => {
    const items = [
      { id: 'err', type: 'error' as const, turnId: 't1', message: 'boom' },
      { id: 'done', type: 'agent_message' as const, turnId: 't1', status: 'completed' as const, text: 'done' },
    ];
    expect(applyAgentMessageDelta(items, { itemId: 'err', delta: 'x' })).toBe(items);
    expect(applyAgentMessageDelta(items, { itemId: 'done', delta: 'x' })).toBe(items);
  });

  it('returns the original array for empty or malformed events', () => {
    const items = [{ id: 'a', type: 'agent_message' as const, status: 'in_progress' as const, text: '' }];
    expect(applyAgentMessageDelta(items, { itemId: 'a', delta: '' })).toBe(items);
    expect(applyAgentMessageDelta(items, { itemId: undefined, delta: 'x' })).toBe(items);
  });

  it('survives an array instance whose length is unchanged but whose order changed', () => {
    const items = [
      { id: 'a', type: 'agent_message' as const, status: 'in_progress' as const, text: 'A' },
      { id: 'b', type: 'agent_message' as const, status: 'in_progress' as const, text: 'B' },
    ];
    // Prime the index cache with this array, then reorder it in place so the
    // cached index no longer matches — the delta must still hit the right item.
    itemIndexById(items);
    items.reverse();
    const next = applyAgentMessageDelta(items, { itemId: 'a', delta: '+' });
    const index = next.findIndex((item) => item.id === 'a');
    expect(next[index].text).toBe('A+');
    expect(next[1 - index].text).toBe('B');
  });
});

describe('groupTranscriptItemsIncremental', () => {
  it('matches groupTranscriptItems output', () => {
    const items = [
      { id: 'u1', type: 'user_message' as const, turnId: 't1', text: 'hi' },
      { id: 'a1', type: 'agent_message' as const, turnId: 't1', text: 'hello' },
      { id: 'u2', type: 'user_message' as const, turnId: 't2', text: 'again' },
      { id: 'a2', type: 'agent_message' as const, turnId: 't2', text: 'sure' },
      { id: 'free', type: 'agent_message' as const, text: 'loose' },
    ];
    const turns = [
      { turnId: 't1', userInput: { type: 'text' as const, text: 'hi' }, status: 'completed' as const },
      { turnId: 't2', userInput: { type: 'text' as const, text: 'again' }, status: 'completed' as const },
    ];
    const incremental = groupTranscriptItemsIncremental(undefined, items, turns);
    expect(incremental.groups).toEqual(groupTranscriptItems(items, turns));
  });

  it('returns the same grouping object when nothing changed', () => {
    const items = [{ id: 'a1', type: 'agent_message' as const, turnId: 't1', text: 'x' }];
    const turns = [{ turnId: 't1', userInput: { type: 'text' as const, text: 'q' }, status: 'completed' as const }];
    const first = groupTranscriptItemsIncremental(undefined, items, turns);
    const second = groupTranscriptItemsIncremental(first, items, turns);
    expect(second).toBe(first);
  });

  it('keeps untouched turn group identities while one turn streams', () => {
    const base = [
      { id: 'a1', type: 'agent_message' as const, turnId: 't1', status: 'completed' as const, text: 'old' },
      { id: 'u2', type: 'user_message' as const, turnId: 't2', text: 'again' },
      { id: 'a2', type: 'agent_message' as const, turnId: 't2', status: 'in_progress' as const, text: 'st' },
    ];
    const turns = [{ turnId: 't1', userInput: { type: 'text' as const, text: 'q' }, status: 'completed' as const }];
    const find = (grouping: ReturnType<typeof groupTranscriptItemsIncremental>, turnId: string) =>
      grouping.groups.find((group) => group.kind === 'assistant' && group.turnId === turnId);
    const first = groupTranscriptItemsIncremental(undefined, base, turns);
    const streaming = [...base];
    streaming[2] = { ...base[2], text: 'strea' };
    const second = groupTranscriptItemsIncremental(first, streaming, turns);
    expect(find(second, 't1')).toBe(find(first, 't1'));
    expect(find(second, 't2')).not.toBe(find(first, 't2'));
  });

  it('picks up a newly completed turn status', () => {
    const items = [{ id: 'a1', type: 'agent_message' as const, turnId: 't1', status: 'in_progress' as const, text: 'x' }];
    const turn = { turnId: 't1', userInput: { type: 'text' as const, text: 'q' } };
    const first = groupTranscriptItemsIncremental(undefined, items, [turn]);
    expect(assistantGroup(first, 0).status).toBe('running');
    const second = groupTranscriptItemsIncremental(first, items, [
      { ...turn, status: 'completed' as const, completedAt: '2026-01-01T00:00:00.000Z' },
    ]);
    expect(assistantGroup(second, 0).completedAt).toBe('2026-01-01T00:00:00.000Z');
    const third = groupTranscriptItemsIncremental(second, [{ ...items[0], status: 'completed' as const }], [
      { ...turn, status: 'completed' as const, completedAt: '2026-01-01T00:00:00.000Z' },
    ]);
    expect(assistantGroup(third, 0).status).toBe('completed');
    expect(assistantGroup(third, 0).completedAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('handles many turns without losing or duplicating any', () => {
    const items = Array.from({ length: 200 }, (_, index) => ({
      id: `a${index}`, type: 'agent_message' as const, turnId: `t${index}`, status: 'completed' as const, text: `r${index}`,
    }));
    const turns = Array.from({ length: 200 }, (_, index) => ({
      turnId: `t${index}`, userInput: { type: 'text' as const, text: `q${index}` }, status: 'completed' as const,
    }));
    const grouping = groupTranscriptItemsIncremental(undefined, items, turns);
    expect(grouping.groups).toHaveLength(200);
    expect(grouping.groups.map((group) => group.kind === 'assistant' ? group.id : group.item.id)).toEqual(turns.map((turn) => `assistant:${turn.turnId}`));
  });

  it('reorders groups when a turn record arrives out of order', () => {
    const items = [
      { id: 'a1', type: 'agent_message' as const, turnId: 't1', status: 'completed' as const, text: 'one' },
      { id: 'a2', type: 'agent_message' as const, turnId: 't2', status: 'completed' as const, text: 'two' },
    ];
    const first = groupTranscriptItemsIncremental(undefined, items, [
      { turnId: 't1', userInput: { type: 'text' as const, text: 'q1' }, status: 'completed' as const },
    ]);
    expect(first.groups.map((group) => group.kind === 'assistant' ? group.id : group.item.id)).toEqual(['assistant:t1', 'assistant:t2']);
    const second = groupTranscriptItemsIncremental(first, items, [
      { turnId: 't1', userInput: { type: 'text' as const, text: 'q1' }, status: 'completed' as const },
      { turnId: 't2', userInput: { type: 'text' as const, text: 'q2' }, status: 'completed' as const },
    ]);
    expect(second.groups.map((group) => group.kind === 'assistant' ? group.id : group.item.id)).toEqual(['assistant:t1', 'assistant:t2']);
  });
});