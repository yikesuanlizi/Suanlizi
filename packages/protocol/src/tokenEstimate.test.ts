import { describe, it, expect } from 'vitest';
import {
  estimateTextTokens,
  estimateMessagesTokens,
  estimateToolsTokens,
  IMAGE_TOKEN_COST,
} from './tokenEstimate.js';

describe('estimateTextTokens', () => {
  it('returns zero for empty text', () => {
    expect(estimateTextTokens('')).toBe(0);
  });

  it('scales ASCII at roughly four chars per token', () => {
    expect(estimateTextTokens('a'.repeat(400))).toBe(100);
  });

  it('counts CJK far above the naive chars/4 assumption', () => {
    // 100 个汉字约 67 token，而 chars/4 只有 25 —— 中文场景必须按更高权重估算。
    const text = '中'.repeat(100);
    expect(estimateTextTokens(text)).toBeGreaterThan(60);
    expect(estimateTextTokens(text)).toBeLessThanOrEqual(100);
  });

  it('handles surrogate pairs without double counting', () => {
    expect(estimateTextTokens('😀')).toBe(1);
  });

  it('mixes CJK and ASCII proportionally', () => {
    // 向上取整使整体结果最多比分段求和多 1 token。
    const whole = estimateTextTokens('你好world');
    const parts = estimateTextTokens('你好') + estimateTextTokens('world');
    expect(whole).toBeGreaterThanOrEqual(parts - 1);
    expect(whole).toBeLessThanOrEqual(parts);
  });
});

describe('estimateMessagesTokens', () => {
  it('includes tool_calls and reasoning_content in the input estimate', () => {
    const base = [{ role: 'assistant', content: 'hi' }];
    const withTools = [{
      role: 'assistant',
      content: 'hi',
      tool_calls: [{ id: '1', type: 'function', function: { name: 'read_file', arguments: '{"path":"a.ts"}' } }],
    }];
    const withReasoning = [{
      role: 'assistant',
      content: 'hi',
      reasoning_content: 'thinking about the answer at length',
    }];

    const baseTokens = estimateMessagesTokens(base).inputTokens;
    expect(estimateMessagesTokens(withTools).inputTokens).toBeGreaterThan(baseTokens);
    expect(estimateMessagesTokens(withReasoning).inputTokens).toBeGreaterThan(baseTokens);
  });

  it('prices images at the image token cost', () => {
    const estimate = estimateMessagesTokens([
      { role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:...' } }] },
    ]);
    expect(estimate.imageCount).toBe(1);
    expect(estimate.inputTokens).toBeGreaterThanOrEqual(IMAGE_TOKEN_COST);
  });

  it('adds per-message overhead', () => {
    const one = estimateMessagesTokens([{ role: 'user', content: 'x' }]).inputTokens;
    const two = estimateMessagesTokens([
      { role: 'user', content: 'x' },
      { role: 'assistant', content: 'x' },
    ]).inputTokens;
    expect(two).toBeGreaterThan(one);
  });

  it('never returns zero for an empty array', () => {
    expect(estimateMessagesTokens([]).inputTokens).toBeGreaterThanOrEqual(1);
  });

  it('handles structured content objects', () => {
    const estimate = estimateMessagesTokens([
      { role: 'tool', content: { status: 'completed', output: 'done' } },
    ]);
    expect(estimate.inputTokens).toBeGreaterThan(1);
  });
});

describe('estimateToolsTokens', () => {
  it('returns zero for absent tools', () => {
    expect(estimateToolsTokens(undefined)).toBe(0);
    expect(estimateToolsTokens(null)).toBe(0);
  });

  it('counts a tool schema array', () => {
    const tools = [{
      type: 'function',
      function: { name: 'read_file', description: 'read a file', parameters: { type: 'object', properties: {} } },
    }];
    expect(estimateToolsTokens(tools)).toBeGreaterThan(5);
  });

  it('grows with schema size', () => {
    const small = [{ type: 'function', function: { name: 'a', description: 'x', parameters: {} } }];
    const large = [{
      type: 'function',
      function: { name: 'a', description: 'x'.repeat(1000), parameters: {} },
    }];
    expect(estimateToolsTokens(large)).toBeGreaterThan(estimateToolsTokens(small));
  });
});
