// 运行观察（并入右栏「活动」的一节）：Goal 与 Dynamic Workflow 的极简可观测栏。
//
// 背景：原来它是右上角菜单打开的独立浮层（TaskCenterDrawer + TaskCenter +
// TaskList + TaskDetailPanel），里面叠了六层信息：卡片列表 +「概览/运行/证据」
// 三个 tab + 动态工作流记录 + 运行历史 + 证据 ID 列表。用户反馈「太乱」，
// 要求「化繁为简，显示在活动或者侧边栏临时可观测栏目里」。
//
// 现在的形态：一行一条 —— 状态点 · 类型 · 目标（单行省略）· 运行次数 · 时间；
// 点开才看详情（目标全文 / 状态 / 进度 / 运行与证据计数 / 待回复问题）。
// 只读，不放启动/暂停/取消这些动作，也不放 tab。
// — English: one line per Goal / workflow; expand a row to read the details.
//   Read-only on purpose — lifecycle actions stay where they were.
import { useCallback, useEffect, useState } from 'react';
import type { Locale } from '../../config/config.js';
import type { Task } from '@suanlizi/protocol';
import { listTasks } from '../../api/taskClient.js';
import {
  computeTaskProgress,
  countTaskEvidence,
  countTaskRuns,
  formatTaskProgress,
  sortTasks,
  stepStatusLabel,
  stepStatusTone,
  taskStatusLabel,
  taskStatusTone,
} from '../../features/tasks/taskCenterModel.js';
import { formatRelative } from './taskDisplay.js';
import { Icon } from '../Icon.js';
import './tasks.css';

/** 只观察显式创建的 Goal / 动态工作流（与原运行观察一致）。 */
const OBSERVER_ORIGINS = new Set(['explicit_goal', 'explicit_workflow']);

function isObserverTask(task: Task): boolean {
  return OBSERVER_ORIGINS.has(task.origin);
}

export interface TaskObserverSectionProps {
  locale: Locale;
  /** 只显示这个会话的任务。任务是「具体对话里的」，不是全局的 ——
      用户明确要求：过时的、别的会话的任务不该一直挂在活动面板里。
      — English: tasks belong to a thread; only show the active thread's. */
  threadId?: string;
  /** 可选：点「打开会话」时跳到该任务所属线程；不传就不渲染该按钮。 */
  onOpenThread?(threadId: string): void;
  /** 测试注入取数。 */
  loadTasks?: () => Promise<Task[]>;
}

/** 列表部分（标题 + 任务行）：纯展示，单独导出便于直接渲染断言。
 *  — English: the presentational half, exported so tests can render it directly. */
export interface TaskObserverListProps {
  locale: Locale;
  tasks: Task[];
  expandedId: string | null;
  onToggle(taskId: string): void;
  onOpenThread?(threadId: string): void;
  onRefresh?(): void;
}

