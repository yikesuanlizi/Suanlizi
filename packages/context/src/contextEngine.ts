import { estimateTextTokens } from '@suanlizi/protocol';
import type {
  AgentContext,
  ContextChunk,
  ContextEngineConfig,
  AssembledContext,
  ProviderContext,
  ContextPhase,
  ProviderOutput,
  ContextProviderResult,
} from './types.js';
import { truncateToTokenBudget } from './tokenBudget.js';

function isProviderOutput(result: ContextProviderResult): result is ProviderOutput {
  return !Array.isArray(result) && 'chunks' in result;
}

function deduplicateChunks(chunks: ContextChunk[]): ContextChunk[] {
  const seen = new Set<string>();
  const result: ContextChunk[] = [];
  for (const chunk of chunks) {
    if (seen.has(chunk.id)) continue;
    seen.add(chunk.id);
    result.push(chunk);
  }
  return result;
}

function applyContextPatch(base: AgentContext, patch: ProviderOutput['contextPatch']): AgentContext {
  if (!patch) return base;
  return {
    ...base,
    cognition: patch.cognition
      ? { task: { ...base.cognition.task, ...patch.cognition } }
      : base.cognition,
    world: {
      environment: patch.world?.environment
        ? { ...base.world.environment, ...patch.world.environment }
        : base.world.environment,
      project: patch.world?.project !== undefined
        ? patch.world.project
        : base.world.project,
    },
    memory: patch.memory
      ? { ...(base.memory ?? { retrievedExperiences: [] }), ...patch.memory }
      : base.memory,
    updatedAt: Date.now(),
  };
}

function truncateChunk(chunk: ContextChunk, maxTokens: number): ContextChunk {
  const trailer = '\n...[truncated]';
  const availableTokens = Math.max(1, maxTokens - estimateTextTokens(trailer));
  const truncated = truncateToTokenBudget(chunk.content, availableTokens) + trailer;
  return {
    ...chunk,
    content: truncated,
    tokens: estimateTextTokens(truncated),
    metadata: { ...chunk.metadata, truncated: true },
  };
}

export interface ContextEngine {
  assembleBeforeTurn(
    ctx: ProviderContext,
    signal?: AbortSignal
  ): Promise<AssembledContext>;

  assemblePhase(
    phase: ContextPhase,
    ctx: ProviderContext,
    signal?: AbortSignal
  ): Promise<AssembledContext>;
}

export function createContextEngine(config: ContextEngineConfig): ContextEngine {
  const { totalBudget, providers } = config;

  async function assemblePhase(
    phase: ContextPhase,
    baseCtx: ProviderContext,
    signal?: AbortSignal
  ): Promise<AssembledContext> {
    const phaseProviders = providers.filter((p) => p.phase === phase);
    let currentContext = baseCtx.agentContext;
    const allChunks: ContextChunk[] = [];
    const budget = baseCtx.contextBudget || totalBudget;

    for (const provider of phaseProviders) {
      if (signal?.aborted) break;
      try {
        const ctxForProvider: ProviderContext = {
          ...baseCtx,
          agentContext: currentContext,
        };
        const rawResult = await provider.provide(ctxForProvider, signal);
        const output: ProviderOutput = isProviderOutput(rawResult)
          ? rawResult
          : { chunks: rawResult };

        if (output.contextPatch) {
          currentContext = applyContextPatch(currentContext, output.contextPatch);
        }

        for (const chunk of output.chunks) {
          allChunks.push({
            ...chunk,
            source: chunk.source || provider.name,
            priority: chunk.priority ?? provider.priority,
            // 计数口径由引擎统一拥有：provider 自报的 tokens 一律忽略并重算，
            // 否则截断比例会建立在不一致的基数上。
            tokens: estimateTextTokens(chunk.content),
          });
        }
      } catch (err) {
        console.warn(`[context-engine] Provider "${provider.name}" failed:`, err instanceof Error ? err.message : err);
      }
    }

    const deduped = deduplicateChunks(allChunks);
    const sorted = [...deduped].sort((a, b) => a.priority - b.priority);

    const selected: ContextChunk[] = [];
    let usedTokens = 0;
    let remaining = budget;

    for (const chunk of sorted) {
      if (remaining <= 0) break;
      if (chunk.tokens <= remaining) {
        selected.push(chunk);
        remaining -= chunk.tokens;
        usedTokens += chunk.tokens;
      } else if (remaining > 100) {
        const truncated = truncateChunk(chunk, remaining);
        selected.push(truncated);
        usedTokens += truncated.tokens;
        remaining = 0;
      }
    }

    return {
      chunks: selected,
      updatedAgentContext: currentContext,
      usedTokens,
      remainingTokens: remaining,
    };
  }

  return {
    assembleBeforeTurn(ctx, signal) {
      return assemblePhase('before_turn', ctx, signal);
    },
    assemblePhase,
  };
}
