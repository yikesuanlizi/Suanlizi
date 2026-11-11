// 把宣传页打包成单个 HTML 文件：内联 CSS、three、gsap 与全部模块。
// 产物 promo/suanlizi-promo.html 可以直接双击打开（file:// 下 ES Module 会被 CORS 拦，所以这里要转成普通脚本）。
//
// 用法：node promo/build-standalone.mjs

import { readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const read = (p) => readFile(resolve(ROOT, p), 'utf8');

/** 去掉 import / export 关键字，让模块能拼进同一个作用域。 */
function stripModuleSyntax(code) {
  return code
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?[ \t]*$/gm, '')
    .replace(/^export\s+(const|let|var|function|class|async\s+function)\s/gm, '$1 ')
    .replace(/^export\s*\{[^}]*\}\s*;?[ \t]*$/gm, '');
}

/** three 是单文件 ESM，末尾一条 export 语句，转成 IIFE 返回对象挂到 window.THREE。 */
function bundleThree(source) {
  const marker = '\nexport {';
  const at = source.lastIndexOf(marker);
  if (at < 0) throw new Error('没找到 three 的 export 语句');
  const body = source.slice(0, at);
  // marker 末尾的 '{' 也要保留，所以少切一个字符
  const stmt = source.slice(at + marker.length - 1); // "{ A, B, ... };"
  if (/ as /.test(stmt)) throw new Error('three 导出含别名，需要单独处理');
  return `window.THREE = (function () {\n${body}\nreturn ${stmt}\n})();`;
}

const [html, css, three, gsap, scrollTrigger] = await Promise.all([
  read('index.html'),
  read('assets/styles.css'),
  read('vendor/three.module.js'),
  read('vendor/gsap/umd/gsap.js'),
  read('vendor/gsap/umd/ScrollTrigger.js'),
]);

// 依赖顺序：常量 → 形状 → 2D 特效 → 3D 舞台 → 入口
const modules = [
  'scripts/data/views.js',
  'scripts/gl/shapes.js',
  'scripts/fx/canvas-fx.js',
  'scripts/gl/stage.js',
  'scripts/main.js',
];
const sources = await Promise.all(modules.map(read));

const app = `(function () {\n${sources.map(stripModuleSyntax).join('\n')}\n})();`;

// 内联脚本里出现 </script> 会提前闭合标签
const safe = (s) => s.replace(/<\/script>/gi, '<\\/script>');

// 注意：替换串必须用函数形式返回。String.replace 的字符串替换会把 $$ 当成
// 字面 $、把 $& 当成匹配内容，源码里恰好有 `const $$ =` 和 `${...}` 模板串，
// 用字符串替换会被吃掉一部分代码。
let out = html
  .replace(
    /<link rel="stylesheet" href="\.\/assets\/styles\.css" \/>/,
    () => `<style>\n${css}\n</style>`,
  )
  .replace(/<script type="module" src="\.\/scripts\/main\.js"><\/script>/, () =>
    [
      `<script>${safe(bundleThree(three))}</script>`,
      `<script>${safe(gsap)}</script>`,
      `<script>${safe(scrollTrigger)}</script>`,
      `<script>${safe(app)}</script>`,
    ].join('\n'),
  );

if (out.includes('type="module"') || out.includes('assets/styles.css')) {
  throw new Error('内联替换没生效，检查 index.html 里的标签写法');
}

const target = resolve(ROOT, 'suanlizi-promo.html');
await writeFile(target, out, 'utf8');

const kb = (Buffer.byteLength(out, 'utf8') / 1024).toFixed(0);
console.log(`已生成 ${target}  (${kb} KB)`);
