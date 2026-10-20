import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readStyleChain } from './styles/readStyleChain.js';

const here = dirname(fileURLToPath(import.meta.url));

/**
 * 找出「深色作用域里把面板刷成白色」的规则。
 * 不能用 not.toContain('background: #ffffff;') 这种整段子串判断 —— 守卫段尾巴上
 * 几百 KB 的浅色主题规则里本来就有白底，而且开关滑块（::after）这种装饰件在
 * 深色下本来就该是白的。真正要拦的是「深色面板被刷白」。
 * — English: find dark-scoped rules that paint a panel white; a blanket
 *   substring check cannot tell a toggle knob from a white panel.
 */
function darkScopedWhitePanels(css: string): string[] {
  const hits: string[] = [];
  let index = 0;
  while (index < css.length) {
    if (css.startsWith('/*', index)) {
      const end = css.indexOf('*/', index);
      index = end === -1 ? css.length : end + 2;
      continue;
    }
    const open = css.indexOf('{', index);
    if (open === -1) break;
    const selector = css.slice(index, open).trim();
    let depth = 0;
    let close = open;
    for (; close < css.length; close++) {
      if (css[close] === '{') depth++;
      else if (css[close] === '}') {
        depth--;
        if (depth === 0) break;
      }
    }
    const body = css.slice(open, close + 1);
    if (
      /theme-dark|not\(\.theme-light\)/.test(selector)
      && !/::(before|after|marker|first-line|first-letter)/.test(selector)
      && /background\s*:\s*(#fff\b|#ffffff\b|white\b|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\))/i.test(body)
    ) {
      hits.push(selector.replace(/\s+/g, ' '));
    }
    index = close + 1;
  }
  return hits;
}

describe('desktop shell regression guard', () => {
  const readGuard = () => {
    const styles = readStyleChain(join(here, 'styles.css'));
    const guardStart = styles.lastIndexOf('/* Desktop shell regression guard */');
    expect(guardStart).toBeGreaterThan(-1);
    return styles.slice(guardStart);
  };

  it('does not let late workbench/file rules force white panels in dark mode', () => {
    const guard = readGuard();

    for (const selector of [
      '.appShell.theme-dark .workbenchContent',
      '.appShell.theme-dark .workbenchActivity',
      '.appShell.theme-dark .workbenchAgents',
      '.appShell.theme-dark .workbenchFiles',
      '.appShell.theme-dark .agentInspector',
      '.appShell.theme-dark .workspaceFiles',
      '.appShell.theme-dark .workspaceFileBody',
      '.appShell.theme-dark .workspaceFileTreePane',
      '.appShell.theme-dark .workspacePreviewPane',
      '.appShell.theme-dark .workspacePreview',
    ]) {
      expect(guard).toContain(selector);
    }

    expect(guard).toContain('background: #0f172a;');
    expect(guard).toContain('background: #111827;');
    expect(darkScopedWhitePanels(guard)).toEqual([]);
  });

  it('restores readable dark settings surfaces after the light-theme guard', () => {
    const guard = readGuard();

    expect(guard).toContain('.settingsLayer.theme-dark');
    expect(guard).toContain('.appShell.theme-dark .settingsLayer');
    expect(guard).toContain('.settingsLayer.theme-dark .settingsDrawer');
    expect(guard).toContain('.appShell.theme-dark .settingsLayer .settingsDrawer');
    expect(guard).toContain('.settingsLayer.theme-dark .settingsDrawer input');
    expect(guard).toContain('.appShell.theme-dark .settingsLayer .settingsDrawer input');
    expect(guard).toContain('.appShell.theme-dark .settingsLayer .settingsDrawer .settingsNav button.active');
    expect(guard).toContain('.appShell.theme-dark .settingsLayer .settingsDrawer .settingsHeader .iconButton');
    expect(guard).toContain('.appShell.theme-dark .settingsDrawer');
    expect(guard).toContain('.appShell.theme-dark .settingsBody');
    expect(guard).toContain('.appShell.theme-dark .settingsNav');
    expect(guard).toContain('.appShell.theme-dark .settingsContent');
    expect(guard).toContain('.appShell.theme-dark .settingsCard');
    expect(guard).toContain('.appShell.theme-dark .settingsDrawer .dropdownMenu');
    expect(guard).toContain('.appShell.theme-dark .settingsDrawer .modelKeyStatusLine');
    expect(guard).toContain('.appShell.theme-dark .settingsDrawer .modelKeyEnvGroup');
    expect(guard).toContain('.appShell.theme-dark .settingsDrawer .settingsCardCompact');
    expect(guard).toContain('color: #e5e7eb;');
  });

  it('puts the final dark settings overrides inside the components layer so important light rules cannot win', () => {
    const guard = readGuard();

    const layeredGuardStart = guard.lastIndexOf('/* Desktop dark layered override guard');
    expect(layeredGuardStart).toBeGreaterThan(-1);
    const layeredGuard = guard.slice(layeredGuardStart);

    expect(layeredGuard).toContain('@layer components');
    expect(layeredGuard).toContain('.settingsLayer.theme-dark .settingsDrawer .settingsNav button.active');
    expect(layeredGuard).toContain('.settingsLayer.theme-dark .settingsDrawer .settingsHeader .iconButton');
    expect(layeredGuard).toContain('.settingsLayer.theme-dark .settingsDrawer .memoryAdvancedToggle');
    expect(layeredGuard).toContain('.settingsLayer.theme-dark .settingsDrawer .modelKeyStatusLine');
    expect(layeredGuard).toContain('.settingsLayer.theme-dark .settingsDrawer button:disabled:not(.solidButton):not(.dangerButton)');
    expect(layeredGuard).toContain('.appShell.theme-dark .turnFileSummary');
  });

  it('keeps touched-file summaries readable in dark chat messages', () => {
    const guard = readGuard();

    for (const selector of [
      '.appShell.theme-dark .turnFileSummary',
      '.appShell.theme-dark .turnFileSummaryRow',
      '.appShell.theme-dark .turnFileSummaryBadge',
      '.appShell.theme-dark .turnFileSummaryPath',
      '.appShell.theme-dark .turnFileSummaryPathText',
    ]) {
      expect(guard).toContain(selector);
    }

    expect(guard).toContain('background: rgba(15, 23, 42, 0.70) !important;');
    expect(guard).toContain('color: #e5e7eb !important;');
  });

  it('passes the resolved visual theme into SettingsShell instead of relying on ancestor CSS only', () => {
    const drawerSource = readFileSync(join(here, 'components', 'SettingsDrawer.tsx'), 'utf-8');
    const shellSource = readFileSync(join(here, 'components', 'settings', 'SettingsShell.tsx'), 'utf-8');

    expect(drawerSource).toContain('const visualThemeMode = resolveSettingsVisualThemeMode(config.themeMode);');
    expect(drawerSource).toContain('visualThemeMode={visualThemeMode}');
    expect(shellSource).toContain("visualThemeMode?: 'light' | 'dark';");
    expect(shellSource).toContain("className={`settingsLayer theme-${visualThemeMode}`}");
    expect(shellSource).toContain("className={`settingsDrawer theme-${visualThemeMode}`}");
  });

  it('uses the resolved system theme as the shell class so old theme-system light rules cannot win', () => {
    const source = readFileSync(join(here, 'App.tsx'), 'utf-8');

    expect(source).toContain('const shortcutThemeMode = resolveThemeShortcutMode(config.themeMode);');
    expect(source).toContain('`theme-${shortcutThemeMode}`');
    expect(source).toContain('`theme-source-${config.themeMode}`');
    expect(source).not.toContain('`theme-${config.themeMode}`');
  });

  it('keeps the desktop composer usable when the window is short or narrow', () => {
    const guard = readGuard();

    expect(guard).toContain('.appShell.theme-dark .composerInner');
    expect(guard).toContain('.appShell.theme-dark .commandInputRow');
    expect(guard).toContain('.appShell.theme-dark .composer textarea');
    expect(guard).toContain('@media (max-width: 900px), (max-height: 720px)');
    expect(guard).toContain('.composer {');
    expect(guard).toContain('max-height: min(46vh, 260px);');
    expect(guard).toContain('width: min(100% - 24px, 960px);');
    expect(guard).toContain('.composerBottom');
    expect(guard).toContain('grid-template-columns: minmax(0, 1fr);');
  });
});
