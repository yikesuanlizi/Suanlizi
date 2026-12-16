import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readStyleChain } from './styles/readStyleChain.js';

const here = dirname(fileURLToPath(import.meta.url));

describe('settings navigation', () => {
  it('switches settings pages with internal state instead of anchor scrolling', () => {
    const source = readFileSync(join(here, 'components', 'SettingsDrawer.tsx'), 'utf-8');
    const shell = readFileSync(join(here, 'components', 'settings', 'SettingsShell.tsx'), 'utf-8');

    // activeSection state 仍在主 SettingsDrawer 中管理
    expect(source).toContain('const [activeSection, setActiveSection]');
    // tab 切换 onClick 已迁到 SettingsShell.tsx
    expect(shell).toContain("onClick={() => setActiveSection(tab.id)}");
    expect(source).not.toContain('href="#settings-');
    expect(shell).not.toContain('href="#settings-');
  });

  it('keeps the settings layer fixed instead of sharing drawer panel layout', () => {
    const css = readStyleChain(join(here, 'styles.css'));

    expect(css).toMatch(/\.settingsLayer\s*\{[^}]*fixed[^}]*inset-0[^}]*z-20/s);
    expect(css).not.toMatch(/\.settingsLayer\s*,\s*\.settingsDrawer\s*\{/);
  });

  it('offers built-in and custom user avatar controls in appearance settings', () => {
    const appearance = readFileSync(join(here, 'components', 'settings', 'AppearancePage.tsx'), 'utf-8');
    const avatar = readFileSync(join(here, 'components', 'UserAvatar.tsx'), 'utf-8');

    // 内置头像选择在独立组件里，外观页只挂一行 <UserAvatarPicker />。
    // 原型 new-ui.html:4281-4285 这一组只有「当前头像 + 上传 + 恢复默认」，
    // 对齐原型时把 14 款内置头像的 map 删了，桌面端因此一个都选不到；
    // 用户要求恢复，用独立组件承载以免外观页继续膨胀。
    const picker = readFileSync(join(here, 'components', 'settings', 'UserAvatarPicker.tsx'), 'utf-8');
    expect(picker).toContain('USER_AVATAR_OPTIONS.map');
    expect(picker).toContain('role="radiogroup"');
    expect(appearance).toContain('<UserAvatarPicker');
    expect(appearance).toContain('accept="image/*"');
    expect(appearance).toContain('customUserAvatarDataUrl');
    expect(appearance).toContain('恢复默认头像');
    expect(avatar).toContain("DEFAULT_USER_AVATAR_ID: UserAvatarId = 'asteroid'");
    expect(avatar).toContain("id: 'mushroom'");
  });

  it('offers memory controls in the right-pane knowledge tab', () => {
    const drawer = readFileSync(join(here, 'components', 'SettingsDrawer.tsx'), 'utf-8');
    const knowledge = readFileSync(join(here, 'components', 'workbench', 'KnowledgeWorkbench.tsx'), 'utf-8');
    const tabs = readFileSync(join(here, 'components', 'workbench', 'WorkbenchTabs.tsx'), 'utf-8');
    const main = readFileSync(join(here, 'App.tsx'), 'utf-8');

    // 记忆与个人知识库不再占设置面板左侧导航。
    expect(drawer).not.toContain("{ id: 'memory'");
    expect(drawer).not.toContain("{ id: 'knowledge'");
    expect(tabs).toContain("id: 'knowledge'");
    expect(knowledge).toContain('knowledgeWorkbench');
    expect(knowledge).toContain('/api/memories');
    expect(knowledge).toContain('onSaveMemorySettings');
    expect(knowledge).toContain('/api/memories/export');
    expect(knowledge).toContain('registerMemory');
    expect(knowledge).toContain('onToggleThreadMemoryEnabled');
    expect(main).toContain('memoryExcluded');
  });

  it('keeps every desktop settings domain mounted while removing only normal-page teaching copy', () => {
    const drawer = readFileSync(join(here, 'components', 'SettingsDrawer.tsx'), 'utf-8');
    const appearance = readFileSync(join(here, 'components', 'settings', 'AppearancePage.tsx'), 'utf-8');
    const accessPolicy = readFileSync(join(here, 'components', 'settings', 'AccessPolicyPage.tsx'), 'utf-8');
    const agents = readFileSync(join(here, 'components', 'settings', 'AgentsPage.tsx'), 'utf-8');
    const monitor = readFileSync(join(here, 'components', 'settings', 'MonitorPage.tsx'), 'utf-8');
    const tools = readFileSync(join(here, 'components', 'settings', 'ToolsPage.tsx'), 'utf-8');

    for (const page of ['ModelsPage', 'AccessPolicyPage', 'AppearancePage', 'ToolsPage', 'MonitorPage', 'AgentsPage']) {
      expect(drawer).toContain(`<${page}`);
    }
    expect(drawer).toContain('<AboutPage');
    expect(drawer).not.toContain('<MemoryPage');
    expect(drawer).not.toContain('<KnowledgeBasesPage');
    expect(tools).toContain('mcps.map((mcp)');
    expect(tools).not.toContain('className="breadcrumb"');
    expect(appearance).not.toContain('用于右侧用户消息');
    expect(accessPolicy).not.toContain('设置页只保存持久允许');
    expect(agents).not.toContain('微信优先，其他平台沿用同一网关');
    expect(monitor).not.toContain('三级限流策略');
  });

  it('uses a dense settings workbench layout instead of full-width stacked cards', () => {
    const css = readStyleChain(join(here, 'styles.css'));

    expect(css).toContain('/* Suanlizi settings workbench density contract */');
    expect(css).toContain('.settingsLayer .settingsDrawer .settingsSection');
    expect(css).toMatch(/max-width:\s*1040px\s*!important;/);
    expect(css).toMatch(/grid-template-columns:\s*minmax\(112px,\s*148px\)\s+minmax\(0,\s*1fr\)\s*!important;/);
    expect(css).toContain('.settingsLayer .settingsDrawer .settingsCard');
    expect(css).toMatch(/display:\s*grid\s*!important;/);
    expect(css).toMatch(/grid-template-columns:\s*minmax\(112px,\s*148px\)\s+minmax\(0,\s*1fr\)\s+auto\s*!important;/);
    expect(css).toMatch(/border-radius:\s*8px\s*!important;/);
  });
});
