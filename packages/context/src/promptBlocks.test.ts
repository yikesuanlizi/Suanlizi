import { describe, expect, it } from 'vitest';
import { assemblePromptBlocks, createPromptBlock } from './promptBlocks.js';

describe('prompt blocks', () => {
  it('keeps turn blocks out of the stable prefix hash', () => {
    const stable = [
      createPromptBlock('base', 'static', 'base rules'),
      createPromptBlock('agents', 'session', 'project rules'),
    ];
    const first = assemblePromptBlocks([
      ...stable,
      createPromptBlock('memory', 'turn', 'recalled item A'),
    ]);
    const second = assemblePromptBlocks([
      ...stable,
      createPromptBlock('memory', 'turn', 'recalled item B'),
    ]);

    expect(first.stablePrefixHash).toBe(second.stablePrefixHash);
    expect(first.staticHash).toBe(second.staticHash);
    expect(first.text).not.toBe(second.text);
  });

  it('changes the static hash when a static rule changes', () => {
    const first = assemblePromptBlocks([createPromptBlock('base', 'static', 'rules v1')]);
    const second = assemblePromptBlocks([createPromptBlock('base', 'static', 'rules v2')]);

    expect(first.staticHash).not.toBe(second.staticHash);
    expect(first.stablePrefixHash).not.toBe(second.stablePrefixHash);
  });

  it('renders blocks in order without empty separators', () => {
    const result = assemblePromptBlocks([
      createPromptBlock('a', 'static', 'A'),
      createPromptBlock('empty', 'static', '   '),
      createPromptBlock('b', 'turn', 'B'),
    ]);

    expect(result.text).toBe('A\n\nB');
  });
});
