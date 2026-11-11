import { describe, expect, it } from 'vitest';
import type { EpisodeRecord } from '@suanlizi/protocol';
import { mergeEpisodeRecords } from './episodeMerge.js';

function episode(overrides: Partial<EpisodeRecord>): EpisodeRecord {
  return {
    id: 'ep_1',
    workspaceRoot: 'D:/workspace',
    sourceThreadId: 'thread-1',
    sourceTurnStart: 'turn-1',
    sourceTurnEnd: 'turn-1',
    sourceTurnStartIndex: 0,
    sourceTurnEndIndex: 0,
    lifecycle: 'sealed',
    temperature: 'warm',
    title: 'Task',
    objective: 'Build feature',
    summary: '',
    facts: [],
    decisions: [],
    artifacts: [],
    openTasks: [],
    entities: [],
    keywords: [],
    boundaryReason: 'sealed',
    fingerprint: 'fp',
    topicKey: 'topic-a',
    usageCount: 0,
    lastActivatedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('mergeEpisodeRecords', () => {
  it('merges spans and marks sources as merged without deleting them', () => {
    const a = episode({
      id: 'ep_a',
      facts: ['port: 8080'],
      artifacts: ['docs/a.md'],
      spans: [{ threadId: 'thread-1', turnStartIndex: 0, turnEndIndex: 2, startedAt: '2026-01-01T00:00:00.000Z', endedAt: '2026-01-01T01:00:00.000Z' }],
    });
    const b = episode({
      id: 'ep_b',
      facts: ['port: 9090'],
      artifacts: ['docs/b.md'],
      updatedAt: '2026-01-02T00:00:00.000Z',
      spans: [{ threadId: 'thread-2', turnStartIndex: 5, turnEndIndex: 7, startedAt: '2026-01-02T00:00:00.000Z', endedAt: '2026-01-02T01:00:00.000Z' }],
    });

    const result = mergeEpisodeRecords([a, b], { now: new Date('2026-01-03T00:00:00.000Z') });

    expect(result).not.toBeNull();
    expect(result!.merged.spans).toHaveLength(2);
    expect(result!.merged.mergedFrom).toEqual(['ep_b', 'ep_a']);
    expect(result!.merged.revision).toBe(2);
    expect(result!.merged.facts).toEqual(['port: 9090', 'port: 8080']);
    expect(result!.merged.conflicts?.[0]).toMatchObject({ key: 'port' });
    expect(result!.sources.map((source) => source.lifecycle)).toEqual(['merged', 'merged']);
  });

  it('refuses to merge records from different topics', () => {
    expect(mergeEpisodeRecords([
      episode({ id: 'ep_a', topicKey: 'a' }),
      episode({ id: 'ep_b', topicKey: 'b' }),
    ])).toBeNull();
  });
});
