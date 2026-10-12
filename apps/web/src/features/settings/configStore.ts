import { create } from 'zustand';
import { RUN_CONFIG_STORAGE_KEY, mergeRunConfigDefaults, type RunConfig } from '../../config/config.js';
import { defaultConfig, defaultMcps } from '../../config/defaults.js';
import { readStored } from '../../shared/storage.js';
import { normalizeStoredMcps } from './mcpConfig.js';
import type { ApiKeyState, McpConfig, McpServerStatus, ModelPreset, ProviderEntry, SkillEntry } from '../../shared/types.js';

/** zustand setter 与 useState setter 签名兼容：支持值或 (current) => next。 */
type Setter<T> = (next: T | ((current: T) => T)) => void;

export type ConfigState = {
  config: RunConfig;
  configHydrated: boolean;
  providers: ProviderEntry[];
  keyStates: ApiKeyState[];
  modelPresets: ModelPreset[];
  skillsList: SkillEntry[];
  mcps: McpConfig[];
  mcpStatuses: McpServerStatus[];
  mcpHydrated: boolean;
  pendingMcpDraft: McpConfig | null;

  setConfig: Setter<RunConfig>;
  setConfigHydrated: Setter<boolean>;
  setProviders: Setter<ProviderEntry[]>;
  setKeyStates: Setter<ApiKeyState[]>;
  setModelPresets: Setter<ModelPreset[]>;
  setSkillsList: Setter<SkillEntry[]>;
  setMcps: Setter<McpConfig[]>;
  setMcpStatuses: Setter<McpServerStatus[]>;
  setMcpHydrated: Setter<boolean>;
  setPendingMcpDraft: Setter<McpConfig | null>;
};

function setter<T>(set: (fn: (s: ConfigState) => Partial<ConfigState>) => void, key: keyof ConfigState): Setter<T> {
  return (next) => set((s) => ({ [key]: typeof next === 'function' ? (next as (c: T) => T)(s[key] as T) : next }) as Partial<ConfigState>);
}

export const useConfigStore = create<ConfigState>()((set) => ({
  // 惰性初始化与原 useState(() => ...) 等价：store 模块加载时执行一次。
  config: mergeRunConfigDefaults(undefined, { ...defaultConfig, ...readStored<Partial<RunConfig>>(RUN_CONFIG_STORAGE_KEY, {}) }),
  configHydrated: false,
  providers: [],
  keyStates: [],
  modelPresets: [],
  skillsList: [],
  mcps: normalizeStoredMcps(readStored('suanlizi.mcps', defaultMcps)),
  mcpStatuses: [],
  mcpHydrated: false,
  pendingMcpDraft: null,

  setConfig: setter<RunConfig>(set, 'config'),
  setConfigHydrated: setter<boolean>(set, 'configHydrated'),
  setProviders: setter<ProviderEntry[]>(set, 'providers'),
  setKeyStates: setter<ApiKeyState[]>(set, 'keyStates'),
  setModelPresets: setter<ModelPreset[]>(set, 'modelPresets'),
  setSkillsList: setter<SkillEntry[]>(set, 'skillsList'),
  setMcps: setter<McpConfig[]>(set, 'mcps'),
  setMcpStatuses: setter<McpServerStatus[]>(set, 'mcpStatuses'),
  setMcpHydrated: setter<boolean>(set, 'mcpHydrated'),
  setPendingMcpDraft: setter<McpConfig | null>(set, 'pendingMcpDraft'),
}));

