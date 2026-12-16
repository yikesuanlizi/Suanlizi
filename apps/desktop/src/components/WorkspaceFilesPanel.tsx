import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Locale } from '../config/config.js';
import { formatTimestamp } from '../shared/i18n.js';
import type { WorkspaceFileEntry, WorkspaceFilePreview } from '../shared/types.js';
import { highlightCode, languageForFileName, languageFromClassName } from '../features/files/syntaxHighlight.js';
import { Icon, type IconName } from './Icon.js';

interface TreeRow {
  depth: number;
  entry: WorkspaceFileEntry;
}

type WorkspacePreviewMode = 'rendered' | 'source';

const FILE_TYPE_ALIASES: Record<string, string> = {
  py: 'python python3 flask django fastapi',
  pyw: 'python python3',
  go: 'go golang',
  java: 'java jvm spring',
  kt: 'kotlin android',
  kts: 'kotlin gradle',
  js: 'javascript node nodejs',
  jsx: 'javascript react',
  ts: 'typescript',
  tsx: 'typescript react',
  html: 'html markup web',
  htm: 'html markup web',
  css: 'css stylesheet',
  scss: 'sass scss stylesheet',
  rs: 'rust cargo',
  c: 'c c-language',
  h: 'c header',
  cpp: 'c++ cpp',
  hpp: 'c++ cpp header',
  sh: 'shell bash zsh',
  bash: 'shell bash',
  ps1: 'powershell shell',
  sql: 'sql database query',
  dockerfile: 'docker container',
  csv: 'excel spreadsheet sheet table office 表格 电子表格',
  doc: 'word document office 文档',
  docx: 'word document office 文档',
  odp: 'powerpoint presentation slides office 演示 幻灯片',
  ods: 'excel spreadsheet sheet table office 表格 电子表格',
  odt: 'word document office 文档',
  pdf: 'pdf document report paper 报告 文档',
  ppt: 'powerpoint presentation slides office 演示 幻灯片',
  pptx: 'powerpoint presentation slides office 演示 幻灯片',
  rtf: 'word document office 文档',
  xls: 'excel spreadsheet sheet table office 表格 电子表格',
  xlsx: 'excel spreadsheet sheet table office 表格 电子表格',
};

for (const extension of ['apng', 'avif', 'bmp', 'gif', 'ico', 'jpg', 'jpeg', 'png', 'svg', 'webp']) {
  FILE_TYPE_ALIASES[extension] = `image picture photo ${extension} 图片 图像 照片`;
}

function workspaceFileIcon(entry: WorkspaceFileEntry, opened: boolean): { name: IconName; className: string } {
  if (entry.kind === 'directory') {
    return { name: opened ? 'folderOpen' : 'folder', className: 'workspaceFileIcon folder' };
  }

  const fileName = entry.name.toLowerCase();
  const extension = (entry.extension || fileName.split('.').pop() || '').toLowerCase();
  if (fileName === 'package.json' || fileName === 'package-lock.json' || fileName === 'npm-shrinkwrap.json' || fileName === '.npmrc') {
    return { name: 'fileNpm', className: 'workspaceFileIcon language-npm' };
  }
  if (fileName.startsWith('.git') || fileName === 'gitattributes' || fileName === 'gitmodules') {
    return { name: 'fileGit', className: 'workspaceFileIcon language-git' };
  }
  if (fileName === 'dockerfile' || extension === 'dockerfile') return { name: 'fileDocker', className: 'workspaceFileIcon code language-docker' };
  if (['py', 'pyw'].includes(extension)) return { name: 'filePython', className: 'workspaceFileIcon code language-python' };
  if (extension === 'go') return { name: 'fileGo', className: 'workspaceFileIcon code language-go' };
  if (extension === 'java') return { name: 'fileJava', className: 'workspaceFileIcon code language-java' };
  if (['js', 'mjs', 'cjs'].includes(extension)) return { name: 'fileJavaScript', className: 'workspaceFileIcon code language-javascript' };
  if (['jsx', 'tsx'].includes(extension)) return { name: 'fileReact', className: 'workspaceFileIcon code language-react' };
  if (extension === 'ts') return { name: 'fileTypeScript', className: 'workspaceFileIcon code language-typescript' };
  if (extension === 'vue') return { name: 'fileVue', className: 'workspaceFileIcon code language-vue' };
  if (['html', 'htm'].includes(extension)) return { name: 'fileHtml', className: 'workspaceFileIcon code language-html' };
  if (['css', 'scss', 'less'].includes(extension)) return { name: 'fileCss', className: 'workspaceFileIcon code language-css' };
  if (extension === 'rs') return { name: 'fileRust', className: 'workspaceFileIcon code language-rust' };
  if (extension === 'php') return { name: 'filePhp', className: 'workspaceFileIcon code language-php' };
  if (['c', 'h'].includes(extension)) return { name: 'fileC', className: 'workspaceFileIcon code language-c' };
  if (['cpp', 'hpp'].includes(extension)) return { name: 'fileCode', className: 'workspaceFileIcon code language-cpp' };
  if (['sh', 'bash', 'zsh', 'bat', 'ps1'].includes(extension)) return { name: 'fileShell', className: 'workspaceFileIcon code language-shell' };
  if (extension === 'sql') return { name: 'fileSql', className: 'workspaceFileIcon code language-sql' };
  if (['json', 'jsonc', 'json5', 'yaml', 'yml', 'toml', 'ini', 'env'].includes(extension) || fileName.startsWith('.env') || fileName.includes('config.')) {
    return { name: 'fileJson', className: 'workspaceFileIcon config' };
  }
  if (['ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'css', 'scss', 'less', 'html', 'htm', 'vue', 'svelte', 'astro', 'py', 'pyw', 'go', 'rs', 'java', 'kt', 'kts', 'c', 'cpp', 'h', 'hpp', 'sh', 'bash', 'zsh', 'bat', 'ps1', 'sql'].includes(extension)) {
    return { name: 'fileCode', className: 'workspaceFileIcon code' };
  }
  if (['md', 'mdx'].includes(extension) || fileName.startsWith('readme')) {
    return { name: 'fileMarkdown', className: 'workspaceFileIcon text language-markdown' };
  }
  if (['txt', 'log', 'rst', 'rtf'].includes(extension)) {
    return { name: 'fileText', className: 'workspaceFileIcon text' };
  }
  if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'avif', 'bmp', 'ico', 'apng'].includes(extension)) {
    return { name: 'fileImage', className: 'workspaceFileIcon image' };
  }
  if (extension === 'pdf') return { name: 'filePdf', className: 'workspaceFileIcon pdf' };
  if (['csv', 'xls', 'xlsx', 'ods', 'numbers'].includes(extension)) return { name: 'fileSpreadsheet', className: 'workspaceFileIcon spreadsheet' };
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(extension)) return { name: 'fileArchive', className: 'workspaceFileIcon archive' };
  if (['doc', 'docx', 'odt', 'ppt', 'pptx', 'odp'].includes(extension)) return { name: 'fileText', className: 'workspaceFileIcon office' };
  return { name: 'file', className: 'workspaceFileIcon generic' };
}

