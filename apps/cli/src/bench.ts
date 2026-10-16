// bench 子命令：离线测量内核热路径，不调用任何模型 provider。
import { runTrimBench } from './benchTrim.js';
import { runTailReadBench } from './benchTailRead.js';
import { benchToolSerialisation } from './benchToolSchema.js';
import { printTable } from './table.js';
import type { BenchRow } from './types.js';

const BENCH_HEADERS = ['场景', '规模', '耗时(ms)', '吞吐', '说明'];

export interface BenchOptions {
  /** 历史规模档位（消息条数）。 */
  turns: number;
  /** 每条消息的目标字符数。 */
  history: number;
  /** rollout 行数。 */
  lines: number;
}

/** 从 argv 选项解析 bench 参数。 */
export function benchOptions(turns: number, history: number, lines: number): BenchOptions {
  return {
    turns: turns > 0 ? turns : 500,
    history: history > 0 ? history : 600,
    lines: lines > 0 ? lines : 20000,
  };
}

/** 执行基准并打印表格。 */
export async function runBench(options: BenchOptions): Promise<BenchRow[]> {
  const sizes = buildSizes(options.turns);
  const rows: BenchRow[] = [];

  // 1. 消息预算裁剪（合成历史，预算取全量一半以强制触发裁剪）
  rows.push(...runTrimBench(sizes, options.history, 0.5));

  // 2. rollout 尾部读取（临时数据目录，2 万行级别）
  const tail = await runTailReadBench(options.lines, 3);
  rows.push(tail.row);

  // 3. 工具 schema 序列化
  rows.push(benchToolSerialisation(24, 200));
  rows.push(benchToolSerialisation(64, 200));

  console.log('Suanlizi 内核基准（纯本地 CPU，不联网、不需要 API key）');
  console.log('');
  printTable(
    BENCH_HEADERS,
    rows.map((row) => [row.name, row.scale, row.ms.toFixed(2), row.rate, row.note]),
  );
  console.log('');
  console.log(`临时目录已清理；rollout 尾部读取基于 ${tail.lines} 行合成数据，返回最近 ${tail.returned} 条。`);
  return rows;
}

/** 生成递增的历史规模档位，最后一档等于 turns。 */
function buildSizes(turns: number): number[] {
  const base = [50, 100, 200, 400, 800];
  return base.filter((size) => size < turns).concat(turns);
}