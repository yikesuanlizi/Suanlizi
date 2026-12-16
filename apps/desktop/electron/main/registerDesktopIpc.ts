// 桌面服务 IPC：窗口控制、能力查询、open_path（替换 Tauri desktop_capabilities / open_path）。
// 每个 handler 都校验参数并只在宿主窗口有效时操作。
// — English: desktop service IPC — window controls, capability query, open_path
//   (replacing Tauri desktop_capabilities / open_path). Every handler validates
//   its args and only acts while the host window is alive.
import { dialog, ipcMain, nativeTheme, shell, type BrowserWindow } from 'electron';
import { readFile, stat } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import type { DesktopCapabilitiesContract } from '../contracts/browserTypes.js';
import { persistCanvasColor } from './lifecycle.js';

export interface DesktopIpcDeps {
  host: BrowserWindow;
}

type AppearanceSource = 'light' | 'dark' | 'system';
type VisualTheme = 'light' | 'dark';

function isAppearanceSource(value: unknown): value is AppearanceSource {
  return value === 'light' || value === 'dark' || value === 'system';
}

function isVisualTheme(value: unknown): value is VisualTheme {
  return value === 'light' || value === 'dark';
}

const COMPOSER_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.avif', '.svg', '.ico']);
const MAX_COMPOSER_IMAGE_BYTES = 20 * 1024 * 1024;

function composerImageMime(ext: string): string {
  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.svg':
      return 'image/svg+xml';
    case '.ico':
      return 'image/x-icon';
    default:
      return `image/${ext.slice(1)}`;
  }
}

interface ComposerPickedFile {
  path: string;
  name: string;
  dataUrl?: string;
}

async function readComposerPickedFile(filePath: string): Promise<ComposerPickedFile | null> {
  const name = basename(filePath);
  const ext = extname(filePath).toLowerCase();
  try {
    const info = await stat(filePath);
    if (!info.isFile()) return null;
    if (COMPOSER_IMAGE_EXTENSIONS.has(ext) && info.size > 0 && info.size <= MAX_COMPOSER_IMAGE_BYTES) {
      const data = await readFile(filePath);
      return {
        path: filePath,
        name,
        dataUrl: `data:${composerImageMime(ext)};base64,${data.toString('base64')}`,
      };
    }
  } catch {
    return { path: filePath, name };
  }
  return { path: filePath, name };
}

// ⚠️ 主题背景色必须与 React 应用区的 --nx-bg CSS 变量保持一致
//（浅色 #f5f7fa / 深色 #18191b，见 apps/desktop/src/styles.css 主题变量）。
// 禁止擅自改回旧色值。
// — English: must match the app shell --nx-bg token.
function applyWindowAppearance(host: BrowserWindow, visualTheme: VisualTheme, canvasColor?: string): void {
  const dark = visualTheme === 'dark';
  /* 底色由 renderer 解析后发来（它才知道页面上最终画的是什么色）。
     拿不到时退回主题默认色。原生底色必须与页面底色一致 —— Windows 11
     的 DWM 圆角裁切处会直接露出它，不一致就是四角的一条色缝。
     — English: the renderer resolves the real canvas colour; without it
       fall back to the theme default. It must match the page, or the
       DWM-rounded corners show a seam. */
  const bg = canvasColor ?? (dark ? '#18191b' : '#ffffff');
  host.setBackgroundColor(bg);
  // 主窗口是 frame:false（无边框，窗口按钮由 React 顶栏渲染），
  // 这种窗口没有原生标题栏，调用 setTitleBarOverlay 会抛
  // "Titlebar overlay is not enabled"。这里降级为静默跳过，
  // 窗口背景色同步仍然生效。
  // — English: the main window is frameless (controls live in the React
  //   topbar), so it has no native title bar and setTitleBarOverlay throws.
  //   Degrade silently; the background sync still applies.
  try {
    host.setTitleBarOverlay({
      color: bg,
      symbolColor: dark ? '#e6e8eb' : '#1a1d21',
    });
  } catch {
    // 无边框窗口没有 titleBarOverlay，忽略。
    // — English: a frameless window has no title bar overlay.
  }
}

