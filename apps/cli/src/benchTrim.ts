// 消息预算裁剪基准。
// 若生产实现变更，必须同步此处。
import type { ChatMessage } from '@suanlizi/model-gateway';
import { makeHistory } from './synthetic.js';
import type { BenchRow } from './types.js';

const MESSAGE_OVERHEAD_TOKENS = 3;
const IMAGE_CHAR_COST = 85;
const CHARS_PER_TOKEN = 4;

export interface TokenEstimate {
  inputTokens: number;
  messageCount: number;
  imageCount: number;
  charCount: number;
}

/** 统计一段对话的 token 估算（镜像 agent.ts 的 estimateRuntimeChatTokens）。 */
export function estimateChatTokens(messages: ChatMessage[]): TokenEstimate {
  let charCount = 0;
  let imageCount = 0;
  for (const message of messages) {
    charCount += message.role.length + 4;
    if (typeof message.content === 'string') {
      charCount += message.content.length;
      continue;
    }
    for (const part of message.content) {
      if (part.type === 'text') {
        charCount += part.text.length;
      } else if (part.type === 'image_url') {
        imageCount += 1;
        charCount += IMAGE_CHAR_COST;
      }
    }
  }
  return {
    inputTokens:
      Math.max(1, Math.ceil(charCount / CHARS_PER_TOKEN) + messages.length * MESSAGE_OVERHEAD_TOKENS + imageCount * IMAGE_CHAR_COST),
    messageCount: messages.length,
    imageCount,
    charCount,
  };
}

/**
 * 按预算裁剪历史 —— 直接复用 runtime 的真实实现。
 * 此前本文件持有一份镜像副本，优化 runtime 后会继续报告过时的数字。
 */
import { fitMessagesToBudget } from '@suanlizi/runtime';
export { fitMessagesToBudget };

/**
 * 多档历史规模的裁剪基准。
 *
 * 复杂度判定说明：单次计时噪声在小规模下足以淹没真实差异——
 * 同一份数据重复跑会得到相反的结论。因此每档取 3 次的**最小值**
 * （最小值最不受其他进程干扰），并且要求首末档的每条耗时比明显超过 1.5 倍
 * 才判定为疑似 O(n²)，否则一律报告「未观察到明显超线性」。
 */
export function runTrimBench(sizes: number[], charsPerMessage: number, budgetRatio: number): BenchRow[] {
  const samples: Array<{ size: number; perMessageMs: number }> = [];
  const rows: BenchRow[] = [];

  // 预热：让 JIT 完成优化，避免首档被冷启动成本拉高。
  benchTrim(makeHistory(sizes[0] ?? 50, charsPerMessage), 1024, 5);

  for (const size of sizes) {
    const history = makeHistory(size, charsPerMessage);
    const budget = Math.floor(estimateChatTokens(history).inputTokens * budgetRatio);

    // 自适应确定轮数：先跑一轮估算单次耗时，再取足以累计约 40ms 的轮数。
    // 小规模档位若只跑几毫秒，相对噪声会被放大成假的复杂度信号。
    const probe = benchTrim(history, budget, 3);
    const perRunMs = probe.ms / 3;
    const repeats = Math.max(5, Math.min(2000, Math.ceil(40 / Math.max(perRunMs, 1e-4))));

    // 取 3 次中的最小值，降低其他进程抢占造成的噪声。
    let best: ReturnType<typeof benchTrim> | null = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const result = benchTrim(history, budget, repeats);
      if (!best || result.ms < best.ms) best = result;
    }
    const result = best!;
    samples.push({ size, perMessageMs: result.ms / repeats / size });
    rows.push({
      name: '消息预算裁剪',
      scale: `${size} 条消息`,
      ms: result.ms / repeats,
      rate: `${Math.round(result.tokens / (result.ms / repeats) / 1000)}k token/s`,
      note: `3 次取最优 / ${repeats} 轮`,
    });
  }

  annotateLastRow(rows, quadraticVerdict(samples));
  return rows;
}

/** 用首末档的每条消息耗时比判定复杂度；证据不足时如实说明。 */
function quadraticVerdict(samples: Array<{ size: number; perMessageMs: number }>): string {
  if (samples.length < 2) return '样本不足，未做复杂度判定';
  const first = samples[0];
  const last = samples[samples.length - 1];
  const ratio = last.perMessageMs / first.perMessageMs;
  if (ratio > 1.5) {
    return `每条耗时 ×${ratio.toFixed(2)}（${first.size}→${last.size} 条），疑似 O(n²)`;
  }
  return `每条耗时 ×${ratio.toFixed(2)}（${first.size}→${last.size} 条），未观察到明显超线性`;
}

function annotateLastRow(rows: BenchRow[], verdict: string): void {
  const last = rows[rows.length - 1];
  if (last) last.note = verdict;
}

/** 在给定历史上重复裁剪，返回累计耗时与 token 统计。 */
function benchTrim(
  messages: ChatMessage[],
  maxTokens: number,
  repeats: number,
): { ms: number; trimmed: number; tokens: number } {
  const before = estimateChatTokens(messages).inputTokens;
  const start = process.hrtime.bigint();
  let kept = messages;
  for (let round = 0; round < repeats; round += 1) {
    kept = fitMessagesToBudget(messages, maxTokens);
  }
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  const after = estimateChatTokens(kept).inputTokens;
  return { ms, trimmed: before - after, tokens: before };
}