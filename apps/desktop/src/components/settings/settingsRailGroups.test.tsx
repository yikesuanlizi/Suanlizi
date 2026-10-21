// 轨道 C：设置外壳左导航分组渲染守卫。
// 分组小标题只影响视觉层级，不改变标签顺序，也不丢任何分区。
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { SettingsShell, type SettingsSaveState, type SettingsTab } from './SettingsShell.js';

const baseSaveState: SettingsSaveState = {
  dirty: false,
  saving: false,
  error: null,
  savedToastAt: null,
};

const tabs: SettingsTab[] = [
  { id: 'agent', label: '模型' },
  { id: 'accessPolicy', label: '权限' },
  { id: 'appearance', label: '外观' },
  { id: 'memory', label: '记忆' },
  { id: 'knowledge', label: '个人知识库' },
  { id: 'runtime', label: '运行参数' },
  { id: 'ssh', label: 'SSH 配置' },
  { id: 'monitor', label: '监控' },
  { id: 'plugins', label: '插件中心' },
  { id: 'remote', label: '远程助手' },
  { id: 'about', label: '关于' },
];

function renderShell(overrides: {
  locale?: 'zh' | 'en';
  settingsTabs?: SettingsTab[];
  saveState?: Partial<SettingsSaveState>;
} = {}): string {
  return renderToStaticMarkup(React.createElement(SettingsShell, {
    locale: overrides.locale ?? 'zh',
    open: true,
    onClose: vi.fn(),
    settingsTabs: overrides.settingsTabs ?? tabs,
    activeSection: 'agent',
    setActiveSection: vi.fn(),
    saveState: { ...baseSaveState, ...overrides.saveState },
    onSave: vi.fn(),
    onCancel: vi.fn(),
    visualThemeMode: 'light',
    onToggleTheme: vi.fn(),
  }));
}

function railGroups(html: string): string[] {
  return [...html.matchAll(/class="settingsNavGroup">([^<]*)</g)].map((match) => match[1]);
}

describe('设置外壳左导航 · 分组小标题', () => {
  it('按 智能体 / 运行时 / 关于 三段渲染分组小标题', () => {
    const groups = railGroups(renderShell());
    expect(groups).toEqual(['智能体', '运行时', '关于']);
  });

  it('英文 locale 下分组小标题走 en 文案', () => {
    const groups = railGroups(renderShell({ locale: 'en' }));
    expect(groups).toEqual(['Agent', 'Runtime', 'About']);
  });

  it('11 个分区全部保留，一个都不丢（个人知识库与相邻项同级）', () => {
    const html = renderShell();
    for (const tab of tabs) {
      expect(html).toContain(`>${tab.label}<`);
    }
    // 分组只加标题，不新增或删除导航按钮
    expect([...html.matchAll(/aria-current="page"/g)]).toHaveLength(1);
    expect([...html.matchAll(/class="settingsNavLabel"/g)]).toHaveLength(tabs.length);
  });

  it('tab 显式给出 group 时以它为准', () => {
    const groups = railGroups(renderShell({
      settingsTabs: [
        { id: 'agent', label: '模型', group: 'runtime' },
        { id: 'runtime', label: '运行参数' },
      ],
    }));
    // 两个都在「运行时」，且顺序按给定顺序
    expect(groups).toEqual(['运行时']);
  });

  it('未登记的 tab id 归入第一个分组，不被丢弃', () => {
    const html = renderShell({
      settingsTabs: [{ id: 'brandNew', label: '新分区' }],
    });
    expect(html).toContain('>新分区<');
    expect(railGroups(html)).toEqual(['智能体']);
  });

  /* 左下角那枚整宽「关闭」钮已删除（用户反馈多余）：关闭只留顶栏右侧那一枚。
     这里改为守住新契约 —— rail 不再有底部操作区，顶栏关闭仍在。 */
  it('rail 底部不再挂关闭按钮，关闭只走顶栏那一枚', () => {
    const html = renderShell();
    expect(html).not.toContain('settingsRailFoot');
    expect(html).toMatch(/class="iconButton settingsTopIcon"[\s\S]*?aria-label="关闭设置"/);
  });
});

describe('设置外壳顶栏 · 保存态与保存全部', () => {
  it('未改动时保存态为 clean', () => {
    const html = renderShell();
    expect(html).toMatch(/class="settingsSaveState" data-state="clean"/);
    expect(html).toContain('没有未保存的更改');
  });

  it('dirty 时保存态切到 dirty 并给出未保存提示', () => {
    const html = renderShell({ saveState: { dirty: true } });
    expect(html).toMatch(/class="settingsSaveState" data-state="dirty"/);
    expect(html).toContain('有未保存的改动');
  });

  it('刚保存完 2 秒内显示 saved', () => {
    const html = renderShell({ saveState: { savedToastAt: Date.now() } });
    expect(html).toMatch(/class="settingsSaveState" data-state="saved"/);
    expect(html).toContain('已保存');
  });
  it('保存中时保存态为 dirty 且保存按钮禁用', () => {
    const html = renderShell({ saveState: { saving: true } });
    expect(html).toMatch(/class="settingsSaveState" data-state="dirty"/);
    expect(html).toMatch(/class="settingsSaveAll"[^>]*disabled=""/);
  });

  it('顶栏渲染保存全部主按钮、主题切换、关闭三个控件', () => {
    const html = renderShell();
    expect(html).toContain('settingsSaveAll');
    expect(html).toContain('保存全部');
    // 原型 new-ui.html:2109-2114 的两个图标钮都是 .setTopIcon；
    // desktop 侧沿用 settingsTopIcon 一个类，旧的 settingsThemeToggle /
    // settingsCloseButton 被 components.css 的 !important 钉在 34x34/r10，故已移除。
    expect(html).toContain('settingsTopIcon');
    expect(html).not.toContain('settingsThemeToggle');
    expect(html).not.toContain('settingsCloseButton');
    expect(html).toContain('settingsHeadDiv');
  });
});
