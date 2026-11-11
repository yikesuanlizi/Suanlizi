import type { ThreadRunConfigKey, ThreadRunConfigOverrides } from '@suanlizi/protocol';
import type { RunConfig } from '../../config/config.js';

export type AppearanceConfig = Pick<RunConfig,
  | 'themeMode' | 'density' | 'fontScale' | 'userAvatarId' | 'customUserAvatarDataUrl'
  | 'customBackground' | 'transitionAnimations' | 'monitorPanelVisible'>;
export type GlobalRuntimeConfig = Omit<RunConfig, keyof AppearanceConfig>;

export interface ConfigState {
  globalDefaults: Partial<GlobalRuntimeConfig>;
  activeThreadId: string;
  activeThreadOverrides: ThreadRunConfigOverrides;
  newThreadOverrides: ThreadRunConfigOverrides;
  appearance: Partial<AppearanceConfig>;
  hydrated: boolean;
}

export const initialConfigState: ConfigState = {
  globalDefaults: {},
  activeThreadId: '',
  activeThreadOverrides: {},
  newThreadOverrides: {},
  appearance: {},
  hydrated: false,
};

export type ConfigStateAction =
  | { type: 'globals.loaded'; config: Partial<GlobalRuntimeConfig> }
  | { type: 'globals.patched'; patch: Partial<GlobalRuntimeConfig> }
  | { type: 'thread.selected'; threadId: string; config: ThreadRunConfigOverrides }
  | { type: 'thread.patched'; patch: ThreadRunConfigOverrides }
  | { type: 'thread.unset'; keys: ThreadRunConfigKey[] }
  | { type: 'new-thread.patched'; patch: ThreadRunConfigOverrides }
  | { type: 'new-thread.unset'; keys: ThreadRunConfigKey[] }
  | { type: 'appearance.patched'; patch: Partial<AppearanceConfig> }
  | { type: 'hydrated' };

const APPEARANCE_KEYS: Array<keyof AppearanceConfig> = [
  'themeMode',
  'density',
  'fontScale',
  'userAvatarId',
  'customUserAvatarDataUrl',
  /* 背景图是几 MB 的 data URL，且外观只属于本机：漏进全局运行配置会被
     PATCH 到服务端，再随线程快照回到界面 —— 表现为「一个对话一个背景」和
     浅色主题下出现深色画布。切换动画同理，只是体积小。 */
  // — English: local-only appearance must never be PATCHed as runtime config.
  'customBackground',
  'transitionAnimations',
  'monitorPanelVisible',
];

export function configStateReducer(state: ConfigState, action: ConfigStateAction): ConfigState {
  switch (action.type) {
    case 'globals.loaded':
      return {
        ...state,
        globalDefaults: { ...action.config },
      };
    case 'globals.patched':
      return {
        ...state,
        globalDefaults: { ...state.globalDefaults, ...action.patch },
      };
    case 'thread.selected':
      return {
        ...state,
        activeThreadId: action.threadId,
        activeThreadOverrides: { ...action.config },
      };
    case 'thread.patched':
      return {
        ...state,
        activeThreadOverrides: { ...state.activeThreadOverrides, ...action.patch },
      };
    case 'thread.unset': {
      const next = { ...state.activeThreadOverrides };
      for (const key of action.keys) {
        delete next[key];
      }
      return {
        ...state,
        activeThreadOverrides: next,
      };
    }
    case 'new-thread.patched':
      return {
        ...state,
        newThreadOverrides: { ...state.newThreadOverrides, ...action.patch },
      };
    case 'new-thread.unset': {
      const next = { ...state.newThreadOverrides };
      for (const key of action.keys) {
        delete next[key];
      }
      return {
        ...state,
        newThreadOverrides: next,
      };
    }
    case 'appearance.patched':
      return {
        ...state,
        appearance: { ...state.appearance, ...action.patch },
      };
    case 'hydrated':
      return {
        ...state,
        hydrated: true,
      };
    default:
      return state;
  }
}

export function effectiveRunConfig(
  defaults: RunConfig,
  state: Pick<ConfigState, 'globalDefaults' | 'activeThreadOverrides' | 'appearance'>,
): RunConfig {
  return {
    ...defaults,
    ...state.globalDefaults,
    ...state.activeThreadOverrides,
    ...state.appearance,
  };
}

/**
 * 线程级字段不进全局默认：开发分支是「这个对话选的工作分支」，
 * 写成全局默认会让别的对话莫名继承一条分支。
 * — English: thread-scoped fields must not leak into the global defaults.
 */
const THREAD_ONLY_CONFIG_KEYS = ['developmentBranch'];

export function globalRuntimePayload(config: Partial<RunConfig>): Partial<GlobalRuntimeConfig> {
  const result: Partial<GlobalRuntimeConfig> = {};
  for (const [key, value] of Object.entries(config)) {
    if (THREAD_ONLY_CONFIG_KEYS.includes(key)) continue;
    if ((key === 'modelContextTokens' || key === 'modelMaxOutputTokens') && value === undefined) {
      // `undefined` is dropped by JSON.stringify; use null so the API can
      // intentionally clear a previously configured model-specific limit.
      (result as Record<string, unknown>)[key] = null;
    } else if (!APPEARANCE_KEYS.includes(key as keyof AppearanceConfig) && value !== undefined) {
      (result as Record<string, unknown>)[key] = value;
    }
  }
  return result;
}