function formatBytes(value: number): string {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  const data = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? 'Request failed');
  return data;
}

function entryMatchesFilter(entry: WorkspaceFileEntry, query: string): boolean {
  if (!query) return true;
  const extension = entry.extension ? `.${entry.extension}\n${entry.extension}` : '';
  const aliases = entry.extension ? FILE_TYPE_ALIASES[entry.extension] ?? '' : '';
  return `${entry.name}\n${entry.path}\n${extension}\n${aliases}`.toLowerCase().includes(query);
}

function entryHasMatchingDescendant(entriesByPath: Record<string, WorkspaceFileEntry[]>, query: string, parent: string): boolean {
  for (const entry of entriesByPath[parent] ?? []) {
    if (entryMatchesFilter(entry, query)) return true;
    if (entry.kind === 'directory' && entryHasMatchingDescendant(entriesByPath, query, entry.path)) return true;
  }
  return false;
}

function flattenTree(entriesByPath: Record<string, WorkspaceFileEntry[]>, expanded: Set<string>, filter: string, parent = '', depth = 0): TreeRow[] {
  const query = filter.trim().toLowerCase();
  const rows: TreeRow[] = [];
  for (const entry of entriesByPath[parent] ?? []) {
    const matches = entryMatchesFilter(entry, query);
    const hasMatchingDescendant = query && entry.kind === 'directory' && entryHasMatchingDescendant(entriesByPath, query, entry.path);
    if (matches || hasMatchingDescendant) rows.push({ depth, entry });
    if (entry.kind === 'directory' && expanded.has(entry.path)) rows.push(...flattenTree(entriesByPath, expanded, filter, entry.path, depth + 1));
  }
  return rows;
}

export type WorkspaceTreeTargetKind = 'file' | 'directory';

export function workspaceRelativePathForTree(inputPath: string, workspaceRoot: string): string {
  const normalizedPath = inputPath.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+$/, '');
  const normalizedRoot = workspaceRoot.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+$/, '');
  const pathLower = normalizedPath.toLowerCase();
  const rootLower = normalizedRoot.toLowerCase();

  if (normalizedRoot && (pathLower === rootLower || pathLower.startsWith(`${rootLower}/`))) {
    return normalizedPath.slice(normalizedRoot.length).replace(/^\/+/, '');
  }

  return normalizedPath;
}

export function workspaceDirectoryChainForTarget(relativePath: string, targetKind: WorkspaceTreeTargetKind): string[] {
  const normalizedPath = relativePath.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+$/, '');
  const directoryPath = targetKind === 'directory'
    ? normalizedPath
    : normalizedPath.includes('/')
      ? normalizedPath.slice(0, normalizedPath.lastIndexOf('/'))
      : '';
  const parts = directoryPath.split('/').filter(Boolean);
  const chain = [''];

  for (let index = 1; index <= parts.length; index += 1) {
    chain.push(parts.slice(0, index).join('/'));
  }

  return chain;
}

export function workspaceFileRowTitle(entry: Pick<WorkspaceFileEntry, 'name' | 'path'>, workspaceRoot: string): string {
  const rawPath = entry.path || entry.name;
  const normalizedRoot = workspaceRoot.replace(/[\\/]+$/, '');
  if (!normalizedRoot) return rawPath;

  const normalizedRawPath = rawPath.replace(/^[\\/]+/, '');
  const rawPathForCompare = normalizedRawPath.replace(/\\/g, '/').toLowerCase();
  const rootForCompare = normalizedRoot.replace(/\\/g, '/').toLowerCase();
  if (rawPathForCompare === rootForCompare || rawPathForCompare.startsWith(`${rootForCompare}/`)) {
    return normalizedRawPath;
  }

  const separator = normalizedRoot.includes('\\') ? '\\' : '/';
  return `${normalizedRoot}${separator}${normalizedRawPath.replace(/[\\/]/g, separator)}`;
}

export function workspacePreviewCopyPath(preview: Pick<WorkspaceFilePreview, 'name' | 'path'>, workspaceRoot: string): string {
  return workspaceFileRowTitle(preview, workspaceRoot);
}

export function workspacePreviewBreadcrumb(preview: Pick<WorkspaceFilePreview, 'name' | 'path'>, workspaceRoot: string): string {
  const normalizedRoot = workspaceRoot.replace(/[\\/]+$/, '');
  const rootName = normalizedRoot.split(/[\\/]/).filter(Boolean).at(-1) ?? normalizedRoot;
  const relativePath = workspaceRelativePathForTree(preview.path || preview.name, workspaceRoot);
  const parts = relativePath.split(/[\\/]/).filter(Boolean);
  return [rootName, ...parts].filter(Boolean).join(' > ');
}

/* 文件面板不再有内部的多文件 tab 条：多文件由顶部标签条承担
   （每个打开的文件是标签条上的一枚 files:<路径> 标签）。
   用户反馈：面板内部不必再套一层 tab。
   — Chinese: no inner file-tab strip; the top strip holds one tab per file. */

/** 地址过长时从中间省略：两端都留着（用户要求「地址太长就隐藏中间」）。 */
function middleTruncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = Math.ceil((max - 1) / 2);
  const tail = Math.floor((max - 1) / 2);
  return `${text.slice(0, head)}…${text.slice(text.length - tail)}`;
}

/** 文件 tab 的标题：取文件名（不含目录）。 */
function workspaceFileTabName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;
}

