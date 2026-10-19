import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { WorkbenchTabs } from './WorkbenchTabs.js';

describe('WorkbenchTabs', () => {
  const baseProps = {
    activeTab: 'activity' as const,
    onTabChange: vi.fn(),
    openUtilityTabs: [],
    onOpenUtilityTab: vi.fn(() => 'files' as const),
    onCloseUtilityTab: vi.fn(),
    runningAgentCount: 0,
    locale: 'zh' as const,
  };

  it('keeps Ops hidden unless the current thread exposes Ops mode', () => {
    const chat = renderToStaticMarkup(React.createElement(WorkbenchTabs, baseProps));
    const ops = renderToStaticMarkup(React.createElement(WorkbenchTabs, { ...baseProps, showOps: true }));

    expect(chat).not.toContain('运维');
    expect(ops).toContain('运维');
    expect(ops).toContain('workbenchPrimaryTabs');
    expect(ops).not.toContain('workbenchDynamicTab');
    expect(ops).not.toContain('知识库');
  });

  it('disables utility creation when no thread is selected', () => {
    const html = renderToStaticMarkup(React.createElement(WorkbenchTabs, {
      ...baseProps,
      utilitiesEnabled: false,
    }));

    expect(html).toContain('disabled=""');
    expect(html).not.toContain('role="menu"');
  });

  it('keeps utility tabs in the scrolling region while Ops remains fixed', () => {
    const html = renderToStaticMarkup(React.createElement(WorkbenchTabs, {
      ...baseProps,
      showOps: true,
      openUtilityTabs: ['files', 'browser'],
    }));

    expect(html).toContain('workbenchPrimaryTabs');
    expect(html).toContain('workbenchTabsScrollable');
    expect(html).toContain('运维');
    expect(html).toContain('文件');
    expect(html).toContain('浏览器');
  });

  it('keeps the fixed primary strip scrollable so no tab is clipped away', () => {
    const styles = readFileSync(new URL('../../styles.css', import.meta.url), 'utf8');
    const pane = readFileSync(new URL('../rightPaneVisual.css', import.meta.url), 'utf8');

    expect(styles).toContain('@import "./components/rightPaneVisual.css";');
    expect(pane).toContain('.appShell .workbenchPrimaryTabs {');
    // 五枚常驻标签都带关闭键后，「图标 + 文字 + ×」约 82px/枚，
    // 1× 档（--rp:300px）放不下五枚 —— 固定段必须能横向滚动，
    // 放不下的标签滑出，而不是被裁掉或被抹掉文字。
    expect(pane).toMatch(/workbenchPrimaryTabs\s*\{[^}]*overflow-x: auto !important;/s);
    expect(pane).toContain('.appShell .workbenchTabsScrollable {');
    expect(pane).toContain('min-width: 0;');
    expect(pane).toContain('overscroll-behavior-x: contain;');
    expect(pane).toContain('.appShell .workbenchUtilityActions {');
  });

  it('drops the border on the tab close button and keeps its icon at 10px', () => {
    const pane = readFileSync(new URL('../rightPaneVisual.css', import.meta.url), 'utf8');

    // 原型 new-ui.html:708-713 的 .tabX 不设边框、图标 10px。
    // 旧规则给标签条里的 button 画了 1px --sl-border，
    // 于是 15px 的关闭按钮自带一圈实线，是截图里最刺眼的粗边框之一。
    expect(pane).toContain('.appShell .workbenchTabClose {');
    expect(pane).toMatch(/\.workbenchTabClose svg\s*\{[^}]*width: 10px;/s);
    // 用户反馈图标「太大太粗」：计算值曾是 13px + stroke 2px，
    // 现在压到 10px + 1px，且必须带 !important 才压得过 Tailwind 基础层。
    expect(pane).toMatch(/\.workbenchTabClose svg\s*\{[^}]*stroke-width: 1;/s);
    expect(pane).toMatch(/button \.workbenchTabClose svg\s*\{[^}]*width: 10px !important;[^}]*stroke-width: 1 !important;/s);
  });

  it('renders a close control inside every tab button, fused with the tab', () => {
    const source = readFileSync(new URL('./WorkbenchTabs.tsx', import.meta.url), 'utf8');

    // 用户报告：常驻标签没有关闭按钮；关闭按钮与标签之间还有一道空档。
    // 原型 new-ui.html:2026-2028 的 .tabX 是 .tab 按钮**内部**的 <span>，
    // 写成兄弟节点会被 flex 容器的 gap 推开。断言关闭键嵌在按钮内，
    // 且常驻标签与动态标签共用同一个 TabClose。
    expect(source).toContain('function TabClose(');
    expect(source).toMatch(/<TabClose[\s\S]*?onClose=\{\(\) => onCloseUtilityTab\(tabId\)\}/);
    expect(source).toMatch(/<TabClose[\s\S]*?onClose=\{\(\) => onCloseResidentTab\(tab\.id\)\}/);
    // 关闭键嵌在 role=tab 的按钮内，必须阻断冒泡，否则会顺带切到该标签。
    expect(source).toContain('event.stopPropagation();');
    // 旧的兄弟节点类名已随重构移除。
    expect(source).not.toContain('workbenchDynamicTabClose');
  });

  it('clears the 2px underline the legacy rules add under every tab', () => {
    const pane = readFileSync(new URL('../rightPaneVisual.css', import.meta.url), 'utf8');

    // 原型 new-ui.html:704-705 的选中态只有「边框 + azure 软底」，
    // 底部没有任何横线；components.css:26837 给每个标签加了 ::after 横线，
    // 选中时变 azure，是用户截图里那条最显眼的粗蓝边框。
    expect(pane).toMatch(/\.workbenchTabs button::after,[\s\S]*?content: none !important;/);
  });

  it('collapses the width-toggle to a bare icon so the tab strip stays uncluttered', () => {
    const pane = readFileSync(new URL('../rightPaneVisual.css', import.meta.url), 'utf8');

    // 原型 .tabRow 末尾只有一枚 26×26 的 .tabAdd，没有并排的宽度档位按钮，
    // 更没有「1×/2.5×」徽标文字挤在图标格里。倍率只保留在 title/aria-label。
    expect(pane).toContain('.appShell .workbenchTabs .workbenchUtilityActions > .workbenchWidthToggle {');
    expect(pane).toContain('.appShell .workbenchTabs .workbenchWidthToggleLabel {');
    expect(pane).toContain('display: none !important;');
    // 原型 .tabAdd（new-ui.html:714-717）不设边框。
    expect(pane).toMatch(/\.workbenchTabs \.workbenchUtilityActions > button\s*\{[^}]*border: 0 !important;/s);
  });
});
