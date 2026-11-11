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
    expect(html).toContain('智能体');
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
    expect(html).toContain('智能体');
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

  it('renders agents tab with the split list and main-agent handoff', () => {
    const html = renderToStaticMarkup(React.createElement(RightPane, {
      activeTab: 'agents',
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

    expect(html).toContain('Suanlizi 主控 Agent');
    expect(html).toContain('agSplit');
    expect(html).toContain('子 Agent');
    expect(html).toContain('主 Agent 的对话就在中间主栏');
    expect(html).not.toContain('在监控中查看');
    expect(html).not.toContain('深度');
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

  it('keeps the agent split panel bound to the main thread and selected agent', () => {
    const workbenchSource = readFileSync(join(here, 'workbench', 'WorkspaceWorkbench.tsx'), 'utf-8');
    const splitPanelSource = readFileSync(join(here, 'AgentsSplitPanel.tsx'), 'utf-8');

    expect(workbenchSource).toContain("const mainAgentThreadId = activeThreadId || 'main'");
    expect(workbenchSource).toContain('mainThreadId: mainAgentThreadId');
    expect(workbenchSource).toContain('if (!selectedAgentId) return [];');
    expect(workbenchSource).toContain('setSelectedAgentId((current) => current === threadId ? null : threadId)');
    expect(workbenchSource).toContain('<AgentsSplitPanel');
    expect(workbenchSource).toContain('selectedThreadId={selectedAgentId}');
    expect(workbenchSource).toContain('selectedIsMain={selectedAgentId === null || selectedAgentId === mainAgentThreadId}');
    expect(splitPanelSource).toContain('className="agSplit"');
    expect(splitPanelSource).toContain('主 Agent 的对话就在中间主栏');
    expect(splitPanelSource).toContain('selectedIsMain ?');
    expect(splitPanelSource).not.toContain('textarea');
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
    expect(appSource).toContain('setRightPaneSizingMode(rightPaneSizingModeForTab(tab))');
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
    expect(html).toContain('Suanlizi 主控 Agent');
    expect(html).toContain('MCP');
    expect(html).toContain('example-mcp / search_code');
    expect(html).toContain('Skill');
    expect(html).toContain('frontend-design');
    expect(html).toContain('Shell');
    expect(html).toContain('npm test');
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
});
