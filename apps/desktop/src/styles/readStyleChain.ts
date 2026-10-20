/**
 * 文件用途：把桌面端样式入口（styles.css）及其 @import 链拼成一份完整 CSS 文本，
 * 让测试能定位最终生效的守卫段落。styles.css 现在只剩 @import 列表，
 * 直接读它拿不到任何规则。
 * 业务归属：桌面客户端视觉系统测试基建。
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const IMPORT_PATTERN = /@import\s+(?:url\(\s*)?["']([^"')]+)["']\s*\)?\s*;/g;

/**
 * 按 CSS 语义拼接：被 @import 的内容排在引入方自身规则之前，
 * 外部包（tailwindcss）没有本地文件，跳过。
 */
function appendChain(file: string, seen: Set<string>, out: string[]): void {
  const abs = resolve(file);
  if (seen.has(abs)) return;
  seen.add(abs);

  const text = readFileSync(abs, 'utf-8').replace(/\r\n/g, '\n');
  const dir = dirname(abs);
  const imported: string[] = [];
  for (const match of text.matchAll(IMPORT_PATTERN)) {
    const spec = match[1];
    if (!spec.startsWith('.')) continue;
    imported.push(resolve(dir, spec));
  }

  for (const dependency of imported) appendChain(dependency, seen, out);
  out.push(text.replace(IMPORT_PATTERN, ''));
}

export function readStyleChain(entry: string): string {
  const out: string[] = [];
  appendChain(entry, new Set(), out);
  return out.join('\n');
}
