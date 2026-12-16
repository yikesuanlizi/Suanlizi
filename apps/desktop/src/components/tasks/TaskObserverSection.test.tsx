// 运行观察（活动面板里的一节）：两件必须守住的事。
//   1. 只显示当前会话的任务 —— 任务是「具体对话里的」，不是全局的；
//      用户明确抱怨过时任务一直挂着。
//   2. 详情里要给出「要做的任务」（计划步骤的状态）与「委派」，
//      而不是再把目标全文糊一遍。
// — English: thread-scoped filtering and the plan-step / delegation view.
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PlanSteps, TaskObserverList, TaskObserverSection } from './TaskObserverSection.js';
import type { Task } from '@suanlizi/protocol';

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task_1',
    threadId: 'thread-a',
    objective: '补齐联系人增删改查接口',
    acceptanceCriteria: [],
    status: 'running',
    runIds: ['run_1'],
    evidenceIds: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    version: 1,
    origin: 'explicit_workflow',
    ...overrides,
  } as Task;
}

describe('TaskObserverSection', () => {
  it('renders plan steps with their status words', () => {
    const html = renderToStaticMarkup(
      <PlanSteps
        zh
        steps={[
          { id: 's1', description: '核对 app.py 现有路由', status: 'verified' },
          { id: 's2', description: '补齐增删改查接口', status: 'in_progress' },
          { id: 's3', description: '为 tests/ 编写接口测试', status: 'pending' },
        ]}
      />,
    );

    expect(html).toContain('要做的任务');
    expect(html).toContain('核对 app.py 现有路由');
    expect(html).toContain('补齐增删改查接口');
    expect(html).toContain('为 tests/ 编写接口测试');
    // 每一步都要有状态词，不能只给一段描述让人猜。
    expect(html).toContain('已验证');
    expect(html).toContain('进行中');
    expect(html).toContain('待执行');
  });

  it('keeps the observer scoped to the active thread', () => {
    /* 任务属于具体对话：线程 A 的面板只该看到线程 A 的任务。
       以前它全局列出所有任务，69 天前别的会话的东西一直挂着（用户原话：
       「早就过时了，但是为什么还显示着？他只是在具体对话里的任务不是全局的」）。 */
    const loadTasks = async () => [
      makeTask({ id: 'task-a', threadId: 'thread-a' }),
      makeTask({ id: 'task-stale', threadId: 'thread-old' }),
    ];

    // 直接渲染容器拿不到内部 state（renderToStaticMarkup 不跑 effect），
    // 但过滤条件本身是纯逻辑，这里断言源码里确实按 threadId 收敛。
    const source = readFileSync(new URL('./TaskObserverSection.tsx', import.meta.url), 'utf-8');
    expect(source).toContain('!threadId || task.threadId === threadId');
    expect(source).not.toContain('true || !threadId');

    // 有任务时才渲染这一节（标题 + 计数）。
    const withTasks = renderToStaticMarkup(
      <TaskObserverList
        locale="zh"
        tasks={[makeTask({ id: 'task-a', threadId: 'thread-a' })]}
        expandedId={null}
        onToggle={() => {}}
      />,
    );
    expect(withTasks).toContain('Goal 与动态工作流');
    expect(withTasks).toContain('补齐联系人增删改查接口');
  });

  it('hides the whole section when there is no workflow', () => {
    /* 用户原话：「工作流没有你就没必要显示它几个字！」——
       没有 Goal / 动态工作流时，空标题 +「0 个」+「暂无…」全是噪音。
       整个 section 必须不渲染，而不是留一个空壳。
       — English: with no tasks the observer section is not rendered at all. */
    const loadTasks = async () => [];
    const html = renderToStaticMarkup(
      <TaskObserverSection locale="zh" threadId="thread-a" loadTasks={loadTasks} />,
    );
    expect(html).not.toContain('Goal 与动态工作流');
    expect(html).not.toContain('liveActivityObserver');
    expect(html).not.toContain('暂无 Goal');

    const source = readFileSync(new URL('./TaskObserverSection.tsx', import.meta.url), 'utf-8');
    // 短路必须发生在渲染 section 之前。
    expect(source.indexOf('if (tasks.length === 0)')).toBeLessThan(source.indexOf('<TaskObserverList'));
  });

  it('shows the delegation line for workflows vs goals', () => {
    const source = readFileSync(new URL('./TaskObserverSection.tsx', import.meta.url), 'utf-8');
    expect(source).toContain("zh ? '脚本工作流（审阅后执行）' : 'Script workflow (review then run)'");
    expect(source).toContain("zh ? 'Goal Run（主控 Agent 执行）' : 'Goal Run (main agent)'");
  });
});
