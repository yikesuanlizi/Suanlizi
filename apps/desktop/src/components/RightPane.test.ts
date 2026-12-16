import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { RightPane } from './RightPane.js';
import { readAppStyles } from '../styles/readStyleChain.js';

const here = dirname(fileURLToPath(import.meta.url));

describe('RightPane', () => {
  it('keeps the workbench empty and utility controls disabled without a selected thread', () => {
    const html = renderToStaticMarkup(React.createElement(RightPane, {
      activeTab: 'browser',
      activeThreadId: '',
      activeThreadTitle: '',
      activeThread: null,
      busy: false,
      threadChildren: [],
      runtimeItems: [],
      locale: 'zh',
      workspaceRoot: 'D:/remembered/project',
      onTabChange: vi.fn(),
    }));

    expect(html).toContain('活动');
    expect(html).not.toContain('aria-label="智能体"');
    expect(html).toContain('disabled=""');
    expect(html).not.toContain('workbenchDynamicTab');
    expect(html).not.toContain('browserWorkbench');
    expect(html).not.toContain('workspaceFiles');
    expect(html).not.toContain('terminalPanel');
  });

  it('renders only fixed tabs at startup and keeps utilities behind the add menu', () => {
    const html = renderToStaticMarkup(React.createElement(RightPane, {
      activeTab: 'activity',
      activeThreadId: 'thread_1',
      activeThreadTitle: 'Test Thread',
      busy: false,
      threadChildren: [],
      runtimeItems: [],
      activeThread: {
        threadId: 'thread_1',
        title: 'Test Thread',
        status: 'idle',
        turnCount: 0,
        createdAt: '2026-07-18T00:00:00.000Z',
        updatedAt: '2026-07-18T00:00:00.000Z',
      },
      locale: 'zh',
      workspaceRoot: 'E:/langchain',
      onTabChange: vi.fn(),
      onToggleMemoryExcluded: vi.fn(),
    }));

    expect(html).toContain('活动');
    expect(html).not.toContain('aria-label="智能体"');
    expect(html).toContain('文件');
    expect(html).toContain('workbenchUtilityTabs');
    expect(html).not.toContain('workbenchDynamicTab');
    expect(html).not.toContain('browserPanel');
  });

  it('renders activity tab with idle state when not busy', () => {
    const html = renderToStaticMarkup(React.createElement(RightPane, {
      activeTab: 'activity',
      activeThreadId: 'thread_1',
      activeThreadTitle: 'Test',
      busy: false,
      threadChildren: [],
      runtimeItems: [],
      activeThread: {
        threadId: 'thread_1',
        title: 'Test',
        status: 'idle',
        turnCount: 0,
        createdAt: '2026-07-18T00:00:00.000Z',
        updatedAt: '2026-07-18T00:00:00.000Z',
      },
      locale: 'zh',
      workspaceRoot: 'E:/langchain',
      onTabChange: vi.fn(),
    }));

    expect(html).toContain('等待开始');
  });

  it('renders only the requested child in the on-demand detail tab', () => {
    const thread = { threadId: 'main', title: 'Main', status: 'idle', turnCount: 1, createdAt: '', updatedAt: '' };
    const html = renderToStaticMarkup(React.createElement(RightPane, {
      activeTab: 'agents', activeThreadId: 'main', activeThreadTitle: 'Main', activeThread: thread,
      agentDetailRequest: { threadId: 'child', nonce: 1 }, busy: false, locale: 'zh', workspaceRoot: '',
      onTabChange: vi.fn(),
      threadChildren: ['other', 'child'].map(id => ({
        thread: { ...thread, threadId: id, title: id, parentThreadId: 'main' },
        state: { status: 'terminal' }, edge: { parentThreadId: 'main' }, latestTurn: { status: 'completed' },
        items: [{ id, type: 'agent_message', text: id + '-reply' }],
      })) as never[],
    }));
    expect(html).toContain('workbenchDynamicTab');
    expect(html).toContain('class="agentDetail"');
    expect(html).toContain('已完成');
    expect(html).toContain('child-reply');
    expect(html).not.toContain('other-reply');
    expect(html).not.toContain('agSplit');
    expect(html).not.toContain('0 / ');
  });

  it('does not open the Ops tab from historical thread metadata alone', () => {
    const html = renderToStaticMarkup(React.createElement(RightPane, {
      activeTab: 'activity',
      activeThreadId: 'thread_ops',
      activeThreadTitle: 'Ops',
      busy: false,
      threadChildren: [],
      activeThread: {
        threadId: 'thread_ops',
        title: 'Ops',
        mode: 'ops',
        taskPreset: 'ops',
        status: 'idle',
        turnCount: 0,
        createdAt: '2026-07-18T00:00:00.000Z',
        updatedAt: '2026-07-18T00:00:00.000Z',
      },
      locale: 'zh',
      workspaceRoot: 'E:/langchain',
      onTabChange: vi.fn(),
    }));

    expect(html).not.toContain('运维');
  });


  it('routes item trace jumps through the monitor with the active thread scope', () => {
    const appSource = readFileSync(join(here, '..', 'App.tsx'), 'utf-8');
    const workbenchSource = readFileSync(join(here, 'workbench', 'WorkspaceWorkbench.tsx'), 'utf-8');

    expect(appSource).toContain('const jumpToMonitor = useCallback');
    expect(appSource).toContain('if (itemId && !runId && !eventId && !threadId)');
    expect(appSource).toContain('runMonitor.focusTraceTarget({ runId: targetRunId, eventId, itemId })');
    expect(workbenchSource).toContain('threadId: activeThreadId');
  });

  it('does not keep forcing the files tab after the same external preview request was handled', () => {
    const workbenchSource = readFileSync(join(here, 'workbench', 'WorkspaceWorkbench.tsx'), 'utf-8');

    expect(workbenchSource).toContain('handledPreviewRequestKeyRef');
    expect(workbenchSource).toContain('if (handledPreviewRequestKeyRef.current === previewRequestKey) return');
    expect(workbenchSource).not.toContain("}, [externalPreviewRequest, activeTab, onTabChange]);");
  });

  it('wraps each workbench tab body in a motion-aware panel', () => {
    const workbenchSource = readFileSync(join(here, 'workbench', 'WorkspaceWorkbench.tsx'), 'utf-8');
    const styles = readAppStyles();

    expect(workbenchSource).toContain('function workbenchPanelClassName');
    expect(workbenchSource).toContain("className={workbenchPanelClassName('activity', activeTab)}");
    expect(workbenchSource).toContain("className={workbenchPanelClassName('agents', activeTab)}");
    expect(workbenchSource).toContain("className={workbenchPanelClassName('files', activeTab)}");
    expect(styles).toContain('.workbenchPanel');
    expect(styles).toContain('@keyframes workbenchPanelIn');
  });

  it('keeps the Ops inspector in its own conditional fixed tab', () => {
    const workbenchSource = readFileSync(join(here, 'workbench', 'WorkspaceWorkbench.tsx'), 'utf-8');

    expect(workbenchSource).toContain("opsVisible ? (");
    expect(workbenchSource).toContain("workbenchPanelClassName('ops', activeTab)");
    expect(workbenchSource).toContain('data-testid="ops-workbench-panel"');
    expect(workbenchSource).toContain('<OpsTaskInspector');
    expect(workbenchSource).toContain('opsWorkbenchEmpty');
  });

  it('guards Ops task state and start generation by thread in the Ops hook', () => {
    const appSource = readFileSync(join(here, '..', 'App.tsx'), 'utf-8');
    const opsHookSource = readFileSync(join(here, '..', 'features', 'ops', 'useOpsTask.ts'), 'utf-8');

    expect(opsHookSource).toContain('opsStartGenerationRef.current');
    expect(opsHookSource).toContain('const isCurrentStart = (): boolean => (');
    expect(opsHookSource).toContain('let requestThreadId = threadIdRef.current;');
    expect(opsHookSource).toContain('opsTaskDetail?.task.spec.threadId === threadId');
    expect(opsHookSource).toContain('opsTaskAnchor?.threadId === threadId');
    expect(opsHookSource).toContain('const opsSessionActive = Boolean(currentOpsTaskDetail || currentOpsTaskAnchor)');
    expect(opsHookSource).toContain('Only a live or blocked task reopens the Ops surface');
    expect(opsHookSource).toContain('if (!opsKnowledgeScope?.knowledgeBaseIds.length)');
    expect(opsHookSource).toContain('id: `ops_error_');
    expect(appSource).toContain('showOps={hasActiveThread && opsSessionActive}');
  });

  it('keeps Ops as an explicit composer submission mode rather than a right-pane creation control', () => {
    const mainSource = readFileSync(join(here, '..', 'App.tsx'), 'utf-8');
    const composerSource = readFileSync(join(here, 'ComposerBar.tsx'), 'utf-8');

    expect(mainSource).toContain('showOps={hasActiveThread && opsSessionActive}');
    // Ops 只是一枚执行模式胶囊里的一个选项，不再另画一份指示器。
    // — Chinese: Ops is one option inside the mode pill, not a second indicator.
    expect(composerSource).toContain('ExecutionModePill');
    expect(composerSource).not.toContain('modeIndicator');
    expect(composerSource).not.toContain('executionModeSelect');
    expect(composerSource).not.toContain('onThreadModeChange');
  });

  it('mounts files and browser panels only after their resident tabs are visited', () => {
    const workbenchSource = readFileSync(join(here, 'workbench', 'WorkspaceWorkbench.tsx'), 'utf-8');
    const styles = readAppStyles();

    expect(workbenchSource).toContain('const shouldRenderFilesPanel = hasActiveThread');
    expect(workbenchSource).toContain("residentMounted('files') || openUtilityTabs.some(isFilesUtilityWorkbenchTab)");
    expect(workbenchSource).toContain("const shouldRenderBrowserWorkbench = hasActiveThread && residentMounted('browser');");
    expect(workbenchSource).toContain('const shouldRenderKnowledgePanel = hasActiveThread');
    expect(workbenchSource).not.toContain('filesPanelMounted');
    expect(workbenchSource).not.toContain('requestIdleCallback');
    expect(workbenchSource).toContain('aria-hidden={!filesPanelActive}');
    expect(workbenchSource).toContain("aria-hidden={activeTab !== 'browser'}");
    expect(workbenchSource).toContain("workbenchPanel${active ? ' active' : ' inactive'}");
    expect(styles).toContain('.workbenchPanel.inactive');
    expect(styles).toContain('position: absolute;');
    const inactivePanel = styles.slice(styles.lastIndexOf('.workbenchPanel.inactive {'), styles.indexOf('}', styles.lastIndexOf('.workbenchPanel.inactive {')));
    expect(workbenchSource).toContain('inert={!filesPanelActive}');
    expect(inactivePanel).toContain('pointer-events: none;');
    expect(inactivePanel).toContain('transform: translate3d(8px, 0, 0);');
    expect(inactivePanel).not.toContain('visibility: hidden;');
    expect(styles).toContain('opacity: 0;');
    expect(styles).not.toContain('.workbenchPanel.inactive {\n  display: none;');
    expect(styles).toContain('.workbenchFiles.workbenchPanel');
    expect(styles).toContain('contain: layout paint style;');
  });

  it('persists dynamic tabs per thread without injecting the previous active tab on scope changes', () => {
    const appSource = readFileSync(join(here, '..', 'App.tsx'), 'utf-8');
    const rightPaneSource = readFileSync(join(here, 'RightPane.tsx'), 'utf-8');

    expect(rightPaneSource).toContain('useState<RightPaneTab>');
    expect(rightPaneSource).toContain('const [openUtilityTabs, setOpenUtilityTabs]');
    expect(rightPaneSource).toContain('readStoredWorkbenchState(threadScope)');
    expect(rightPaneSource).toContain('writeStoredWorkbenchState({');
    expect(rightPaneSource).toContain('if (previous === contextKey) return;');
    expect(rightPaneSource).toContain('setOpenUtilityTabs(storedTabs);');
    const contextSwitchEffect = rightPaneSource.slice(
      rightPaneSource.indexOf('if (previous === contextKey) return;'),
      rightPaneSource.indexOf('useEffect(() => {\n    if (hasActiveThread) return;'),
    );
    expect(contextSwitchEffect).not.toContain('initialUtility');
    expect(rightPaneSource).toContain('const nextActiveTab: RightPaneTab');
    expect(rightPaneSource).toContain('onTabChange?.(nextActiveTab)');
    expect(appSource).not.toContain('setRightPaneTab');
    /* 切标签不再改右栏宽度：宽度是「一个值」，不是每个面板各一份。 */
    expect(appSource).not.toContain('setRightPaneSizingMode(rightPaneSizingModeForTab(tab))');
    expect(appSource).not.toContain('onTabChange={setRightPaneTab}');
    expect(appSource).toContain('readStoredWorkbenchVisibility(threadId)');
    expect(appSource).toContain('pendingAgentRequestTaskIds()');
    expect(appSource).toContain('event.taskId !== threadId');
  });

  /* 回归：右侧栏「新标签页」怎么点 × 都关不掉。
     handleCloseUtilityTab 曾在关空时立刻补一个 createNewTabWorkbenchTab()，
     于是关掉最后一个标签后紧跟着又冒出一个新的「新标签页」，看起来就像
     关不掉。正确行为是允许关到零个标签。
     — English: closing the last tab must not auto-create a replacement. */
  it('关闭最后一个标签时不自动补位新标签页', () => {
    const rightPaneSource = readFileSync(join(here, 'RightPane.tsx'), 'utf-8');
    const start = rightPaneSource.indexOf('const handleCloseUtilityTab');
    expect(start).toBeGreaterThan(-1);
    const body = rightPaneSource.slice(start, rightPaneSource.indexOf('}, [activeTab,', start));
    // 关空时不再补new-tab 占位，直接落回 activity。
    expect(body).not.toContain(': [createNewTabWorkbenchTab()]');
    expect(body).toContain('setOpenUtilityTabs(remainingUtilityTabs)');
    expect(body).toContain("?? 'activity'");
  });

  it('shows resource details inside recent activity events instead of a separate resource block', () => {
    const html = renderToStaticMarkup(React.createElement(RightPane, {
      activeTab: 'activity',
      activeThreadId: 'thread_1',
      activeThreadTitle: 'Test',
      busy: false,
      threadChildren: [],
      runtimeItems: [
        {
          id: 'mcp-1',
          type: 'mcp_tool_call',
          server: 'example-mcp',
          tool: 'search_code',
          status: 'completed',
          timestamp: '2026-07-23T00:00:00.000Z',
        },
        {
          id: 'skill-1',
          type: 'tool_call',
          toolName: 'skills_add',
          arguments: { skillName: 'frontend-design' },
          status: 'completed',
          timestamp: '2026-07-23T00:00:01.000Z',
        },
        {
          id: 'shell-1',
          type: 'command_execution',
          command: 'npm test',
          status: 'completed',
          timestamp: '2026-07-23T00:00:02.000Z',
        },
      ],
      activeThread: {
        threadId: 'thread_1',
        title: 'Test',
        status: 'idle',
        turnCount: 0,
        createdAt: '2026-07-18T00:00:00.000Z',
        updatedAt: '2026-07-18T00:00:00.000Z',
      },
      locale: 'zh',
      workspaceRoot: 'E:/langchain',
      onTabChange: vi.fn(),
    }));

    expect(html).not.toContain('资源使用');
    expect(html).toContain('最近事件');
    expect(html).not.toContain('agSplit');
    expect(html).toContain('example-mcp / search_code');
    expect(html).toContain('frontend-design');
    expect(html).toContain('npm test');
    /* 事件类型现在只有一种表达：本地化后的文字标签（旧版是图标 + TOOL 徽标
       两套并存，而图标小到看不清）。 */
    expect(html).toContain('liveActivityEventKind');
    expect(html).toContain('MCP');
    expect(html).toContain('技能');
    expect(html).toContain('命令');
    expect(html).not.toContain('liveActivityEventIcon');
    expect(html).not.toContain('liveActivityEventResourceKind');
    /* 主 agent 是这一栏的隐含主体，不再每行重复一次归属标签。 */
    expect(html).not.toContain('liveActivityEventAgent');
  });

  it('keeps exact event-to-trace linkage and original animated agent entry points', () => {
    const workbenchSource = readFileSync(join(here, 'workbench', 'WorkspaceWorkbench.tsx'), 'utf-8');
    const liveActivitySource = readFileSync(join(here, 'workbench', 'LiveActivityHud.tsx'), 'utf-8');
    const agentStageSource = readFileSync(join(here, 'AgentStagePanel.tsx'), 'utf-8');

    expect(workbenchSource).toContain('onJumpToMonitor?.({ itemId: opts.itemId, eventId: opts.eventId, runId: opts.runId, threadId: activeThreadId })');
    expect(liveActivitySource).toContain('onJumpToTrace?.({ itemId: event.itemId, runId: event.runId, eventId: event.eventId })');
    expect(agentStageSource).toContain('<RobotMoodIcon variant="main"');
    expect(agentStageSource).toContain('InteractiveMainRobot');
  });

  it('persists the resident files preview per conversation', () => {
    const rightPaneSource = readFileSync(join(here, 'RightPane.tsx'), 'utf-8');
    const filesPanelSource = readFileSync(join(here, 'WorkspaceFilesPanel.tsx'), 'utf-8');

    /* 用户原话：「打开的文件预览没有记忆啊，是我只打开了一个的问题吗，
       两个的话有记忆。」—— 只开一个文件时路径留在常驻「文件」标签的
       临时 state 里，刷新或切走再切回来就没了；第二个文件双击成独立
       标签才会随标签落盘。现在常驻预览路径按会话单独存。
       — English: the resident preview path is persisted per conversation. */
    expect(rightPaneSource).toContain('readStoredFilesPreview');
    expect(rightPaneSource).toContain('writeStoredFilesPreview');
    // 单击文件（含从对话点「预览」）走这条路径，状态与存储一起更新。
    expect(rightPaneSource).toContain('rememberFilesPreview(path)');
    // 面板不再自己维护一份全局文件会话：权威来源只有上层的按会话存储。
    expect(filesPanelSource).not.toContain('suanlizi.workspace.file.session');
    expect(filesPanelSource).not.toContain('writeStoredWorkspaceFileSession');
  });

  it('clears the resident preview when its tab is closed', () => {
    const rightPaneSource = readFileSync(join(here, 'RightPane.tsx'), 'utf-8');

    /* 用户截图：两个文件标签怎么关都在，刷新后照样回来。
       根因是常驻「文件」标签的预览路径还在 —— 标签名单里删掉之后，
       `fileTabPaths` 用 activeFilePath 又把它补回来，关闭等于没关；
       再加上预览路径会落盘，重启后这对标签永远复活。
       — English: closing the tab of the resident preview must clear the
         preview, otherwise the tab is re-added and survives restarts. */
    expect(rightPaneSource).toContain('if (filesPreviewPath === path) rememberFilesPreview(null)');
    // 关闭动作必须先清预览、再走通用关闭，否则名单与预览会打架。
    const closeFn = rightPaneSource.slice(rightPaneSource.indexOf('const handleCloseFileTab'));
    expect(closeFn.indexOf('rememberFilesPreview(null)')).toBeLessThan(closeFn.indexOf('handleCloseUtilityTab(createFilesUtilityWorkbenchTab(path))'));
  });
});
