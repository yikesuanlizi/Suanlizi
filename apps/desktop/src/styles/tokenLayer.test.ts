/**
 * 文件用途：锁定 Suanlizi 桌面端的统一 token 层，断言 new-ui.html 原型的
 * --sl-* 变量在浅色/深色两套主题下都存在，并禁止在壳层与 token 层文件里
 * 重新引入渐变、光晕、毛玻璃（原型明文：面 纯色三级灰阶，禁渐变、禁光晕、禁毛玻璃）。
 * 业务归属：桌面客户端视觉系统的基础层守卫。
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const srcRoot = join(here, '..');

function read(...segments: string[]): string {
  return readFileSync(join(srcRoot, ...segments), 'utf-8').replace(/\r\n/g, '\n');
}

/** 与主题无关的量（圆角/阴影/动效/缓动）——原型 :root 块的全部值。 */
const SCOPELESS_TOKENS = [
  '--sl-radius-sm', '--sl-radius-md', '--sl-radius-lg',
  '--sl-shadow-pop', '--sl-shadow-float',
  '--sl-motion-fast', '--sl-motion-base', '--sl-motion-slow',
  '--sl-ease', '--sl-ease-spring',
];

/** 与主题绑定的颜色 —— 原型 light/dark 两块的全部值。 */
const COLOUR_TOKENS = [
  '--sl-canvas', '--sl-panel', '--sl-card',
  '--sl-border', '--sl-border-strong',
  '--sl-ink', '--sl-ink-muted', '--sl-ink-faint',
  '--sl-plum', '--sl-plum-soft',
  '--sl-azure', '--sl-azure-strong', '--sl-azure-soft', '--sl-azure-focus',
  '--sl-ok', '--sl-warn', '--sl-danger',
];

/** 原型里出现的具体取值，防止"变量在但值被换掉"。 */
const EXPECTED_LIGHT: Record<string, string> = {
  '--sl-canvas': '#f7f8fa', '--sl-panel': '#f1f3f6', '--sl-card': '#ffffff',
  '--sl-border': '#e4e7ec', '--sl-border-strong': '#cfd4dc',
  '--sl-ink': '#16181c', '--sl-ink-muted': '#5c6672', '--sl-ink-faint': '#8d97a3',
  '--sl-plum': '#6b3f86', '--sl-plum-soft': '#f3ecf8',
  '--sl-azure': '#5b8dd6', '--sl-azure-strong': '#3f6fb5', '--sl-azure-soft': '#e8f0fb',
  '--sl-ok': '#4b9b73', '--sl-warn': '#c89034', '--sl-danger': '#c25c62',
};

const EXPECTED_DARK: Record<string, string> = {
  '--sl-canvas': '#16181b', '--sl-panel': '#1b1d20', '--sl-card': '#232528',
  '--sl-border': '#33363b', '--sl-border-strong': '#454950',
  '--sl-ink': '#edeef0', '--sl-ink-muted': '#a3a9b2', '--sl-ink-faint': '#767c85',
  '--sl-plum': '#a882c4', '--sl-plum-soft': '#2a2431',
  '--sl-azure': '#8fb4e0', '--sl-azure-strong': '#a8c6e8', '--sl-azure-soft': '#1f2a38',
  '--sl-ok': '#6cbb92', '--sl-warn': '#d9a441', '--sl-danger': '#dd7a80',
};

describe('suanlizi token layer', () => {
  const variables = read('styles', 'variables.css');

  it('defines every scopeless token from the prototype :root block', () => {
    for (const token of SCOPELESS_TOKENS) {
      expect(variables).toContain(`${token}:`);
    }
  });

  it('keeps the prototype motion and radius values verbatim', () => {
    expect(variables).toContain('--sl-radius-sm: 6px;');
    expect(variables).toContain('--sl-radius-md: 8px;');
    expect(variables).toContain('--sl-radius-lg: 12px;');
    expect(variables).toContain('--sl-motion-fast: 120ms;');
    expect(variables).toContain('--sl-motion-base: 200ms;');
    expect(variables).toContain('--sl-motion-slow: 280ms;');
    expect(variables).toContain('--sl-ease: cubic-bezier(.2, .8, .2, 1);');
    expect(variables).toContain('--sl-ease-spring: cubic-bezier(.16, 1, .3, 1);');
    expect(variables).toContain('--sl-shadow-pop: 0 12px 32px rgb(15 23 42 / .10);');
    expect(variables).toContain('--sl-shadow-float: 0 20px 56px rgb(15 23 42 / .14);');
  });

  for (const theme of ['light', 'dark'] as const) {
    it(`binds the full colour set to data-suanlizi-theme="${theme}"`, () => {
      for (const token of COLOUR_TOKENS) {
        expect(variables).toContain(`${token}:`);
      }
      // 载体必须仍是 data-suanlizi-theme —— 不要改名成 data-theme。
      expect(variables).toContain(`html[data-suanlizi-theme='${theme}']`);
    });
  }

  it('keeps the prototype light palette values', () => {
    for (const [token, value] of Object.entries(EXPECTED_LIGHT)) {
      expect(variables).toContain(`${token}: ${value};`);
    }
  });

  it('keeps the prototype dark palette values on a neutral grey-black base', () => {
    for (const [token, value] of Object.entries(EXPECTED_DARK)) {
      expect(variables).toContain(`${token}: ${value};`);
    }
    // 深色底绝不能用蓝黑（原型：深色：中性灰黑底，绝不用蓝黑）。
    expect(EXPECTED_DARK['--sl-canvas']).toMatch(/^#1[0-9a-f]{5}$/);
  });

  it('does not introduce gradients, glows or glassmorphism in the token and base layers', () => {
    for (const file of [['styles', 'variables.css'], ['styles', 'base.css']] as const) {
      const css = read(...file);
      expect(css).not.toMatch(/linear-gradient|radial-gradient|conic-gradient/);
      expect(css).not.toContain('backdrop-filter');
      // 光晕：彩色扩散的 box-shadow 不能作为 halo 使用。
      expect(css).not.toMatch(/box-shadow:[^;]*\b\d+(px|rem)\s+0\s/);
    }
  });
});

describe('suanlizi app shell', () => {
  const base = read('styles', 'base.css');

  it('pins the shell grid to the prototype geometry', () => {
    expect(base).toContain('main.appShell {');
    expect(base).toContain('grid-template-columns: 236px minmax(0, 1fr);');
    // 缺了 grid-template-rows 行高会隐式 auto 并撑破视口，这是真实回归点。
    expect(base).toContain('grid-template-rows: minmax(0, 1fr);');
    expect(base).toContain('main.appShell.sidebarCollapsed {');
    expect(base).toContain('grid-template-columns: 58px minmax(0, 1fr);');
  });

  it('keeps the prototype body typography on the root element', () => {
    expect(base).toContain('font-size: 13px;');
    expect(base).toContain('"Microsoft YaHei UI", "Segoe UI", ui-sans-serif, system-ui, -apple-system');
  });

  it('paints <html> from the token layer instead of a hard-coded grey', () => {
    expect(base).toContain('background: var(--sl-canvas);');
    expect(base).toContain('color: var(--sl-ink);');
  });

  it('uses the prototype scrollbar geometry', () => {
    expect(base).toContain('*::-webkit-scrollbar {');
    expect(base).toContain('width: 8px;');
    expect(base).toContain('border: 2px solid transparent;');
    expect(base).toContain('border-radius: 999px;');
    expect(base).toContain('background: var(--sl-border-strong);');
    expect(base).toContain('background-clip: padding-box;');
  });
});
