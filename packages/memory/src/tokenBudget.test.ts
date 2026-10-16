import { describe, expect, it } from 'vitest';
import { estimateTextTokens } from '@suanlizi/protocol';
import {
  CJK_CHARS_PER_TOKEN,
  exceedsTokenBudget,
  tokenBudgetToCharCap,
  truncateTextToTokenBudget,
} from './tokenBudget.js';
import { estimateMemoryTokens, getCompactionPressure } from './memory.js';
import type { ThreadItem } from '@suanlizi/protocol';

describe('共享 token 估算口径', () => {
  it('同等字符数下中文的估算高于 ASCII', () => {
    const chinese = '中'.repeat(120);
    const ascii = 'a'.repeat(120);
    expect(chinese.length).toBe(ascii.length);
    expect(estimateTextTokens(chinese)).toBeGreaterThan(estimateTextTokens(ascii));
  });

  it('memory 的文本估算直接采用共享估算器（不再取两套公式的大值）', () => {
    const chinese = '上下文压缩摘要'.repeat(20);
    const ascii = 'compaction summary '.repeat(20);
    expect(estimateMemoryTokens(chinese)).toBe(estimateTextTokens(chinese));
    expect(estimateMemoryTokens(ascii)).toBe(estimateTextTokens(ascii));
  });
});

describe('token 预算 -> 字符上限', () => {
  it('同一预算下能容纳的 ASCII 字符数多于中文', () => {
    const budget = 100;
    const cap = tokenBudgetToCharCap(budget);
    const ascii = truncateTextToTokenBudget('a'.repeat(cap * 4), budget);
    const chinese = truncateTextToTokenBudget('中'.repeat(cap * 4), budget);
    expect(cap).toBeGreaterThan(budget); // 旧的 budget * 4 对中文过于乐观
    expect(ascii.length).toBeGreaterThan(chinese.length);
    expect(exceedsTokenBudget(ascii, budget)).toBe(false);
    expect(exceedsTokenBudget(chinese, budget)).toBe(false);
  });

  it('cap 小于硬编码的 budget * 4，因此中文不再被低估', () => {
    const budget = 500;
    expect(tokenBudgetToCharCap(budget)).toBeLessThan(budget * 4);
  });

  it('CJK_CHARS_PER_TOKEN 与共享估算器一致', () => {
    expect(CJK_CHARS_PER_TOKEN).toBeCloseTo(1.5, 5);
  });

  it('非正预算退化为下限值', () => {
    expect(tokenBudgetToCharCap(0)).toBe(80);
    expect(tokenBudgetToCharCap(-5)).toBe(80);
    expect(tokenBudgetToCharCap(Number.NaN)).toBe(80);
  });
});

describe('按 token 预算截断', () => {
  it('截断后不超预算且尽量保留内容', () => {
    const text = '这是一段很长的中文内容'.repeat(50);
    const truncated = truncateTextToTokenBudget(text, 60);
    expect(estimateTextTokens(truncated)).toBeLessThanOrEqual(60);
    expect(truncated.length).toBeGreaterThan(0);
    expect(truncated.length).toBeLessThan(text.length);
  });

  it('ASCII 同样按 token 预算截断', () => {
    const text = 'a'.repeat(4000);
    const truncated = truncateTextToTokenBudget(text, 100);
    expect(estimateTextTokens(truncated)).toBeLessThanOrEqual(100);
    expect(truncated.length).toBeGreaterThanOrEqual(300);
  });

  it('未超预算时原样返回', () => {
    expect(truncateTextToTokenBudget('短文本', 1000)).toBe('短文本');
    expect(truncateTextToTokenBudget('', 10)).toBe('');
    expect(truncateTextToTokenBudget('任意', 0)).toBe('');
  });
});

describe('保守系数（tokenSafetyMultiplier）', () => {
  const items: ThreadItem[] = [
    {
      id: 'i1',
      type: 'agent_message',
      turnId: 't1',
      text: '中文摘要内容'.repeat(50),
      timestamp: new Date().toISOString(),
    },
  ];

  it('默认系数为 1，直接采用共享估算结果', () => {
    const pressure = getCompactionPressure(items, { maxTokens: 1_000_000 });
    expect(pressure.estimatedTokens).toBe(estimateTextTokens(items[0].type === 'agent_message' ? items[0].text : ''));
  });

  it('提高系数会提高估算值，从而更早触发压缩', () => {
    const base = getCompactionPressure(items, { maxTokens: 1_000_000 }).estimatedTokens;
    const doubled = getCompactionPressure(items, { maxTokens: 1_000_000, tokenSafetyMultiplier: 2 }).estimatedTokens;
    expect(doubled).toBe(base * 2);
  });

  it('非法系数回退到 1', () => {
    const base = getCompactionPressure(items, { maxTokens: 1_000_000 }).estimatedTokens;
    for (const invalid of [0, -2, Number.NaN]) {
      expect(getCompactionPressure(items, { maxTokens: 1_000_000, tokenSafetyMultiplier: invalid }).estimatedTokens)
        .toBe(base);
    }
  });

  it('系数可观测地改变 hard 状态', () => {
    const maxTokens = 500;
    expect(getCompactionPressure(items, { maxTokens }).status).toBe('ok');
    expect(getCompactionPressure(items, { maxTokens, tokenSafetyMultiplier: 4 }).status).toBe('hard');
  });
});
