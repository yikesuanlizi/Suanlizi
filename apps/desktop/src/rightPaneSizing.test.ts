import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readStyleChain } from './styles/readStyleChain.js';

const here = dirname(fileURLToPath(import.meta.url));

describe('right pane sizing', () => {
  it('drives the pane from one unified width and keeps the two tiers independent', () => {
    const source = readFileSync(join(here, 'shared', 'uiState.ts'), 'utf-8');

    // 基准 = 统一宽度 602px（与标签无关），下限 STANDARD_RIGHT_PANE_MIN。
    expect(source).toContain('const RIGHT_PANE_MAIN_MIN = 300;');
    expect(source).toContain('const STANDARD_RIGHT_PANE_MIN = 220;');
    expect(source).toContain('export const RIGHT_PANE_WIDE_FACTOR = 2.5;');
    expect(source).toContain('export const RIGHT_PANE_UNIFIED_WIDTH = 602;');
    expect(source).toContain('Math.max(STANDARD_RIGHT_PANE_MIN, compactWidth ?? RIGHT_PANE_UNIFIED_WIDTH)');
    expect(source).toContain('export function compactWidthForOpenTabs');

    // 宽度按档位记（紧凑 / 宽档），不再按标签或模式分别存。
    expect(source).toContain("'suanlizi.widePaneWidth'");
    expect(source).toContain("'suanlizi.compactPaneWidth'");
    expect(source).not.toContain('suanlizi.filesPaneWidth');
    expect(source).not.toContain('suanlizi.standardPaneWidth');
    expect(source).not.toContain('rightPaneMinForTab');
    expect(source).not.toContain('workflowPaneWidthForTwoThirds');
  });

  it('lets the user resize the pane inside a viewport-derived band', () => {
    const source = readFileSync(join(here, 'shared', 'uiState.ts'), 'utf-8');

    // 主区最小宽度按视口算，但夹在 [RIGHT_PANE_MAIN_MIN, 420]。
    expect(source).toContain('function rightPaneLayoutForViewport(');
    expect(source).toContain('Math.min(420, Math.max(RIGHT_PANE_MAIN_MIN, Math.round(workspaceWidth * 0.42)))');
    expect(source).toContain('const resizeMin = currentLayout.min;');
    expect(source).toContain('const max = currentLayout.max;');
    expect(source).toContain('Math.min(max, Math.max(resizeMin, next))');

    // 三列栅格：主区 | 7px 分隔 | 右侧面板。
    expect(source).toContain('minmax(${layout.mainMin}px, 1fr) ${PANE_DIVIDER_WIDTH}px minmax(${layout.min}px, ${layout.width}px)');
  });

  /* 回归：拖拽期直接写 DOM 的前提是 App 把 .contentGrid 的 ref 交给 hook，
     并且分隔条的 pointerdown 仍然接到 hook 上。缺任何一环，拖拽就会退回
     「松手才动」或者根本不响应。
     — English: the direct-DOM drag only works if App hands the .contentGrid
       ref to the hook and the divider still wires pointerdown to it. */
  it('App hands the content grid ref to the hook and the divider drives it', () => {
    const app = readFileSync(join(here, 'App.tsx'), 'utf-8');
    const sizingCall = app.slice(app.indexOf('useRightPaneSizing('), app.indexOf(');', app.indexOf('useRightPaneSizing(')));
    expect(sizingCall).toContain('contentGridRef,');
    expect(app).toContain('style={{ gridTemplateColumns: rightPaneGridTemplateColumns }}');
    expect(app).toContain('onPointerDown={startRightPaneResize}');
  });

  it('keeps workbench tabs mounted and transitions them only on compositor-friendly properties', () => {
    const workbench = readFileSync(join(here, 'components', 'workbench', 'WorkspaceWorkbench.tsx'), 'utf-8');
    const styles = readStyleChain(join(here, 'styles.css'));
    const inactiveStart = styles.indexOf('.workbenchPanel.inactive {');
    const inactiveStyles = styles.slice(inactiveStart, styles.indexOf('\n}', inactiveStart) + 2);

    expect(workbench).toContain("data-state={activeTab === 'activity' ? 'active' : 'inactive'}");
    expect(workbench).toContain("data-state={activeTab === 'agents' ? 'active' : 'inactive'}");
    /* files:<路径> 是文件面板的动态标签，与 'files' 共用同一块面板 ——
       激活态判成 filesPanelActive，否则面板被 inert、预览区点不动。
       — English: a files:<path> tab shares the files panel, so it shares its
         active state too. */
    expect(workbench).toContain('const filesPanelActive = activeTab === \'files\' || isFilesUtilityWorkbenchTab(activeTab);');
    expect(workbench).toContain("data-state={filesPanelActive ? 'active' : 'inactive'}");
    expect(workbench).toContain('inert={!filesPanelActive}');
    expect(workbench).toContain("inert={activeTab !== 'activity'}");
    expect(workbench).toContain("inert={activeTab !== 'agents'}");
    expect(workbench).not.toContain("{activeTab === 'activity' ? (");
    expect(workbench).not.toContain("{activeTab === 'agents' ? (");
    expect(styles).toMatch(/\.workbenchPanel\s*\{[\s\S]*?transition: opacity var\(--nx-motion-fast\), transform var\(--nx-motion-fast\);/);
    expect(inactiveStyles).toContain('transform: translate3d(8px, 0, 0);');
    expect(inactiveStyles).not.toContain('visibility: hidden;');
  });
});
