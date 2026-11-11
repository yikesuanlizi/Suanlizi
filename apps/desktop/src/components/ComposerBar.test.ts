import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { defaultConfig } from '../config/defaults.js';
import { ComposerBar } from './ComposerBar.js';
import { readAppStyles } from '../styles/readStyleChain.js';

const here = dirname(fileURLToPath(import.meta.url));

describe('ComposerBar', () => {
  function renderComposer(overrides: Partial<React.ComponentProps<typeof ComposerBar>> = {}): string {
    return renderToStaticMarkup(React.createElement(ComposerBar, {
      activeSlashOption: null,
      activeThreadId: '',
      applyModelPreset: vi.fn(),
      botConfig: null,
      botStatus: null,
      busy: false,
      composerInputRef: React.createRef<HTMLTextAreaElement>(),
      config: defaultConfig,
      draggingImage: false,
      filteredSlashOptions: [],
      handleDrop: vi.fn(),
      handleFileSelect: vi.fn(),
      handlePaste: vi.fn(),
      images: [],
      input: '',
      modelPresets: [],
      openRemoteAssistants: vi.fn(),
      removeImage: vi.fn(),
      rightPaneVisible: true,
      selectSlashOption: vi.fn(),
      setActiveSlashOption: vi.fn(),
      setConfig: vi.fn(),
      setDraggingImage: vi.fn(),
      setInput: vi.fn(),
      slashVisible: false,
      stopTurn: vi.fn(),
      submitComposer: vi.fn(),
      ...overrides,
    }));
  }

  it('disables slash command mode while editing workflows', () => {
    const html = renderComposer({
      filteredSlashOptions: [{
        id: 'compact',
        command: '/compact',
        title: 'Compact',
        detail: 'Compact context',
      }],
      handleDrop: vi.fn(),
      input: '/compact',
      slashVisible: true,
      workflowMode: true,
    });

    expect(html).not.toContain('slashPalette');
    expect(html).toContain('输入工作流目标或节点修改要求');
    expect(html).toContain('计划模式');
    expect(html).toContain('首次创建必须先生成计划');
    expect(html).not.toContain('模型配置');
  });

  it('shows an explicit planning state for workflow generation', () => {
    const html = renderComposer({
      input: '读取当前项目目录',
      workflowMode: true,
      workflowPlanning: true,
    });

    expect(html).toContain('生成计划中');
    expect(html).toContain('disabled=""');
  });

  it('marks the composer action button with explicit running-state classes', () => {
    const idleHtml = renderComposer({ input: '你好' });
    const busyHtml = renderComposer({ busy: true });
    const planningHtml = renderComposer({ workflowMode: true, workflowPlanning: true });

    expect(idleHtml).toContain('class="sendButton"');
    expect(busyHtml).toContain('class="sendButton busy stopButton"');
    expect(planningHtml).toContain('class="sendButton busy planningButton"');
  });

  it('does not resize the composer based on the selected right-pane tab', () => {
    const source = readFileSync(join(here, 'ComposerBar.tsx'), 'utf-8');
    const html = renderComposer({ rightPaneVisible: true });

    expect(html).toContain('balancedWidth');
    expect(source).not.toContain("rightPaneTab === 'files'");
    expect(source).not.toContain('wideWidth');
  });

  it('keeps composer history as UX-only local storage', () => {
    const source = readFileSync(join(here, 'ComposerBar.tsx'), 'utf-8');
    expect(source).toContain('suanlizi.composer.history.v1');
    expect(source).not.toContain('suanlizi.composer.draft.v1');
    expect(source).toContain("event.key === 'ArrowUp'");
    expect(source).toContain("event.key === 'ArrowDown'");
  });

  it('renders remote bot bindings as platform icons instead of status text', () => {
    const html = renderComposer({
      activeThreadId: 'thread_current',
      botConfig: {
        weixin: {
          enabled: true,
          bridgeMode: 'desktop_managed',
          bridgeUrl: 'http://127.0.0.1:18790/api/v1/admin/rpc',
          accountId: 'wx_account',
          activeThreadId: 'thread_current',
          autoStartMonitor: true,
          syncHistoryOnConnect: true,
        },
        dingtalk: {
          enabled: true,
          connectionMode: 'stream',
          clientId: 'ding_client',
          clientSecret: 'ding_secret',
          robotCode: '',
          cardTemplateId: '',
          targetGroupName: '',
          targetGroupConversationId: '',
          targetGroupSessionWebhook: '',
          lastDetectedGroupConversationId: '',
          lastDetectedGroupSessionWebhook: '',
          lastDetectedGroupAt: '',
          allowedUsers: [],
          webhookSecret: '',
          activeThreadId: 'thread_current',
          autoStart: true,
        },
        feishu: { enabled: false },
        qq: { enabled: false },
        dwsCli: { enabled: false, binaryPath: '', clientId: '', clientSecret: '' },
      },
      botStatus: { weixin: { connected: true }, dingtalk: { configured: true, streamRunning: true } },
    });

    expect(html).toContain('remotePlatformIcon weixin');
    expect(html).toContain('remotePlatformIcon dingtalk');
    expect(html).toContain('微信、钉钉已绑定到当前对话');
    expect(html).not.toContain('2 个助手已绑定');
    expect(html).not.toContain('微信已绑定');
    expect(html).not.toContain('绑定到其他对话');
  });

  it('uses a message icon when no remote assistant is bound', () => {
    const html = renderComposer({ activeThreadId: 'thread_current' });

    expect(html).toContain('remoteBindingRobot');
    expect(html).not.toContain('远程助手未绑定');
    expect(html).not.toContain('远程助手未连接');
    expect(html).not.toContain('绑定到其他对话');
  });

  it('opens a platform selection menu before starting a remote assistant flow', () => {
    const source = readFileSync(join(here, 'ComposerBar.tsx'), 'utf-8');

    expect(source).toContain('remoteAssistantMenu');
    expect(source).toContain("selectRemoteAssistant('weixin')");
    expect(source).toContain("selectRemoteAssistant('dingtalk')");
  });

  it('uses a solid semantic send control for idle and busy states', () => {
    const styles = readAppStyles();
    const finalContract = styles.slice(styles.lastIndexOf('/* Suanlizi conversation surface contract */'));

    expect(finalContract).toContain('.appShell .sendButton');
    expect(finalContract).toContain('background: var(--nx-brand);');
    expect(finalContract).toContain('.appShell .sendButton.busy');
    expect(finalContract).toContain('border-radius: 10px;');
  });

  it('shows the execution mode only in the pill, without a second indicator next to it', () => {
    const chatHtml = renderComposer();
    const planHtml = renderComposer({ executionMode: 'plan' });
    const goalHtml = renderComposer({ executionMode: 'goal' });
    const opsHtml = renderComposer({ executionMode: 'ops' });
    const workflowHtml = renderComposer({ thinkingMode: 'workflow' });
    const source = readFileSync(join(here, 'ComposerBar.tsx'), 'utf-8');
    const styles = readAppStyles();
    const appSource = readFileSync(join(here, '..', 'App.tsx'), 'utf-8');

    // 执行模式只有一个可见入口：那枚胶囊。此前胶囊左侧还并列画了
    // 一份「计划 / Goal / Ops」指示器，同一状态出现两处。
    // — English: the pill is the only place the mode is shown.
    for (const html of [chatHtml, planHtml, goalHtml, opsHtml, workflowHtml]) {
      expect(html).not.toContain('modeIndicator');
      expect(html).not.toContain('modeIndicatorDismiss');
    }
    expect(chatHtml).toContain('modePill');
    expect(chatHtml).toContain('对话');
    expect(planHtml).toContain('>计划<');
    expect(goalHtml).toContain('>Goal<');
    expect(opsHtml).toContain('>Ops<');
    expect(workflowHtml).not.toContain('modeIndicator');

    // 手动选档位必须回写：胶囊的 onChange 接到 App 的 selectExecutionMode。
    // — Chinese: picking a mode by hand must write back to the store.
    expect(source).toContain('<ExecutionModePill');
    expect(source).toContain('onChange={(mode) => onExecutionModeChange(mode)}');
    expect(appSource).toContain('onExecutionModeChange={selectExecutionMode}');
    expect(appSource).not.toContain('onClearExecutionMode');

    expect(source).not.toContain('executionModeSelect');
    expect(source).toContain('ComposerThinkingMode');
    expect(styles).not.toContain('.modeIndicator');
    expect(appSource).toContain("submitExecutionMode('goal', command.args, attachments)");
    expect(appSource).toContain('submitDynamicWorkflow(command.args, attachments)');
    expect(appSource).not.toContain("submitExecutionMode('workflow'");
  });

  it('keeps the plus for attaching files and puts the branch picker in the tool row', () => {
    const html = renderComposer({ workspaceRoot: 'D:/repo', developmentBranch: 'feature/agent-console' });
    const source = readFileSync(join(here, 'ComposerBar.tsx'), 'utf-8');
    const branchSource = readFileSync(join(here, 'DevelopmentBranchPicker.tsx'), 'utf-8');

    // 输入框左侧的加号只负责选文件。
    expect(html).toContain('composerInputLine');
    expect(html).toContain('composerAttachButton');
    expect(source).toContain("t(config.locale, 'attachFile')");
    // 分支选择是工具条里独立的一枚 chip，不与加号合并。
    expect(html).toContain('composerToolsRow');
    expect(html).toContain('developmentBranchPicker');
    expect(html).toContain('developmentBranchButton');
    expect(html).toContain('developmentBranchLabel');
    // 全文名通过 title 悬浮展示。
    expect(html).toContain('选择开发分支：feature/agent-console');
    expect(branchSource).toContain('<Icon name="branch" />');
    expect(branchSource).not.toContain('<Icon name="plus" />');
    // 旧的「添加文件」文字 chip 已移除；加号按钮只有 title，不渲染可见文字。
    expect(html).not.toContain('<span>添加文件</span>');
    expect(html).toContain('title="添加文件"');
  });

  it('changes the intent prompt for Plan, Goal and Dynamic Workflow', () => {
    expect(renderComposer({ executionMode: 'plan' })).toContain('placeholder="输入规划目标…"');
    expect(renderComposer({ executionMode: 'goal' })).toContain('placeholder="输入目标任务…"');
    expect(renderComposer({ thinkingMode: 'workflow' })).toContain('placeholder="输入动态工作流目标…"');
  });

  it('keeps narrow columns from overflowing the composer controls', () => {
    const source = readAppStyles();

    expect(source).toContain('.composerBottom:not(.workflowMode)');
    expect(source).toContain('flex-wrap: wrap !important;');
    // 工具行按整行收缩，不再只针对旧的 .modeSelect。
    expect(source).toContain('.composerActions > *');
    expect(source).toContain('width: auto !important;');
    expect(source).toContain('width: 100% !important;');
    expect(source).toContain('.composerBottom .modelThinkingSelect');
    expect(source).toContain('overflow: hidden !important;');
  });
  it('keeps every composer icon on the shared line-icon family', () => {
    const source = readFileSync(join(here, 'ComposerBar.tsx'), 'utf-8');
    const icons = readFileSync(join(here, 'Icon.tsx'), 'utf-8');

    expect(source).toContain(`<Icon name="hand" />`);
    expect(source).toContain(`<Icon name="messageShield" />`);
    expect(source).toContain(`<Icon name="shieldAlert" />`);
    expect(source).toContain("tone: 'warning'");
    // 思考档位是横向滑轨（不是下拉菜单），Workflow 仍是独立档位。
    expect(source).toContain("ThinkingEffortSlider");
    expect(source).not.toContain("thinkingSlider");
    const effort = readFileSync(join(here, 'ThinkingEffortSlider.tsx'), 'utf-8');
    expect(effort).toContain("value: 'workflow'");
    expect(effort).toContain("label: 'Low'");
    expect(effort).toContain("label: 'XHigh'");
    expect(effort).toContain('role="slider"');
    // 执行模式收成一枚胶囊（圆点表状态），不再画「计划」图标。
    expect(source).not.toContain('listChecks');
    // 旧的「添加文件」文字 chip 已移除；加号只负责选文件，分支 chip 单独在工具条。
    // — English: the old attach chip is gone; the plus attaches files and the
    //   branch chip lives separately in the tool row.
    expect(source).not.toContain('fileButton chip');
    const branchPicker = readFileSync(join(here, 'DevelopmentBranchPicker.tsx'), 'utf-8');
    expect(branchPicker).toContain(`<Icon name="branch" />`);
    expect(branchPicker).toContain('developmentBranchLabel');
    expect(source).toContain("'folderOutline' : 'fileOutline'");
    expect(source).toContain(`<Icon name="fileOutline" />`);
    // 运行模式已收敛：不再有「缓存优先 / 长运行」下拉。

    // 图标系统已完全移除 FontAwesome：不允许任何实心映射或依赖回流
    expect(icons).not.toContain('fontAwesomeIcons');
    expect(icons).not.toContain('FontAwesome');
    expect(icons).not.toContain('@fortawesome');
  });


  it('no longer groups model presets under a 已保存 / Saved label', () => {
    for (const file of ['ComposerBar.tsx']) {
      const src = readFileSync(join(here, file), 'utf-8');
      expect(src).not.toContain("'已保存'");
      expect(src).not.toContain("'Saved'");
      expect(src).not.toContain('dropdownGroup');
    }
  });

  it('keeps the model preset draft concept fully removed', () => {
    const models = readFileSync(join(here, 'settings', 'ModelsPage.tsx'), 'utf-8');
    // 保存接口不再接受 draft/published 状态
    expect(models).not.toContain("'draft' | 'published'");
    for (const banned of ['保存为草稿', '保存为正式预设', '恢复草稿', '当前编辑草稿', '__draft__']) {
      expect(models).not.toContain(banned);
    }
  });

});
