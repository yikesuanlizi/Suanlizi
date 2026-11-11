import { createHash } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { ContextCardRegistry } from '@suanlizi/context';
import type { ContextCard, ContextCardProvider, ContextRecallContext } from '@suanlizi/protocol';
import type { ThreadStore } from '@suanlizi/storage';
import { listEpisodeRecords, listLightMemories, searchColdMemories } from '@suanlizi/memory';
import { searchContext } from './knowledgeBase.js';

export interface PersonalContextRegistryOptions {
  store: ThreadStore;
  tenantId: string;
  workspaceRoot: string;
}

const PINNED_FILE_LIMIT = 3;
const PINNED_FILE_CHARS = 6_000;
const KNOWLEDGE_HIT_LIMIT = 6;
const MEMORY_CARD_LIMIT = 4;
const LIGHT_MEMORY_LIMIT = 3;
const EPISODE_CARD_LIMIT = 3;
const CARD_L1_CHARS = 4_000;

/**
 * 唯一组合根：所有 ContextCard 来源在这里静态注册。
 * runtime 只消费 registry.collect()，不直接知道文件、知识库或记忆的具体实现。
 */
export function createPersonalContextRegistry(options: PersonalContextRegistryOptions): ContextCardRegistry {
  const registry = new ContextCardRegistry({
    // 首 token 前最多注入约 1200 token 的卡片；其余预算留给系统提示和历史对话。
    totalBudgetTokens: 1_200,
    defaultTimeoutMs: 120,
  });
  registry.register(createPinnedFileProvider(options));
  registry.register(createKnowledgeProvider(options));
  registry.register(createMemoryProvider(options));
  return registry;
}

function createPinnedFileProvider(options: PersonalContextRegistryOptions): ContextCardProvider {
  return {
    id: 'pinned-file',
    phase: 'before_turn',
    priority: 100,
    budgetTokens: 2_000,
    timeoutMs: 120,
    async provide(ctx, signal): Promise<ContextCard[]> {
      if (ctx.pinnedPaths.length === 0) return [];
      const root = await safeRealpath(options.workspaceRoot);
      if (!root) return [];
      const cards: ContextCard[] = [];
      for (const requested of ctx.pinnedPaths.slice(0, PINNED_FILE_LIMIT)) {
        if (signal.aborted) break;
        const resolved = path.isAbsolute(requested) ? requested : path.join(root, requested);
        const real = await safeRealpath(resolved);
        if (!real || !isInsideRoot(root, real)) continue;
        const stat = await fs.stat(real).catch(() => null);
        if (!stat?.isFile() || stat.size > 2_000_000) continue;
        const raw = await fs.readFile(real, 'utf8').catch(() => null);
        if (raw === null || raw.includes('\u0000')) continue;
        const text = raw.slice(0, PINNED_FILE_CHARS);
        const relative = path.relative(root, real).replace(/\\/g, '/');
        const updatedAt = new Date(stat.mtimeMs).toISOString();
        cards.push({
          id: `file:${hash(`${relative}:${stat.mtimeMs}:${stat.size}`).slice(0, 16)}`,
          kind: 'pinned_file',
          title: path.basename(real),
          l0: firstLine(text),
          l1: `[untrusted file content] ${text}`,
          l2Uri: `file://${real.replace(/\\/g, '/')}`,
          scope: 'thread',
          modes: ['chat', 'ops'],
          trust: 'untrusted',
          tier: 'hot',
          sourceRefs: [{ store: 'file', id: relative, path: real }],
          spans: maybeSpan(ctx),
          revision: 1,
          contentHash: hash(text),
          updatedAt,
        });
      }
      return cards;
    },
  };
}

function createKnowledgeProvider(options: PersonalContextRegistryOptions): ContextCardProvider {
  return {
    id: 'knowledge',
    phase: 'before_turn',
    priority: 80,
    budgetTokens: 1_600,
    timeoutMs: 120,
    async provide(ctx, signal): Promise<ContextCard[]> {
      const knowledgeBaseIds = ctx.knowledgeBaseIds ?? [];
      if (knowledgeBaseIds.length === 0 || signal.aborted) return [];
      const result = await searchContext(options.store, options.tenantId, {
        knowledgeBaseIds,
        query: ctx.userInput,
        maxHits: KNOWLEDGE_HIT_LIMIT,
      });
      return result.hits.slice(0, KNOWLEDGE_HIT_LIMIT).map((hit) => ({
        id: `knowledge:${hit.chunkId}`,
        kind: 'knowledge_doc',
        title: hit.heading?.trim() || path.basename(hit.relativePath),
        l0: compact(hit.text).slice(0, 240),
        l1: hit.text.slice(0, CARD_L1_CHARS),
        l2Uri: `knowledge://${hit.snapshotId}/${hit.chunkId}`,
        scope: 'workspace',
        modes: ['chat', 'ops'],
        trust: 'derived',
        tier: 'warm',
        sourceRefs: [{ store: 'knowledge', id: hit.chunkId, path: hit.relativePath }],
        revision: 1,
        contentHash: hit.contentHash,
        updatedAt: new Date().toISOString(),
      }));
    },
  };
}

