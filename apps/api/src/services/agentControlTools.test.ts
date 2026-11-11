import { describe, expect, it, vi } from 'vitest';
import { APP_SETTINGS_CATALOG } from '@suanlizi/protocol';
import {
  LIST_CONVERSATIONS_TOOL_NAME,
  READ_APP_SETTINGS_TOOL_NAME,
  READ_CONVERSATION_TOOL_NAME,
  RESOLVE_MODEL_NAME_TOOL_NAME,
  SEND_CONVERSATION_MESSAGE_TOOL_NAME,
  UPDATE_APP_SETTINGS_TOOL_NAME,
  createAgentControlToolsForStore,
  type AgentControlToolsOptions,
} from './agentControlTools.js';
import { APP_APPEARANCE_KEY, DEFAULT_RUN_CONFIG_KEY, MODEL_PRESETS_KEY, defaultConfig, type AgentRunConfig } from '../config/config.js';
import type { ThreadStore } from '@suanlizi/storage';
import type { ToolContext, ToolDefinition, ToolResult } from '@suanlizi/tools';

interface FakeStore {
  store: ThreadStore;
  settings: Map<string, unknown>;
}

function createFakeStore(overrides: {
  settings?: Record<string, unknown>;
  threads?: Array<Record<string, unknown>>;
  items?: Record<string, Array<Record<string, unknown>>>;
} = {}): FakeStore {
  const settings = new Map<string, unknown>(Object.entries(overrides.settings ?? {}));
  const threads = overrides.threads ?? [];
  const items = overrides.items ?? {};
  const store = {
    async getSetting<T>(key: string): Promise<T | null> {
      return (settings.has(key) ? settings.get(key) : null) as T | null;
    },
    async setSetting(key: string, value: unknown): Promise<void> {
      settings.set(key, value);
    },
    async listThreads() {
      return threads as never;
    },
    async getThread(threadId: string) {
      return (threads.find((thread) => thread.threadId === threadId) ?? null) as never;
    },
    async getItems(threadId: string) {
      return (items[threadId] ?? []) as never;
    },
  };
  return { store: store as unknown as ThreadStore, settings };
}

function toolsByName(store: ThreadStore, options: AgentControlToolsOptions): Map<string, ToolDefinition> {
  return new Map(createAgentControlToolsForStore(store, options).map((tool) => [tool.name, tool]));
}

function createOptions(overrides: Partial<AgentControlToolsOptions> = {}): AgentControlToolsOptions {
  return {
    getDefaultRunConfig: async () => defaultConfig,
    saveDefaultRunConfig: vi.fn(async () => defaultConfig),
    runConversationTurn: vi.fn(async () => ({ ok: true, reply: 'done' })),
    ...overrides,
  };
}

const ctx = { workspaceRoot: '/tmp', threadId: 'thread-1', turnId: 'turn-1', approved: false } as unknown as ToolContext;

async function run(tool: ToolDefinition, args: Record<string, unknown>): Promise<ToolResult> {
  return tool.execute(args, ctx);
}