function capabilities(): DesktopCapabilitiesContract {
  return {
    desktop: true,
    weixinBridge: {
      managedAvailable: false,
      rpcUrl: '',
      // 微信桥接在 Phase 4 迁移（当前沿用"未提供"语义）。
      // — English: the WeChat bridge migrates in Phase 4 (same "not provided" semantics).
      reason: 'not_bundled',
    },
  };
}

export function registerDesktopIpc(deps: DesktopIpcDeps): void {
  const { host } = deps;
  let appearanceSource: AppearanceSource = 'system';
  /* renderer 最后一次报上来的画布底色。系统主题变化时用它重设原生底色，
     免得系统切换后原生底色退回主题默认、与页面不一致。
     — English: the last canvas colour the renderer reported. */
  let lastCanvasColor: string | undefined;

  nativeTheme.on('updated', () => {
    if (appearanceSource === 'system' && !host.isDestroyed()) {
      applyWindowAppearance(host, nativeTheme.shouldUseDarkColors ? 'dark' : 'light', lastCanvasColor);
    }
  });

  // 最大化状态事件 → Renderer（TitleBar 图标同步）。
  // — English: maximize state events → Renderer (TitleBar icon sync).
  const emitMaximized = (): void => {
    if (!host.isDestroyed()) {
      host.webContents.send('window:maximized-changed', host.isMaximized());
    }
  };
  host.on('maximize', emitMaximized);
  host.on('unmaximize', emitMaximized);

  ipcMain.handle('window:minimize', () => {
    host.minimize();
  });
  ipcMain.handle('window:toggleMaximize', () => {
    if (host.isMaximized()) {
      host.unmaximize();
    } else {
      host.maximize();
    }
  });
  ipcMain.handle('window:close', () => {
    host.close();
  });
  ipcMain.handle('window:isMaximized', () => host.isMaximized());
  // Electron 无程序化拖拽 API：默认 frame 由系统标题栏处理拖拽；
  // Phase 4 自定义 frame 时改用 CSS -webkit-app-region: drag。
  // — English: Electron has no programmatic drag API — the default frame's
  //   system title bar handles dragging; Phase 4 custom frames will use CSS.
  ipcMain.handle('window:startDragging', () => {
    // no-op
  });

  ipcMain.handle('desktop:capabilities', () => capabilities());

  ipcMain.handle('desktop:openPath', async (_event, path: unknown) => {
    if (typeof path !== 'string' || path === '') {
      throw new Error('path 必须为非空字符串');
    }
    const error = await shell.openPath(path);
    return error === '';
  });

  ipcMain.handle('desktop:showItemInFolder', (_event, path: unknown) => {
    if (typeof path !== 'string' || path === '') {
      throw new Error('path 必须为非空字符串');
    }
    shell.showItemInFolder(path);
  });

  ipcMain.handle('desktop:pickComposerFiles', async () => {
    if (host.isDestroyed()) return [];
    const result = await dialog.showOpenDialog(host, {
      properties: ['openFile', 'multiSelections'],
    });
    if (result.canceled) return [];
    const picked: ComposerPickedFile[] = [];
    for (const filePath of result.filePaths) {
      if (typeof filePath !== 'string' || filePath === '') continue;
      const file = await readComposerPickedFile(filePath);
      if (file) picked.push(file);
    }
    return picked;
  });

  ipcMain.handle('appearance:setTheme', (_event, input: unknown) => {
    const value = input as { source?: unknown; resolved?: unknown; canvasColor?: unknown } | null;
    if (!isAppearanceSource(value?.source) || !isVisualTheme(value?.resolved)) {
      throw new Error('invalid appearance theme');
    }
    appearanceSource = value.source;
    nativeTheme.themeSource = value.source;
    /* canvasColor 是 renderer 解析出的实际画布底色。只有合法的
       #rrggbb / #rgb 才用；否则退回主题默认色，绝不把脏值塞给
       setBackgroundColor。
       — English: accept only valid hex; otherwise fall back. */
    const canvasColor = typeof value?.canvasColor === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.canvasColor)
      ? value.canvasColor
      : undefined;
    lastCanvasColor = canvasColor;
    if (canvasColor) persistCanvasColor(canvasColor);
    applyWindowAppearance(host, value.resolved, canvasColor);
  });
}
