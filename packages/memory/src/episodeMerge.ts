import { randomUUID } from 'node:crypto';
import type { EpisodeConflict, EpisodeRecord, EpisodeSpan, MemoryBinding } from '@suanlizi/protocol';

export interface EpisodeMergeResult {
  merged: EpisodeRecord;
  /** Original records, marked as merged for the caller to persist. */
  sources: EpisodeRecord[];
}

export interface MergeEpisodeOptions {
  topicKey?: string;
  bindings?: MemoryBinding[];
  now?: Date;
}

/**
 * Deterministic merge over one topic. The merged record is the only active
 * revision; old records remain in storage with lifecycle='merged' for audit and
 * rollback. No model calls and no I/O happen here.
 */
export function mergeEpisodeRecords(
  records: EpisodeRecord[],
  options: MergeEpisodeOptions = {},
): EpisodeMergeResult | null {
  const candidates = records.filter((record) => record.lifecycle !== 'merged' && record.lifecycle !== 'rolled_back');
  if (candidates.length < 2) return null;
  const now = options.now ?? new Date();
  const sorted = [...candidates].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const latest = sorted[0];
  const topicKey = options.topicKey ?? latest.topicKey;
  if (!topicKey || sorted.some((record) => record.topicKey !== topicKey)) return null;

  const spans = uniqueSpans(sorted.flatMap((record) => record.spans ?? [spanFor(record)]));
  const facts = unique(sorted.flatMap((record) => record.facts));
  const decisions = unique(sorted.flatMap((record) => record.decisions));
  const artifacts = unique(sorted.flatMap((record) => record.artifacts));
  const openTasks = unique(sorted.flatMap((record) => record.openTasks));
  const entities = unique(sorted.flatMap((record) => record.entities));
  const keywords = unique(sorted.flatMap((record) => record.keywords));
  const bindings = uniqueBindings([
    ...(options.bindings ?? []),
    ...sorted.flatMap((record) => record.bindings ?? (['chat'] as MemoryBinding[])),
  ]);
  const conflicts = detectConflicts(sorted);
  const createdAt = sorted
    .map((record) => record.createdAt)
    .sort()[0] ?? now.toISOString();
  const lastActivatedAt = sorted
    .map((record) => record.lastActivatedAt)
    .filter((value): value is string => Boolean(value))
    .sort()
    .pop() ?? null;
  const revision = Math.max(1, ...sorted.map((record) => record.revision ?? 1)) + 1;

  const merged: EpisodeRecord = {
    tenantId: latest.tenantId,
    id: `ep_merged_${randomUUID().slice(0, 8)}`,
    workspaceRoot: latest.workspaceRoot,
    sourceThreadId: latest.sourceThreadId,
    sourceTurnStart: latest.sourceTurnStart,
    sourceTurnEnd: latest.sourceTurnEnd,
    sourceTurnStartIndex: Math.min(...spans.map((span) => span.turnStartIndex)),
    sourceTurnEndIndex: Math.max(...spans.map((span) => span.turnEndIndex)),
    lifecycle: 'sealed',
    temperature: 'warm',
    title: latest.title,
    objective: latest.objective,
    summary: latest.summary || sorted.map((record) => record.summary).find(Boolean) || '',
    facts,
    decisions,
    artifacts,
    openTasks,
    entities,
    keywords,
    boundaryReason: 'merged',
    fingerprint: latest.fingerprint,
    topicKey,
    usageCount: sorted.reduce((sum, record) => sum + record.usageCount, 0),
    lastActivatedAt,
    createdAt,
    updatedAt: now.toISOString(),
    spans,
    revision,
    mergedFrom: sorted.map((record) => record.id),
    supersedes: sorted.map((record) => record.id),
    bindings,
    conflicts: conflicts.length ? conflicts : undefined,
  };

  const sources = sorted.map((record) => ({
    ...record,
    lifecycle: 'merged' as const,
    updatedAt: now.toISOString(),
    supersedes: unique([...(record.supersedes ?? []), merged.id]),
  }));

  return { merged, sources };
}

function spanFor(record: EpisodeRecord): EpisodeSpan {
  return {
    threadId: record.sourceThreadId,
    turnStartIndex: record.sourceTurnStartIndex,
    turnEndIndex: record.sourceTurnEndIndex,
    startedAt: record.createdAt,
    endedAt: record.updatedAt,
  };
}

function uniqueSpans(spans: EpisodeSpan[]): EpisodeSpan[] {
  const seen = new Set<string>();
  const result: EpisodeSpan[] = [];
  for (const span of spans) {
    const key = `${span.threadId}:${span.turnStartIndex}:${span.turnEndIndex}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(span);
  }
  return result.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

function unique(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function uniqueBindings(values: MemoryBinding[]): MemoryBinding[] {
  return [...new Set(values)];
}

/**
 * Facts/decisions written as `key: value` or `key=value` conflict when the same
 * key has different values. Free-form entries are unioned without guessing.
 */
function detectConflicts(records: EpisodeRecord[]): EpisodeConflict[] {
  const byKey = new Map<string, Map<string, string>>();
  for (const record of records) {
    for (const text of [...record.facts, ...record.decisions]) {
      const match = /^\s*([^:=]{1,48})\s*[:=]\s*(.+?)\s*$/.exec(text);
      if (!match) continue;
      const key = normalizeKey(match[1]);
      const values = byKey.get(key) ?? new Map<string, string>();
      values.set(match[2], record.id);
      byKey.set(key, values);
    }
  }
  const conflicts: EpisodeConflict[] = [];
  for (const [key, values] of byKey) {
    if (values.size < 2) continue;
    conflicts.push({
      key,
      values: [...values].map(([text, episodeId]) => ({ text, episodeId })),
    });
  }
  return conflicts;
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}
