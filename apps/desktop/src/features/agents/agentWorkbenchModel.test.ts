import { describe, expect, it } from 'vitest';
import { buildAgentWorkbench } from './agentWorkbenchModel.js';
import type { ThreadChildInfo } from '../../shared/types.js';

function makeChild(threadId: string): ThreadChildInfo {
  return {
    thread: {
      threadId,
      title: '调研任务',
      status: 'completed',
      turnCount: 1,
      createdAt: '2026-09-14T00:00:00.000Z',
      updatedAt: '2026-09-14T00:01:00.000Z',
      parentThreadId: 'main-1',
    },
    edge: {
      parentThreadId: 'main-1',
      childThreadId: threadId,
      status: 'closed',
      createdAt: '2026-09-14T00:00:00.000Z',
      updatedAt: '2026-09-14T00:01:00.000Z',
    },
    state: {
      threadId,
      status: 'terminal',
      checkpoint: null,
      resumable: false,
      stale: false,
      executionStatus: 'terminal',
    },
    latestTurn: null,
    latestCollabItem: null,
    items: [
      { id: 'i1', type: 'agent_message', turnId: 't1', text: '完成', status: 'completed' },
    ] as never[],
  };
}

describe('buildAgentWorkbench 子 agent token 用量', () => {
  it('优先使用运行监控的真实 token 数，而不是只认压缩条目的估算', () => {
    const { nodes } = buildAgentWorkbench({
      mainThreadId: 'main-1',
      threadChildren: [makeChild('child-1')],
      traceSummary: null,
      runtimeItems: [],
      busy: false,
      zh: true,
      runs: [{ threadId: 'child-1', inputTokens: 1000, outputTokens: 200 }],
    });
    const child = nodes.find(n => n.threadId === 'child-1');
    expect(child?.tokens).toBe(1200);
  });

  it('没有运行数据时回退到估算，不误报假 token', () => {
    const { nodes } = buildAgentWorkbench({
      mainThreadId: 'main-1',
      threadChildren: [makeChild('child-2')],
      traceSummary: null,
      runtimeItems: [],
      busy: false,
      zh: true,
    });
    const child = nodes.find(n => n.threadId === 'child-2');
    // 只有压缩条目才有 tokensBefore/After；普通消息没有 → 0 是正确的回退
    expect(child?.tokens).toBe(0);
  });
});
