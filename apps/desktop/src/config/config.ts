import { normalizeReasoningEffort, type AccessPolicyConfig } from '@suanlizi/protocol';

// 权限预设标识：只读 / 工作区默认 / 自主全访问
// Chinese translation: Permission preset IDs: read-only / workspace default / full-access mode.
export type PermissionPresetId = 'read_only' | 'workspace' | 'danger_full_access';
// 界面语言：中文 / 英文
// Chinese translation: UI language: Chinese / English.
export type Locale = 'zh' | 'en';
// 联网搜索模式：自动 / 始终开启 / 始终关闭
// Chinese translation: Web search mode: auto / always on / always off.
export type WebSearchMode = 'auto' | 'on' | 'off';
// 网页读取 provider：原生 fetch / Firecrawl
// Chinese translation: Web reading provider: native fetch / Firecrawl.
export type WebProviderMode = 'native_fetch' | 'firecrawl';
// API 密钥来源：项目配置文件 / 环境变量
// Chinese translation: API key source: project config / environment variable.
export type SecretSource = 'config' | 'env';
// 推理深度：快速 / 均衡 / 深度
// Chinese translation: Reasoning effort: low / balanced / deep.
export type ReasoningEffort = 'no' | 'medium' | 'high' | 'xhigh' | 'max';
// 界面主题：深色 / 浅色 / 跟随系统
// Chinese translation: UI theme: dark / light / follow system.
export type ThemeMode = 'dark' | 'light' | 'system';// 用户头像预设 id，最后一个为自定义上传
// Chinese translation: User avatar preset IDs, the last one is for custom uploads.
export type UserAvatarId = 'asteroid' | 'rocket' | 'owl' | 'crystal' | 'paper-plane' | 'fox' | 'lightning' | 'mushroom' | 'jellyfish' | 'penguin' | 'cactus' | 'whale' | 'snail' | 'firefly' | 'custom';

export interface RunConfig {
  /** 工作区认证只看这个布尔标记；workspaceRoot 只是位置数据。 */
  hasWorkspace: boolean;
  workspaceRoot: string;
  provider: string;
  model: string;
  baseUrl: string;
  permissions: PermissionPresetId;
  accessPolicy: AccessPolicyConfig;
  dataDir: string;
  skillsRoot: string;
  webSearchMode: WebSearchMode;
  webProvider: WebProviderMode;
  webProviderKeySource: SecretSource;
  reasoningEffort: ReasoningEffort;
  maxIterations: number;
  maxActiveTasks: number;
  maxParallelReadonlyTools: number;
  maxSubagentDepth: number;
  modelContextTokens?: number;
  modelMaxOutputTokens?: number;
  modelTimeoutSeconds: number;
  streamIdleTimeoutSeconds: number;
  eventStreamReconnectLimit: number;
  offlineReconnectLimit: number;
  /** 上下文压缩阈值：占模型上下文窗口的比例（0.3 ~ 0.95）。 */
  compactionThreshold?: number;
  memoryEnabled: boolean;
  autoExtractMemories: boolean;
  useColdMemories: boolean;
  memoryInjectLimit: number;
  memoryTokenBudget: number;
  episodeMemoryEnabled: boolean;
  episodeInjectLimit: number;
  episodeTokenBudget: number;
  episodeSwitchCooldownTurns: number;
  episodeSealIdleMinutes: number;
  episodeColdAfterDays: number;
  episodeFtsCandidateLimit: number;
  episodeRerankEnabled: boolean;
  /** Whether system monitor (CPU/memory/disk) throttling is enabled. */
  /** 中文：是否启用系统监控（CPU/内存/磁盘）限流 */
    /** 仅控制桌面监控抽屉是否可见，不会传给 runtime 作为采样开关。 */
  monitorPanelVisible: boolean;
  /** 中文：空闲背景飘落动画的两个独立开关。两者可同时开启，
 *  对应 idleFlitter 组件里 LEAF_SPRITE / PETAL_SPRITE 两套点阵各自的一批粒子。
 *  单瓣花瓣从右上飘向左下（true 边），单叶对角飘移（false 边），互不干扰。 */
  idleAnimationLeaf: boolean;
  idleAnimationPetal: boolean;
  systemMonitorSamplingEnabled: boolean;
  systemMonitorLogRecordingEnabled: boolean;
  systemMonitorGuardEnabled: boolean;
  systemMonitorThresholds: {
    cpuLight: number;
    cpuModerate: number;
    cpuSevere: number;
    memLight: number;
    memModerate: number;
    memSevere: number;
    diskSevereBytes: number;
  };
    toolTimeoutSeconds: number;
  memoryThresholdPercent: number;
  throttleNewTasks: boolean;
  themeMode: ThemeMode;
  /** 全局界面密度：紧凑收紧行距与内距，标准为默认值。 */
  density: 'compact' | 'comfortable';
  /** 全局正文字号档位，映射到根元素的 font-size 缩放。 */
  fontScale: 'small' | 'normal' | 'large';
  userAvatarId: UserAvatarId;
  customUserAvatarDataUrl: string;
  locale: Locale;
}