export function TaskObserverList({ locale, tasks, expandedId, onToggle, onOpenThread, onRefresh }: TaskObserverListProps) {
  const zh = locale === 'zh';
  const now = Date.now();
  const openTask = tasks.find((task) => task.id === expandedId) ?? null;

  return (
    <section className="liveActivityObserver" aria-label={zh ? '运行观察' : 'Run observer'}>
      <header className="liveActivityObserverHead">
        <strong>{zh ? 'Goal 与动态工作流' : 'Goals & dynamic workflows'}</strong>
        <em>{zh ? `${tasks.length} 个` : `${tasks.length}`}</em>
        {onRefresh ? (
          <button type="button" className="liveActivityObserverRefresh" title={zh ? '刷新' : 'Refresh'} aria-label={zh ? '刷新' : 'Refresh'} onClick={onRefresh}>
            <Icon name="refresh" />
          </button>
        ) : null}
      </header>

      <div className="liveActivityObserverList">
        {tasks.map((task) => {
          const tone = taskStatusTone(task.status);
          const expanded = task.id === expandedId;
          const runs = countTaskRuns(task);
          return (
            <div className="obsTask" key={task.id} data-tone={tone} data-expanded={expanded ? 'true' : undefined}>
              <button
                type="button"
                className="obsTaskRow"
                aria-expanded={expanded}
                onClick={() => onToggle(task.id)}
              >
                <span className="obsDot" aria-hidden="true" />
                <span className="obsKind">{task.origin === 'explicit_workflow' ? (zh ? '工作流' : 'Workflow') : 'Goal'}</span>
                <span className="obsTitle">{task.objective}</span>
                <span className="obsMeta">
                  <span>{zh ? `${runs} 次运行` : `${runs} runs`}</span>
                  <span>{formatRelative(task.updatedAt, now, zh)}</span>
                </span>
                <span className="obsChevron" aria-hidden="true">{expanded ? '▾' : '▸'}</span>
              </button>

              {expanded && openTask ? (
                <div className="obsTaskDetail">
                  <p className="obsObjective">{openTask.objective}</p>
                  {/* 要做的任务：计划步骤的状态一览。用户点开是想知道
                      「做到哪一步了」，不是再读一遍目标。
                      — English: plan steps with their status, the thing an
                        operator actually needs at a glance. */}
                  {openTask.latestPlan && openTask.latestPlan.steps.length > 0 ? (
                    <PlanSteps steps={openTask.latestPlan.steps} zh={zh} />
                  ) : null}
                  <dl className="obsFacts">
                    <div>
                      <dt>{zh ? '委派' : 'Delegated'}</dt>
                      <dd>
                        {openTask.origin === 'explicit_workflow'
                          ? (zh ? '脚本工作流（审阅后执行）' : 'Script workflow (review then run)')
                          : (zh ? 'Goal Run（主控 Agent 执行）' : 'Goal Run (main agent)')}
                      </dd>
                    </div>
                    <div>
                      <dt>{zh ? '状态' : 'Status'}</dt>
                      <dd>
                        {taskStatusLabel(openTask.status, zh)}
                        {formatTaskProgress(openTask, zh) ? ` · ${formatTaskProgress(openTask, zh)}` : ''}
                      </dd>
                    </div>
                    <div>
                      <dt>{zh ? '运行' : 'Runs'}</dt>
                      <dd>{zh ? `${countTaskRuns(openTask)} 次 · 证据 ${countTaskEvidence(openTask)} 条` : `${countTaskRuns(openTask)} runs · ${countTaskEvidence(openTask)} evidence`}</dd>
                    </div>
                    {openTask.pendingInput ? (
                      <div>
                        <dt>{zh ? '待你回复' : 'Awaiting you'}</dt>
                        <dd>{openTask.pendingInput.question}</dd>
                      </div>
                    ) : null}
                    <div>
                      <dt>{zh ? '最近更新' : 'Updated'}</dt>
                      <dd>{formatRelative(openTask.updatedAt, now, zh)}</dd>
                    </div>
                  </dl>
                  {onOpenThread && openTask.threadId ? (
                    <button
                      type="button"
                      className="obsOpenThread"
                      onClick={() => onOpenThread(openTask.threadId)}
                    >
                      <Icon name="chevronRight" />
                      {zh ? '打开会话' : 'Open thread'}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function TaskObserverSection({ locale, threadId, onOpenThread, loadTasks }: TaskObserverSectionProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);

  const refresh = useCallback(() => setRefreshToken((n) => n + 1), []);

  useEffect(() => {
    let alive = true;
    const fetcher = loadTasks ?? (() => listTasks());
    const load = () => {
      void fetcher()
        .then((all) => {
          if (!alive) return;
          setTasks(sortTasks(all.filter((task) => isObserverTask(task) && (!threadId || task.threadId === threadId))));
          setError(null);
        })
        .catch((cause: unknown) => {
          if (!alive) return;
          setError(cause instanceof Error ? cause.message : String(cause));
        });
    };
    load();
    /* 运行观察是「瞄一眼」的栏目，15 秒足够；比事件流慢，不跟它抢带宽。 */
    const timer = window.setInterval(load, 15000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [loadTasks, refreshToken, threadId]);

  // 没有 Goal / 动态工作流时，这一节整个不出现。
  // 用户原话：「工作流没有你就没必要显示它几个字」——
  // 空标题 +「0 个」只是噪音，标题本身在宣告一个不存在的东西。
  // 加载中同样不渲染：先闪一个空标题再消失，比一直不出现更糟。
  // — English: with no tasks the whole section stays hidden; an empty
  //   heading plus "0 items" is noise announcing something that isn't there.
  if (tasks.length === 0) {
    if (error) {
      return (
        <p className="liveActivityObserverEmpty" role="status">{error}</p>
      );
    }
    return null;
  }

  return (
    <TaskObserverList
      locale={locale}
      tasks={tasks}
      expandedId={expandedId}
      onToggle={(id) => setExpandedId((current) => (current === id ? null : id))}
      onOpenThread={onOpenThread}
      onRefresh={refresh}
    />
  );
}


/** 「要做的任务」：计划步骤的状态一览（状态点 + 描述 + 状态词）。
 *  独立成纯组件是为了能直接渲染断言（renderToStaticMarkup 不跑 useEffect）。
 *  — English: plan steps at a glance; exported so tests can render it directly. */
export function PlanSteps({ steps, zh }: { steps: { id: string; description: string; status: string }[]; zh: boolean }) {
  return (
    <div className="obsSteps">
      <div className="obsStepsHead">{zh ? '要做的任务' : 'Plan steps'}</div>
      {steps.map((step) => {
        const tone = stepStatusTone(step.status as Parameters<typeof stepStatusTone>[0]);
        return (
          <div className="obsStep" key={step.id} data-tone={tone} data-status={step.status}>
            <span className="obsStepDot" aria-hidden="true" />
            <span className="obsStepText">{step.description}</span>
            <span className="obsStepStatus">{stepStatusLabel(step.status as Parameters<typeof stepStatusLabel>[0], zh)}</span>
          </div>
        );
      })}
    </div>
  );
}
