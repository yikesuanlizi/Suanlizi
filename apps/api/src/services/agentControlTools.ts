/**
 * 文件用途：把「项目内可调设置」与「跨对话能力」开放给 agent 的工具集。
 *
 * 背景（用户原话）：「把项目内可以调节的设置提供给 agent，但是前提是权限最高，
 * 比如我们现在的调节背景主题，还有一些我没想起来，你仔细想想。动态派生指定模型
 * 名字，获取别的对话 id 标题，与其对话。」
 *
 * 因此本文件提供六个工具：
 *   · read_app_settings    —— 读当前设置值（full 档）
 *   · update_app_settings  —— 改设置（full 档 + 人工审批）
 *   · resolve_model_name   —— 从模型 id 动态派生显示名（只读）
 *   · list_conversations   —— 列出对话 id/标题（只读）
 *   · read_conversation    —— 读某个对话的近期记录（只读）
 *   · send_conversation_message —— 给另一个对话发消息并跑完回合拿回复
 *
 * 权限门槛在 toolGovernance 的 beforeTool 里执行：requiredPolicy 'full' 的
 * 两个设置工具只在 danger_full_access 预设下放行，update 再叠一层 HITL 审批。
 *
 * 写入分两条链路（与 packages/protocol/src/appSettings.ts 的 scope 对应）：
 *   · appearance 键 → 服务端 `app.appearance.v1` 记录（扁平点号映射），
 *     桌面端轮询到差异后即时应用；
 *   · runtime 键 → `DEFAULT_RUN_CONFIG_KEY`（configRepo.saveDefaultRunConfig），
 *     后续回合读配置时自然生效。
 * — English: agent-facing tools for app settings and cross-conversation
 *   messaging. Settings writes split by scope: appearance keys land in the
 *   `app.appearance.v1` record, runtime keys in the default run config.
 */
import {
  APP_SETTINGS_CATALOG,
  appSettingDescriptor,
  expandAppSettingsPatch,
  isAppearanceSettingKey,
  redactAppSettingValue,
  resolveModelDisplayName,
  validateAppSettingsPatch,
  type AppearanceSettingsRecord,
  type ThreadItem,
} from '@suanlizi/protocol';
import type { ThreadStore } from '@suanlizi/storage';
import type { ToolContext, ToolDefinition, ToolResult } from '@suanlizi/tools';
import {
  APP_APPEARANCE_KEY,
  DEFAULT_RUN_CONFIG_KEY,
  MODEL_PRESETS_KEY,
  type AgentRunConfig,
  type ModelPreset,
} from '../config/config.js';

export const READ_APP_SETTINGS_TOOL_NAME = 'read_app_settings';
export const UPDATE_APP_SETTINGS_TOOL_NAME = 'update_app_settings';
export const RESOLVE_MODEL_NAME_TOOL_NAME = 'resolve_model_name';
export const LIST_CONVERSATIONS_TOOL_NAME = 'list_conversations';
export const READ_CONVERSATION_TOOL_NAME = 'read_conversation';
export const SEND_CONVERSATION_MESSAGE_TOOL_NAME = 'send_conversation_message';

/** send_conversation_message 要等对方跑完整个回合，远超普通工具时长。 */
export const CONVERSATION_TURN_TIMEOUT_MS = 600_000;

export interface ConversationTurnOutcome {
  ok: boolean;
  reply?: string;
  error?: string;
}

export interface AgentControlToolsOptions {
  /** 读默认运行配置（已 resolve，不含 apiKey 由调用方保证）。 */
  getDefaultRunConfig(): Promise<AgentRunConfig>;
  /** 写默认运行配置（TenantRuntime.saveDefaultRunConfig，含热更新与重置）。 */
  saveDefaultRunConfig(patch: Partial<AgentRunConfig>): Promise<AgentRunConfig>;
  /** 在目标线程上跑一个回合（阻塞到回合结束），返回最终助手回复。 */
  runConversationTurn(threadId: string, message: string): Promise<ConversationTurnOutcome>;
}

export function createAgentControlToolsForStore(
  store: ThreadStore,
  options: AgentControlToolsOptions,
): ToolDefinition[] {
  return [
    createReadAppSettingsTool(store, options),
    createUpdateAppSettingsTool(store, options),
    createResolveModelNameTool(store),
    createListConversationsTool(store),
    createReadConversationTool(store),
    createSendConversationMessageTool(options),
  ];
}

// ─── read_app_settings ───────────────────────────────────────────────────────

