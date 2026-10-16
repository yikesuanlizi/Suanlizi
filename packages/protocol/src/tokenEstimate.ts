// 共享 token 估算：全仓唯一的计数口径，避免 runtime / context / gateway / memory 各算各的。
// Shared token estimation — the single counting source of truth for the whole repo.

/**
 * 字符到 token 的加权系数。
 * 依据：现代 BPE 分词器对 ASCII 约 4 字符/token，对中日韩统一表意文字约 1.5 字符/token。
 * Coefficients tuned so ASCII ≈ 4 chars/token and CJK ≈ 1.5 chars/token.
 */
const ASCII_CHARS_PER_TOKEN = 4;
const CJK_CHARS_PER_TOKEN = 1.5;

function isCjkCodePoint(code: number): boolean {
  return (
    (code >= 0x3040 && code <= 0x30ff) // 平假名 / 片假名
    || (code >= 0x3400 && code <= 0x4dbf) // CJK 扩展 A
    || (code >= 0x4e00 && code <= 0x9fff) // CJK 统一表意文字
    || (code >= 0xf900 && code <= 0xfaff) // CJK 兼容表意文字
    || (code >= 0xac00 && code <= 0xd7af) // 谚文
  );
}

/**
 * 估算一段文本的 token 数。
 * Estimate the token count of a text fragment.
 *
 * 保持保守（向上取整倾向）：宁可高估，也不要让预算裁剪放过超长请求。
 * Stays conservative: over-estimating is safe, under-estimating overflows the provider window.
 */
export function estimateTextTokens(text: string): number {
  if (!text) return 0;
  let cjk = 0;
  let other = 0;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.codePointAt(index) ?? 0;
    if (isCjkCodePoint(code)) {
      cjk += 1;
      // 代理对占两个 UTF-16 单元，跳过低位代理，避免重复计数。
      if (code > 0xffff) index += 1;
    } else {
      other += 1;
    }
  }
  return Math.ceil(cjk / CJK_CHARS_PER_TOKEN + other / ASCII_CHARS_PER_TOKEN);
}

/** 图像按 85 token 计价（低细节 tile 估值的常用近似）。 */
export const IMAGE_TOKEN_COST = 85;

/** 每条消息的信封开销（role 名、分隔符等）。 */
export const MESSAGE_OVERHEAD_TOKENS = 3;

export interface TokenEstimate {
  inputTokens: number;
  messageCount: number;
  imageCount: number;
  charCount: number;
}

/**
 * 估算一组消息的输入 token。
 * 估算消息数组的输入 token —— 只统计输入，绝不把输出预算 max_tokens 混进来。
 *
 * `content` 为字符串或 OpenAI 风格多模态内容块；`tool_calls` / `reasoning_content`
 * 同样计入输入侧，因为它们每轮都要重新送回模型。
 */
export function estimateMessagesTokens(messages: Array<{
  role: string;
  content: unknown;
  tool_calls?: unknown;
  reasoning_content?: unknown;
}>): TokenEstimate {
  let textTokens = 0;
  let charCount = 0;
  let imageCount = 0;

  for (const message of messages) {
    charCount += message.role.length + 4;
    textTokens += estimateTextTokens(message.role);

    const content = message.content;
    if (typeof content === 'string') {
      charCount += content.length;
      textTokens += estimateTextTokens(content);
    } else if (Array.isArray(content)) {
      for (const part of content) {
        if (!part || typeof part !== 'object') {
          if (typeof part === 'string') {
            charCount += part.length;
            textTokens += estimateTextTokens(part);
          }
          continue;
        }
        const typed = part as { type?: string; text?: string };
        if (typed.type === 'text' && typeof typed.text === 'string') {
          charCount += typed.text.length;
          textTokens += estimateTextTokens(typed.text);
        } else if (typed.type === 'image_url') {
          imageCount += 1;
        }
      }
    } else if (content !== undefined && content !== null) {
      const serialized = JSON.stringify(content) ?? '';
      charCount += serialized.length;
      textTokens += estimateTextTokens(serialized);
    }

    // 工具调用参数与推理内容每轮都会重发，属于输入 token。
    if (message.tool_calls) {
      const serialized = JSON.stringify(message.tool_calls) ?? '';
      charCount += serialized.length;
      textTokens += estimateTextTokens(serialized);
    }
    if (message.reasoning_content) {
      const text = typeof message.reasoning_content === 'string'
        ? message.reasoning_content
        : JSON.stringify(message.reasoning_content) ?? '';
      charCount += text.length;
      textTokens += estimateTextTokens(text);
    }
  }

  return {
    inputTokens: Math.max(
      1,
      textTokens + messages.length * MESSAGE_OVERHEAD_TOKENS + imageCount * IMAGE_TOKEN_COST,
    ),
    messageCount: messages.length,
    imageCount,
    charCount,
  };
}

/** 估算工具 schema 数组序列化后的 token 数（tools 也计入提示词前缀）。 */
export function estimateToolsTokens(tools: unknown): number {
  if (!tools) return 0;
  const serialized = typeof tools === 'string' ? tools : JSON.stringify(tools) ?? '';
  return serialized ? estimateTextTokens(serialized) : 0;
}
