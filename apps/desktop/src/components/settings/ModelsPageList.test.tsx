import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
import { describe, expect, it, vi } from 'vitest';
import { defaultConfig } from '../../config/defaults.js';
import { ModelsPage } from './ModelsPage.js';

const providers = [
  { id: 'custom_ai', name: '忆AI', baseUrl: 'https://api.zxcbug.com/', apiKeyEnvVar: '', protocol: 'openai' as const, isLocal: false },
  { id: 'deepseek', name: 'DeepSeek', baseUrl: 'https://api.deepseek.com', apiKeyEnvVar: 'DEEPSEEK_API_KEY', protocol: 'openai' as const, isLocal: false },
  { id: 'nvidia', name: 'NVIDIA NIM', baseUrl: 'https://integrate.api.nvidia.com/v1', apiKeyEnvVar: 'NVIDIA_API_KEY', protocol: 'openai' as const, isLocal: false },
  { id: 'giteeai', name: 'Gitee AI', baseUrl: 'https://ai.gitee.com/v1', apiKeyEnvVar: 'GITEE_API_KEY', protocol: 'openai' as const, isLocal: false },
];
const presets = [
  { id: 'p1', name: '忆AI / deepseek-v4.1-flash', config: { provider: 'custom_ai', model: 'deepseek-v4.1-flash', baseUrl: 'https://api.zxcbug.com/' }, createdAt: 'x', updatedAt: 'x' },
  { id: 'p5', name: '忆AI / glm-5.3-flash', config: { provider: 'custom_ai', model: 'glm-5.3-flash', baseUrl: 'https://api.zxcbug.com/' }, createdAt: 'x', updatedAt: 'x' },
  { id: 'p2', name: 'DeepSeek / deepseek-v4-pro', config: { provider: 'deepseek', model: 'deepseek-v4-pro', baseUrl: 'https://api.deepseek.com' }, createdAt: 'x', updatedAt: 'x' },
  { id: 'p3', name: 'NVIDIA NIM / nemotron', config: { provider: 'nvidia', model: 'nemotron', baseUrl: 'https://integrate.api.nvidia.com/v1' }, createdAt: 'x', updatedAt: 'x' },
  { id: 'p4', name: 'Gitee AI / qwen3.8-flash', config: { provider: 'giteeai', model: 'qwen3.8-flash', baseUrl: 'https://ai.gitee.com/v1' }, createdAt: 'x', updatedAt: 'x' },
];

function render(){
  return renderToStaticMarkup(React.createElement(ModelsPage, {
    locale: 'zh',
    config: defaultConfig,
    modelConfigDraft: { provider: 'deepseek', model: 'deepseek-v4-pro', baseUrl: 'https://api.deepseek.com' },
    setModelConfigDraft: vi.fn(),
    providers,
    keyStates: [],
    modelPresets: presets,
    deleteModelPreset: vi.fn(), deleteCustomProvider: vi.fn(),
    listProviderIconTabs: vi.fn(async () => []), saveProviderIcon: vi.fn(async () => {}),
    apiKeyDraft: '',
    setApiKeyDraft: vi.fn(),
    modelKeySource: 'env',
    setModelKeySource: vi.fn(),
    showSavedModelKey: false,
    setShowSavedModelKey: vi.fn(),
    modelKeyNotice: '',
    setModelKeyNotice: vi.fn(),
    hasSavedModelKey: false,
    hasConfiguredModelEnvVar: false,
    modelEnvVarDraft: 'DEEPSEEK_API_KEY',
    setModelEnvVarDraft: vi.fn(),
    modelEnvVarOptions: [],
    customProviderName: '',
    setCustomProviderName: vi.fn(),
    selectModelProviderDraft: vi.fn(),
    loadModelPresetIntoDraft: vi.fn(),
    selectPreset: vi.fn(),
    startNewModelPreset: vi.fn(),
    handleSaveModelConfig: vi.fn(),
    handleSetCurrentModelConfig: vi.fn(),
    resetModelDraft: vi.fn(),
    markDirty: vi.fn(),
    dirtyFields: {},
  }));
}

