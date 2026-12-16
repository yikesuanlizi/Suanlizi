/* 工具条目的「实际内容」提取：命令、退出码、输出。
   运行时把这三样放在不同位置（item.command / arguments.command /
   result.command、item.exitCode / result.exitCode、aggregatedOutput /
   result.stdout|stderr|output），右栏事件详情与运行监控面板都要用同一套
   规则，抽到这里避免两边各写一份。
   — English: one place to read a tool item's real content (command, exit
   code, output); the activity detail and the trace inspector share it. */
import type { ThreadItem } from '../../shared/types.js';

/** 命令行：item.command → arguments.command → result.command。 */
export function toolCommand(item: ThreadItem): string | undefined {
  const direct = item.command?.trim();
  if (direct) return direct;
  for (const [index, holder] of [item.arguments, item.result].entries()) {
    if (typeof holder === 'string' && holder.trim() && index === 0) return holder.trim();
    if (!holder || typeof holder !== 'object') continue;
    const record = holder as Record<string, unknown>;
    for (const key of ['command', 'cmd', 'commandLine', 'script']) {
      const value = record[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
  }
  return undefined;
}

/** 退出码：item.exitCode 或 result.exitCode。 */
export function toolExitCode(item: ThreadItem): number | undefined {
  if (typeof item.exitCode === 'number') return item.exitCode;
  const result = item.result;
  if (result && typeof result === 'object' && typeof (result as Record<string, unknown>).exitCode === 'number') {
    return (result as Record<string, unknown>).exitCode as number;
  }
  return undefined;
}

/** 输出：aggregatedOutput → result 字符串 → result.stdout/stderr/output。 */
export function toolOutput(item: ThreadItem): string | undefined {
  const aggregated = item.aggregatedOutput?.trim();
  if (aggregated) return aggregated;
  const result = item.result;
  if (typeof result === 'string') return result.trim() || undefined;
  if (result && typeof result === 'object') {
    const record = result as Record<string, unknown>;
    const parts = [record.stdout, record.stderr, record.output]
      .filter((value): value is string => typeof value === 'string' && Boolean(value.trim()))
      .map((value) => value.trim());
    if (parts.length > 0) return parts.join('\n');
  }
  return undefined;
}