export function workspaceHtmlPreviewDocument(html: string, theme: 'light' | 'dark' = 'light'): string {
  const dark = theme === 'dark';
  const previewBackground = dark ? '#17191c' : '#ffffff';
  const previewText = dark ? '#eceff2' : '#0f172a';
  const previewStyle = `<style data-suanlizi-preview-style>
html,
body {
  box-sizing: border-box !important;
  width: 100% !important;
  min-width: 0 !important;
  max-width: 100% !important;
  margin: 0 !important;
  overflow: auto !important;
  background: ${previewBackground} !important;
  color: ${previewText} !important;
}
*,
*::before,
*::after {
  box-sizing: border-box !important;
  max-width: 100% !important;
}
img,
video,
canvas,
svg,
iframe {
  max-width: 100% !important;
}
table,
pre,
code {
  max-width: 100% !important;
  overflow: auto !important;
  white-space: pre-wrap !important;
  word-break: break-word !important;
}
</style>`;

  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, `${previewStyle}</head>`);
  if (/<html\b/i.test(html)) return html.replace(/<html([^>]*)>/i, `<html$1><head>${previewStyle}</head>`);
  return `<!doctype html><html><head>${previewStyle}</head><body>${html}</body></html>`;
}

function workspaceSupportsDualPreview(preview: WorkspaceFilePreview): boolean {
  return preview.previewType === 'markdown' || preview.previewType === 'html';
}

function workspaceDefaultPreviewMode(preview: WorkspaceFilePreview): WorkspacePreviewMode {
  return workspaceSupportsDualPreview(preview) ? 'rendered' : 'source';
}

function renderSourcePreview(preview: WorkspaceFilePreview, text: string): React.ReactNode {
  // 源码视图走语法高亮：用户要「vscode 风格多彩颜色」。
  // 语言按扩展名推断，推断不出来就退回纯文本（highlightCode 内部已转义）。
  const highlighted = highlightCode(text, languageForFileName(preview.name || preview.path));
  const truncated = preview.truncated ? '\n\n... truncated' : '';
  return (
    <pre className={`workspaceSourcePreview${highlighted.language ? ' hljs' : ''}`}>
      <code
        className={highlighted.language ? `language-${highlighted.language}` : undefined}
        // highlight.js 的输出只含它自己生成的 span，源码已转义，不会注入标签。
        dangerouslySetInnerHTML={{ __html: highlighted.html + escapeForHtml(truncated) }}
      />
    </pre>
  );
}

/** 预览里的固定文案也要转义，避免和 dangerouslySetInnerHTML 拼接时出问题。 */
function escapeForHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Markdown 渲染里的围栏代码块：同样上色，行内代码保持原样。 */
function previewMarkdownCode({ className, children }: { className?: string; children?: React.ReactNode }): React.ReactNode {
  const language = languageFromClassName(className);
  const raw = String(children ?? '').replace(/\n$/, '');
  if (!language && !className) {
    // 行内代码：没有 language- 类名。
    return <code>{children}</code>;
  }
  const highlighted = highlightCode(raw, language);
  return (
    <code
      className={`hljs${highlighted.language ? ` language-${highlighted.language}` : ''}`}
      dangerouslySetInnerHTML={{ __html: highlighted.html }}
    />
  );
}

function renderPreviewContent(preview: WorkspaceFilePreview, locale: Locale, previewMode: WorkspacePreviewMode): React.ReactNode {
  if (preview.previewType === 'image' && preview.rawUrl) {
    return (
      <div className="workspaceImagePreview">
        <img src={preview.rawUrl} alt={preview.name} />
      </div>
    );
  }

  if (preview.previewType === 'pdf' && preview.rawUrl) {
    return <iframe className="workspacePdfPreview" src={preview.rawUrl} title={preview.name} />;
  }

  if (preview.previewType === 'markdown') {
    if (previewMode === 'source') return renderSourcePreview(preview, preview.text);
    return (
      <div className="workspaceMarkdownPreview workspaceRenderedPreview">
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ code: previewMarkdownCode }}>{`${preview.text}${preview.truncated ? '\n\n... truncated' : ''}`}</ReactMarkdown>
      </div>
    );
  }

  if (preview.previewType === 'html') {
    if (previewMode === 'source') return renderSourcePreview(preview, preview.text);
    const theme = typeof document !== 'undefined' && (document.documentElement.dataset.suanliziTheme === 'dark' || document.querySelector('.appShell.theme-dark')) ? 'dark' : 'light';
    return <iframe className="workspaceHtmlPreview workspaceRenderedPreview" sandbox="" srcDoc={workspaceHtmlPreviewDocument(preview.text, theme)} title={`${preview.name} rendered preview`} />;
  }

  if (preview.previewType === 'office') {
    return (
      <pre className="workspaceOfficePreview workspaceSourcePreview">
        {preview.text || (locale === 'zh' ? '未能抽取可预览文本。' : 'No previewable text extracted.')}
      </pre>
    );
  }

  if (preview.binary) {
    return <p>{locale === 'zh' ? '该文件不是可预览的文本文件。' : 'This file is not previewable text.'}</p>;
  }

  return renderSourcePreview(preview, preview.text);
}

export interface ExternalPreviewRequest {
  path: string;
  /** 所属线程；线程切换时禁止复用旧线程的预览请求。 */
  threadId?: string;
  pin?: boolean;
  openedBy?: 'user' | 'agent';
  /** 用于触发同一文件的重复请求 — 每次自增的序号 */
  // — Chinese: used to trigger repeated requests for the same file — an incrementing sequence
  nonce?: number;
}

interface WorkspaceFileContextMenuState {
  entry: WorkspaceFileEntry;
  x: number;
  y: number;
}

