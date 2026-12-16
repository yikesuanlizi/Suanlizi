import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { AccessPolicyConfig } from '@suanlizi/protocol';
import { AccessPolicyPage } from './AccessPolicyPage.js';

const policy: AccessPolicyConfig = {
  mode: 'workspace',
  workspaceRoot: 'D:\\nexus',
  persistentRules: [],
  temporaryGrants: [],
};

function render(mode: AccessPolicyConfig['mode']) {
  return renderToStaticMarkup(React.createElement(AccessPolicyPage, {
    locale: 'zh',
    value: { ...policy, mode },
    saving: false,
    notice: '',
    onModeChange: vi.fn(),
  }));
}

describe('AccessPolicyPage · 新对话默认权限', () => {
  it('只有一个开关，不再有三档分段', () => {
    const html = render('workspace');
    // 用户原话：「它只需要一个开关，权限在新对话的默认模式」
    expect(html).toContain('完全解放');
    // 分段控件里只有「开」「关」两个按钮（setSeg--2）。
    const segment = html.slice(html.indexOf('class="setSeg'));
    const buttons = [...segment.matchAll(/>(开|关|只读|工作区|完全解放)</g)].map((m) => m[1]);
    expect(buttons).toEqual(['开', '关']);
    // 旧的三档标签不能再作为可选项出现。
    expect(html).not.toMatch(/>只读</);
    expect(html).not.toMatch(/>工作区</);
  });

  it('删掉「生效范围」和「权限模式」两块', () => {
    const html = render('workspace');
    expect(html).not.toContain('生效范围');
    expect(html).not.toContain('权限模式');
    expect(html).not.toContain('重新载入');
    // 语义改成「新对话的默认权限」
    expect(html).toContain('新对话默认权限');
  });

  it('开关状态跟随 mode：完全解放时选中「开」', () => {
    const on = render('danger_full_access');
    // aria-pressed 落在「开」上
    expect(on).toMatch(/aria-pressed="true"[^>]*>开</);
    const off = render('workspace');
    expect(off).toMatch(/aria-pressed="true"[^>]*>关</);
  });

  it('权限动作写全局默认，而不是当前对话', () => {
    const source = readFileSync(new URL('./AccessPolicyPage.tsx', import.meta.url), 'utf-8');
    // 页面本身不该再直接调线程级接口
    expect(source).not.toContain('patchThreadAccessPolicy');
    expect(source).not.toContain('fetchThreadAccessPolicy');
    // 「当前对话」的说法要去掉：它现在是新对话的默认
    expect(source).not.toContain('当前对话');
  });
});