describe('read_app_settings', () => {
  it('returns runtime values, appearance record values and local-only placeholders', async () => {
    const { store } = createFakeStore({
      settings: { [APP_APPEARANCE_KEY]: { themeMode: 'dark', 'customBackground.color': '#101418' } },
    });
    const [tool] = toolsByName(store, createOptions()).values();
    const readTool = [...toolsByName(store, createOptions()).values()].find((item) => item.name === READ_APP_SETTINGS_TOOL_NAME)!;
    const result = await run(readTool, { keys: ['model', 'themeMode', 'customBackground.color', 'customBackground.image'] });
    expect(result.status).toBe('completed');
    const values = (result.data as { values: Record<string, unknown> }).values;
    expect(values.model).toBe(defaultConfig.model);
    expect(values.themeMode).toBe('dark');
    expect(values['customBackground.color']).toBe('#101418');
    expect(values['customBackground.image']).toContain('local-only');
    expect(tool.name).toBe(READ_APP_SETTINGS_TOOL_NAME);
  });

  it('rejects unknown keys before touching any store', async () => {
    const { store } = createFakeStore();
    const readTool = toolsByName(store, createOptions()).get(READ_APP_SETTINGS_TOOL_NAME)!;
    const result = await run(readTool, { keys: ['themeMode', 'nope'] });
    expect(result.status).toBe('failed');
    expect(result.error?.code).toBe('UNKNOWN_SETTING_KEYS');
    expect(result.output).toContain('nope');
  });

  it('rejects a non-array keys argument', async () => {
    const { store } = createFakeStore();
    const readTool = toolsByName(store, createOptions()).get(READ_APP_SETTINGS_TOOL_NAME)!;
    const result = await run(readTool, { keys: 'themeMode' });
    expect(result.status).toBe('failed');
    expect(result.error?.code).toBe('INVALID_KEYS');
  });

  it('returns every catalog key when keys is omitted', async () => {
    const { store } = createFakeStore();
    const readTool = toolsByName(store, createOptions()).get(READ_APP_SETTINGS_TOOL_NAME)!;
    const result = await run(readTool, {});
    const values = (result.data as { values: Record<string, unknown> }).values;
    expect(Object.keys(values).length).toBe(APP_SETTINGS_CATALOG.length);
    expect(values['customBackground.image']).toContain('local-only');
  });

  it('requires the full permission tier', () => {
    const { store } = createFakeStore();
    expect(toolsByName(store, createOptions()).get(READ_APP_SETTINGS_TOOL_NAME)?.requiredPolicy).toBe('full');
    expect(toolsByName(store, createOptions()).get(UPDATE_APP_SETTINGS_TOOL_NAME)?.requiredPolicy).toBe('full');
    expect(toolsByName(store, createOptions()).get(UPDATE_APP_SETTINGS_TOOL_NAME)?.requiresApproval).toBe(true);
  });
});

describe('update_app_settings', () => {
  it('rejects invalid patches without writing anything', async () => {
    const { store, settings } = createFakeStore();
    const updateTool = toolsByName(store, createOptions()).get(UPDATE_APP_SETTINGS_TOOL_NAME)!;
    const result = await run(updateTool, { patch: { themeMode: 'neon', 'customBackground.color': 'red' } });
    expect(result.status).toBe('failed');
    expect(result.error?.code).toBe('SETTINGS_VALIDATION_FAILED');
    expect(result.output).toContain('themeMode');
    expect(result.output).toContain('customBackground.color');
    expect(settings.has(APP_APPEARANCE_KEY)).toBe(false);
  });

  it('writes appearance keys into the record and runtime keys via the run config', async () => {
    const { store, settings } = createFakeStore();
    const saveDefaultRunConfig = vi.fn(async (_patch: Partial<AgentRunConfig>) => defaultConfig);
    const updateTool = toolsByName(store, createOptions({ saveDefaultRunConfig })).get(UPDATE_APP_SETTINGS_TOOL_NAME)!;
    const result = await run(updateTool, {
      patch: {
        'customBackground.color': '#0A0B0D',
        'systemMonitorThresholds.cpuSevere': 99,
        maxIterations: 12,
      },
    });
    expect(result.status).toBe('completed');
    const record = settings.get(APP_APPEARANCE_KEY) as Record<string, unknown>;
    expect(record['customBackground.color']).toBe('#0a0b0d');
    expect(saveDefaultRunConfig).toHaveBeenCalledTimes(1);
    const patch = saveDefaultRunConfig.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(patch.maxIterations).toBe(12);
    // 嵌套阈值与当前值合并，没提到的子字段保持 resolve 后的默认值
    expect(patch.systemMonitorThresholds).toMatchObject({ cpuSevere: 99, memSevere: defaultConfig.systemMonitorThresholds?.memSevere });
  });

  it('marks an agent-picked canvas colour as an explicit user choice', async () => {
    const { store, settings } = createFakeStore();
    const updateTool = toolsByName(store, createOptions()).get(UPDATE_APP_SETTINGS_TOOL_NAME)!;
    await run(updateTool, { patch: { 'customBackground.color': '#18191b' } });
    const record = settings.get(APP_APPEARANCE_KEY) as Record<string, unknown>;
    // 明确选的颜色必须标成 user，否则桌面端会按哨兵色把它当成自动播种，
    // 下一次切主题就改回去（浅色模式下又出现黑色聊天区）。
    expect(record['customBackground.colorSource']).toBe('user');
  });

  it('merges appearance patches into an existing record instead of replacing it', async () => {
    const { store, settings } = createFakeStore({
      settings: { [APP_APPEARANCE_KEY]: { themeMode: 'dark', density: 'compact' } },
    });
    const updateTool = toolsByName(store, createOptions()).get(UPDATE_APP_SETTINGS_TOOL_NAME)!;
    await run(updateTool, { patch: { fontScale: 'large' } });
    expect(settings.get(APP_APPEARANCE_KEY)).toEqual({ themeMode: 'dark', density: 'compact', fontScale: 'large' });
  });

  it('refuses non-object patches', async () => {
    const { store } = createFakeStore();
    const updateTool = toolsByName(store, createOptions()).get(UPDATE_APP_SETTINGS_TOOL_NAME)!;
    const result = await run(updateTool, { patch: 'themeMode=dark' });
    expect(result.status).toBe('failed');
    expect(result.error?.code).toBe('INVALID_PATCH');
  });
});

