// 运行数据目录解析：与 API 层 resolveAppDataRoot 保持一致。
// 优先级 SUANLIZI_DATA_DIR > SUANLIZI_PORTABLE_DATA_DIR > <repo>/app-data。
// 禁止在仓库内生成 .nexus/ 或 .suanlizi/ 目录。
import * as path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';

/** 从当前目录向上查找仓库根：含 workspaces 声明或 pnpm-workspace 的那一层。 */
function findRepoRoot(from: string = process.cwd()): string | null {
  let current = path.resolve(from);
  for (let depth = 0; depth < 8; depth += 1) {
    const manifest = path.join(current, 'package.json');
    // 只认工作区根：apps/cli 自己也有 package.json，停在它上面会把
    // app-data 落到 apps/cli/ 下，与 API 层的解析结果不一致。
    if (existsSync(manifest)) {
      try {
        const parsed = JSON.parse(readFileSync(manifest, 'utf-8')) as {
          workspaces?: unknown;
          main?: unknown;
        };
        if (parsed.workspaces !== undefined || typeof parsed.main === 'string') return current;
      } catch {
        // 解析失败就继续向上找。
      }
    }
    if (existsSync(path.join(current, 'pnpm-workspace.yaml'))) return current;
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

/**
 * 解析数据目录。
 * 注意：@suanlizi/model-gateway 在模块加载期读取该环境变量，
 * 因此必须在 import 它之前调用（见 index.ts 的动态 import）。
 */
export function resolveDataDir(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.SUANLIZI_DATA_DIR?.trim();
  if (configured) return path.resolve(configured);
  const portable = env.SUANLIZI_PORTABLE_DATA_DIR?.trim();
  if (portable) return path.resolve(portable);
  return path.join(findRepoRoot() ?? process.cwd(), 'app-data');
}