describe('ModelsPage flat list', () => {
  it('shows all preset rows at once in the prototype provider list and per-row delete icons', () => {
    const html = render();
    // 不再有下拉选择器
    expect(html).not.toContain('modelPresetSelect');
    // 同厂商两个模型，所有五行均渲染
    expect((html.match(/class="provM( |")/g) ?? []).length).toBe(5);
    expect((html.match(/class="prov( |")/g) ?? []).length).toBe(4);
    expect(html).toContain('为忆AI添加模型');
    expect(html).toContain('删除厂商 忆AI');
    // 原型 .provM 是纯文字可点选（整行点开右侧表单），没有常驻的「修改」按钮 ——
    // 常驻两个 20px 图标会占 47.5px，把模型名挤到 136px 截断。删除保留（hover 显示）。
    expect(html).not.toContain('title="修改"');
    expect((html.match(/title="删除"/g) ?? []).length).toBe(5);
    // 模型行整行可点选打开右侧表单（5 个），厂商行也可点选切换厂商（4 个）
    expect((html.match(/role="button"/g) ?? []).length).toBe(9);
    // 原型左侧厂商列表不画品牌图标（new-ui.html:4232-4239 只有 provN / provC / provM）
    expect(html).not.toContain('modelPresetRowIcon');
    expect(html).not.toContain('modelPresetRow');
    expect((html.match(/class="provN"/g) ?? []).length).toBe(4);
    // 自定义厂商优先尝试其 API 站点图标，绝不推断模型品牌。
    expect(html).not.toContain('https://api.zxcbug.com/favicon.ico');
    expect(html).not.toContain('modelBrandBadge');
    // 新建 / 上下文参考按原型排在 .setActions 操作栏（.setIcon 那一排）
    expect(html).toContain('新建模型配置');
    expect(html).toContain('编辑上下文参考');
    expect(html).toContain('setIcon');
    // 编辑表单是**常驻右栏**（原型 new-ui.html 的 .setSplit / .setSplitR），
    // 不再是点开才出现的模态弹层 —— 断言常驻分栏而不是「默认不渲染」。
    expect(html).toContain('setSplit');
    expect(html).toContain('setSplitL');
    expect(html).toContain('setSplitR');
    expect(html).not.toContain('modelEditorLayer');
    expect(html).not.toContain('默认模型');
    expect(html).toContain('modelProviderSelect');
  });

  it('folds provider groups and keeps the actions under the form', () => {
    const html = render();

    // 用户原话：「模型为什么不能根据厂商折叠呢？」
    // 每个厂商行前一个 ▸/▾ 折叠箭头，并且带 aria-expanded，
    // 折叠状态由 React state 管，不靠 CSS 隐藏。
    expect((html.match(/class="provToggle"/g) ?? []).length).toBe(4);
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('折叠 忆AI');
    // 折叠后的文案是渲染时才出现的（默认全部展开）。
    expect(html).not.toContain('展开 忆AI');
    // 左列顶部有批量折叠开关。
    expect(html).toContain('provListHead');
    expect(html).toContain('provListToggle');
    expect(html).toContain('折叠全部');

    // 用户原话：「这个保存修改和折叠放在表单下面」——
    // 操作区必须在右列表单内部，且排在最后一个表单项之后。
    const splitRight = html.slice(html.indexOf('setSplitR'));
    expect(splitRight).toContain('setActions setActions--form');
    expect(splitRight.indexOf('setActions setActions--form')).toBeGreaterThan(splitRight.indexOf('已保存密钥'));
    // 顶部不再有独立的操作栏（保存按钮不在 .setMainScroll 顶层）。
    const mainScroll = html.slice(html.indexOf('setMainScroll'));
    expect(mainScroll.indexOf('setActions setActions--form')).toBeGreaterThan(mainScroll.indexOf('setSplitR'));
  });

  it('marks the edited model row, not the whole provider block', () => {
    const html = render();
    const source = readFileSync(new URL('./ModelsPage.tsx', import.meta.url), 'utf-8');

    // 用户原话：「怎么选中模型只是厂商范围不是模型行？」
    // 之前 .prov--on 打在厂商容器上，模型行是它的子元素，
    // 于是「选中一个模型」看起来像「整块厂商被选中」。
    // 现在厂商容器只有 prov--has-editing（弱标记），选中态落在模型行的 provM--on 上。
    expect(html).not.toContain('prov--on');
    expect(html).toContain('prov--has-editing');

    // 选中态挂到模型行上（editingPresetId 命中哪一行，哪一行才有 provM--on）。
    expect(source).toContain("isEditing ? 'provM--on' : ''");
    expect(source).toContain('editingPresetId === preset.id');
    // 厂商容器只保留「这一组里有正在编辑的模型」这个弱标记。
    expect(source).toContain("groupHasEditing ? 'prov--has-editing' : ''");
  });

  it('persists the collapsed provider state across settings drawer sessions', () => {
    const source = readFileSync(new URL('./ModelsPage.tsx', import.meta.url), 'utf-8');

    // 用户原话：「这个折叠不是存储状态，我关了设置页面下次就重置展开了」
    // 折叠状态必须落到存储里，不能只活在组件 state。
    expect(source).toContain('suanlizi.settings.models.collapsedProviders');
    expect(source).toContain('localStorage.getItem');
    expect(source).toContain('localStorage.setItem');
    // 读回来的折叠集合要喂给初始 state。
    expect(source).toContain('useState<Record<string, boolean>>(() => loadCollapsedProviders())');
    // 改动后要立刻写回，不必等面板关闭。
    expect(source).toContain('saveCollapsedProviders(collapsedProviders)');
  });
});
