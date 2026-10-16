// 开发辅助：在临时数据目录里造几条演示线程，用于验证 threads list。
// 仅在 SUANLIZI_CLI_SEED_DEMO=1 时由 index.ts 触发，不属于对外命令。
import type { ThreadId } from '@suanlizi/protocol';
import { createStore } from '@suanlizi/storage';

const SEEDS = [
  { title: '内核基准复盘', items: 3 },
  { title: 'CLI 冒烟测试', items: 6 },
  { title: '归档前的长会话', items: 9 },
];

/** 写入演示线程；返回创建的线程 ID 列表。 */
export async function seedDemoThreads(dataDir: string): Promise<string[]> {
  const { store } = createStore(dataDir);
  const created: string[] = [];
  for (const [index, seed] of SEEDS.entries()) {
    const threadId = `demo-thread-${index}` as ThreadId;
    const now = new Date().toISOString();
    await store.createThread({
      threadId,
      title: seed.title,
      workspaceRoot: process.cwd(),
      status: 'active',
      turnCount: 1,
      createdAt: now,
      updatedAt: now,
      archivedAt: null,
      ephemeral: false,
      tags: {},
    });
    await store.saveTurn({
      turnId: `demo-turn-${index}`,
      threadId,
      index: 0,
      userInput: { type: 'text', text: seed.title },
      status: 'completed',
      startedAt: now,
      completedAt: now,
    });
    await store.appendItems(
      threadId,
      Array.from({ length: seed.items }, (_, item) => ({
        id: `demo-${index}-${item}`,
        type: 'agent_message' as const,
        turnId: `demo-turn-${index}`,
        text: `条目 ${item + 1}`,
      })),
    );
    created.push(threadId);
  }
  return created;
}