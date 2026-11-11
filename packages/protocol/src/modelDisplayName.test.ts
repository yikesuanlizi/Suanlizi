import { describe, expect, it } from 'vitest';
import { EMPTY_MODEL_DISPLAY_NAME, deriveModelDisplayName, resolveModelDisplayName } from './modelDisplayName.js';

describe('deriveModelDisplayName', () => {
  it('keeps the value-identical behaviour of the former ComposerBar helper', () => {
    expect(deriveModelDisplayName('glm-5.3-flash')).toBe('glm-5.3-flash');
    expect(deriveModelDisplayName('zhipu/glm-5.3-flash')).toBe('glm-5.3-flash');
    expect(deriveModelDisplayName('openai/gpt-4o-mini')).toBe('gpt-4o-mini');
    expect(deriveModelDisplayName('glm-5.3-flash:featherless-ai')).toBe('glm-5.3-flash');
    expect(deriveModelDisplayName('zhipu/glm-5.3-flash:featherless-ai')).toBe('glm-5.3-flash');
    expect(deriveModelDisplayName('  zhipu / glm-5.3-flash  ')).toBe('glm-5.3-flash');
  });

  it('falls back to the placeholder for empty values', () => {
    expect(deriveModelDisplayName('')).toBe(EMPTY_MODEL_DISPLAY_NAME);
    expect(deriveModelDisplayName('   ')).toBe(EMPTY_MODEL_DISPLAY_NAME);
    expect(deriveModelDisplayName(undefined)).toBe(EMPTY_MODEL_DISPLAY_NAME);
    expect(deriveModelDisplayName(null)).toBe(EMPTY_MODEL_DISPLAY_NAME);
    expect(EMPTY_MODEL_DISPLAY_NAME).toBe('model');
  });
});

describe('resolveModelDisplayName', () => {
  const presets = [
    { name: '快模型', config: { model: 'glm-5.3-flash' } },
    { name: '网关 GLM', config: { model: 'zhipu/glm-5.3-flash' } },
  ];

  it('prefers a matching preset name over the derived name', () => {
    expect(resolveModelDisplayName('glm-5.3-flash', presets)).toBe('快模型');
    expect(resolveModelDisplayName('zhipu/glm-5.3-flash', presets)).toBe('网关 GLM');
  });

  it('falls back to the derived name when no preset matches', () => {
    expect(resolveModelDisplayName('zhipu/glm-5.3-air', presets)).toBe('glm-5.3-air');
    expect(resolveModelDisplayName('', presets)).toBe(EMPTY_MODEL_DISPLAY_NAME);
  });

  it('ignores presets without a usable name', () => {
    expect(resolveModelDisplayName('glm-5.3-flash', [{ name: '  ', config: { model: 'glm-5.3-flash' } }]))
      .toBe('glm-5.3-flash');
    expect(resolveModelDisplayName('glm-5.3-flash', [{ config: { model: 'glm-5.3-flash' } }]))
      .toBe('glm-5.3-flash');
  });

  it('performs no IO and tolerates an empty preset list', () => {
    expect(resolveModelDisplayName('a/b/c', [])).toBe('c');
    expect(resolveModelDisplayName('a/b/c')).toBe('c');
  });
});
