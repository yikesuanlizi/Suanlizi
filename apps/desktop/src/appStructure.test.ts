import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));

describe('app module structure', () => {
  it('keeps App focused on app state and layout', () => {
    const source = readFileSync(join(here, 'App.tsx'), 'utf-8');
    expect(source).toContain("from './components/Dialogs.js'");
    expect(source).toContain("from './components/SettingsDrawer.js'");
    expect(source).toContain("from './components/RunMonitorDrawer.js'");
    expect(source).toContain("from './components/RightPane.js'");
    expect(source).toContain("from './features/monitor/runMonitor.js'");
    expect(source).toContain("from './api/threadConfigClient.js'");
  });

  it('keeps workflow projects as a split chat plus workflow workspace', () => {
    const source = readFileSync(join(here, 'App.tsx'), 'utf-8');
    expect(source).toContain('<section className="transcript"');
    expect(source).toContain('workflowSidePane');
    expect(source).toContain("workspaceView === 'workflow' ? (");
    expect(source).toContain('<section className="workflowSidePane">');
    expect(source).not.toContain('<section className="workflowWorkspace">');
  });

  it('creates a titled workflow project shell without saving an empty workflow definition', () => {
    const source = readFileSync(join(here, 'App.tsx'), 'utf-8');
    const createDraft = source.match(/const createWorkflowProjectDraft[\s\S]*?\r?\n\r?\n  useEffect/)?.[0] ?? '';
    expect(createDraft).toContain("setWorkspaceView('workflow')");
    expect(createDraft).toContain('createWorkflowThread(');
    expect(createDraft).toContain('未命名工作流项目');
    expect(createDraft).not.toContain('saveThreadWorkflow(');
    expect(createDraft).not.toContain('createEmptyWorkflowSnapshot');
  });

  it('uses workflow-specific empty transcript text in workflow mode', () => {
    const source = readFileSync(join(here, 'App.tsx'), 'utf-8');
    expect(source).toContain("workspaceView === 'workflow'");
    expect(source).toContain('从下方输入工作流目标，或描述节点修改要求。');
  });

  it('clears transient workflow UI state when deleting the active workflow thread', () => {
    const source = readFileSync(join(here, 'App.tsx'), 'utf-8');
    const deleteConversation = source.match(/async function deleteConversation[\s\S]*?async function renameConversation/)?.[0] ?? '';
    expect(source).toContain('function resetWorkflowState()');
    expect(deleteConversation).toContain('resetWorkflowState();');
  });

  it('recovers the active workflow from checkpoint items when thread tags are unavailable', () => {
    const source = readFileSync(join(here, 'App.tsx'), 'utf-8');
    expect(source).toContain('parseWorkflowCheckpointItems');
    expect(source).toContain('parseThreadWorkflow(activeThread) ?? parseWorkflowCheckpointItems(items)');
  });

  it('drops unconfirmed workflow drafts when switching sidebar threads', () => {
    const source = readFileSync(join(here, 'App.tsx'), 'utf-8');
    const selectThread = source.match(/const selectThreadFromSidebar[\s\S]*?const createWorkflowProjectDraft/)?.[0] ?? '';
    expect(selectThread).toContain('resetWorkflowState();');
  });

  it('shows workflow planning input and reply in the chat transcript', () => {
    const source = readFileSync(join(here, 'App.tsx'), 'utf-8');
    const requestWorkflowPlan = source.match(/const requestWorkflowPlan[\s\S]*?const commitWorkflowPlan/)?.[0] ?? '';
    expect(requestWorkflowPlan).toContain('createWorkflowDraftUserItem');
    expect(requestWorkflowPlan).toContain('createWorkflowDraftReplyItem');
    expect(requestWorkflowPlan).toContain('createWorkflowDraftErrorItem');
  });

  it('renames untitled workflow project shells after a plan is generated', () => {
    const source = readFileSync(join(here, 'App.tsx'), 'utf-8');
    const requestWorkflowPlan = source.match(/const requestWorkflowPlan[\s\S]*?const commitWorkflowPlan/)?.[0] ?? '';
    expect(requestWorkflowPlan).toContain('isUntitledWorkflowProjectTitle');
    expect(requestWorkflowPlan).toContain('workflowThreadTitleFromGoal');
    expect(requestWorkflowPlan).toContain('renameConversation');
  });

  it('stops the in-flight turn even before the newly created thread id reaches React state', () => {
    /* 逻辑从 App 搬到 features/chat/session.ts；断言跟着实现走，行为不变。 */
    const refs = readFileSync(join(here, 'features', 'chat', 'sessionRefs.ts'), 'utf-8');
    const session = readFileSync(join(here, 'features', 'chat', 'session.ts'), 'utf-8');

    expect(refs).toContain('export const activeTurnThreadIdRef');
    expect(session).toContain('const targetThreadId = activeTurnThreadIdRef.current || threadId');
    expect(session).toContain('/interrupt');
    expect(session).not.toContain('if (!threadId) return;');
  });

  it('keeps an Ops start bound to its originating thread and generation', () => {
    /* startOpsTask 已搬到 features/ops/useOpsTask.ts；同样按实现位置断言。 */
    const source = readFileSync(join(here, 'features', 'ops', 'useOpsTask.ts'), 'utf-8');

    expect(source).toContain('let requestThreadId = threadIdRef.current;');
    expect(source).toContain('opsStartGenerationRef.current === startGeneration');
    expect(source).toContain('threadIdRef.current === requestThreadId');
    expect(source).toContain('const workspaceRoot = requestThreadId ? activeWorkspaceRoot : config.workspaceRoot.trim();');
    expect(source).toContain('if (!isCurrentStart()) return false;');
  });

  it('keeps Ops behind an explicit start action', () => {
    const source = readFileSync(join(here, 'App.tsx'), 'utf-8');

    expect(source).toContain("const activeWorkspaceRoot = threadId");
    expect(source).toContain("activeThread?.tags?.conversationKind === 'chat' ? ''");
    expect(source).toContain('showOps={hasActiveThread && opsSessionActive}');
    expect(source).toContain("case 'ops':");
    expect(source).toContain("return submitExecutionMode('ops', command.args, attachments)");
    expect(source).not.toContain('handleThreadModeChange');
  });

  it('uses stable transcript keys so streaming updates do not remount messages', () => {
    /* 消息列表换成 assistant-ui 后，key 由它按 message.id 维护；这里守的是
       「id 来自 turn，而不是数组下标」——否则流式追加一帧就整列重挂。 */
    const region = readFileSync(join(here, 'components', 'TranscriptRegion.tsx'), 'utf-8');

    expect(region).toContain('function transcriptItemKey');
    expect(region).toContain('id: transcriptItemKey(index, group),');
    expect(region).toContain('const group = groupByKey.get(message.id);');
    expect(region).not.toContain('id: `turn-${index}`');
  });

  /* 运行观察：从「右上角菜单打开的独立浮层（六层信息）」改成「右栏活动面板
     末尾的一节（一行摘要 + 点开详情）」。
     — English: the run observer is a section inside the activity pane now,
       not a separate overlay. */
  it('moves the run observer into the activity pane and drops the overlay', () => {
    const workbench = readFileSync(join(here, 'components', 'workbench', 'WorkspaceWorkbench.tsx'), 'utf-8');
    const app = readFileSync(join(here, 'App.tsx'), 'utf-8');

    expect(workbench).toContain("import { TaskObserverSection } from '../tasks/TaskObserverSection.js';");
    expect(workbench).toContain('<TaskObserverSection locale={locale} threadId={activeThreadId} />');
    // 浮层不再挂载；菜单项改为打开右栏并切到活动标签。
    expect(app).not.toContain('<TaskCenterDrawer');
    expect(app).toContain('setObserverRequestVersion((n) => n + 1)');
  });

  it('leaves transcript follow to the library viewport instead of a rAF loop', () => {
    /* 自研贴底（rAF + wheel/touch 意图锁 + 每帧写 scrollTop）已删除，
       吸底/锚定由 assistant-ui 的 Viewport 负责；App 只留回到底部按钮。 */
    const app = readFileSync(join(here, 'App.tsx'), 'utf-8');
    const region = readFileSync(join(here, 'components', 'TranscriptRegion.tsx'), 'utf-8');

    expect(app).toContain('const transcriptEndRef = useRef<HTMLDivElement | null>(null);');
    expect(app).not.toContain('scroller.scrollTop = scroller.scrollHeight');
    expect(app).not.toContain('transcriptAutoScrollFrameRef');
    expect(region).toContain('<ThreadPrimitive.Viewport');
    expect(region).toContain('className="transcriptEndSentinel"');
  });
});