function workspaceAbsolutePathForEntry(entry: WorkspaceFileEntry, workspaceRoot: string): string {
  const rawPath = (entry.path || entry.name).replace(/^[\\/]+/, '');
  const root = workspaceRoot.replace(/[\\/]+$/, '');
  const normalizedRaw = rawPath.replace(/\\/g, '/').toLowerCase();
  const normalizedRoot = root.replace(/\\/g, '/').toLowerCase();
  if (normalizedRoot && (normalizedRaw === normalizedRoot || normalizedRaw.startsWith(`${normalizedRoot}/`))) {
    return rawPath.replace(/\//g, root.includes('\\') ? '\\' : '/');
  }
  if (/^(?:[A-Za-z]:[\\/]|\\\\|\/)/.test(entry.path || '')) return entry.path;
  if (!root) return rawPath;
  const separator = workspaceRoot.includes('\\') ? '\\' : '/';
  return `${root || separator}${root ? separator : ''}${rawPath.replace(/[\\/]/g, separator)}`;
}

function workspaceDirectoryForEntry(entry: WorkspaceFileEntry, workspaceRoot: string): string {
  const absolute = workspaceAbsolutePathForEntry(entry, workspaceRoot);
  if (entry.kind === 'directory') return absolute;
  const separatorIndex = Math.max(absolute.lastIndexOf('/'), absolute.lastIndexOf('\\'));
  return separatorIndex > 0 ? absolute.slice(0, separatorIndex) : workspaceRoot;
}

function workspaceEntryIsHtml(entry: WorkspaceFileEntry): boolean {
  const extension = (entry.extension || entry.name.split('.').at(-1) || '').toLowerCase();
  return extension === 'html' || extension === 'htm';
}

export function WorkspaceFilesPanel({
  locale,
  workspaceRoot,
  externalPreviewRequest,
  activeFilePath,
  fileTabPaths,
  onSelectFileTab,
  onCloseFileTab,
  onSelectFile,
  onOpenFileTab,
  onOpenTerminalAt,
  onOpenSystemLocation,
  onOpenHtmlInBrowser,
  onAddFileToConversation,
  refreshKey = 0,
}: {
  locale: Locale;
  workspaceRoot: string;
  /** 外部预览请求 — 从对话条目点击"预览"时传入，自动加载该文件 */
  // — Chinese: external preview request — passed in when clicking "preview" from a chat item
  externalPreviewRequest?: ExternalPreviewRequest | null;
  /** 当前文件标签所预览的文件路径。标签是权威来源，面板只照着显示。 */
  // — Chinese: the path the active file tab previews; the tab is the source of truth.
  activeFilePath?: string;
  /** 已打开的文件标签（文件面板自己那一行里的 tab）。
   *  文件标签不再出现在顶部的动态导航条上，改由这里承载（用户要求：
   *  第一行放多个文件 tab，横跨在预览列与文件树列上方）。 */
  fileTabPaths?: readonly string[];
  /** 切到某个文件标签。 */
  onSelectFileTab?(path: string): void;
  /** 关掉某个文件标签。 */
  onCloseFileTab?(path: string): void;
  /** 单击一个文件：把当前标签的预览换成这个文件（标签随之改名）。 */
  // — Chinese: a single click replaces the current tab's preview.
  onSelectFile?(path: string | null): void;
  /** 双击一个文件：在顶部标签条上新建一枚文件标签。 */
  // — Chinese: a double click opens a new file tab on the top strip.
  onOpenFileTab?(path: string): void;
  onOpenTerminalAt?(directory: string): void;
  onOpenSystemLocation?(path: string): void;
  onOpenHtmlInBrowser?(path: string): void;
  onAddFileToConversation?(path: string): void;
  /** 文件变更时递增。面板据此重载根目录，让新建/写入后的文件立刻出现。 */
  refreshKey?: number;
}) {
  const [entriesByPath, setEntriesByPath] = useState<Record<string, WorkspaceFileEntry[]>>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set(['']));
  const [filter, setFilter] = useState('');
  const [preview, setPreview] = useState<WorkspaceFilePreview | null>(null);
  const [previewMode, setPreviewMode] = useState<WorkspacePreviewMode>('source');
  const [copiedPreviewContent, setCopiedPreviewContent] = useState(false);
  const [loadingPaths, setLoadingPaths] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [revealedPath, setRevealedPath] = useState<{ path: string; nonce: number } | null>(null);
  const [spotlightPath, setSpotlightPath] = useState('');
  const [contextMenu, setContextMenu] = useState<WorkspaceFileContextMenuState | null>(null);
  /* 文件名上的右键菜单（复制地址 / 复制名字 / 关闭预览）。 */
  const [previewMenu, setPreviewMenu] = useState<{ preview: WorkspaceFilePreview; x: number; y: number } | null>(null);
  // 文件树宽度百分比从 localStorage 读取。右栏统一到 602px 之后，28% 只剩
  // 168px（比 180px 的下限还窄），中文文件名全被截断，这里抬到 35%。
  // — English: with the unified 602px pane, 28% falls under the tree's own
  // min width; 35% keeps the tree readable.
  const [treeWidth, setTreeWidth] = useState(() => {
    const stored = Number(localStorage.getItem('suanlizi.fileTreeWidth') ?? 0);
    return stored >= 15 && stored <= 60 ? stored : 31;
  });
  /* 文件树收起状态单独持久化：收起后只留预览列，避免右栏被树占满。 */
  const [treeCollapsed, setTreeCollapsed] = useState(() => localStorage.getItem('suanlizi.fileTreeCollapsed') === '1');
  const lastRefreshKeyRef = useRef(refreshKey);
  const bodyRef = useRef<HTMLDivElement>(null);

  /* Agent 写入文件后刷新根目录：这样新建/改名的文件会立刻出现在树里，
     同时顶部重新闪一下「读取中」，而不是等用户手动切目录。 */
  useEffect(() => {
    if (lastRefreshKeyRef.current === refreshKey) return;
    lastRefreshKeyRef.current = refreshKey;
    setReloadKey((current) => current + 1);
  }, [refreshKey]);

  function toggleFileTree(): void {
    setTreeCollapsed((current) => {
      const next = !current;
      try {
        localStorage.setItem('suanlizi.fileTreeCollapsed', next ? '1' : '0');
      } catch {
        // 存储失败时仍然保持本次会话的折叠状态。
      }
      return next;
    });
  }
  const fileRowRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const revealNonceRef = useRef(0);
  const copyPreviewPathTimerRef = useRef<number | undefined>(undefined);
  const copyPreviewContentTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    setEntriesByPath({});
    setExpanded(new Set(['']));
    setPreview(null);
    setPreviewMode('source');
    setCopiedPreviewContent(false);
    setFilter('');
    setRevealedPath(null);
    setSpotlightPath('');
    fileRowRefs.current = {};
    /* 恢复上次预览的文件：路径由上层按会话存着（常驻标签的预览路径），
       这里只负责把文件树展开到那个文件。预览内容由 activeFilePath 决定，
       面板自己不再读存储、也不直接 setPreview。
       — Chinese: the parent owns the remembered path; this effect only expands
         the tree to it. Preview content still comes from activeFilePath. */
    if (activeFilePath && !externalPreviewRequest?.path) {
      void loadDirectoryChainForTarget(workspaceRelativePathForTree(activeFilePath, workspaceRoot), 'file');
    }
  }, [externalPreviewRequest?.path, workspaceRoot]);

  /* 预览内容完全由「当前文件标签」决定：activeFilePath 是唯一权威来源。
     点击文件不再直接改这里的 preview 状态 —— 那会把当前标签的预览抢走
     （用户反馈：双击新建的标签不显示内容，当前标签却显示新点击的文件）。
     标签变了 → activeFilePath 变了 → 预览再跟着变。
     — Chinese: the tab decides what is previewed. */
  const loadedPathRef = useRef('');
  useEffect(() => {
    if (!activeFilePath || !workspaceRoot) {
      loadedPathRef.current = '';
      setPreview(null);
      return;
    }
    if (loadedPathRef.current === activeFilePath) return;
    loadedPathRef.current = activeFilePath;
    let cancelled = false;
    void fetchJson<WorkspaceFilePreview>(`/api/workspaces/preview?root=${encodeURIComponent(workspaceRoot)}&path=${encodeURIComponent(activeFilePath)}`)
      .then((data) => {
        if (cancelled) return;
        setPreview(data);
        setPreviewMode(workspaceDefaultPreviewMode(data));
        setError('');
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [activeFilePath, workspaceRoot]);

  useEffect(() => () => {
    if (copyPreviewPathTimerRef.current) window.clearTimeout(copyPreviewPathTimerRef.current);
  }, []);

  useEffect(() => {
    if (!contextMenu) return undefined;
    const close = (event: Event): void => {
      const target = event.target;
      if (target instanceof Element && target.closest('.workspaceFileContextMenu')) return;
      setContextMenu(null);
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setContextMenu(null);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [contextMenu]);

  /* 文件名右键菜单的关闭逻辑，与文件树的右键菜单一致。 */
  useEffect(() => {
    if (!previewMenu) return undefined;
    const close = (event: Event): void => {
      const target = event.target;
      if (target instanceof Element && target.closest('.workspaceFileContextMenu')) return;
      setPreviewMenu(null);
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setPreviewMenu(null);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [previewMenu]);

  // 中文注释：响应外部预览请求 — 从对话条目点击"预览"时自动加载该文件或目录
  // 若路径是目录则展开目录树，是文件则预览内容
  // — Chinese: respond to external preview request — auto-load file or expand directory
  useEffect(() => {
    if (!externalPreviewRequest?.path || !workspaceRoot) return;
    const requestPath = externalPreviewRequest.path;
    setFilter('');

    void (async () => {
      try {
        // 先尝试当作文件预览 — English: try as file preview first
        const data = await fetchJson<WorkspaceFilePreview>(`/api/workspaces/preview?root=${encodeURIComponent(workspaceRoot)}&path=${encodeURIComponent(requestPath)}`);
        /* 交给标签：预览一律由「当前文件标签」决定，这里不直接 setPreview ——
           否则会与标签抢预览（用户反馈：双击新建的标签不显示内容）。
           — Chinese: the tab owns the preview; never set it from here. */
        onSelectFile?.(data.path);
        const relPath = workspaceRelativePathForTree(data.path, workspaceRoot);
        await loadDirectoryChainForTarget(relPath, 'file');
        setRevealedPath({ path: relPath, nonce: revealNonceRef.current += 1 });
        setError('');
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : String(caught);
        // 路径是目录：fallback 到加载目录并展开 — English: path is a directory: fallback to loading and expanding it
        if (message.includes('not a file') || message.includes('is a directory')) {
          try {
            const relPath = workspaceRelativePathForTree(requestPath, workspaceRoot);
            await loadDirectoryChainForTarget(relPath, 'directory');
            setRevealedPath({ path: relPath, nonce: revealNonceRef.current += 1 });
            setError('');
          } catch (dirError) {
            setError(dirError instanceof Error ? dirError.message : String(dirError));
          }
        } else {
          setError(message);
        }
      }
    })();
  }, [externalPreviewRequest?.nonce, externalPreviewRequest?.path, externalPreviewRequest?.pin, onSelectFile, workspaceRoot]);

  async function fetchDirectory(path = ''): Promise<WorkspaceFileEntry[]> {
    const data = await fetchJson<{ entries: WorkspaceFileEntry[] }>(`/api/workspaces/files?root=${encodeURIComponent(workspaceRoot)}&path=${encodeURIComponent(path)}`);
    return data.entries ?? [];
  }

  async function loadDirectoryChainForTarget(relativePath: string, targetKind: WorkspaceTreeTargetKind) {
    if (!workspaceRoot) return;
    const chain = workspaceDirectoryChainForTarget(relativePath, targetKind);
    setLoadingPaths((current) => {
      const next = new Set(current);
      for (const path of chain) next.add(path);
      return next;
    });
    setError('');
    try {
      const loadedDirectories = await Promise.all(chain.map(async (path) => ({
        path,
        entries: await fetchDirectory(path),
      })));
      setEntriesByPath((current) => {
        const next = { ...current };
        for (const directory of loadedDirectories) {
          next[directory.path] = directory.entries;
        }
        return next;
      });
      setExpanded((current) => {
        const next = new Set(current);
        for (const path of chain) next.add(path);
        return next;
      });
    } finally {
      setLoadingPaths((current) => {
        const next = new Set(current);
        for (const path of chain) next.delete(path);
        return next;
      });
    }
  }

  async function loadDirectory(path = '') {
    if (!workspaceRoot) return;
    setLoadingPaths((current) => new Set(current).add(path));
    setError('');
    try {
      const entries = await fetchDirectory(path);
      setEntriesByPath((current) => ({ ...current, [path]: entries }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setLoadingPaths((current) => {
        const next = new Set(current);
        next.delete(path);
        return next;
      });
    }
  }

  useEffect(() => {
    if (!workspaceRoot) return;
    if (filter.trim()) return;
    void loadDirectory('');
  }, [filter, reloadKey, workspaceRoot]);

  useEffect(() => {
    const searchQuery = filter.trim();
    if (!workspaceRoot || !searchQuery) return;
    let cancelled = false;
    const timeout = window.setTimeout(() => {
      setLoadingPaths((current) => new Set(current).add('__search__'));
      setError('');
      void fetchJson<{ entries: WorkspaceFileEntry[]; entriesByPath?: Record<string, WorkspaceFileEntry[]>; expandedPaths?: string[] }>(`/api/workspaces/files?root=${encodeURIComponent(workspaceRoot)}&query=${encodeURIComponent(searchQuery)}`)
        .then((data) => {
          if (cancelled) return;
          setEntriesByPath(data.entriesByPath ?? { '': data.entries ?? [] });
          setExpanded(new Set(data.expandedPaths ?? ['']));
        })
        .catch((caught) => {
          if (!cancelled) setError(caught instanceof Error ? caught.message : String(caught));
        })
        .finally(() => {
          if (cancelled) return;
          setLoadingPaths((current) => {
            const next = new Set(current);
            next.delete('__search__');
            return next;
          });
        });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      setLoadingPaths((current) => {
        const next = new Set(current);
        next.delete('__search__');
        return next;
      });
    };
  }, [filter, workspaceRoot]);

  const rows = useMemo(() => flattenTree(entriesByPath, expanded, filter), [entriesByPath, expanded, filter]);
  const searchingFiles = loadingPaths.has('__search__');
  const activePreviewPath = preview ? workspaceRelativePathForTree(preview.path, workspaceRoot) : '';
  /* 元数据行里显示的完整地址（与右键「复制文件地址」复制的是同一串）。 */
  const previewPath = preview ? workspacePreviewCopyPath(preview, workspaceRoot) : '';

  /* 已打开的文件标签。文件标签不再出现在顶部的动态导航条上，改由文件
     面板自己的第一行承载（用户要求）。 */
  const fileTabs = fileTabPaths ?? [];

  useEffect(() => {
    if (!revealedPath?.path) return;
    const target = fileRowRefs.current[revealedPath.path];
    if (!target) return;

    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setSpotlightPath('');
    let clearSpotlightTimer: number | undefined;
    const animationFrame = window.requestAnimationFrame(() => {
      setSpotlightPath(revealedPath.path);
      clearSpotlightTimer = window.setTimeout(() => {
        setSpotlightPath((current) => current === revealedPath.path ? '' : current);
      }, 2400);
    });

    return () => {
      window.cancelAnimationFrame(animationFrame);
      if (clearSpotlightTimer) window.clearTimeout(clearSpotlightTimer);
    };
  }, [revealedPath, rows]);

  async function previewFile(entry: WorkspaceFileEntry) {
    if (entry.kind !== 'file') return;
    setError('');
    try {
      const data = await fetchJson<WorkspaceFilePreview>(`/api/workspaces/preview?root=${encodeURIComponent(workspaceRoot)}&path=${encodeURIComponent(entry.path)}`);
      setPreview(data);
      setPreviewMode(workspaceDefaultPreviewMode(data));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }

  /* 点文件树里的一个文件。
     规则（用户明确指定）：单击 = 把当前标签的预览替换成这个文件；
     双击 = 新建一枚文件标签。浏览器的双击序列是 click(detail=1) →
     click(detail=2) → dblclick，若单击立刻生效，双击时当前标签的预览
     已经被改掉了 —— 正是用户反馈的「当前标签显示新点击的文件内容」。
     所以单击延迟一拍执行，双击时取消它。
     — English: a single click replaces the current tab's preview; a double
       click opens a new tab. The single click is deferred so a double click
       can cancel it. */
  const selectFileTimerRef = useRef<number | undefined>(undefined);
  function handleFileRowClick(event: React.MouseEvent<HTMLButtonElement>, entry: WorkspaceFileEntry) {
    if (entry.kind !== 'file') return;
    if (selectFileTimerRef.current) {
      window.clearTimeout(selectFileTimerRef.current);
      selectFileTimerRef.current = undefined;
    }
    if (event.detail >= 2) {
      /* 双击：直接开新标签，当前标签的预览保持不变。 */
      if (onOpenFileTab) onOpenFileTab(entry.path);
      else void previewFile(entry);
      return;
    }
    selectFileTimerRef.current = window.setTimeout(() => {
      selectFileTimerRef.current = undefined;
      if (onSelectFile) onSelectFile(entry.path);
      else void previewFile(entry);
    }, 200);
  }

  useEffect(() => () => {
    if (selectFileTimerRef.current) window.clearTimeout(selectFileTimerRef.current);
  }, []);

  /* 复制文件内容（正文右上角那枚按钮）。用户要求它复制内容而不是地址。 */
  async function copyPreviewContent(file: WorkspaceFilePreview) {
    try {
      await navigator.clipboard.writeText(file.text ?? '');
      setCopiedPreviewContent(true);
      if (copyPreviewContentTimerRef.current) window.clearTimeout(copyPreviewContentTimerRef.current);
      copyPreviewContentTimerRef.current = window.setTimeout(() => setCopiedPreviewContent(false), 1600);
    } catch {
      setError(locale === 'zh' ? '复制文件内容失败' : 'Failed to copy file content');
    }
  }

  /* 复制文件地址（文件名右键菜单里的那一项）。 */
  async function copyPreviewPath(path: string) {
    try {
      await navigator.clipboard.writeText(path);
      if (copyPreviewPathTimerRef.current) window.clearTimeout(copyPreviewPathTimerRef.current);
      copyPreviewPathTimerRef.current = window.setTimeout(() => undefined, 1600);
    } catch {
      setError(locale === 'zh' ? '复制路径失败' : 'Failed to copy path');
    }
  }

  /* 文件树右键里的复制项：绝对路径 / 相对路径 / 文件名。 */
  async function copyEntryText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setError(locale === 'zh' ? '复制失败' : 'Copy failed');
    }
  }

  function toggleDirectory(entry: WorkspaceFileEntry) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(entry.path)) {
        next.delete(entry.path);
      } else {
        next.add(entry.path);
        if (!entriesByPath[entry.path]) void loadDirectory(entry.path);
      }
      return next;
    });
  }

  function startResize(event: React.PointerEvent<HTMLButtonElement>) {
    const initialRect = bodyRef.current?.getBoundingClientRect();
    if (!initialRect) return;
    const left = initialRect.left;
    const width = initialRect.width;
    const right = initialRect.right;
    event.currentTarget.setPointerCapture(event.pointerId);
    function move(moveEvent: PointerEvent) {
      const percent = ((right - moveEvent.clientX) / width) * 100;
      const clamped = Math.min(60, Math.max(15, percent));
      setTreeWidth(clamped);
      localStorage.setItem('suanlizi.fileTreeWidth', String(Math.round(clamped)));
    }
    function up() {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  if (!workspaceRoot) {
    return (
      <section className="workspaceFiles emptyFiles">
        <h2>{locale === 'zh' ? '工作区文件' : 'Workspace Files'}</h2>
        <p>{locale === 'zh' ? '当前对话没有绑定工作区。项目对话会在这里显示文件列表。' : 'This chat has no workspace. Project chats show files here.'}</p>
      </section>
    );
  }

  return (
    <section className="workspaceFiles" aria-label={locale === 'zh' ? '工作区文件' : 'Workspace files'}>
      {/* 没有头部行。原型 new-ui.html:2802-2804 的 .fileTreeHead 是文件树自己的
          标题，本应用不需要：文件行本身就是层级，预览区有自己的文件名行。
          用户明确要求删掉这一行（含项数与刷新按钮），让正文直接顶上去。
          — Chinese: no header row at all — the user asked to remove it so the
            content starts immediately. */}
      {/* 第一行：文件 tab 条。文件名当 tab，可以放多个，横跨在预览列与
          文件树列**上方**（用户明确要求：「第一行放置多个文件 tab，也就
          是第一行文件名字当作 tab 而且可以放置多个」「文件 tab 不再
          多于显示在最顶部的动态导航 tab」）。
          搜索框不在这一行 —— 它属于文件树，留在文件树自己那栏的顶上。
          — Chinese: the first row is a strip of file tabs, spanning both
            columns above them. The search box stays in the tree pane. */}
      <div className="workspaceFileTabStrip" role="tablist" aria-label={locale === 'zh' ? '已打开的文件' : 'Open files'}>
        {fileTabs.map((path) => (
          <span className={`workspaceFileTab${path === activeFilePath ? ' active' : ''}`} key={path}>
            <button
              type="button"
              role="tab"
              aria-selected={path === activeFilePath}
              className="workspaceFileTabButton"
              title={path}
              onClick={() => onSelectFileTab?.(path)}
              onContextMenu={(event) => {
                if (!preview) return;
                event.preventDefault();
                setPreviewMenu({ preview, x: event.clientX, y: event.clientY });
              }}
            >
              <Icon name="file" />
              <span className="workspaceFileTabLabel">{workspaceFileTabName(path)}</span>
              {/* 关闭键在按钮**内部**（与顶部标签条那排一致）。
                  此前把它做成 button 的兄弟节点，于是它落在标签的边框
                  之外，看起来像悬在旁边的另一个东西（用户反馈：「下面的
                  关闭按钮位置不在标签里面，和上面的不一样」）。
                  — Chinese: the close key lives inside the tab button, like
                    the tabs on the top strip. */}
              <span
                className="workspaceFileTabClose"
                role="button"
                tabIndex={-1}
                aria-label={locale === 'zh' ? `关闭 ${workspaceFileTabName(path)}` : `Close ${workspaceFileTabName(path)}`}
                onClick={(event) => {
                  event.stopPropagation();
                  onCloseFileTab?.(path);
                }}
              >
                <Icon name="x" />
              </span>
            </button>
          </span>
        ))}
        {fileTabs.length === 0 ? (
          <span className="workspacePreviewFileName placeholder" aria-hidden="true" />
        ) : null}
      </div>
      <div
        className={treeCollapsed ? 'workspaceFileBody treeCollapsed' : 'workspaceFileBody'}
        ref={bodyRef}
        style={{ gridTemplateColumns: treeCollapsed ? 'minmax(0, 1fr)' : `minmax(0, 1fr) 7px minmax(185px, ${treeWidth}%)` }}
      >
        <section className="workspacePreviewPane noPreviewTabs">
          <div className="workspacePreview">
            {/* 元数据行常驻：没有预览时也给文件树收起按钮留位置，
                否则收起后无法再展开。整行不换行，地址过长时从中间省略。
                — Chinese: the meta row stays visible so the tree can always
                  be re-opened; long paths truncate in the middle. */}
            <div className="workspacePreviewMetaRow">
              <span className="workspacePreviewPath" title={preview ? previewPath : undefined}>
                {preview
                  ? middleTruncate(previewPath, 56)
                  : (locale === 'zh' ? '未选择文件' : 'No file selected')}
              </span>
              {/* 没有切换按钮时留一个等宽的占位，行高才不会跳。 */}
              {preview && workspaceSupportsDualPreview(preview) ? (
                /* 渲染 / 源码不再并排两枚：只留一枚，点了之后换成另一枚。
                   源码那枚用 </> 字形（用户要求）。 */
                <button
                  type="button"
                  className="miniIconButton workspacePreviewModeToggle"
                  aria-label={previewMode === 'rendered'
                    ? (locale === 'zh' ? '查看源码' : 'View source')
                    : (locale === 'zh' ? '查看渲染' : 'View rendered')}
                  title={previewMode === 'rendered'
                    ? (locale === 'zh' ? '查看源码' : 'View source')
                    : (locale === 'zh' ? '查看渲染' : 'View rendered')}
                  onClick={() => setPreviewMode(previewMode === 'rendered' ? 'source' : 'rendered')}
                >
                  <Icon name={previewMode === 'rendered' ? 'code' : 'eye'} />
                </button>
              ) : <span className="workspacePreviewModeToggleSpacer" aria-hidden="true" />}
              <button
                type="button"
                className="miniIconButton workspaceFileTreeToggle"
                aria-label={treeCollapsed
                  ? (locale === 'zh' ? '展开文件树' : 'Expand file tree')
                  : (locale === 'zh' ? '折叠文件树' : 'Collapse file tree')}
                title={treeCollapsed
                  ? (locale === 'zh' ? '展开文件树' : 'Expand file tree')
                  : (locale === 'zh' ? '折叠文件树' : 'Collapse file tree')}
                aria-expanded={!treeCollapsed}
                aria-controls="workspace-file-tree"
                onClick={toggleFileTree}
              >
                <Icon name="panel" />
              </button>
            </div>
            {preview ? (
              <>
                {/* 正文区：复制按钮放在正文右上角，复制的是文件内容（不是地址）。
                    — Chinese: the copy button lives on the body's top-right and
                      copies the file's content, not its path. */}
                <div className="workspacePreviewBody">
                  <button
                    type="button"
                    className="miniIconButton workspacePreviewCopyButton"
                    disabled={!preview.text}
                    aria-label={locale === 'zh' ? '复制文件内容' : 'Copy file content'}
                    title={copiedPreviewContent
                      ? (locale === 'zh' ? '已复制文件内容' : 'File content copied')
                      : (locale === 'zh' ? '复制文件内容' : 'Copy file content')}
                    onClick={() => void copyPreviewContent(preview)}
                  >
                    <Icon name={copiedPreviewContent ? 'check' : 'copy'} />
                  </button>
                  {renderPreviewContent(preview, locale, previewMode)}
                </div>
              </>
            ) : (
              <p>{locale === 'zh' ? '在右侧选择一个文件预览。' : 'Pick a file on the right to preview it.'}</p>
            )}
          </div>
        </section>
        <button className="workspaceFileDivider" type="button" aria-label={locale === 'zh' ? '调整文件面板宽度' : 'Resize file panes'} onPointerDown={startResize} />
        <section className="workspaceFileTreePane" id="workspace-file-tree">
          {/* 搜索框属于文件树：留在自己这栏的顶上，不上移到整行那一条。
              — Chinese: the search box belongs to the tree pane. */}
          <label className="workspaceFileSearch">
            <Icon name="search" />
            <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder={locale === 'zh' ? '搜索文件...' : 'Search files...'} />
            {searchingFiles ? (
              <span className="workspaceSearchSpinner" role="status" aria-label={locale === 'zh' ? '正在搜索文件' : 'Searching files'} />
            ) : null}
          </label>
          {error ? <p className="workspaceFileError">{error}</p> : null}
          <div className="workspaceFileList" aria-busy={loadingPaths.size > 0}>
            {loadingPaths.has('') ? (
              <p className="workspaceFileLoading" role="status">
                {locale === 'zh' ? '读取中...' : 'Loading...'}
              </p>
            ) : null}
            {!loadingPaths.has('') && rows.length === 0 ? <p>{locale === 'zh' ? '没有文件' : 'No files'}</p> : null}
            {rows.map(({ depth, entry }) => {
              const opened = expanded.has(entry.path);
              const fileIcon = workspaceFileIcon(entry, opened);
              const rowBaseClassName = spotlightPath === entry.path ? 'workspaceFileRow spotlight' : 'workspaceFileRow';
              const rowClassName = activePreviewPath === entry.path
                ? `${rowBaseClassName}${entry.kind === 'directory' ? ' dir' : ''} active`
                : `${rowBaseClassName}${entry.kind === 'directory' ? ' dir' : ''}`;
              return (
                <button
                  key={entry.path}
                  type="button"
                  ref={(node) => {
                    if (node) fileRowRefs.current[entry.path] = node;
                    else delete fileRowRefs.current[entry.path];
                  }}
                  className={rowClassName}
                  title={workspaceFileRowTitle(entry, workspaceRoot)}
                  onClick={(event) => entry.kind === 'directory' ? toggleDirectory(entry) : handleFileRowClick(event, entry)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setContextMenu({ entry, x: event.clientX, y: event.clientY });
                  }}
                  style={{ '--file-depth': depth } as React.CSSProperties}
                >
                  <span className="workspaceFileLeading" aria-hidden="true">
                    {entry.kind === 'directory' ? <Icon name={opened ? 'chevronDown' : 'chevronRight'} /> : null}
                    <Icon name={fileIcon.name} className={fileIcon.className} />
                  </span>
                  <span>{entry.name}</span>
                  <small>{entry.kind === 'directory' ? (loadingPaths.has(entry.path) ? '...' : '') : formatBytes(entry.size)}</small>
                </button>
              );
            })}
          </div>
        </section>
      </div>
      {contextMenu ? createPortal(
        <div
          className="workspaceFileContextMenu"
          role="menu"
          style={{
            left: Math.min(contextMenu.x, Math.max(8, window.innerWidth - 248)),
            top: Math.min(contextMenu.y, Math.max(8, window.innerHeight - 300)),
          }}
          onContextMenu={(event) => event.preventDefault()}
        >
          <button
            type="button"
            role="menuitem"
            disabled={contextMenu.entry.kind !== 'file'}
            onClick={() => {
              const filePath = contextMenu.entry.path;
              setContextMenu(null);
              onAddFileToConversation?.(filePath);
            }}
          >
            <Icon name="clip" />
            <span>{locale === 'zh' ? '添加到对话' : 'Add to conversation'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = contextMenu.entry;
              setContextMenu(null);
              void copyEntryText(workspaceAbsolutePathForEntry(target, workspaceRoot));
            }}
          >
            <Icon name="copy" />
            <span>{locale === 'zh' ? '复制绝对路径' : 'Copy absolute path'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = contextMenu.entry;
              setContextMenu(null);
              void copyEntryText((target.path || target.name).replace(/\\/g, '/'));
            }}
          >
            <Icon name="copy" />
            <span>{locale === 'zh' ? '复制相对路径' : 'Copy relative path'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const target = contextMenu.entry;
              setContextMenu(null);
              void copyEntryText(target.name);
            }}
          >
            <Icon name="copy" />
            <span>{locale === 'zh' ? '复制文件名' : 'Copy file name'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              onOpenTerminalAt?.(workspaceDirectoryForEntry(contextMenu.entry, workspaceRoot));
            }}
          >
            <Icon name="terminal" />
            <span>{locale === 'zh' ? '在终端中打开' : 'Open in terminal'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setContextMenu(null);
              onOpenSystemLocation?.(workspaceAbsolutePathForEntry(contextMenu.entry, workspaceRoot));
            }}
          >
            <Icon name="folder" />
            <span>{locale === 'zh' ? '打开所在位置' : 'Show in folder'}</span>
          </button>
          {onOpenHtmlInBrowser && workspaceEntryIsHtml(contextMenu.entry) ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setContextMenu(null);
                onOpenHtmlInBrowser(contextMenu.entry.path);
              }}
            >
              <Icon name="browser" />
              <span>{locale === 'zh' ? '在内置浏览器打开' : 'Open in built-in browser'}</span>
            </button>
          ) : null}
        </div>,
        document.body,
      ) : null}
      {/* 文件名上的右键菜单：复制文件地址 / 复制文件名 / 关闭预览。
          用户要求把「复制地址」从正文区挪到文件名右键里（正文区那枚按钮
          改成复制文件内容）。 — Chinese: right-click menu on the file name. */}
      {previewMenu ? createPortal(
        <div
          className="workspaceFileContextMenu"
          role="menu"
          style={{
            left: Math.min(previewMenu.x, Math.max(8, window.innerWidth - 248)),
            top: Math.min(previewMenu.y, Math.max(8, window.innerHeight - 168)),
          }}
          onContextMenu={(event) => event.preventDefault()}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setPreviewMenu(null);
              void copyPreviewPath(workspacePreviewCopyPath(previewMenu.preview, workspaceRoot));
            }}
          >
            <Icon name="clip" />
            <span>{locale === 'zh' ? '复制文件地址' : 'Copy file path'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setPreviewMenu(null);
              void copyPreviewPath(previewMenu.preview.name);
            }}
          >
            <Icon name="copy" />
            <span>{locale === 'zh' ? '复制文件名' : 'Copy file name'}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setPreviewMenu(null);
              setPreview(null);
            }}
          >
            <Icon name="x" />
            <span>{locale === 'zh' ? '关闭预览' : 'Close preview'}</span>
          </button>
        </div>,
        document.body,
      ) : null}
    </section>
  );
}
