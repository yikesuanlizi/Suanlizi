import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_BOT_CONFIG } from '../config/botConfig.js';
import { BOT_CONFIG_KEY } from '../config/botConfig.js';
import { DINGTALK_TOOL_NAME } from '../services/dingtalkForwardTool.js';
import {
  READ_APP_SETTINGS_TOOL_NAME,
  SEND_CONVERSATION_MESSAGE_TOOL_NAME,
  UPDATE_APP_SETTINGS_TOOL_NAME,
} from '../services/agentControlTools.js';
import { defaultConfig } from '../config/config.js';
import { createLlamaSlotLeaseManager, createTenantToolRegistry, resolveEffectiveContextTokens } from './tenantRuntime.js';

describe('tenant runtime tools', () => {
  it('adds the DingTalk group forwarding connector to ordinary Suanlizi agents', async () => {
    const store = {
      async getSetting<T>(key: string): Promise<T | null> {
        if (key !== BOT_CONFIG_KEY) return null;
        return {
          ...DEFAULT_BOT_CONFIG,
          dingtalk: {
            ...DEFAULT_BOT_CONFIG.dingtalk,
            enabled: true,
            clientId: 'ding_app_key',
            clientSecret: 'ding_secret',
            robotCode: 'ding_robot',
            targetGroupConversationId: 'cid_group_target',
          },
        } as T;
      },
    };

    const registry = createTenantToolRegistry(store as never);

    expect(registry.get(DINGTALK_TOOL_NAME)).toBeTruthy();
    expect(registry.get('dingtalk_send_group_message')).toBeUndefined();
    expect(registry.get('read_file')).toBeTruthy();
  });

  it('registers the agent control tools with the runtime callbacks wired in', () => {
    const store = { async getSetting() { return null; } };
    const saveDefaultRunConfig = vi.fn(async () => defaultConfig);
    const registry = createTenantToolRegistry(store as never, 120, {
      getDefaultRunConfig: async () => defaultConfig,
      saveDefaultRunConfig,
      runConversationTurn: async () => ({ ok: true, reply: 'ok' }),
    });

    expect(registry.get(READ_APP_SETTINGS_TOOL_NAME)).toBeTruthy();
    expect(registry.get(UPDATE_APP_SETTINGS_TOOL_NAME)?.requiredPolicy).toBe('full');
    expect(registry.get(SEND_CONVERSATION_MESSAGE_TOOL_NAME)?.requiredPolicy).toBe('workspace_write');
    // 全局 tool 超时不覆盖长回合工具的自带超时
    expect(registry.get(SEND_CONVERSATION_MESSAGE_TOOL_NAME)?.timeoutMs).toBe(600_000);
    // 普通内置工具仍然被全局超时覆盖
    expect(registry.get('read_file')?.timeoutMs).toBe(120_000);
  });
});

describe('tenant runtime llama slot configuration', () => {
  it('uses the server context as a hard ceiling while preserving smaller explicit settings', () => {
    expect(resolveEffectiveContextTokens(undefined, 65_536, 262_144)).toBe(65_536);
    expect(resolveEffectiveContextTokens(32_768, 65_536, 262_144)).toBe(32_768);
    expect(resolveEffectiveContextTokens(131_072, 65_536, 262_144)).toBe(65_536);
    expect(resolveEffectiveContextTokens(undefined, undefined, 262_144)).toBe(262_144);
  });

  it('leaves slot selection to llama.cpp when capacity is unknown', () => {
    expect(createLlamaSlotLeaseManager(undefined)).toBeUndefined();
    expect(createLlamaSlotLeaseManager(null)).toBeUndefined();
    expect(createLlamaSlotLeaseManager(0)).toBeUndefined();
    expect(createLlamaSlotLeaseManager(Number.NaN)).toBeUndefined();
  });

  it('creates a bounded lease manager only for an explicit positive capacity', () => {
    const manager = createLlamaSlotLeaseManager(1);

    expect(manager?.acquire({
      threadId: 'thread-a',
      fingerprint: 'llama-a',
      epoch: 'epoch-1',
    })).toMatchObject({ slotId: 0 });
    expect(manager?.acquire({
      threadId: 'thread-b',
      fingerprint: 'llama-a',
      epoch: 'epoch-1',
    })).toBeNull();
  });

  it('normalizes invalid explicit capacity to the safe single-slot default', () => {
    expect(createLlamaSlotLeaseManager(-1)).toBeUndefined();
    expect(createLlamaSlotLeaseManager(Number.POSITIVE_INFINITY)).toBeUndefined();
  });
});
