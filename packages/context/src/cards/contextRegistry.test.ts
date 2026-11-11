import { describe, expect, it } from 'vitest';
import type { ContextCard, ContextCardProvider, ContextRecallContext } from '@suanlizi/protocol';
import { ContextCardRegistry } from './contextRegistry.js';

function card(overrides: Partial<ContextCard> = {}): ContextCard {
  return {
    id: 'card-1',
    kind: 'knowledge_doc',
    title: 'Runbook',
    l0: 'Restart the service only after approval.',
    l1: 'Restart the service only after approval. Check the queue first.',
    scope: 'global',
    modes: ['chat'],
    trust: 'user',
    tier: 'cold',
    sourceRefs: [{ store: 'knowledge', id: 'chunk-1' }],
    contentHash: 'hash-1',
    updatedAt: '2026-11-05T00:00:00.000Z',
    ...overrides,
  };
}

function context(overrides: Partial<ContextRecallContext> = {}): ContextRecallContext {
  return {
    threadId: 'thread-1' as ContextRecallContext['threadId'],
    workspaceRoot: 'D:/workspace',
    mode: 'chat',
    userInput: 'restart service',
    pinnedPaths: [],
    ...overrides,
  };
}

function provider(id: string, cards: ContextCard[], overrides: Partial<ContextCardProvider> = {}): ContextCardProvider {
  return {
    id,
    phase: 'before_model',
    priority: 0,
    budgetTokens: 500,
    timeoutMs: 100,
    provide: async () => cards,
    ...overrides,
  };
}

describe('ContextCardRegistry', () => {
  it('filters by mode and orders hot before warm before cold', async () => {
    const registry = new ContextCardRegistry({ totalBudgetTokens: 2000 });
    registry.register(provider('a', [
      card({ id: 'cold', tier: 'cold' }),
      card({ id: 'hot', tier: 'hot' }),
      card({ id: 'ops-only', tier: 'hot', modes: ['ops'] }),
    ], { priority: 10 }));
    registry.register(provider('b', [card({ id: 'warm', tier: 'warm' })]));

    const result = await registry.collect(context());

    expect(result.cards.map((entry) => entry.id)).toEqual(['hot', 'warm', 'cold']);
    expect(result.text).toContain('<context_cards>');
    expect(result.text).not.toContain('ops-only');
    expect(result.diagnostics.every((entry) => entry.status === 'ok')).toBe(true);
  });

  it('isolates timeout and provider errors', async () => {
    const registry = new ContextCardRegistry({ totalBudgetTokens: 1000, defaultTimeoutMs: 20 });
    registry.register(provider('slow', [], {
      timeoutMs: 20,
      provide: () => new Promise<ContextCard[]>((resolve) => {
        setTimeout(() => resolve([card({ id: 'late' })]), 100);
      }),
    }));
    registry.register(provider('broken', [], {
      provide: async () => { throw new Error('boom'); },
    }));
    registry.register(provider('fast', [card({ id: 'fast' })]));

    const result = await registry.collect(context());

    expect(result.cards.map((entry) => entry.id)).toEqual(['fast']);
    expect(result.diagnostics.find((entry) => entry.providerId === 'slow')?.status).toBe('timeout');
    expect(result.diagnostics.find((entry) => entry.providerId === 'broken')?.status).toBe('error');
    expect(result.text).toContain('fast');
    expect(result.text).not.toContain('late');
  });

  it('caps the total token budget', async () => {
    const registry = new ContextCardRegistry({ totalBudgetTokens: 50 });
    registry.register(provider('large', [
      card({ id: 'large', l1: 'x'.repeat(300) }),
      card({ id: 'second', l1: 'y'.repeat(300) }),
    ]));

    const result = await registry.collect(context());

    expect(result.cards).toHaveLength(1);
    expect(result.cards[0]?.id).toBe('large');
    expect(result.cards[0]?.l1.length).toBeLessThan(300);
  });

  it('rejects duplicate provider ids and supports unregister', async () => {
    const registry = new ContextCardRegistry();
    const dispose = registry.register(provider('one', [card()]));
    expect(() => registry.register(provider('one', [card()]))).toThrow(/already registered/);
    dispose();
    expect(registry.list()).toHaveLength(0);
  });
});