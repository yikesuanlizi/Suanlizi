// run 子命令：无界面跑一轮 AgentLoop，打印助手输出与 token 用量摘要。
// 关键约束：模型凭据缺失时必须给出可操作的提示并非零退出，绝不伪造成功。
import type { ThreadId, ThreadItem, ThreadMeta, Usage } from '@suanlizi/protocol';
import type { ThreadStore } from '@suanlizi/storage';
import { createStore } from '@suanlizi/storage';
import { EXIT_NOT_CONFIGURED, EXIT_OK } from './types.js';

/** CLI 需要的最小模型配置子集。 */
export interface ModelConfigInput {
  provider: string;
  baseUrl: string;
  model: string;
  apiKey?: string;
}

export interface RunDeps {
  /** 数据目录。 */
  dataDir: string;
  /** 本轮用户输入。 */
  text: string;
  /** 复用的线程 ID；为空则新建线程。 */
  threadId?: string;
  /** 模型配置；为空表示未配置。 */
  modelConfig: ModelConfigInput | null;
}

/** 执行一轮 headless 对话，返回进程退出码。 */
export async function runOnce(deps: RunDeps): Promise<number> {
  if (!deps.modelConfig) {
    return reportModelNotConfigured(deps.dataDir);
  }

  const { ModelGateway } = await import('@suanlizi/model-gateway');
  const { AgentLoop } = await import('@suanlizi/runtime');
  const { ToolRegistry } = await import('@suanlizi/tools');
  const { getPreset, DenyAllApprovalHandler } = await import('@suanlizi/sandbox');

  const { store } = createStore(deps.dataDir);
  const threadId = deps.threadId ?? (await createThread(store, deps.text));
  const workspaceRoot = process.cwd();

  const gateway = new ModelGateway(deps.modelConfig);
  const agent = new AgentLoop({
    workspaceRoot,
    hasWorkspace: true,
    sandbox: { preset: getPreset('read_only'), workspaceRoot },
    model: gateway,
    store,
    tools: new ToolRegistry(),
    approvalHandler: new DenyAllApprovalHandler(),
    maxIterations: 8,
  });

  const { items, usage } = await agent.runTurn(threadId, { type: 'text', text: deps.text });
  console.log(extractAnswer(items) || '（助手没有返回文本内容）');
  console.log('');
  console.log(formatUsage(usage));
  return EXIT_OK;
}

/** 抽取助手文本输出；工具调用与推理条目不混入正文。 */
export function extractAnswer(items: ThreadItem[]): string {
  const parts: string[] = [];
  for (const item of items) {
    if (item.type === 'agent_message') parts.push(item.text);
  }
  return parts.join('\n').trim();
}

/** 汇总 token 用量；provider 返回空 usage 时如实标注。 */
export function formatUsage(usage: Usage | null): string {
  if (!usage) return 'token 用量：provider 未返回 usage 字段。';
  const parts = [`输入 ${usage.inputTokens}`, `输出 ${usage.outputTokens}`];
  if (usage.cachedInputTokens) parts.push(`缓存读 ${usage.cachedInputTokens}`);
  if (usage.cacheWriteTokens) parts.push(`缓存写 ${usage.cacheWriteTokens}`);
  return `token 用量：${parts.join('，')}。`;
}

/** 新建线程；标题取输入前 40 字，与存储层的回退标题一致。 */
async function createThread(store: ThreadStore, text: string): Promise<ThreadId> {
  const now = new Date().toISOString();
  const meta: ThreadMeta = {
    threadId: `cli-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}` as ThreadId,
    title: text.replace(/\s+/g, ' ').trim().slice(0, 40) || 'CLI 会话',
    workspaceRoot: process.cwd(),
    status: 'active',
    turnCount: 0,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
    ephemeral: false,
    tags: {},
  };
  await store.createThread(meta);
  return meta.threadId;
}

/** 缺凭据时的可操作提示；不打印伪造结果。 */
function reportModelNotConfigured(dataDir: string): number {
  console.error('未配置模型，`run` 无法执行。请先完成下面任一项：');
  console.error('');
  console.error('  1. 启动一次桌面版或 Web 版，在「设置 → 模型」里选好 provider 并保存 API key');
  console.error(`     （模型选择存进 ${dataDir}/threads.db，API key 写入 ${dataDir}/provider-config.json）`);
  console.error('  2. 或直接设置环境变量，例如：');
  console.error('       OPENAI_API_KEY=sk-... suanlizi run "你好"');
  console.error('  3. 仅想测量本地内核开销时，改用不需要凭据的 `suanlizi bench`。');
  return EXIT_NOT_CONFIGURED;
}