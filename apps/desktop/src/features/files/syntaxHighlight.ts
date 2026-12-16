/**
 * 文件预览的语法高亮（VSCode 风格）。
 *
 * 用户原话：「这个文件预览显示的字实在是有点小，我也希望加上 vscode 风格多彩颜色字体。」
 *
 * 选 highlight.js 而不是 shiki：
 * - shiki 要走异步加载 + TextMate 语法，首屏得等；预览是同步渲染的。
 * - highlight.js 的 token 类名（hljs-keyword / hljs-string …）能直接映射到
 *   VSCode Light+ / Dark+ 的取色表，主题跟随 appShell 的 `.theme-dark` 即可，
 *   不用为明暗各引一份主题 CSS（那两份规则还会和预览底色打架）。
 * - 只注册真正会用到的语言，避免把 190 个语法包打进 bundle。
 *
 * 安全：highlight.js 会转义 HTML，`dangerouslySetInnerHTML` 拿到的是
 * 它生成的 span 结构，源码里的 `<script>` 不会变成标签。
 */
import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import csharp from 'highlight.js/lib/languages/csharp';
import css from 'highlight.js/lib/languages/css';
import dart from 'highlight.js/lib/languages/dart';
import diff from 'highlight.js/lib/languages/diff';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import go from 'highlight.js/lib/languages/go';
import ini from 'highlight.js/lib/languages/ini';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import kotlin from 'highlight.js/lib/languages/kotlin';
import lua from 'highlight.js/lib/languages/lua';
import makefile from 'highlight.js/lib/languages/makefile';
import markdown from 'highlight.js/lib/languages/markdown';
import php from 'highlight.js/lib/languages/php';
import python from 'highlight.js/lib/languages/python';
import ruby from 'highlight.js/lib/languages/ruby';
import rust from 'highlight.js/lib/languages/rust';
import sql from 'highlight.js/lib/languages/sql';
import swift from 'highlight.js/lib/languages/swift';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';

const LANGUAGES: Record<string, Parameters<typeof hljs.registerLanguage>[1]> = {
  bash,
  c,
  cpp,
  csharp,
  css,
  dart,
  diff,
  dockerfile,
  go,
  ini,
  java,
  javascript,
  json,
  kotlin,
  lua,
  makefile,
  markdown,
  php,
  python,
  ruby,
  rust,
  sql,
  swift,
  typescript,
  xml,
  yaml,
};

let registered = false;

function ensureRegistered(): void {
  if (registered) return;
  for (const [name, definition] of Object.entries(LANGUAGES)) {
    hljs.registerLanguage(name, definition);
  }
  registered = true;
}

/** 扩展名 → highlight.js 语言 id。未列出的一律不猜，走纯文本。 */
const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  json: 'json',
  jsonc: 'json',
  css: 'css',
  scss: 'css',
  less: 'css',
  html: 'xml',
  htm: 'xml',
  xml: 'xml',
  svg: 'xml',
  vue: 'xml',
  md: 'markdown',
  markdown: 'markdown',
  mdx: 'markdown',
  py: 'python',
  pyw: 'python',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  yml: 'yaml',
  yaml: 'yaml',
  toml: 'ini',
  ini: 'ini',
  cfg: 'ini',
  conf: 'ini',
  env: 'ini',
  sql: 'sql',
  go: 'go',
  rs: 'rust',
  java: 'java',
  kt: 'kotlin',
  kts: 'kotlin',
  c: 'c',
  h: 'c',
  cc: 'cpp',
  cpp: 'cpp',
  cxx: 'cpp',
  hpp: 'cpp',
  cs: 'csharp',
  php: 'php',
  rb: 'ruby',
  swift: 'swift',
  lua: 'lua',
  dart: 'dart',
  diff: 'diff',
  patch: 'diff',
};

/** 无扩展名但一眼能认的文件。 */
const LANGUAGE_BY_FILENAME: Record<string, string> = {
  dockerfile: 'dockerfile',
  makefile: 'makefile',
  gnumakefile: 'makefile',
  '.gitignore': 'bash',
  '.gitattributes': 'ini',
  '.npmrc': 'ini',
  '.editorconfig': 'ini',
  '.env': 'ini',
};

/** 按文件名推断语言 id；推断不出来返回 null（渲染成纯文本）。 */
export function languageForFileName(fileName: string): string | null {
  const base = (fileName ?? '').trim().replace(/\\/g, '/').split('/').pop() ?? '';
  if (!base) return null;
  const lower = base.toLowerCase();
  if (LANGUAGE_BY_FILENAME[lower]) return LANGUAGE_BY_FILENAME[lower];
  // .env.local / .env.production 这类
  if (lower.startsWith('.env')) return 'ini';
  const dot = lower.lastIndexOf('.');
  if (dot < 0 || dot === lower.length - 1) return null;
  return LANGUAGE_BY_EXTENSION[lower.slice(dot + 1)] ?? null;
}

export interface HighlightedCode {
  html: string;
  language: string | null;
}

/** 把源码转成高亮 HTML。语言未知或高亮失败时退回转义后的纯文本。 */
export function highlightCode(code: string, language: string | null): HighlightedCode {
  ensureRegistered();
  const resolved = language && hljs.getLanguage(language) ? language : null;
  if (!resolved) return { html: escapeHtml(code), language: null };
  try {
    return { html: hljs.highlight(code, { language: resolved, ignoreIllegals: true }).value, language: resolved };
  } catch {
    return { html: escapeHtml(code), language: null };
  }
}

/** ReactMarkdown 的 fenced code 给的是 `language-xxx` 类名，转成 hljs 的语言 id。 */
export function languageFromClassName(className: string | undefined): string | null {
  const match = /language-([\w+-]+)/.exec(className ?? '');
  if (!match) return null;
  const raw = match[1].toLowerCase();
  const alias: Record<string, string> = {
    js: 'javascript',
    ts: 'typescript',
    py: 'python',
    sh: 'bash',
    shell: 'bash',
    yml: 'yaml',
    md: 'markdown',
    html: 'xml',
    svg: 'xml',
    cxx: 'cpp',
    'c++': 'cpp',
    'c#': 'csharp',
    'objective-c': 'c',
  };
  return alias[raw] ?? raw;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
