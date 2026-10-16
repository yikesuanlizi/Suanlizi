import { estimateTextTokens } from '@suanlizi/protocol';

/**
 * 按 token 预算裁剪文本，返回可保留的最长前缀。
 *
 * 不能用「字符数 = token 数 × k」的换算：共享口径对 ASCII 约 4 字符/token、
 * 对 CJK 约 1.5 字符/token，中文内容用固定倍数换算会严重失真，
 * 截断后要么仍超预算，要么把内容砍掉一大截。这里二分查找前缀长度，
 * 保证返回值用同一口径计量后落在预算内。
 */
/** 前缀长度是否落在代理对中间；落在中间就回退一格，绝不切出半个 emoji。 */
function splitsSurrogatePair(text: string, end: number): boolean {
  if (end <= 0 || end >= text.length) return false;
  const last = text.charCodeAt(end - 1);
  return last >= 0xd800 && last <= 0xdbff;
}

export function truncateToTokenBudget(text: string, maxTokens: number): string {
  if (estimateTextTokens(text) <= maxTokens) return text;
  let low = 0;
  let high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (estimateTextTokens(text.slice(0, mid)) <= maxTokens) low = mid;
    else high = mid - 1;
  }
  if (splitsSurrogatePair(text, low)) low -= 1;
  return text.slice(0, low);
}