function createReadAppSettingsTool(store: ThreadStore, options: AgentControlToolsOptions): ToolDefinition {
  return {
    name: READ_APP_SETTINGS_TOOL_NAME,
    description: [
      '读取项目内可调节设置的当前值。设置涵盖外观（主题/背景/字号/密度/动画开关）、模型（provider/model/baseUrl/推理深度/token 上限）、权限预设、记忆、运行参数（迭代/超时/压缩阈值/联网搜索）、系统监控阈值。',
      '不传 keys 时返回全部可读键；传 keys 时只返回这些键。data URL 类（背景图、头像图）只存客户端，服务端只能看到「local-only」。',
      '需要最高权限预设（danger_full_access）才能调用。',
    ].join(' '),
    requiredPolicy: 'full',
    parameters: {
      type: 'object',
      properties: {
        keys: {
          type: 'array',
          items: { type: 'string' },
          description: '要读取的设置键（点号分层，如 "customBackground.color"）。省略则返回全部。',
        },
      },
      additionalProperties: false,
    },
    execute: async (args, _ctx) => {
      let requested: string[] | null = null;
      if (args.keys !== undefined) {
        if (!Array.isArray(args.keys)) {
          return failed('keys 必须是字符串数组（设置键名）；省略则返回全部。', 'INVALID_KEYS');
        }
        requested = args.keys.map((key) => String(key));
        const unknown = requested.filter((key) => !appSettingDescriptor(key));
        if (unknown.length > 0) {
          return failed(`未知的设置键：${unknown.join(', ')}。可用 read_app_settings 不带 keys 查看全部清单。`, 'UNKNOWN_SETTING_KEYS');
        }
      }
      const keys = requested ?? APP_SETTINGS_CATALOG.map((item) => item.key);
      const runConfig = await options.getDefaultRunConfig();
      const appearance = await store.getSetting<AppearanceSettingsRecord>(APP_APPEARANCE_KEY) ?? {};
      const values: Record<string, unknown> = {};
      for (const key of keys) {
        const descriptor = appSettingDescriptor(key);
        if (!descriptor) continue;
        if (descriptor.scope === 'local') {
          values[key] = '[local-only, stored in the client]';
          continue;
        }
        const raw = descriptor.scope === 'appearance'
          ? appearance[key as keyof AppearanceSettingsRecord]
          : readNestedValue(runConfig as unknown as Record<string, unknown>, key);
        values[key] = redactAppSettingValue(key, raw);
      }
      return {
        status: 'completed',
        output: JSON.stringify({ values }, null, 2),
        data: { values },
      };
    },
  };
}

// ─── update_app_settings ─────────────────────────────────────────────────────

