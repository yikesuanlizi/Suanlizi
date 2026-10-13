import { describe, expect, it } from 'vitest';
import { getSlashCommandOptions, parseSlashCommand, shouldShowSlashList } from './slashCommands.js';

describe('parseSlashCommand', () => {
  it('parses Goal and Dynamic Workflow as independent creation commands', () => {
    expect(parseSlashCommand('/goal 重构认证模块')).toEqual({ kind: 'goal', args: '重构认证模块' });
    expect(parseSlashCommand('/workflow 并行分析仓库')).toEqual({ kind: 'workflow', args: '并行分析仓库' });
  });

  it('parses skills and mcp add commands with natural language arguments', () => {
    expect(parseSlashCommand('/skills add 创建一个代码审查 skill')).toEqual({
      kind: 'skills.add',
      args: '创建一个代码审查 skill',
    });
    expect(parseSlashCommand('/mcp add npx @playwright/mcp@latest')).toEqual({
      kind: 'mcp.add',
      args: 'npx @playwright/mcp@latest',
    });
    expect(parseSlashCommand('/skills add https://github.com/anthropics/skills/tree/main/skills/pdf\n继续读取更多说明')).toEqual({
      kind: 'skills.add',
      args: 'https://github.com/anthropics/skills/tree/main/skills/pdf\n继续读取更多说明',
    });
    const planCommand = parseSlashCommand('/plan 重构侧栏\n补充右侧面板和监控');
    expect(planCommand).toMatchObject({
      kind: 'task.mode',
      args: '重构侧栏\n补充右侧面板和监控',
    });
  });

  it('parses web search mode commands without treating normal messages as slash commands', () => {
    expect(parseSlashCommand('/web_search auto')).toEqual({
      kind: 'web_search.mode',
      mode: 'auto',
    });
    expect(parseSlashCommand(' /skills')).toEqual({ kind: 'none' });
  });

  it('parses one-shot task mode commands and compact', () => {
    expect(parseSlashCommand('/plan 重构侧栏')).toEqual({
      kind: 'task.mode',
      mode: 'plan',
      args: '重构侧栏',
    });
    expect(parseSlashCommand('/review apps/web/src/main.tsx')).toEqual({
      kind: 'task.mode',
      mode: 'review',
      args: 'apps/web/src/main.tsx',
    });
    expect(parseSlashCommand('/compact')).toEqual({ kind: 'compact' });
  });

  it('localizes slash command descriptions by selected locale', () => {
    expect(getSlashCommandOptions('en').find((option) => option.id === 'skills-add')).toMatchObject({
      title: 'Skills add',
      detail: 'Generate and install a Skill from natural language',
    });
    expect(getSlashCommandOptions('zh').find((option) => option.id === 'skills-add')).toMatchObject({
      title: 'Skills add',
      detail: '用自然语言生成并安装 Skill',
    });
    expect(getSlashCommandOptions('zh').find((option) => option.id === 'skills')).toMatchObject({
      detail: '列出并选择 Skill',
    });
    expect(getSlashCommandOptions('zh').find((option) => option.id === 'mcp')).toMatchObject({
      detail: '列出并启用 MCP',
    });
    expect(getSlashCommandOptions('zh').find((option) => option.id === 'plan')).toMatchObject({
      title: '计划',
    });
    expect(getSlashCommandOptions('en').map((option) => option.detail).join('\n')).not.toContain('打开');
  });
});

describe('shouldShowSlashList', () => {
  const base = { workspaceView: 'chat', hasActiveSlashOption: false, input: '/', busy: false, imageCount: 0 };

  it('列表在输入以 / 开头时显示', () => {
    expect(shouldShowSlashList(base)).toBe(true);
  });

  it('选中命令码后隐藏，避免盖住参数输入', () => {
    expect(shouldShowSlashList({ ...base, hasActiveSlashOption: true })).toBe(false);
  });

  it('命令码被消费后列表必须能重新打开（/skills 的回归点）', () => {
    // /skills 执行后输入框是 '/skills '，此时 activeSlashOption 必须已清空，
    // 否则列表再也不出现，只剩一个孤零零的命令码。
    expect(shouldShowSlashList({ ...base, input: '/skills ' })).toBe(true);
    expect(shouldShowSlashList({ ...base, input: '/mcp ' })).toBe(true);
  });

  it('工作流视图、忙碌中、有附件图片时不显示', () => {
    expect(shouldShowSlashList({ ...base, workspaceView: 'workflow' })).toBe(false);
    expect(shouldShowSlashList({ ...base, busy: true })).toBe(false);
    expect(shouldShowSlashList({ ...base, imageCount: 1 })).toBe(false);
  });

  it('非斜杠输入不显示', () => {
    expect(shouldShowSlashList({ ...base, input: '你好' })).toBe(false);
    expect(shouldShowSlashList({ ...base, input: '' })).toBe(false);
  });
});
