import { createHash } from 'node:crypto';

export type PromptBlockZone = 'static' | 'session' | 'turn';

export interface PromptBlock {
  id: string;
  zone: PromptBlockZone;
  text: string;
  hash: string;
}

export interface PromptBlockAssembly {
  blocks: PromptBlock[];
  text: string;
  /** Hash of the cacheable prefix: static blocks followed by session blocks. */
  stablePrefixHash: string;
  staticHash: string;
}

export function createPromptBlock(id: string, zone: PromptBlockZone, text: string): PromptBlock {
  return { id, zone, text, hash: hashPromptText(`${zone}:${id}:${text}`) };
}

export function renderPromptBlocks(blocks: PromptBlock[]): string {
  return blocks
    .map((block) => block.text.trim())
    .filter(Boolean)
    .join('\n\n');
}

export function hashPromptText(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

/**
 * Static rules and session-stable blocks are the cacheable prefix. Turn blocks
 * are deliberately excluded: retrieval, timestamps and runtime status change
 * every turn and must not invalidate the provider cache prefix.
 */
export function stablePromptPrefix(blocks: PromptBlock[]): string {
  return renderPromptBlocks(blocks.filter((block) => block.zone !== 'turn'));
}

export function computePromptHashes(blocks: PromptBlock[]): Pick<PromptBlockAssembly, 'staticHash' | 'stablePrefixHash'> {
  const staticText = renderPromptBlocks(blocks.filter((block) => block.zone === 'static'));
  return {
    staticHash: hashPromptText(staticText),
    stablePrefixHash: hashPromptText(stablePromptPrefix(blocks)),
  };
}

export function assemblePromptBlocks(blocks: PromptBlock[]): PromptBlockAssembly {
  return {
    blocks,
    text: renderPromptBlocks(blocks),
    ...computePromptHashes(blocks),
  };
}
