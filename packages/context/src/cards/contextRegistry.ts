import type {
  ContextCard,
  ContextCardProvider,
  ContextRecallContext,
  ContextTier,
} from '@suanlizi/protocol';

export interface ContextCardDiagnostic {
  providerId: string;
  status: 'ok' | 'timeout' | 'error';
  durationMs: number;
  cardCount: number;
  error?: string;
}

export interface ContextCardCollection {
  cards: ContextCard[];
  text: string;
  diagnostics: ContextCardDiagnostic[];
}

export interface ContextCardRegistryOptions {
  /** Hard cap for all cards injected in one recall. */
  totalBudgetTokens?: number;
  /** Fallback when a provider does not set timeoutMs. */
  defaultTimeoutMs?: number;
}

const TIER_ORDER: Record<ContextTier, number> = { hot: 0, warm: 1, cold: 2 };

/**
 * Generic registry for ContextCard providers. It owns ordering, timeout and
 * token-budget behavior so individual providers only have to return cards.
 */
export class ContextCardRegistry {
  private readonly providers = new Map<string, ContextCardProvider>();
  private readonly totalBudgetTokens: number;
  private readonly defaultTimeoutMs: number;

  constructor(options: ContextCardRegistryOptions = {}) {
    this.totalBudgetTokens = Math.max(1, options.totalBudgetTokens ?? 2400);
    this.defaultTimeoutMs = Math.max(1, options.defaultTimeoutMs ?? 200);
  }

  register(provider: ContextCardProvider): () => void {
    if (this.providers.has(provider.id)) {
      throw new Error(`Context provider ${provider.id} is already registered`);
    }
    this.providers.set(provider.id, provider);
    return () => {
      this.providers.delete(provider.id);
    };
  }

  list(): ContextCardProvider[] {
    return [...this.providers.values()].sort(compareProviders);
  }

  async collect(ctx: ContextRecallContext): Promise<ContextCardCollection> {
    const diagnostics: ContextCardDiagnostic[] = [];
    const entries = await Promise.all(this.list().map(async (provider) => {
      const startedAt = Date.now();
      const timeoutMs = provider.timeoutMs > 0 ? provider.timeoutMs : this.defaultTimeoutMs;
      const controller = new AbortController();
      let timedOut = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const cards = await Promise.race([
          provider.provide(ctx, controller.signal),
          new Promise<never>((_resolve, reject) => {
            timer = setTimeout(() => {
              timedOut = true;
              controller.abort();
              reject(new Error(`timeout after ${timeoutMs}ms`));
            }, timeoutMs);
          }),
        ]);
        diagnostics.push({
          providerId: provider.id,
          status: 'ok',
          durationMs: Date.now() - startedAt,
          cardCount: cards.length,
        });
        return { provider, cards };
      } catch (err) {
        diagnostics.push({
          providerId: provider.id,
          status: timedOut ? 'timeout' : 'error',
          durationMs: Date.now() - startedAt,
          cardCount: 0,
          error: err instanceof Error ? err.message : String(err),
        });
        return { provider, cards: [] as ContextCard[] };
      } finally {
        if (timer) clearTimeout(timer);
      }
    }));

    const filtered = entries
      .flatMap(({ provider, cards }) => cards
        .filter((card) => card.modes.includes(ctx.mode))
        .map((card) => ({ card, priority: provider.priority ?? 0 })))
      .sort((a, b) => {
        const tier = TIER_ORDER[a.card.tier] - TIER_ORDER[b.card.tier];
        if (tier !== 0) return tier;
        if (a.priority !== b.priority) return b.priority - a.priority;
        return a.card.id.localeCompare(b.card.id);
      });

    const cards = capByTokenBudget(filtered.map((entry) => entry.card), this.totalBudgetTokens);
    return {
      cards,
      text: cards.length > 0 ? formatContextCards(cards) : '',
      diagnostics,
    };
  }
}

function compareProviders(a: ContextCardProvider, b: ContextCardProvider): number {
  const priority = (b.priority ?? 0) - (a.priority ?? 0);
  if (priority !== 0) return priority;
  return a.id.localeCompare(b.id);
}

function estimateTokens(card: ContextCard): number {
  // Deterministic, cheap guardrail. Actual model tokenization happens later.
  return Math.max(1, Math.ceil((card.title.length + card.l0.length + card.l1.length) / 3));
}

function capByTokenBudget(cards: ContextCard[], budget: number): ContextCard[] {
  const selected: ContextCard[] = [];
  let used = 0;
  for (const card of cards) {
    const cost = estimateTokens(card);
    if (used + cost <= budget) {
      selected.push(card);
      used += cost;
      continue;
    }
    const remaining = budget - used;
    if (remaining >= 24) {
      const keepChars = Math.max(24, remaining * 3);
      selected.push({
        ...card,
        l1: card.l1.length > keepChars ? `${card.l1.slice(0, Math.max(1, keepChars - 1))}…` : card.l1,
      });
    }
    break;
  }
  return selected;
}

function formatContextCards(cards: ContextCard[]): string {
  const lines: string[] = ['<context_cards>'];
  for (const card of cards) {
    lines.push(`<card id="${escapeXml(card.id)}" kind="${card.kind}" trust="${card.trust}" tier="${card.tier}">`);
    lines.push(`<title>${escapeXml(card.title)}</title>`);
    if (card.l0) lines.push(escapeXml(card.l0));
    if (card.l1) lines.push(escapeXml(card.l1));
    if (card.sourceRefs.length > 0) {
      const refs = card.sourceRefs
        .map((ref) => `${ref.store}:${ref.id}${ref.path ? `:${ref.path}` : ''}`)
        .join(', ');
      lines.push(`<sources>${escapeXml(refs)}</sources>`);
    }
    lines.push('</card>');
  }
  lines.push('</context_cards>');
  return lines.join('\n');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}