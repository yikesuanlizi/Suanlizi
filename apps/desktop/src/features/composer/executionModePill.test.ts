import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EXECUTION_MODE,
  EXECUTION_MODE_COPY,
  EXECUTION_MODES,
  executionModeHint,
  executionModeLabel,
  executionModeMenuKey,
  executionModeOverrides,
  stepExecutionMode,
  type ComposerExecutionMode,
} from './executionMode.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const componentRoot = path.resolve(here, '..', '..', 'components');

describe('执行模式胶囊', () => {
  it('保留 chat / plan / goal / ops 四个档，一个不少', () => {
    expect([...EXECUTION_MODES]).toEqual(['chat', 'plan', 'goal', 'ops']);
  });

  it('默认档是普通对话（chat）', () => {
    expect(DEFAULT_EXECUTION_MODE).toBe('chat');
    expect(EXECUTION_MODES).toContain(DEFAULT_EXECUTION_MODE);
  });

  it('四个模式都有中文文案和提示', () => {
    for (const mode of EXECUTION_MODES) {
      expect(EXECUTION_MODE_COPY[mode].label.zh).toBeTruthy();
      expect(EXECUTION_MODE_COPY[mode].label.en).toBeTruthy();
      expect(EXECUTION_MODE_COPY[mode].hint.zh).toBeTruthy();
      expect(executionModeLabel(mode, 'zh')).toBe(EXECUTION_MODE_COPY[mode].label.zh);
      expect(executionModeHint(mode, 'en')).toBe(EXECUTION_MODE_COPY[mode].hint.en);
    }
  });

  it('只有 Goal 走最高自治配置，其余三档不改权限', () => {
    expect(executionModeOverrides('goal')).not.toBeNull();
    expect(executionModeOverrides('chat')).toBeNull();
    expect(executionModeOverrides('plan')).toBeNull();
    expect(executionModeOverrides('ops')).toBeNull();
  });

  it('上下键在四档之间循环，不会走出集合', () => {
    const all: ComposerExecutionMode[] = [];
    let current: ComposerExecutionMode = 'chat';
    for (let i = 0; i < 4; i += 1) {
      current = stepExecutionMode(current, 1);
      all.push(current);
    }
    expect(all).toEqual(['plan', 'goal', 'ops', 'chat']);
    expect(stepExecutionMode('chat', -1)).toBe('ops');
    expect(stepExecutionMode('chat', 0)).toBe('chat');
  });

  it('键盘行为：关闭态的 Enter/Space/方向键打开菜单，展开态上下移动、Enter 提交、Escape 关闭', () => {
    expect(executionModeMenuKey('Enter', false)).toEqual({ action: 'open' });
    expect(executionModeMenuKey(' ', false)).toEqual({ action: 'open' });
    expect(executionModeMenuKey('ArrowDown', false)).toEqual({ action: 'open' });
    expect(executionModeMenuKey('ArrowDown', true)).toEqual({ action: 'move', delta: 1 });
    expect(executionModeMenuKey('ArrowUp', true)).toEqual({ action: 'move', delta: -1 });
    expect(executionModeMenuKey('Enter', true)).toEqual({ action: 'commit' });
    expect(executionModeMenuKey('Escape', true)).toEqual({ action: 'close' });
    expect(executionModeMenuKey('a', true)).toEqual({ action: 'none' });
  });

  it('组件渲染四个菜单项而不是四个平铺按钮', () => {
    const source = readFileSync(path.join(componentRoot, 'ExecutionModePill.tsx'), 'utf-8');
    expect(source).toContain('EXECUTION_MODES.map');
    expect(source).toContain('className="modePill"');
    // 模式是单选：菜单项带 menuitemradio 角色。菜单本身已迁到统一的
    // MenuSurface 组件，角色按条传（aria-checked 因选项而异，不能用
    // 一份共享的 itemProps），所以断言的是配置里的 role 字段。
    // — Chinese: the menu moved to the shared MenuSurface, so the radio
    //   role is now per-item config rather than a literal attribute.
    expect(source).toContain("role: 'menuitemradio'");
    expect(source).toContain('ariaChecked: candidate === mode');
    // 只有一枚触发器：不再有 modeSeg / modeBtn 的平铺分段控件。
    expect(source).not.toContain('modeSeg');
    expect(source).not.toContain('modeBtn');
  });

  it('胶囊写回的是同一个执行模式状态，没有引入新模式', () => {
    const bar = readFileSync(path.join(componentRoot, 'ComposerBar.tsx'), 'utf-8');
    expect(bar).toContain('<ExecutionModePill');
    expect(bar).toContain('onChange={(mode) => onExecutionModeChange(mode)}');
    expect(bar).toContain('<ThinkingEffortSlider');
  });
});