describe('resolve_model_name', () => {
  it('derives from the id and prefers a preset name', async () => {
    const { store } = createFakeStore({
      settings: { [MODEL_PRESETS_KEY]: [{ id: 'p1', name: '我的快模型', config: { model: 'glm-5.3-flash' } }] },
    });
    const tool = toolsByName(store, createOptions()).get(RESOLVE_MODEL_NAME_TOOL_NAME)!;
    const presetResult = await run(tool, { model: 'glm-5.3-flash' });
    expect((presetResult.data as { displayName: string }).displayName).toBe('我的快模型');
    const derived = await run(tool, { model: 'zhipu/glm-5.3-air:featherless-ai' });
    expect((derived.data as { displayName: string }).displayName).toBe('glm-5.3-air');
    expect(tool.requiredPolicy).toBe('readonly');
  });
});

describe('list_conversations', () => {
  it('lists conversations and filters by title query', async () => {
    const { store } = createFakeStore({
      threads: [
        { threadId: 't1', title: '性能改造', status: 'active', turnCount: 3, updatedAt: '2026-10-25T00:00:00Z', tags: {} },
        { threadId: 't2', title: '背景主题', status: 'archived', turnCount: 1, updatedAt: '2026-10-24T00:00:00Z', tags: {}, parentThreadId: 't0' },
      ],
    });
    const tool = toolsByName(store, createOptions()).get(LIST_CONVERSATIONS_TOOL_NAME)!;
    const all = await run(tool, {});
    expect((all.data as { conversations: Array<{ threadId: string }> }).conversations.map((c) => c.threadId)).toEqual(['t1', 't2']);
    const filtered = await run(tool, { query: '性能' });
    const conversations = (filtered.data as { conversations: Array<{ threadId: string; kind: string }> }).conversations;
    expect(conversations).toHaveLength(1);
    expect(conversations[0]).toMatchObject({ threadId: 't1', kind: 'chat' });
    const subagent = await run(tool, { query: '背景' });
    expect((subagent.data as { conversations: Array<{ kind: string }> }).conversations[0]?.kind).toBe('subagent');
  });
});