function createUpdateAppSettingsTool(store: ThreadStore, options: AgentControlToolsOptions): ToolDefinition {
  return {
    name: UPDATE_APP_SETTINGS_TOOL_NAME,
    description: [
      '修改项目内可调节设置。传入 { patch: { "设置键": 值 } }，键为点号分层（如 "customBackground.color": "#101418"）。',
      '合法键与取值域见 read_app_settings 的清单；非法键/越界值/错误类型会在写入前被拒绝并原样返回错误列表，不会落库。',
      '外观类修改（主题/背景/字号/动画开关）对用户界面即时生效；运行类修改（模型/权限/记忆/超时/监控阈值）对后续回合生效。',
      '⚠️ 需要最高权限预设（danger_full_access），且每次调用都会请求用户人工审批。改权限预设会影响之后所有回合的沙箱级别，谨慎使用。',
    ].join(' '),
    requiredPolicy: 'full',
    requiresApproval: true,
    parameters: {
      type: 'object',
      properties: {
        patch: {
          type: 'object',
          description: '点号设置键 → 新值 的扁平映射。',
          additionalProperties: true,
        },
      },
      required: ['patch'],
      additionalProperties: false,
    },
    execute: async (args, ctx) => {
      const patchInput = args.patch;
      if (!patchInput || typeof patchInput !== 'object' || Array.isArray(patchInput)) {
        return failed('patch 必须是「设置键 → 值」的对象。', 'INVALID_PATCH');
      }
      const validated = validateAppSettingsPatch(patchInput as Record<string, unknown>);
      if (!validated.ok) {
        const lines = validated.errors.map((error) => `- ${error.key}: ${error.message}`).join('\n');
        return failed(`设置补丁被拒绝（未写入任何存储）：\n${lines}`, 'SETTINGS_VALIDATION_FAILED');
      }
      const appearancePatch: AppearanceSettingsRecord = {};
      const runtimeDotted: Record<string, unknown> = {};
      // 分类必须基于展开前的点号键：expandAppSettingsPatch 会把
      // customBackground.color 变成 customBackground.color 的父键，拿父键去
      // isAppearanceSettingKey 永远命中不了。
      // — English: classify on the dotted keys before expanding; the expanded
      //   top-level key (customBackground) is not an appearance key itself.
      for (const [key, value] of Object.entries(validated.patch)) {
        if (isAppearanceSettingKey(key)) {
          appearancePatch[key as keyof AppearanceSettingsRecord] = value;
        } else {
          runtimeDotted[key] = value;
        }
      }
      /* agent 改了画布色但没说来源 → 视为「明确选择」。
         不补这一条的话，桌面端按色值反推来源：值恰好等于内置哨兵色
         （#f5f7fa / #18191b）时会被当成「自动播种」，于是切主题就把这条
         明确选择改回去，浅色模式下聊天区又变黑。
         — English: an agent-chosen colour is explicit; without this the
           desktop infers the source from the value and may treat it as
           auto-seeded, letting a theme switch overwrite it. */
      if (Object.hasOwn(appearancePatch, 'customBackground.color')
        && !Object.hasOwn(appearancePatch, 'customBackground.colorSource')) {
        appearancePatch['customBackground.colorSource'] = 'user';
      }
      const runtimePatch = expandAppSettingsPatch(runtimeDotted);

      const applied: string[] = [];
      // 外观记录：读-改-写合并，保证只动补丁里出现的键。
      if (Object.keys(appearancePatch).length > 0) {
        const current = await store.getSetting<AppearanceSettingsRecord>(APP_APPEARANCE_KEY) ?? {};
        await store.setSetting(APP_APPEARANCE_KEY, { ...current, ...appearancePatch });
        applied.push(...Object.keys(appearancePatch));
      }
      // 运行配置：systemMonitorThresholds 是嵌套对象，必须与当前值合并，
      // 否则 resolveConfig 会把没提到的子字段重置回默认值。
      if (Object.keys(runtimePatch).length > 0) {
        const current = await options.getDefaultRunConfig();
        const merged = mergeNestedRuntimePatch(current as unknown as Record<string, unknown>, runtimePatch);
        await options.saveDefaultRunConfig(merged as Partial<AgentRunConfig>);
        applied.push(...Object.keys(runtimePatch));
      }

      void ctx; // ToolContext 目前用不到；保留签名一致性
      return {
        status: 'completed',
        output: `已应用 ${applied.length} 项设置：${applied.join(', ')}`,
        data: { applied },
      };
    },
  };
}

/** 把补丁合并进当前运行配置：嵌套对象逐键合并，其余键整体替换。 */
function mergeNestedRuntimePatch(
  current: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...current };
  for (const [key, value] of Object.entries(patch)) {
    const existing = merged[key];
    if (value && typeof value === 'object' && !Array.isArray(value)
      && existing && typeof existing === 'object' && !Array.isArray(existing)) {
      merged[key] = { ...(existing as Record<string, unknown>), ...(value as Record<string, unknown>) };
    } else {
      merged[key] = value;
    }
  }
  return merged;
}

// ─── resolve_model_name ──────────────────────────────────────────────────────

function createResolveModelNameTool(store: ThreadStore): ToolDefinition {
  return {
    name: RESOLVE_MODEL_NAME_TOOL_NAME,
    description: [
      '从模型 id 动态派生人类可读的短显示名：取最后一个 "/" 分段（丢厂商前缀）、去掉 ":featherless-ai" 这类路由后缀；若该模型命中用户保存的模型预设，优先返回预设名。',
      '例：zhipu/glm-5.3-flash → glm-5.3-flash；glm-5.3-flash:featherless-ai → glm-5.3-flash。空 id 返回 "model"。',
    ].join(' '),
    requiredPolicy: 'readonly',
    supportsParallelToolCalls: true,
    parameters: {
      type: 'object',
      properties: {
        model: {
          type: 'string',
          description: '模型 id，如 "zhipu/glm-5.3-flash"。',
        },
      },
      required: ['model'],
      additionalProperties: false,
    },
    execute: async (args, _ctx) => {
      const model = typeof args.model === 'string' ? args.model : '';
      const presets = await store.getSetting<ModelPreset[]>(MODEL_PRESETS_KEY) ?? [];
      const displayName = resolveModelDisplayName(model, presets);
      return {
        status: 'completed',
        output: JSON.stringify({ model, displayName }, null, 2),
        data: { model, displayName },
      };
    },
  };
}

