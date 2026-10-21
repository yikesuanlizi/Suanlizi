/**
 * 文件用途：把桌面端真正加载的样式拼成一份完整 CSS 文本，
 * 让测试能定位最终生效的守卫段落。
 * styles.css 现在只剩 @import 列表，规则都在它引入的文件里；
 * 而 main.tsx 还在 styles.css 之外单独引了四个样式文件，
 * 两者合起来才是应用里实际生效的那一份。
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

/** 只跟 @import 链读一份入口文件。 */
export function readStyleChain(entry: string): string {
  const out: string[] = [];
  appendChain(entry, new Set(), out);
  return out.join('\n');
}

/**
 * 桌面端应用实际加载的 CSS 顺序（对齐 main.tsx 的导入顺序）：
 *   styles.css 及其 @import 链
 *   → knowledgeBaseVisualization.css
 *   → components/settings/ModelsPage.css
 *   → components/settings/trackCVisual.css
 *   → components/settingsShellVisual.css
 * 只读 styles.css 的链会漏掉后四个文件里的规则（例如 .setGroup 的视觉、
 * .setMainHead 的标题条），断言就会落空。
 * — English: the app's effective stylesheet; styles.css alone misses the
 *   four files main.tsx imports alongside it.
 */
export function readAppStyles(): string {
  const src = resolve(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
  const out: string[] = [];
  appendChain(resolve(src, 'styles.css'), new Set(), out);
  for (const extra of [
    'knowledgeBaseVisualization.css',
    'components/settings/ModelsPage.css',
    'components/settings/trackCVisual.css',
    'components/settingsShellVisual.css',
  ]) {
    appendChain(resolve(src, extra), new Set(), out);
  }
  return out.join('\n');
}