export const RUN_CONFIG_STORAGE_KEY = 'suanlizi.config';

const USER_FIELDS: Array<keyof RunConfig> = [
  'provider',
  'model',
  'baseUrl',
  'permissions',
  'locale',
  'hasWorkspace',
  'workspaceRoot',
  'dataDir',
  'skillsRoot',
  'webSearchMode',
  'webProvider',
  'webProviderKeySource',
  'reasoningEffort',
  'maxIterations',
  'maxActiveTasks',
  'maxParallelReadonlyTools',
  'maxSubagentDepth',
  'modelContextTokens',
  'modelMaxOutputTokens',
  'modelTimeoutSeconds',
  'streamIdleTimeoutSeconds',
  'eventStreamReconnectLimit',
  'offlineReconnectLimit',
  'compactionThreshold',
  'memoryEnabled',
  'autoExtractMemories',
  'useColdMemories',
  'memoryInjectLimit',
  'memoryTokenBudget',
  'episodeMemoryEnabled',
  'episodeInjectLimit',
  'episodeTokenBudget',
  'episodeSwitchCooldownTurns',
  'episodeSealIdleMinutes',
  'episodeColdAfterDays',
  'episodeFtsCandidateLimit',
  'episodeRerankEnabled',
  'monitorPanelVisible',
  'idleAnimationLeaf',
  'systemMonitorSamplingEnabled',
  'systemMonitorLogRecordingEnabled',
  'systemMonitorGuardEnabled',
  'systemMonitorThresholds',
  'toolTimeoutSeconds',
  'memoryThresholdPercent',
  'throttleNewTasks',
  'themeMode',
  'density',
  'fontScale',
  'userAvatarId',
  'customUserAvatarDataUrl',
];

export function mergeRunConfigDefaults(
  serverDefaults: Partial<RunConfig> | undefined,
  current: Partial<RunConfig>,
): RunConfig {
  const merged = {
    hasWorkspace: true,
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
    monitorPanelVisible: true,
    idleAnimationEnabled: true,
    systemMonitorSamplingEnabled: false,
    systemMonitorLogRecordingEnabled: false,
    systemMonitorGuardEnabled: false,
    systemMonitorThresholds: {
      cpuLight: 85,
      cpuModerate: 92,
      cpuSevere: 97,
      memLight: 82,
      memModerate: 90,
      memSevere: 95,
      diskSevereBytes: 500 * 1024 * 1024,
    },
    maxIterations: 100,
    maxActiveTasks: 4,
    maxParallelReadonlyTools: 2,
    maxSubagentDepth: 1,
    modelTimeoutSeconds: 120,
    streamIdleTimeoutSeconds: 300,
    eventStreamReconnectLimit: 5,
    offlineReconnectLimit: 5,
    toolTimeoutSeconds: 120,
    memoryThresholdPercent: 85,
    throttleNewTasks: true,
    ...current,
    ...serverDefaults,
  } as RunConfig;
  for (const key of USER_FIELDS) {
    // Model limits are persisted by the API and must not be replaced by a
    // stale value restored from a previous thread/localStorage snapshot.
    if ((key === 'modelContextTokens' || key === 'modelMaxOutputTokens')
      && serverDefaults?.[key] !== undefined) {
      continue;
    }
    const value = key === 'reasoningEffort' ? normalizeReasoningEffort(current[key]) : current[key];
    if (value !== '' && value !== undefined) {
      (merged as Record<keyof RunConfig, RunConfig[keyof RunConfig]>)[key] = value;
    }
  }
  return merged;
}
