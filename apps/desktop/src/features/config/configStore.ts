import { create } from 'zustand';
import { RUN_CONFIG_STORAGE_KEY, normalizeCustomBackground, type RunConfig } from '../../config/config.js';
import { repairLegacyBackgroundSource } from '../../config/appearanceSync.js';
import { defaultConfig, defaultMcps } from '../../config/defaults.js';
import { readStored } from '../../shared/storage.js';
import { normalizeStoredMcps } from '../settings/mcpConfig.js';
import type { ApiKeyState, McpConfig, McpServerStatus, ModelPreset, ProviderEntry, SkillEntry } from '../../shared/types.js';

/** zustand setter 与 useState setter 签名兼容：支持值或 (current) => next。 */
type Setter<T> = (next: T | ((current: T) => T)) => void;

export type ConfigState = {
  config: RunConfig;
  configHydrated: boolean;
  apiUnavailable: boolean;
  hasStoredRunConfig: boolean;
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
  setApiUnavailable: Setter<boolean>;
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

const BACKGROUND_SOURCE_REPAIR_KEY = 'suanlizi.backgroundSourceRepair.v1';

/** 等价于 main.tsx 原 useState 惰性初始化：{ ...defaultConfig, ...readStored(RUN_CONFIG_STORAGE_KEY, {}) }。 */
function initialConfig(): RunConfig {
  const stored = readStored<Partial<RunConfig>>(RUN_CONFIG_STORAGE_KEY, {});
  /* 存量配置里的 customBackground 可能没有 `mode` / `imageTint`（旧版是
     「纯色 + 可选图」的叠加模型），读出来先补齐成当前形状。 */
  let background = normalizeCustomBackground(stored.customBackground, defaultConfig.customBackground);
  /* 一次性迁移：旧版外观记录把所有颜色都标成 user，深色主题播种的
     #18191b 因此不再跟随主题，切到浅色后聊天区仍是黑画布。只跑一次，
     之后用户明确选的哨兵色不会再被改。 */
  // — English: one-time repair for legacy "user"-marked sentinel canvases.
  try {
    if (!window.localStorage.getItem(BACKGROUND_SOURCE_REPAIR_KEY)) {
      background = repairLegacyBackgroundSource(background);
      window.localStorage.setItem(BACKGROUND_SOURCE_REPAIR_KEY, '1');
    }
  } catch {
    // 隐私模式/受限环境：读不到 localStorage 就跳过迁移，不影响启动。
  }
  return {
    ...defaultConfig,
    ...stored,
    customBackground: background,
  };
}

export const useConfigStore = create<ConfigState>()((set) => ({
  config: initialConfig(),
  configHydrated: false,
  apiUnavailable: false,
  /* 裸读 localStorage 在非浏览器环境（Node 测试、SSR）会直接抛
     ReferenceError，把整个模块的导入链带崩。用 readStored 的兜底语义：
     读不到就当没有本地记录。 — English: never touch localStorage unguarded. */
  hasStoredRunConfig: readStored<unknown>(RUN_CONFIG_STORAGE_KEY, null) !== null,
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
  setApiUnavailable: setter<boolean>(set, 'apiUnavailable'),
  setProviders: setter<ProviderEntry[]>(set, 'providers'),
  setKeyStates: setter<ApiKeyState[]>(set, 'keyStates'),
  setModelPresets: setter<ModelPreset[]>(set, 'modelPresets'),
  setSkillsList: setter<SkillEntry[]>(set, 'skillsList'),
  setMcps: setter<McpConfig[]>(set, 'mcps'),
  setMcpStatuses: setter<McpServerStatus[]>(set, 'mcpStatuses'),
  setMcpHydrated: setter<boolean>(set, 'mcpHydrated'),
  setPendingMcpDraft: setter<McpConfig | null>(set, 'pendingMcpDraft'),
}));
