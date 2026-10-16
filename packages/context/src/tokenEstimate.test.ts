import { describe, expect, it } from 'vitest';
import { estimateTextTokens } from '@suanlizi/protocol';
import { createContextEngine } from './contextEngine.js';
import { truncateToTokenBudget } from './tokenBudget.js';
import type { ContextChunk, ContextProvider, ProviderContext } from './types.js';
import { createInitialAgentContext } from './types.js';

function makeProviderCtx(overrides: Partial<ProviderContext> = {}): ProviderContext {
  const env = { cwd: '/tmp/test', os: 'linux' as const, shell: '/bin/bash' };
  return {
    threadId: 'thr_test',
    turnId: 'turn_1',
    userInput: 'fix the login bug',
    agentContext: createInitialAgentContext(env),
    items: [],
    contextBudget: 2000,
    ...overrides,
  };
}

const CJK = '上下文引擎需要在预算内裁剪中文内容并保持结构完整。';
const CJK_LONG = CJK.repeat(200);

describe('共享 token 估算口径', () => {
  it('中文内容的估算值明显高于旧的 chars/3.5 公式', () => {
    const text = '上下文引擎需要在预算内裁剪中文内容并保持结构完整';
    const textLong = CJK_LONG;
    const legacy = Math.ceil(textLong.length / 3.5);
    const shared = estimateTextTokens(textLong);
    // 旧公式按 3.5 字符/token 计算中文；共享口径按 1.5 字符/token。
    expect(shared).toBeGreaterThan(legacy);
    // 纯中文（无标点，标点落在 ASCII 分支）时恰好等于 1.5 字符/token。
    expect(estimateTextTokens(text)).toBe(Math.ceil(text.length / 1.5));
  });

  it('ASCII 内容的估算值与旧的 chars/3.5 公式接近但不相等', () => {
    const text = 'a'.repeat(350);
    expect(estimateTextTokens(text)).toBe(88); // 350 / 4
    expect(estimateTextTokens(text)).not.toBe(Math.ceil(text.length / 3.5));
  });

  it('空文本估算为 0', () => {
    expect(estimateTextTokens('')).toBe(0);
  });
});

describe('truncateToTokenBudget', () => {
  it('预算足够时原样返回', () => {
    expect(truncateToTokenBudget(CJK_LONG, 100_000)).toBe(CJK_LONG);
  });

  it('裁剪后的中文内容用同一口径计量后落在预算内', () => {
    const budget = 120;
    const out = truncateToTokenBudget(CJK_LONG, budget);
    expect(estimateTextTokens(out)).toBeLessThanOrEqual(budget);
    expect(out.length).toBeLessThan(CJK_LONG.length);
    expect(out.startsWith(CJK)).toBe(true);
  });

  it('裁剪结果是原文的前缀', () => {
    const out = truncateToTokenBudget(CJK_LONG, 60);
    expect(CJK_LONG.startsWith(out)).toBe(true);
  });

  it('预算为 0 时返回空串', () => {
    expect(truncateToTokenBudget(CJK_LONG, 0)).toBe('');
  });
});

describe('ContextEngine 的 token 计数归属', () => {
  function providerReturning(chunk: ContextChunk): ContextProvider {
    return {
      name: 'p',
      priority: 10,
      maxTokens: 5000,
      phase: 'before_turn',
      async provide(): Promise<ContextChunk[]> {
        return [chunk];
      },
    };
  }

  it('忽略 provider 自报的 tokens，一律用共享口径重算', async () => {
    const content = CJK_LONG;
    const engine = createContextEngine({
      totalBudget: 5000,
      providers: [providerReturning({ id: 'x', source: 'p', priority: 10, tokens: 1, content })],
    });
    const result = await engine.assembleBeforeTurn(makeProviderCtx({ contextBudget: 5000 }));
    expect(result.chunks[0]!.tokens).toBe(estimateTextTokens(content));
  });

  it('provider 自报的 tokens 与重算值不一致时，仍能正确选中/截断', async () => {
    const content = CJK_LONG;
    const expected = estimateTextTokens(content);
    expect(expected).toBeGreaterThan(100);

    // provider 谎报一个远高于实际的 tokens：引擎按重算值判断，整体选中而非截断。
    const overstated = createContextEngine({
      totalBudget: 10_000,
      providers: [providerReturning({ id: 'y', source: 'p', priority: 10, tokens: 999_999, content })],
    });
    const ok = await overstated.assembleBeforeTurn(makeProviderCtx({ contextBudget: 10_000 }));
    expect(ok.chunks).toHaveLength(1);
    expect(ok.chunks[0]!.content).toBe(content);
    expect(ok.chunks[0]!.metadata?.truncated).toBeUndefined();

    // provider 谎报一个远低于实际的 tokens：引擎按重算值判断，超预算则截断。
    const understated = createContextEngine({
      totalBudget: 200,
      providers: [providerReturning({ id: 'z', source: 'p', priority: 10, tokens: 1, content })],
    });
    const cut = await understated.assembleBeforeTurn(makeProviderCtx({ contextBudget: 200 }));
    expect(cut.chunks).toHaveLength(1);
    expect(cut.chunks[0]!.metadata?.truncated).toBe(true);
    expect(cut.chunks[0]!.tokens).toBeLessThanOrEqual(200);
    expect(cut.usedTokens).toBeLessThanOrEqual(200);
  });

  it('中文内容截断后仍包含截断标记且预算守恒', async () => {
    const content = CJK_LONG;
    const engine = createContextEngine({
      totalBudget: 300,
      providers: [providerReturning({ id: 'c', source: 'p', priority: 10, tokens: 0, content })],
    });
    const result = await engine.assembleBeforeTurn(makeProviderCtx({ contextBudget: 300 }));
    const chunk = result.chunks[0]!;
    expect(chunk.content).toContain('...[truncated]');
    expect(chunk.content.startsWith(CJK)).toBe(true);
    expect(chunk.tokens).toBe(estimateTextTokens(chunk.content));
    expect(result.usedTokens).toBeLessThanOrEqual(300);
    expect(result.remainingTokens).toBe(0);
  });
});