describe('read_conversation', () => {
  it('summarises recent items of an existing thread', async () => {
    const { store } = createFakeStore({
      threads: [{ threadId: 't1', title: '性能改造', status: 'active', turnCount: 2, updatedAt: '', tags: {} }],
      items: {
        t1: [
          { id: 'i1', type: 'user_message', turnId: 'turn-1', text: '你好' },
          { id: 'i2', type: 'agent_message', turnId: 'turn-1', text: '你好，有什么可以帮你？' },
          { id: 'i3', type: 'tool_call', turnId: 'turn-1', toolName: 'read_file', arguments: { path: 'a.ts' }, status: 'completed' },
        ],
      },
    });
    const tool = toolsByName(store, createOptions()).get(READ_CONVERSATION_TOOL_NAME)!;
    const result = await run(tool, { threadId: 't1' });
    expect(result.status).toBe('completed');
    const messages = (result.data as { messages: string[] }).messages;
    expect(messages[0]).toBe('user: 你好');
    expect(messages[1]).toContain('assistant:');
    expect(messages[2]).toContain('tool(read_file)');
  });

  it('fails on missing threads and empty ids', async () => {
    const { store } = createFakeStore();
    const tool = toolsByName(store, createOptions()).get(READ_CONVERSATION_TOOL_NAME)!;
    expect((await run(tool, { threadId: 'nope' })).error?.code).toBe('THREAD_NOT_FOUND');
    expect((await run(tool, { threadId: '' })).error?.code).toBe('THREAD_ID_REQUIRED');
  });
});

describe('send_conversation_message', () => {
  it('delegates to the conversation-turn callback and returns the reply', async () => {
    const runConversationTurn = vi.fn(async () => ({ ok: true, reply: '对方说没问题' }));
    const { store } = createFakeStore();
    const tool = toolsByName(store, createOptions({ runConversationTurn })).get(SEND_CONVERSATION_MESSAGE_TOOL_NAME)!;
    const result = await run(tool, { threadId: 't1', message: '同步一下结论' });
    expect(result.status).toBe('completed');
    expect(runConversationTurn).toHaveBeenCalledWith('t1', '同步一下结论');
    expect((result.data as { reply: string }).reply).toBe('对方说没问题');
    // 长回合工具保留自带超时，不被全局 toolTimeoutSeconds 覆盖
    expect(tool.timeoutMs).toBe(600_000);
    expect(tool.requiredPolicy).toBe('workspace_write');
  });

  it('surfaces callback failures and validates arguments', async () => {
    const runConversationTurn = vi.fn(async () => ({ ok: false, error: 'Thread t1 already has an active turn' }));
    const { store } = createFakeStore();
    const tool = toolsByName(store, createOptions({ runConversationTurn })).get(SEND_CONVERSATION_MESSAGE_TOOL_NAME)!;
    const busy = await run(tool, { threadId: 't1', message: '在吗' });
    expect(busy.status).toBe('failed');
    expect(busy.error?.code).toBe('CONVERSATION_TURN_FAILED');
    expect(busy.output).toContain('already has an active turn');
    expect((await run(tool, { threadId: 't1', message: '  ' })).error?.code).toBe('MESSAGE_REQUIRED');
  });
});

describe('agent control tool registry wiring', () => {
  it('exposes the six tools with the expected names', () => {
    const { store } = createFakeStore();
    const names = [...toolsByName(store, createOptions()).keys()].sort();
    expect(names).toEqual([
      LIST_CONVERSATIONS_TOOL_NAME,
      READ_APP_SETTINGS_TOOL_NAME,
      READ_CONVERSATION_TOOL_NAME,
      RESOLVE_MODEL_NAME_TOOL_NAME,
      SEND_CONVERSATION_MESSAGE_TOOL_NAME,
      UPDATE_APP_SETTINGS_TOOL_NAME,
    ].sort());
  });

  it('keeps the run config storage key untouched by appearance writes', async () => {
    const { store, settings } = createFakeStore();
    const updateTool = toolsByName(store, createOptions()).get(UPDATE_APP_SETTINGS_TOOL_NAME)!;
    await run(updateTool, { patch: { themeMode: 'light' } });
    expect(settings.has(DEFAULT_RUN_CONFIG_KEY)).toBe(false);
    expect(settings.get(APP_APPEARANCE_KEY)).toEqual({ themeMode: 'light' });
  });
});
