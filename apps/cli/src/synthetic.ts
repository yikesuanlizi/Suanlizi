// 合成数据构造：全部离线，不触碰网络与真实用户数据。
import type { ChatMessage, ToolDefinition } from '@suanlizi/model-gateway';

const CN_FILLER = '这是一段用于基准测试的中文上下文填充内容，包含模型上下文压缩与裁剪路径的典型负载。';
const EN_FILLER = 'Synthetic benchmark payload for message budget trimming and cache shape accounting. ';

/** 构造一条合成用户消息，正文长度由 chars 控制。 */
export function makeUserMessage(index: number, chars: number): ChatMessage {
  let body = `第 ${index} 轮。`;
  while (body.length < chars) body += index % 2 === 0 ? CN_FILLER : EN_FILLER;
  return { role: 'user', content: body.slice(0, chars) };
}

/** 构造一条带推理回放与工具调用的 assistant 消息。 */
export function makeAssistantMessage(index: number, chars: number): ChatMessage {
  let body = `回答 ${index}：`;
  while (body.length < chars) body += index % 2 === 0 ? CN_FILLER : EN_FILLER;
  return {
    role: 'assistant',
    content: body.slice(0, chars),
    reasoning_content: '先定位问题，再给出结论。',
    tool_calls: [
      {
        id: `call_${index}`,
        type: 'function' as const,
        function: { name: 'search_content', arguments: JSON.stringify({ query: `关键词 ${index}`, limit: 20 }) },
      },
    ],
  };
}

/** 构造一段交替的合成对话历史。 */
export function makeHistory(size: number, charsPerMessage: number): ChatMessage[] {
  const messages: ChatMessage[] = [{ role: 'system', content: '你是 Suanlizi 基准测试助手。' }];
  for (let index = 1; messages.length < size; index += 1) {
    messages.push(makeUserMessage(index, charsPerMessage));
    messages.push(makeAssistantMessage(index, charsPerMessage));
  }
  return messages.slice(0, size);
}

/** 构造一组工具 schema，用于测量序列化成本。 */
export function makeToolSchemas(count: number): ToolDefinition[] {
  const tools: ToolDefinition[] = [];
  for (let index = 0; index < count; index += 1) {
    tools.push({
      type: 'function',
      function: {
        name: `bench_tool_${index}`,
        description: `基准工具 ${index}：读取工作区内的一个文件并返回其内容，用于测量工具 schema 序列化开销。`,
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: '相对工作区根目录的文件路径' },
            encoding: { type: 'string', enum: ['utf-8', 'latin1'] },
            range: {
              type: 'object',
              properties: { start: { type: 'integer' }, end: { type: 'integer' } },
              required: ['start'],
            },
          },
          required: ['path'],
        },
      },
    });
  }
  return tools;
}

/**
 * 用固定种子的伪随机填充可复现的长正文，避免不同机器测出不可比的差异。
 * 生成的是合法 AgentMessageItem：getRecentItems 会按活跃回合过滤，
 * 调用方需先写入对应回合，条目才不会被过滤掉。
 */
export function makeFillerLines(count: number, seed: number): string[] {
  const lines: string[] = [];
  let state = seed >>> 0 || 1;
  for (let index = 0; index < count; index += 1) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const tag = (state % 9973).toString(36);
    lines.push(
      JSON.stringify({
        id: `item_${index}`,
        type: 'agent_message',
        threadId: 'cli-bench-thread',
        turnId: 'bench-turn-0',
        text: `第 ${index} 条合成 rollout 行 ${tag} ${CN_FILLER}`,
        timestamp: '2025-10-16T00:00:00.000Z',
      }),
    );
  }
  return lines;
}