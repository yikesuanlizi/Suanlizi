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

  /* 回归：拖拽分隔线时每帧 setState 会让 App 与 RightPane 整棵子树
     （Virtuoso 列表、文件树、终端）跟着重渲染，拖起来发涩。
     现在拖拽期只写 DOM，松手才 setState 一次。这条用例守住两个前提：
     1）setState 只有一个调用点（松手收尾），不会悄悄回到 move 里；
     2）渲染宽度优先读拖拽中的实时值，别的 state 更新触发的中途重渲染
        不会用旧值把 DOM 覆盖回去。
     — English: guard the no-setState-while-dragging design: exactly one
       setState call site (release), and the rendered width prefers the live
       drag width so a mid-drag re-render cannot snap the divider back. */
  it('拖拽期间不 setState，松手才提交一次；中途重渲染读实时宽度防跳变', () => {
    const source = readFileSync(join(here, 'uiState.ts'), 'utf-8');

    expect(source).toContain('const liveWidthRef = useRef<number | null>(null);');
    // 实时宽度在写 DOM 的同一个函数里更新。
    expect(source).toContain('liveWidthRef.current = nextWidth;');
    // 渲染时优先取实时宽度。
    expect(source).toContain('rightPaneLayoutForViewport(liveWidthRef.current ?? effectiveWidth, viewportWidth)');
    // 拖拽期直接改 DOM 的 gridTemplateColumns，而不是走 React 状态。
    expect(source).toContain('grid.style.gridTemplateColumns = rightPaneGridTemplate(');

    // setManualWidth 只允许有一个调用点，且位于松手/取消的收尾函数里。
    expect(source.match(/setManualWidth\(/g)?.length ?? 0).toBe(1);
    const finishBody = source.slice(source.indexOf('function finish('), source.indexOf('function onUp('));
    expect(finishBody).toContain('setManualWidth({ wide, width: finalWidth });');
    expect(finishBody).toContain('liveWidthRef.current = null;');
    const moveBody = source.slice(source.indexOf('function move('), source.indexOf('function finish('));
    expect(moveBody).not.toContain('setManualWidth(');
  });
});
