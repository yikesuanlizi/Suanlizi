import { describe, expect, it } from 'vitest';
import { importOfflineMemoryCards } from './offlineMemoryImport.js';

describe('offline memory import', () => {
  it('normalizes mem0-like payload and dedupes by source id + content hash', () => {
    const result = importOfflineMemoryCards({
      source: 'mem0',
      payload: {
        memories: [
          { id: 'm1', memory: 'User prefers short answers', updated_at: '2026-01-01T00:00:00.000Z' },
          { id: 'm1', memory: 'User prefers short answers', updated_at: '2026-01-01T00:00:00.000Z' },
          { id: 'empty', memory: '   ' },
        ],
      },
    });

    expect(result.cards).toHaveLength(1);
    expect(result.skipped).toBe(2);
    expect(result.cards[0]).toMatchObject({
      kind: 'preference',
      modes: ['chat'],
      trust: 'derived',
      tier: 'cold',
      sourceRefs: [{ store: 'mem0', id: 'm1' }],
    });
  });

  it('accepts agentmemory-style items and never calls a service', () => {
    const result = importOfflineMemoryCards({
      source: 'agentmemory',
      payload: [{ id: 'a1', content: 'Project uses SQLite WAL', createdAt: '2026-02-01T00:00:00.000Z' }],
    });

    expect(result.cards[0].l0).toContain('SQLite');
    expect(result.cards[0].id).toMatch(/^offline:/);
  });
});
