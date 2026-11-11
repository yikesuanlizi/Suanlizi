import { describe, expect, it } from 'vitest';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ThreadStore } from '@suanlizi/storage';
import { handleSettingsRoute } from './settingsRoute.js';
import { APP_APPEARANCE_KEY, type AgentRunConfig } from '../config/config.js';

function req(method: string, url: string, body?: unknown): IncomingMessage {
  const stream = Readable.from(body ? [Buffer.from(JSON.stringify(body), 'utf-8')] : []);
  return Object.assign(stream, { method, url }) as IncomingMessage;
}

function res(): ServerResponse & { status?: number; body?: any; ended?: boolean } {
  const output = {
    writeHead(status: number) {
      output.status = status;
      return output;
    },
    end(raw: string) {
      output.ended = true;
      output.body = raw ? JSON.parse(raw) : undefined;
    },
  } as unknown as ServerResponse & { status?: number; body?: any; ended?: boolean };
  return output;
}

function runConfig(): AgentRunConfig {
  return {
    hasWorkspace: true,
    workspaceRoot: process.cwd(),
    provider: 'ollama',
    model: 'qwen2.5-coder:7b',
    baseUrl: '',
    permissions: 'workspace',
    accessPolicy: { mode: 'workspace', workspaceRoot: '', persistentRules: [], temporaryGrants: [] },
    dataDir: process.cwd(),
    skillsRoot: process.cwd(),
    webSearchMode: 'auto',
    webProvider: 'native_fetch',
    webProviderKeySource: 'config',
    reasoningEffort: 'medium',
    maxIterations: 100,
    memoryEnabled: true,
    autoExtractMemories: true,
    useColdMemories: true,
    memoryInjectLimit: 6,
    memoryTokenBudget: 1200,
    episodeMemoryEnabled: true,
    episodeInjectLimit: 2,
    episodeTokenBudget: 800,
    episodeSwitchCooldownTurns: 2,
    episodeSealIdleMinutes: 20,
    episodeColdAfterDays: 7,
    episodeFtsCandidateLimit: 40,
    episodeRerankEnabled: false,
    themeMode: 'light',
  } as AgentRunConfig;
}

function fakeStore() {
  const settings = new Map<string, unknown>();
  return {
    settings,
    store: {
      async getSetting<T>(key: string): Promise<T | null> {
        return (settings.has(key) ? settings.get(key) : null) as T | null;
      },
      async setSetting(key: string, value: unknown): Promise<void> {
        settings.set(key, value);
      },
    } as unknown as ThreadStore,
  };
}

async function call(method: 'GET' | 'PATCH', body?: unknown, store?: ThreadStore) {
  const activeStore = store ?? fakeStore().store;
  const response = res();
  const handled = await handleSettingsRoute({
    req: req(method, '/api/settings', body),
    res: response,
    pathname: '/api/settings',
    store: activeStore,
    getDefaultRunConfig: async () => runConfig(),
    saveDefaultRunConfig: async (patch) => ({ ...runConfig(), ...patch }),
    saveGlobalAccessPolicy: async () => ({ mode: 'workspace', workspaceRoot: '', persistentRules: [], temporaryGrants: [] }),
    resetDefaultAgent: () => undefined,
  });
  return { handled, response, store: activeStore };
}

describe('settings route appearance record', () => {
  it('reports a null appearance record when the server has none', async () => {
    const { response } = await call('GET');
    expect(response.body.appearance).toBeNull();
  });

  it('returns the stored appearance record on GET', async () => {
    const { store } = fakeStore();
    await call('PATCH', { appearance: { themeMode: 'dark' } }, store);
    const { response } = await call('GET', undefined, store);
    expect(response.body.appearance).toEqual({ themeMode: 'dark' });
  });

  it('merges appearance patches instead of replacing the record', async () => {
    const { store, settings } = fakeStore();
    await call('PATCH', { appearance: { themeMode: 'dark', density: 'compact' } }, store);
    await call('PATCH', { appearance: { fontScale: 'large' } }, store);
    expect(settings.get(APP_APPEARANCE_KEY)).toEqual({ themeMode: 'dark', density: 'compact', fontScale: 'large' });
  });

  it('rejects non-appearance keys with 400 and writes nothing', async () => {
    const { store, settings } = fakeStore();
    const { response } = await call('PATCH', { appearance: { model: 'gpt-4o' } }, store);
    expect(response.status).toBe(400);
    expect(response.body.error ?? response.body.message).toContain('non-appearance keys');
    expect(settings.has(APP_APPEARANCE_KEY)).toBe(false);
  });

  it('rejects invalid appearance values with 400', async () => {
    const { store, settings } = fakeStore();
    const { response } = await call('PATCH', { appearance: { themeMode: 'neon' } }, store);
    expect(response.status).toBe(400);
    expect(settings.has(APP_APPEARANCE_KEY)).toBe(false);
  });

  it('keeps working for plain config patches without an appearance field', async () => {
    const { store, settings } = fakeStore();
    const { response } = await call('PATCH', { config: { maxIterations: 7 } }, store);
    expect(response.status).toBe(200);
    expect(response.body.appearance).toBeNull();
    expect(settings.has(APP_APPEARANCE_KEY)).toBe(false);
  });
});
