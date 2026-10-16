/**
 * 输入栏的执行入口。它只描述用户此刻希望如何提交，不把 Goal、Dynamic
 * Workflow 或静态 Blueprint Workflow 混成同一个运行时对象。
 */
export type ComposerExecutionMode = 'chat' | 'plan' | 'goal' | 'ops';

/** 动态工作流不在执行入口里：它是思考程度的第四档，由思考滑轨单独控制。 */
export const EXECUTION_MODES: readonly ComposerExecutionMode[] = ['chat', 'plan', 'goal', 'ops'] as const;

/** 默认档：不选就是普通对话。 */
export const DEFAULT_EXECUTION_MODE: ComposerExecutionMode = 'chat';

type ExecutionModeCopy = {
  label: Record<'zh' | 'en', string>;
  hint: Record<'zh' | 'en', string>;
};

/**
 * 执行模式收成一枚胶囊后的文案。四个档一个不少，只是不再平铺。
 * 顺序与 EXECUTION_MODES 一致，菜单顺序即此数组顺序。
 */
export const EXECUTION_MODE_COPY: Record<ComposerExecutionMode, ExecutionModeCopy> = {
  chat: {
    label: { zh: '对话', en: 'Chat' },
    hint: { zh: '直接回答与执行', en: 'Answer and act directly' },
  },
  plan: {
    label: { zh: '计划', en: 'Plan' },
    hint: { zh: '先给方案再执行', en: 'Propose a plan first' },
  },
  goal: {
    label: { zh: 'Goal', en: 'Goal' },
    hint: { zh: '创建可追踪目标', en: 'Create a tracked goal' },
  },
  ops: {
    label: { zh: 'Ops', en: 'Ops' },
    hint: { zh: '运维任务流程', en: 'Operations task flow' },
  },
};

export function executionModeLabel(mode: ComposerExecutionMode, locale: 'zh' | 'en' = 'zh'): string {
  return EXECUTION_MODE_COPY[mode].label[locale];
}

export function executionModeHint(mode: ComposerExecutionMode, locale: 'zh' | 'en' = 'zh'): string {
  return EXECUTION_MODE_COPY[mode].hint[locale];
}

/** Goal 之外的高自主档保持原样；这里只回答「这个模式要不要最高自治」。 */
export function executionModeOverrides(mode: ComposerExecutionMode): typeof HIGH_AUTONOMY_OVERRIDES | null {
  return mode === 'goal' ? HIGH_AUTONOMY_OVERRIDES : null;
}

/**
 * 胶囊键盘行为：Enter/Space 打开菜单，ArrowDown/ArrowUp 在菜单里移动，
 * Enter 选中，Escape 关闭并把焦点还给胶囊。
 */
export type ExecutionModeMenuKey = 'open' | 'move' | 'commit' | 'close' | 'none';

export function executionModeMenuKey(
  key: string,
  menuOpen: boolean,
): { action: ExecutionModeMenuKey; delta?: number } {
  if (key === 'Escape') return { action: 'close' };
  if (key === 'Enter' || key === ' ' || key === 'ArrowDown' || key === 'ArrowUp') {
    if (!menuOpen) return { action: 'open' };
    if (key === 'ArrowDown') return { action: 'move', delta: 1 };
    if (key === 'ArrowUp') return { action: 'move', delta: -1 };
    return { action: 'commit' };
  }
  return { action: 'none' };
}

/** 在四个档之间循环移动，菜单上下键都要能转一圈回到原位。 */
export function stepExecutionMode(
  current: ComposerExecutionMode,
  delta: number,
): ComposerExecutionMode {
  const index = EXECUTION_MODES.indexOf(current);
  const from = index < 0 ? 0 : index;
  const size = EXECUTION_MODES.length;
  const next = ((from + delta) % size + size) % size;
  return EXECUTION_MODES[next]!;
}

/** 让输入提示直接说明当前提交会创建什么，避免把 Goal 误当普通聊天。 */
export function executionModePlaceholderText(
  mode: ComposerExecutionMode,
  locale: 'zh' | 'en',
): string | null {
  if (mode === 'goal') return locale === 'zh' ? '输入目标任务…' : 'Describe a Goal…';
  if (mode === 'plan') return locale === 'zh' ? '输入规划目标…' : 'Describe a plan…';
  return null;
}

/** 输入栏思考程度：no 关闭思考，Dynamic Workflow 固定使用最高档。 */
export type ComposerThinkingMode = 'no' | 'medium' | 'high' | 'xhigh' | 'max' | 'workflow';

/** Goal / Dynamic Workflow 的明确高自主默认值；项目当前不支持虚构的 max。 */
export const HIGH_AUTONOMY_OVERRIDES = {
  permissions: 'danger_full_access',
  reasoningEffort: 'max',
} as const;

/**
 * 创建一份可审阅的最小合法 Script Workflow。
 * 用户提交 Workflow 时仅生成提案，必须在运行观察中批准后才会执行。
 */
export function createInitialWorkflowScript(objective: string): string {
  const normalized = objective.trim();
  const encodedObjective = JSON.stringify(normalized);
  return [
    `export const meta = { name: "用户工作流", description: ${encodedObjective}, phases: ["执行"] };`,
    'phase("执行");',
    `const result = await agent(${encodedObjective}, { label: "主代理" });`,
    'return { result };',
  ].join('\n');
}