// ─── list_conversations ──────────────────────────────────────────────────────

function createListConversationsTool(store: ThreadStore): ToolDefinition {
  return {
    name: LIST_CONVERSATIONS_TOOL_NAME,
    description: [
      '列出本项目的对话（thread），返回 id、标题、状态、回合数与更新时间，按最近更新排序。',
      '需要对话 id 时先用本工具查找（支持按标题关键词模糊匹配），再配合 read_conversation / send_conversation_message 使用。',
    ].join(' '),
    requiredPolicy: 'readonly',
    supportsParallelToolCalls: true,
    parameters: {
      type: 'object',
      properties: {
        limit: {
          type: 'number',
          description: '最多返回多少条对话（1-100，默认 30）。',
        },
        query: {
          type: 'string',
          description: '可选：按标题模糊过滤的关键词。',
        },
      },
      additionalProperties: false,
    },
    execute: async (args, _ctx) => {
      const limit = clampInt(args.limit, 30, 1, 100);
      const query = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
      const threads = await store.listThreads({ limit: Math.max(limit * 4, 100) });
      const filtered = query
        ? threads.filter((thread) => thread.title.toLowerCase().includes(query))
        : threads;
      const conversations = filtered.slice(0, limit).map((thread) => ({
        threadId: thread.threadId,
        title: thread.title,
        status: thread.status,
        turnCount: thread.turnCount,
        updatedAt: thread.updatedAt,
        kind: thread.tags?.conversationKind ?? (thread.parentThreadId ? 'subagent' : 'chat'),
        ...(thread.parentThreadId ? { parentThreadId: thread.parentThreadId } : {}),
      }));
      return {
        status: 'completed',
        output: JSON.stringify({ conversations }, null, 2),
        data: { conversations },
      };
    },
  };
}

// ─── read_conversation ───────────────────────────────────────────────────────

function createReadConversationTool(store: ThreadStore): ToolDefinition {
  return {
    name: READ_CONVERSATION_TOOL_NAME,
    description: [
      '读取指定对话的最近记录（用户消息、助手回复、工具调用摘要），按时间正序。',
      '用 list_conversations 先拿到 threadId。只读，不会在目标对话里产生任何新内容。',
    ].join(' '),
    requiredPolicy: 'readonly',
    supportsParallelToolCalls: true,
    parameters: {
      type: 'object',
      properties: {
        threadId: {
          type: 'string',
          description: '目标对话 id。',
        },
        limit: {
          type: 'number',
          description: '最多读取多少条记录（1-200，默认 50）。',
        },
      },
      required: ['threadId'],
      additionalProperties: false,
    },
    execute: async (args, _ctx) => {
      const threadId = typeof args.threadId === 'string' ? args.threadId.trim() : '';
      if (!threadId) return failed('threadId 不能为空。', 'THREAD_ID_REQUIRED');
      const thread = await store.getThread(threadId);
      if (!thread) return failed(`对话 ${threadId} 不存在。`, 'THREAD_NOT_FOUND');
      const limit = clampInt(args.limit, 50, 1, 200);
      const items = await store.getItems(threadId, { limit });
      const messages = items.map((item) => summarizeItem(item));      return {
        status: 'completed',
        output: JSON.stringify({
          threadId,
          title: thread.title,
          turnCount: thread.turnCount,
          messages,
        }, null, 2),
        data: { threadId, title: thread.title, messages },
      };
    },
  };
}

/** 把一条 item 压成一行可读摘要，控制 token 消耗。 */
function summarizeItem(item: ThreadItem): string {
  const text = ('text' in item && typeof item.text === 'string' ? item.text : '').replace(/\s+/g, ' ').trim();
  switch (item.type) {
    case 'user_message':
      return `user: ${truncate(text, 400)}`;
    case 'agent_message':
      return `assistant: ${truncate(text, 600)}`;
    case 'reasoning':
      return `reasoning: ${truncate(text, 120)}`;
    case 'tool_call':
      return `tool(${item.toolName}): ${truncate(JSON.stringify(item.arguments ?? {}), 120)}`;
    case 'mcp_tool_call':
      return `mcp_tool(${item.server}/${item.tool}): ${truncate(JSON.stringify(item.arguments ?? {}), 120)}`;
    case 'collab_tool_call':
      return `collab_tool(${item.tool}): ${truncate(JSON.stringify(item.prompt ?? {}), 120)}`;
    case 'command_execution':
      return `command: ${truncate(text, 160)}`;
    case 'error':
      return `error: ${truncate(text, 200)}`;
    default:
      return `${item.type}: ${truncate(text, 120)}`;
  }
}

