// 工具 schema 序列化成本基准：测量把工具定义 JSON.stringify 成请求体的耗时与字节数。
// 这条路径每轮对话都会走，直接计入 prompt 前置开销。
import { makeToolSchemas } from './synthetic.js';
import type { BenchRow } from './types.js';

/** 在给定工具数量上重复序列化，返回平均耗时与请求体字节数。 */
export function benchToolSerialisation(toolCount: number, repeats: number): BenchRow {
  const tools = makeToolSchemas(toolCount);
  const body = { model: 'bench', messages: [{ role: 'user', content: 'hi' }], tools };
  // 预热一次，避免把首次 JIT 成本计入结果。
  JSON.stringify(body);

  const start = process.hrtime.bigint();
  let bytes = 0;
  for (let round = 0; round < repeats; round += 1) {
    bytes = JSON.stringify(body).length;
  }
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  const avgMs = ms / repeats;
  return {
    name: '工具 schema 序列化',
    scale: `${toolCount} 个工具`,
    ms: avgMs,
    rate: `${Math.round(bytes / 1024)} KiB/次`,
    note: `${Math.round(bytes / Math.max(avgMs, 1e-6) / 1024)} KiB/s`,
  };
}