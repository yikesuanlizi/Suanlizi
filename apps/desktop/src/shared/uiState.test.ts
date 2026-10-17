import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));

describe('useRightPaneSizing', () => {
  it('只有紧凑（1 倍）与宽（2.5 倍）两档，宽度不再按标签分别存储', () => {
    const source = readFileSync(join(here, 'uiState.ts'), 'utf-8');

    // 两档倍率固定为 2.5，基准来自已开启标签里最宽的那个。
    expect(source).toContain('export const RIGHT_PANE_WIDE_FACTOR = 2.5;');
    expect(source).toContain('export function compactWidthForOpenTabs(');
    // 每标签独立宽度的旧实现必须消失：它让「打开顺序」影响最终宽度。
    expect(source).not.toContain('function defaultFilesPaneWidth');
    expect(source).not.toContain('function defaultBrowserPaneWidth');
    expect(source).not.toContain('function defaultTerminalPaneWidth');
    expect(source).not.toContain('function rightPaneMinForMode');
    expect(source).not.toContain("localStorage.getItem('suanlizi.filesPaneWidth')");
    expect(source).not.toContain("localStorage.getItem('suanlizi.browserPaneWidth')");
    expect(source).not.toContain("localStorage.getItem('suanlizi.terminalPaneWidth')");
    // 手动拖动按档位记住。
    expect(source).toContain("suanlizi.compactPaneWidth");
    expect(source).toContain("suanlizi.widePaneWidth");
  });

  it('宽度基准取已开启标签中最宽的一个，而不是当前激活标签', () => {
    const source = readFileSync(join(here, 'uiState.ts'), 'utf-8');
    // 遍历所有开启的标签取最大值，而不是按 activeTab 查表。
    expect(source).toContain('let widest = RIGHT_PANE_TAB_WIDTH.activity;');
    expect(source).toContain('widest = Math.max(widest, RIGHT_PANE_TAB_WIDTH[key]);');
    // 终端最宽，其次浏览器、文件；活动/智能体最窄。
    const widths = source.match(/RIGHT_PANE_TAB_WIDTH[\s\S]*?\{[\s\S]*?\};/)?.[0] ?? '';
    expect(widths).toContain('terminal: 700');
    expect(widths).toContain('browser: 640');
    expect(widths).toContain('files: 620');
    expect(widths).toContain('activity: 300');
  });
});