function createMemoryProvider(options: PersonalContextRegistryOptions): ContextCardProvider {
  return {
    id: 'memory',
    phase: 'before_turn',
    priority: 60,
    budgetTokens: 1_200,
    timeoutMs: 120,
    async provide(ctx, signal): Promise<ContextCard[]> {
      if (signal.aborted) return [];
      const cards: ContextCard[] = [];
      const query = ctx.userInput.trim();
      if (query) {
        const memories = await searchColdMemories(options.store, query, {
          workspaceRoot: ctx.workspaceRoot,
          limit: MEMORY_CARD_LIMIT,
          tokenBudget: 800,
        }).catch(() => []);
        for (const { record } of memories.slice(0, MEMORY_CARD_LIMIT)) {
          cards.push({
            id: `memory:${record.id}`,
            kind: 'preference',
            title: record.type,
            l0: compact(record.text).slice(0, 200),
            l1: record.text.slice(0, 800),
            scope: record.workspaceRoot ? 'workspace' : 'global',
            modes: ['chat'],
            trust: 'derived',
            tier: 'cold',
            sourceRefs: [{ store: 'memory', id: record.id }],
            revision: 1,
            contentHash: hash(record.text),
            updatedAt: record.updatedAt,
          });
        }
      }

      const light = await listLightMemories(options.store).catch(() => []);
      for (const entry of light.slice(0, LIGHT_MEMORY_LIMIT)) {
        cards.push({
          id: `light:${entry.id}`,
          kind: 'preference',
          title: '近期用户偏好',
          l0: compact(entry.text).slice(0, 200),
          l1: entry.text.slice(0, 800),
          scope: 'thread',
          modes: ['chat'],
          trust: 'user',
          tier: 'warm',
          sourceRefs: [{ store: 'light-memory', id: entry.id }],
          revision: 1,
          contentHash: hash(entry.text),
          updatedAt: entry.updatedAt,
        });
      }

      if (options.store.listEpisodeRecords) {
        const episodes = await listEpisodeRecords(options.store, {
          threadId: ctx.threadId,
          lifecycle: ['open', 'sealed'],
        }).catch(() => []);
        for (const episode of episodes.slice(0, EPISODE_CARD_LIMIT)) {
          cards.push({
            id: `episode:${episode.id}`,
            kind: 'episode',
            title: episode.title || episode.objective,
            l0: compact(episode.objective).slice(0, 240),
            l1: episodeCardText(episode),
            scope: 'thread',
            modes: ['chat'],
            trust: 'derived',
            tier: episode.temperature === 'cold' ? 'cold' : 'warm',
            sourceRefs: [{ store: 'episode', id: episode.id }],
            topicKey: episode.topicKey,
            spans: episode.spans ?? [{
              threadId: episode.sourceThreadId,
              turnStartIndex: episode.sourceTurnStartIndex,
              turnEndIndex: episode.sourceTurnEndIndex,
              startedAt: episode.createdAt,
              endedAt: episode.updatedAt,
            }],
            revision: episode.revision ?? 1,
            mergedFrom: episode.mergedFrom ?? [],
            supersedes: episode.supersedes ?? [],
            conflicts: episode.conflicts?.map((conflict) => ({
              key: conflict.key,
              values: conflict.values.map((value) => ({ text: value.text, sourceId: value.episodeId })),
            })),
            contentHash: hash(JSON.stringify([episode.summary, episode.facts, episode.decisions, episode.artifacts])),
            updatedAt: episode.updatedAt,
          });
        }
      }
      return cards;
    },
  };
}

function episodeCardText(episode: {
  summary: string;
  facts: string[];
  decisions: string[];
  artifacts: string[];
  openTasks: string[];
}): string {
  return [
    episode.summary,
    episode.facts.length ? `事实：${episode.facts.join('；')}` : '',
    episode.decisions.length ? `决策：${episode.decisions.join('；')}` : '',
    episode.artifacts.length ? `产物：${episode.artifacts.join('；')}` : '',
    episode.openTasks.length ? `待办：${episode.openTasks.join('；')}` : '',
  ].filter(Boolean).join('\n').slice(0, CARD_L1_CHARS);
}

function maybeSpan(ctx: ContextRecallContext) {
  if (!ctx.turnId) return undefined;
  return [{
    threadId: ctx.threadId,
    turnStartIndex: 0,
    turnEndIndex: 0,
    startedAt: new Date().toISOString(),
    endedAt: new Date().toISOString(),
  }];
}

function firstLine(text: string): string {
  return compact(text.split(/\r?\n/).find((line) => line.trim()) ?? '').slice(0, 240);
}

function compact(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

async function safeRealpath(filePath: string): Promise<string | null> {
  return fs.realpath(filePath).catch(() => null);
}

function isInsideRoot(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
