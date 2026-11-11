import { createHash } from 'node:crypto';
import type { ContextCard } from '@suanlizi/protocol';

export type OfflineMemorySource = 'openviking' | 'mem0' | 'agentmemory' | 'generic';

export interface OfflineImportOptions {
  source: OfflineMemorySource;
  payload: unknown;
  workspaceRoot?: string;
}

export interface OfflineImportResult {
  cards: ContextCard[];
  skipped: number;
}

/**
 * Offline-only adapter. It never calls an external service, embedding endpoint or
 * queue; input is normalized into ContextCards that the existing registry can
 * consume. The idempotency key is (source, sourceId, contentHash).
 */
export function importOfflineMemoryCards(options: OfflineImportOptions): OfflineImportResult {
  const items = extractItems(options.payload);
  const cards: ContextCard[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const item of items) {
    const text = stringValue(item.text)
      ?? stringValue(item.content)
      ?? stringValue(item.memory)
      ?? stringValue(item.summary)
      ?? '';
    if (!text.trim()) {
      skipped += 1;
      continue;
    }
    const sourceId = stringValue(item.id)
      ?? stringValue(item.memory_id)
      ?? stringValue(item.memoryId)
      ?? stringValue(item.sourceId)
      ?? hash(text).slice(0, 16);
    const contentHash = hash(text);
    const idempotencyKey = `${options.source}:${sourceId}:${contentHash}`;
    if (seen.has(idempotencyKey)) {
      skipped += 1;
      continue;
    }
    seen.add(idempotencyKey);
    const updatedAt = stringValue(item.updated_at)
      ?? stringValue(item.updatedAt)
      ?? stringValue(item.created_at)
      ?? stringValue(item.createdAt)
      ?? new Date().toISOString();
    const title = stringValue(item.title)
      ?? stringValue(item.name)
      ?? `${options.source} memory`;
    cards.push({
      id: `offline:${hash(idempotencyKey).slice(0, 20)}`,
      kind: 'preference',
      title,
      l0: compact(text).slice(0, 240),
      l1: text.slice(0, 4_000),
      scope: options.workspaceRoot ? 'workspace' : 'global',
      modes: ['chat'],
      trust: 'derived',
      tier: 'cold',
      sourceRefs: [{ store: options.source, id: sourceId }],
      revision: 1,
      contentHash,
      updatedAt,
    });
  }
  return { cards, skipped };
}

function extractItems(payload: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(payload)) return payload.filter(isRecord);
  if (!isRecord(payload)) return [];
  for (const key of ['memories', 'items', 'data', 'documents', 'results']) {
    const value = payload[key];
    if (Array.isArray(value)) return value.filter(isRecord);
  }
  return [payload];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

function compact(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
