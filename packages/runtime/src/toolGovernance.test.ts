import { describe, expect, it, vi } from 'vitest';
import type { Sandbox } from '@suanlizi/sandbox';
import type { RuntimeMiddleware, RuntimeToolRequest, RuntimeTurnContext } from './middleware.js';
import { createToolGovernanceMiddleware } from './toolGovernance.js';

function toolRequest(overrides: Partial<RuntimeToolRequest> & { toolName: string }): RuntimeToolRequest {
  return {
    toolCall: { id: 'call_1', name: overrides.toolName, arguments: {} },
    requestedToolName: overrides.toolName,
    args: {},
    toolContext: { workspaceRoot: '/tmp', threadId: 'thread-1', turnId: 'turn-1', approved: false },
    ...overrides,
  } as RuntimeToolRequest;
}

/** beforeTool 只读 permissions/locale，其余字段按 middleware.test.ts 的同款夹具填齐以满足类型。 */
function middlewareContext(permissions: { level: 'readonly' | 'workspace_write' | 'full'; presetId?: string }): RuntimeTurnContext {
  return {
    tenantId: 'default',
    threadId: 'thread-1',
    turnId: 'turn-1',
    thread: {
      threadId: 'thread-1',
      title: 'tool governance',
      workspaceRoot: '/tmp',
      status: 'active',
      turnCount: 1,
      createdAt: '2026-06-10T00:00:00.000Z',
      updatedAt: '2026-06-10T00:00:00.000Z',
      archivedAt: null,
      ephemeral: false,
      tags: {},
    },
    userInput: { type: 'text', text: 'hello' },
    workspaceRoot: '/tmp',
    locale: 'zh',
    webSearchMode: 'auto',
    runtimeState: { threadId: 'thread-1', status: 'idle', resumable: false, stale: false, checkpoint: null },
    checkpoint: {
      threadId: 'thread-1',
      turnId: 'turn-1',
      itemIndex: 0,
      timestamp: '2026-06-10T00:00:00.000Z',
    },
    collectedItems: [],
    store: {
      listThreadSpawnDescendants: async () => [],
      getRecentItems: async () => [],
    } as never,
    stateManager: {} as never,
    emit: () => {},
    permissions: { level: permissions.level, networkAllowed: true, ...(permissions.presetId ? { presetId: permissions.presetId } : {}) },
    maxSubagents: 4,
  };
}

function createMiddleware(developmentBranch?: string): RuntimeMiddleware {
  return createToolGovernanceMiddleware({
    approvalHandler: { requestApproval: vi.fn().mockResolvedValue({ approved: true }) } as never,
    sandbox: () => ({ evaluateCommand: () => ({ decision: 'allow', matchedRules: [] }) }) as unknown as Sandbox,
    developmentBranch,
  });
}

function shellRequest(command: string): RuntimeToolRequest {
  return toolRequest({ toolName: 'shell_command', args: { command } });
}

describe('tool governance sandbox tiers', () => {
  it('blocks requiredPolicy "full" tools below the top tier', async () => {
    const middleware = createMiddleware();
    const request = toolRequest({
      toolName: 'update_app_settings',
      toolDef: { name: 'update_app_settings', requiredPolicy: 'full' } as never,
    });
    for (const level of ['readonly', 'workspace_write'] as const) {
      const result = await middleware.beforeTool!(middlewareContext({ level }), request);
      expect(result?.status).toBe('failed');
      expect(result?.error?.code).toBe('SANDBOX_DENIED');
    }
  });

  it('allows requiredPolicy "full" tools only at the full tier', async () => {
    const middleware = createMiddleware();
    const request = toolRequest({
      toolName: 'update_app_settings',
      toolDef: { name: 'update_app_settings', requiredPolicy: 'full' } as never,
    });
    await expect(middleware.beforeTool!(middlewareContext({ level: 'full' }), request)).resolves.toBeUndefined();
  });

  it('keeps the existing readonly gate for workspace_write tools', async () => {
    const middleware = createMiddleware();
    const request = toolRequest({
      toolName: 'send_conversation_message',
      toolDef: { name: 'send_conversation_message', requiredPolicy: 'workspace_write' } as never,
    });
    const denied = await middleware.beforeTool!(middlewareContext({ level: 'readonly' }), request);
    expect(denied?.error?.code).toBe('SANDBOX_DENIED');
    await expect(middleware.beforeTool!(middlewareContext({ level: 'workspace_write' }), request)).resolves.toBeUndefined();
    await expect(middleware.beforeTool!(middlewareContext({ level: 'full' }), request)).resolves.toBeUndefined();
  });

  it('leaves readonly-policy tools untouched at every tier', async () => {
    const middleware = createMiddleware();
    const request = toolRequest({
      toolName: 'list_conversations',
      toolDef: { name: 'list_conversations', requiredPolicy: 'readonly' } as never,
    });
    for (const level of ['readonly', 'workspace_write', 'full'] as const) {
      await expect(middleware.beforeTool!(middlewareContext({ level }), request)).resolves.toBeUndefined();
    }
  });
});

describe('tool governance branch protection', () => {
  it('blocks branch-changing commands when a development branch is pinned', async () => {
    const middleware = createMiddleware('feature/agent-console');
    const blocked = [
      'git switch main',
      'git checkout -b feature/x',
      'git branch feature/x',
      'git branch -D feature/x',
      'git worktree add ../wt main',
      'git reset --hard HEAD~1',
      'git clean -fd',
      'git stash',
      'git status && git switch main',
    ];
    for (const command of blocked) {
      const result = await middleware.beforeTool!(middlewareContext({ level: 'full' }), shellRequest(command));
      expect(result?.status, command).toBe('failed');
      expect(result?.error?.code, command).toBe('BRANCH_MUTATION_BLOCKED');
    }
  });

  it('allows read-only git commands on the pinned branch', async () => {
    const middleware = createMiddleware('feature/agent-console');
    const allowed = [
      'git status',
      'git diff',
      'git log --oneline',
      'git add -A',
      'git commit -m "wip"',
      'git branch',
      'git branch --show-current',
      'git rev-parse HEAD',
    ];
    for (const command of allowed) {
      const result = await middleware.beforeTool!(middlewareContext({ level: 'full' }), shellRequest(command));
      expect(result, command).toBeUndefined();
    }
  });

  it('does not restrict git commands when no branch is pinned', async () => {
    const middleware = createMiddleware();
    const result = await middleware.beforeTool!(middlewareContext({ level: 'full' }), shellRequest('git switch main'));
    expect(result).toBeUndefined();
  });
});
