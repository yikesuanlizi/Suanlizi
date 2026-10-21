import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Locale } from '../config/config.js';
import { formatTimestamp } from '../shared/i18n.js';
import type { WorkspaceFileEntry, WorkspaceFilePreview } from '../shared/types.js';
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
  return <pre className="workspaceSourcePreview">{text}{preview.truncated ? '\n\n... truncated' : ''}</pre>;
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
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{`${preview.text}${preview.truncated ? '\n\n... truncated' : ''}`}</ReactMarkdown>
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

const WORKSPACE_FILE_SESSION_STORAGE_KEY = 'suanlizi.workspace.file.session.v1';

interface PersistedWorkspaceFileSession {
  workspaceRoot: string;
  previewPath?: string;
  openedBy?: 'user' | 'agent';
}

function readStoredWorkspaceFileSession(): PersistedWorkspaceFileSession | null {
  try {
    const raw = localStorage.getItem(WORKSPACE_FILE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspaceFileSession>;
    if (typeof parsed.workspaceRoot !== 'string' || !parsed.workspaceRoot.trim()) return null;
    return {
      workspaceRoot: parsed.workspaceRoot,
      previewPath: typeof parsed.previewPath === 'string' ? parsed.previewPath : undefined,
      openedBy: parsed.openedBy === 'agent' || parsed.openedBy === 'user' ? parsed.openedBy : undefined,
    };
  } catch {
    return null;
  }
}

function writeStoredWorkspaceFileSession(input: PersistedWorkspaceFileSession): void {
  try {
    localStorage.setItem(WORKSPACE_FILE_SESSION_STORAGE_KEY, JSON.stringify(input));
  } catch {
    // File session metadata is best effort; the filesystem remains authoritative.
  }
}

export function WorkspaceFilesPanel({
  locale,
  workspaceRoot,
  externalPreviewRequest,
  activeFilePath,
  onOpenFileTab,
  onOpenTerminalAt,
  onOpenSystemLocation,
  onOpenHtmlInBrowser,
  onAddFileToConversation,
}: {
  locale: Locale;
  workspaceRoot: string;
  /** 外部预览请求 — 从对话条目点击"预览"时传入，自动加载该文件 */
  // — Chinese: external preview request — passed in when clicking "preview" from a chat item
  externalPreviewRequest?: ExternalPreviewRequest | null;
  /** 当前文件标签（files:<路径>）里那个文件的路径；没有则只显示文件树。 */
  // — Chinese: the path of the file shown by the active files:<path> tab.
  activeFilePath?: string;
  /** 在顶部标签条上开一枚文件标签（多文件由顶部标签承担）。 */
  // — Chinese: open a file tab on the top strip; multi-file lives up there.
  onOpenFileTab?(path: string): void;
  onOpenTerminalAt?(directory: string): void;
  onOpenSystemLocation?(path: string): void;
  onOpenHtmlInBrowser?(path: string): void;
  onAddFileToConversation?(path: string): void;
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
  // 文件树宽度百分比从 localStorage 读取，默认 28% 让预览框更宽（约 2.5 倍）
  // — English: tree width % from localStorage, default 28% for wider preview (~2.5x)
  const [treeWidth, setTreeWidth] = useState(() => {
    const stored = Number(localStorage.getItem('suanlizi.fileTreeWidth') ?? 0);
    return stored >= 15 && stored <= 60 ? stored : 28;
  });
  const bodyRef = useRef<HTMLDivElement>(null);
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
    const restored = readStoredWorkspaceFileSession();
    if (!restored || restored.workspaceRoot !== workspaceRoot || !restored.previewPath || externalPreviewRequest?.path) return;
    void fetchJson<WorkspaceFilePreview>(`/api/workspaces/preview?root=${encodeURIComponent(workspaceRoot)}&path=${encodeURIComponent(restored.previewPath)}`)
      .then(async (data) => {
        setPreview(data);
        setPreviewMode(workspaceDefaultPreviewMode(data));
        await loadDirectoryChainForTarget(workspaceRelativePathForTree(data.path, workspaceRoot), 'file');
        setError('');
      })
      .catch(() => undefined);
  }, [externalPreviewRequest?.path, workspaceRoot]);

  /* 当前文件标签（files:<路径>）指向哪个文件，就预览哪个。
     顶部标签条每多开一个文件，这里就换一个预览。
     — Chinese: the active files:<path> tab decides what is previewed. */
  useEffect(() => {
    if (!activeFilePath || !workspaceRoot) return;
    if (preview?.path === activeFilePath) return;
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
  }, [activeFilePath, workspaceRoot, preview?.path]);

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
        setPreview(data);
        writeStoredWorkspaceFileSession({ workspaceRoot, previewPath: data.path, openedBy: externalPreviewRequest.openedBy ?? 'user' });
        setPreviewMode(workspaceDefaultPreviewMode(data));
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
            setPreview(null);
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
  }, [externalPreviewRequest?.nonce, externalPreviewRequest?.path, externalPreviewRequest?.pin, workspaceRoot]);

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
      writeStoredWorkspaceFileSession({ workspaceRoot, previewPath: data.path, openedBy: 'user' });
      setPreviewMode(workspaceDefaultPreviewMode(data));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }

  /* 点文件树里的一个文件：优先在顶部标签条上开一枚 files:<路径> 标签
     （多文件由顶部承担），没有该入口时退回面板内直接预览。
     — Chinese: a file click opens a top-level files:<path> tab when possible. */
  /* 单击只在面板内预览；双击才在顶部标签条上开一枚文件标签。
     用户反馈：文件栏里点一个文件就直接开了新标签页 —— 那时并没有
     任何文件在预览，用户的意图是在这个面板里看看这个文件。
     多开文件（顶部多枚标签）交给双击。
     — Chinese: a single click previews in place; double-click opens a
       top-level file tab. */
  function openFile(entry: WorkspaceFileEntry) {
    if (entry.kind !== 'file') return;
    void previewFile(entry);
  }

  function openFileInTab(entry: WorkspaceFileEntry) {
    if (entry.kind !== 'file') return;
    if (onOpenFileTab) {
      onOpenFileTab(entry.path);
      return;
    }
    void previewFile(entry);
  }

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
      <div className="workspaceFileBody" ref={bodyRef} style={{ gridTemplateColumns: `minmax(0, 1fr) 7px minmax(180px, ${treeWidth}%)` }}>
        <section className="workspacePreviewPane noPreviewTabs">
          <div className="workspacePreview">
            {preview ? (
              <>
                {/* 第一行：文件名做成标签的样子。大小与修改时间不再单列一行，
                    改为悬浮文件名时的提示（用户要求）。
                    右键这个文件名可以复制地址 / 复制名字 / 关闭预览。
                    — Chinese: row 1 is the file name as a tab; size and mtime move
                      into its tooltip; right-click opens a small menu. */}
                <div className="workspacePreviewHeader">
                  <button
                    type="button"
                    className="workspacePreviewFileName"
                    title={`${preview.name} · ${formatBytes(preview.size)} · ${formatTimestamp(preview.updatedAt, locale)}`}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      setPreviewMenu({ preview, x: event.clientX, y: event.clientY });
                    }}
                  >
                    {preview.name}
                  </button>
                </div>
                {/* 第二行：文件地址 + 右侧的视图切换。整行不换行，地址过长时
                    从中间省略（两端都留着）。 — Chinese: one non-wrapping row:
                    the path, and the view toggle on the right. */}
                <div className="workspacePreviewMetaRow">
                  <span className="workspacePreviewPath" title={previewPath}>
                    {middleTruncate(previewPath, 56)}
                  </span>
                  {workspaceSupportsDualPreview(preview) ? (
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
                  ) : null}
                </div>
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
        <section className="workspaceFileTreePane">
          <label className="workspaceFileSearch">
            <Icon name="search" />
            <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder={locale === 'zh' ? '搜索文件...' : 'Search files...'} />
            {searchingFiles ? (
              <span className="workspaceSearchSpinner" role="status" aria-label={locale === 'zh' ? '正在搜索文件' : 'Searching files'} />
            ) : null}
          </label>
          {error ? <p className="workspaceFileError">{error}</p> : null}
          <div className="workspaceFileList" aria-busy={loadingPaths.size > 0}>
            {loadingPaths.has('') ? <p>{locale === 'zh' ? '读取中...' : 'Loading...'}</p> : null}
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
                  onClick={() => entry.kind === 'directory' ? toggleDirectory(entry) : openFile(entry)}
                  onDoubleClick={() => entry.kind === 'file' ? openFileInTab(entry) : undefined}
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
            top: Math.min(contextMenu.y, Math.max(8, window.innerHeight - 216)),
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