// ─── send_conversation_message ───────────────────────────────────────────────

function createSendConversationMessageTool(options: AgentControlToolsOptions): ToolDefinition {
  return {
    name: SEND_CONVERSATION_MESSAGE_TOOL_NAME,
    description: [
      '给另一个对话发送一条消息，并等待该对话的回合跑完，返回它的最终回复。',
      '适用场景：用户要求「问一下另一个对话」「把结论同步到某对话」「让某对话继续做某事」。先用 list_conversations 找到目标 threadId。',
      'message 必须是自包含的（对方对话看不到你当前的上下文），写清楚背景、要做什么、期望的输出。',
      '目标对话正在跑回合时会失败（不会排队）；对方回复通过本工具返回值拿到，不会显示在当前对话里。',
    ].join(' '),
    requiredPolicy: 'workspace_write',
    timeoutMs: CONVERSATION_TURN_TIMEOUT_MS,
    parameters: {
      type: 'object',
      properties: {
        threadId: {
          type: 'string',
          description: '目标对话 id（来自 list_conversations）。',
        },
        message: {
          type: 'string',
          description: '要发送给目标对话的消息内容（自包含）。',
        },
      },
      required: ['threadId', 'message'],
      additionalProperties: false,
    },
    execute: async (args, _ctx) => {
      const threadId = typeof args.threadId === 'string' ? args.threadId.trim() : '';
      const message = typeof args.message === 'string' ? args.message.trim() : '';
      if (!threadId) return failed('threadId 不能为空。', 'THREAD_ID_REQUIRED');
      if (!message) return failed('message 不能为空。', 'MESSAGE_REQUIRED');
      const outcome = await options.runConversationTurn(threadId, message);
      if (!outcome.ok) {
        return failed(outcome.error ?? '目标对话回合失败。', 'CONVERSATION_TURN_FAILED');
      }
      const reply = outcome.reply ?? '(对方没有产生文本回复)';
      return {
        status: 'completed',
        output: JSON.stringify({ threadId, reply }, null, 2),
        data: { threadId, reply },
      };
    },
  };
}

// ─── 公共小工具 ──────────────────────────────────────────────────────────────

/** 给 agent 设置/对话工具用的系统提示片段（按语言）。 */
export function agentControlSystemPrompt(locale: string): string {
  if (locale === 'en') {
    return [
      '## App settings & conversations',
      `Use ${READ_APP_SETTINGS_TOOL_NAME} to inspect adjustable settings (appearance, model, permissions, memory, runtime, monitor) and ${UPDATE_APP_SETTINGS_TOOL_NAME} to change them. Both require the top permission preset (danger_full_access); every update also asks the user for approval.`,
      `Use ${RESOLVE_MODEL_NAME_TOOL_NAME} to derive a short display name from a model id.`,
      `Use ${LIST_CONVERSATIONS_TOOL_NAME} to find conversation ids/titles, ${READ_CONVERSATION_TOOL_NAME} to read one, and ${SEND_CONVERSATION_MESSAGE_TOOL_NAME} to send a self-contained message to another conversation and wait for its reply.`,
    ].join('\n');
  }
  return [
    '## 设置与对话',
    `用 ${READ_APP_SETTINGS_TOOL_NAME} 查看可调设置（外观/模型/权限/记忆/运行参数/监控阈值），用 ${UPDATE_APP_SETTINGS_TOOL_NAME} 修改它们。这两个工具要求最高权限预设（danger_full_access），且每次修改都会请求用户审批。`,
    `用 ${RESOLVE_MODEL_NAME_TOOL_NAME} 从模型 id 派生短显示名（预设名优先）。`,
    `用 ${LIST_CONVERSATIONS_TOOL_NAME} 查对话 id/标题，${READ_CONVERSATION_TOOL_NAME} 读某个对话的近期记录，${SEND_CONVERSATION_MESSAGE_TOOL_NAME} 给另一个对话发消息并等待回复（消息要自包含）。`,
  ].join('\n');
}

function readNestedValue(source: Record<string, unknown>, dottedKey: string): unknown {
  const segments = dottedKey.split('.');
  let cursor: unknown = source;
  for (const segment of segments) {
    if (!cursor || typeof cursor !== 'object') return undefined;
    cursor = (cursor as Record<string, unknown>)[segment];
  }
  return cursor;
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(number)));
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}…`;
}

function failed(message: string, code: string): ToolResult {
  return { status: 'failed', output: message, error: { message, code } };
}
