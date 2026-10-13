// BrowserWorkbench 静态渲染测试：标签栏/地址栏/导航按钮/容器结构（Phase 2）。
// 动态行为（多标签/导航/事件）由 tests/electron-phase2.test.ts 集成覆盖。
// — English: static render tests for BrowserWorkbench (Phase 2). Dynamic behavior
//   (tabs/navigation/events) is covered by the electron-phase2 integration tests.
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BrowserWorkbench, normalizeBrowserUrl } from './BrowserWorkbench.js';

describe('normalizeBrowserUrl', () => {
  it('localhost/回环/IP 无协议时补 http://（修复 localhost:5173 SSL 失败）', () => {
    expect(normalizeBrowserUrl('localhost:5173')).toBe('http://localhost:5173');
    expect(normalizeBrowserUrl('127.0.0.1:4127')).toBe('http://127.0.0.1:4127');
    expect(normalizeBrowserUrl('[::1]:8080')).toBe('http://[::1]:8080');
    expect(normalizeBrowserUrl('192.168.1.5:8080/path')).toBe('http://192.168.1.5:8080/path');
  });

  it('域名无协议时补 https://，已有协议保持不变', () => {
    expect(normalizeBrowserUrl('example.com')).toBe('https://example.com');
    expect(normalizeBrowserUrl('example.com/path?q=1')).toBe('https://example.com/path?q=1');
    expect(normalizeBrowserUrl('https://example.com')).toBe('https://example.com');
    expect(normalizeBrowserUrl('http://example.com')).toBe('http://example.com');
  });
});

describe('BrowserWorkbench', () => {
  it('渲染浏览器工作台结构：工具栏/标签条/View 容器', () => {
    const html = renderToStaticMarkup(React.createElement(BrowserWorkbench));
    expect(html).toContain('browserWorkbench');
    expect(html).toContain('browserAddress');
    expect(html).toContain('browserTabStrip');
    expect(html).toContain('browserViewContainer');
    // 无截图：不渲染任何 <img> 数据 URL。
    // — English: no screenshots — no <img> data URLs.
    expect(html).not.toContain('<img');
  });

  it('工具栏包含后退/前进/刷新/新建标签按钮与地址栏', () => {
    const html = renderToStaticMarkup(React.createElement(BrowserWorkbench));
    expect(html).toContain('aria-label="后退"');
    expect(html).toContain('aria-label="前进"');
    expect(html).toContain('aria-label="刷新"');
    expect(html).toContain('aria-label="新建标签"');
    expect(html).toContain('placeholder="输入网址，Enter 打开"');
  });

  it('无标签时显示「新建标签」空态入口', () => {
    const html = renderToStaticMarkup(React.createElement(BrowserWorkbench));
    expect(html).toContain('browserTabEmpty');
    expect(html).toContain('新建标签');
  });

  it('接收 active 状态以便切换工作台或打开覆盖层时隐藏原生视图', () => {
    const source = readFileSync(new URL('./BrowserWorkbench.tsx', import.meta.url), 'utf8');
    expect(source).toContain('export function BrowserWorkbench({');
    expect(source).toContain('active = true');
    expect(source).toContain('api.hideAllTabs({ threadId: threadScope })');
    expect(source).toContain(".settingsLayer, .dialogLayer");
    expect(source).toContain('onFocus={(event) => event.currentTarget.select()}');
  });

  /* 回归：唯一那个标签页点 × 关不掉。
     初始化 effect 曾经把 tabs 放进依赖，而它开头就清空 tabs/activeTabId 并
     在 listTabs 为空时自动新建标签。于是关掉最后一个标签 → tabs 变空 →
     effect 重跑 → 清空重建 → listTabs 空 → 又补一个标签，闭环绕回。
     断言依赖里不能再出现 tabs。
     — English: regression for the un-closable last tab. The init effect must
     not depend on tabs, or closing the last tab immediately re-creates it. */
  it('初始化 effect 只依赖 threadScope，不依赖 tabs', () => {
    const source = readFileSync(new URL('./BrowserWorkbench.tsx', import.meta.url), 'utf8');
    // 从初始化 effect 的起点向后找它自己的依赖数组；不能按下一个 useEffect
    // 定位，因为 effect 内部还有嵌套的 useEffect 片段。
    // — English: locate the dependency array by scanning forward; the effect
    // body itself contains nested useEffect fragments.
    const start = source.indexOf('// 初始化：获取 API');
    const depsStart = source.indexOf('}, [', start);
    const deps = source.slice(depsStart, source.indexOf(');', depsStart) + 2);
    expect(deps).toBe('}, [threadScope]);');
    expect(source).not.toContain('}, [threadScope, tabs]);');
  });

  it('事件回调从 tabsRef 读取最新标签，而非闭包快照', () => {
    const source = readFileSync(new URL('./BrowserWorkbench.tsx', import.meta.url), 'utf8');
    expect(source).toContain('const tabsRef = useRef<BrowserTabState[]>(tabs);');
    expect(source).toContain('const snapshot = tabsRef.current;');
  });
});
