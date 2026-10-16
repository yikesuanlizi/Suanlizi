// 极简 argv 解析：不引入依赖，只支持 --key value / --key=value / --flag / 位置参数。
import type { ParsedArgs } from './types.js';

/** 解析命令行参数。未知选项一律视为带值选项，解析不出值时置为 true。 */
export function parseArgv(argv: string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags = new Map<string, string | true>();

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith('--')) {
      positionals.push(token);
      continue;
    }
    const body = token.slice(2);
    const eq = body.indexOf('=');
    if (eq >= 0) {
      flags.set(body.slice(0, eq), body.slice(eq + 1));
      continue;
    }
    const next = argv[index + 1];
    if (next !== undefined && !next.startsWith('--')) {
      flags.set(body, next);
      index += 1;
    } else {
      flags.set(body, true);
    }
  }

  return { positionals, flags };
}

/** 读取整型选项，缺失或非法时返回默认值。 */
export function readInt(flags: Map<string, string | true>, key: string, fallback: number): number {
  const raw = flags.get(key);
  if (raw === undefined || raw === true) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}