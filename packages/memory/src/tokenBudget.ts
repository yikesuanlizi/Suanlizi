import { estimateTextTokens } from '@suanlizi/protocol';

/**
 * token 预算与字符数之间的换算，全部基于 @suanlizi/protocol 的共享估算器。
 *
 * 不再使用硬编码的 `budget * 4`：ASCII 约 4 字符/token，中日韩约 1.5 字符/token，
 * 固定按 4 换算会低估中文（预算实际被低估，导致裁剪过多）并高估英文。
 *
 * Token/char conversions in the memory package all go through the shared
 * estimator instead of a hardcoded `budget * 4`, so Chinese and English each
 * admit the right amount of content.
 */

/** 探针用于反推“每 token 对应多少字符”，避免在此处硬编码 1.5 / 4。 */
const PROBE = '中'.repeat(30);

/** 该探针的字符数 / token 数，即共享估算器下的保守（中文）字符密度。 */
export const CJK_CHARS_PER_TOKEN = PROBE.length / estimateTextTokens(PROBE);

/** 文本的 token 估算是否已经超出预算。 */
export function exceedsTokenBudget(text: string, budget: number): boolean {
  return estimateTextTokens(text) > budget;
}

/**
 * 按 token 预算裁剪文本（不切碎代理对）。
 * Truncate text to a token budget, never splitting a surrogate pair.
 */
export function truncateTextToTokenBudget(text: string, budget: number): string {
  if (!text || budget <= 0) return '';
  if (!exceedsTokenBudget(text, budget)) return text;
  let low = 0;
  let high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const candidate = avoidTrailingLoneSurrogate(text.slice(0, mid));
    if (estimateTextTokens(candidate) <= budget) low = mid;
    else high = mid - 1;
  }
  return text.slice(0, avoidTrailingLoneSurrogate(text.slice(0, low)).length);
}

function avoidTrailingLoneSurrogate(value: string): string {
  const last = value.charCodeAt(value.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? value.slice(0, -1) : value;
}

/**
 * 由 token 预算推导字符上限。
 * 保守取中文密度（同预算下字符数最少），因此纯 ASCII 文本实际可用量只会更宽松。
 */
export function tokenBudgetToCharCap(budget: number, minimumChars = 80): number {
  if (!Number.isFinite(budget) || budget <= 0) return minimumChars;
  return Math.max(minimumChars, Math.floor(budget * CJK_CHARS_PER_TOKEN));
}
