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
  /** 当前线程选定的开发分支；随线程保存，不进本地全局配置。 */
  /** The development branch selected for the current thread. */
  developmentBranch?: string;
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
  /**
   * 自定义背景：纯色 + 可选背景图。
   *
   * `mode` 决定是否启用自定义背景；`color` 是画布色，界面表面（侧栏/卡片/边框/
   * 文字）由它按明度派生，所以只选一个颜色就能整站生效（见 shared/surfacePalette.ts）。
   * `image` 是背景图（data URL），叠在画布色之上；只在有图时启用毛玻璃，
   * 因为图片会与内容抢注意力，必须把内容层做成半透明模糊面板才读得清。
   * — English: custom background — a solid colour, optionally with an image on
   * top. Surfaces are derived from the colour; the glass effect is only enabled
   * when an image is present, since a photo behind plain panels is unreadable.
   */
  customBackground: CustomBackgroundConfig;
  /** 界面切换动画范围（对话 / 面板 / 主题）。 */
  transitionAnimations: TransitionAnimationConfig;
  userAvatarId: UserAvatarId;
  customUserAvatarDataUrl: string;
  locale: Locale;
}

/** 自定义背景：纯色与图片是两种**独立模式**，互不叠加。 */
export type CustomBackgroundMode = 'solid' | 'image';

/**
 * 自定义背景配置。
 *
 * ⚠️ `solid` 与 `image` 是互斥模式，不是「纯色 + 可选图」的叠加：
 * 早期版本把图片叠在纯色上、纯色同时充当图片遮罩，结果是两种背景互相污染 ——
 * 用户换了图却改不动颜色（颜色仍是遮罩），想要纯色又得先删图。现在按模式分流：
 *   · `solid`：画布 = `color`，整套界面表面由它派生；
 *   · `image`：画布 = `image`，界面表面改由 `imageTint`（从图片采样的主色调）
 *     派生，纯色完全不参与，遮罩是中性色而不是 `color`。
 * — English: solid and image are mutually exclusive modes, not a stack. The
 * earlier model layered an image over the solid colour and reused that colour as
 * the veil, so the two settings polluted each other.
 */
export interface CustomBackgroundConfig {
  /** 是否启用自定义背景（关闭时用主题内置色板）。 */
  enabled: boolean;
  /** 背景模式：纯色 / 图片。缺省按是否选了图推断（见 normalizeCustomBackground）。 */
  mode: CustomBackgroundMode;
  /** 纯色模式的画布色，`#rrggbb`；图片模式下不参与任何计算。 */
  color: string;
  /**
   * 画布色的来源：`theme` = 首次开启时跟随主题自动播种（切主题应继续跟随），
   * `user` = 用户/agent 明确选过（切主题不得覆盖）。
   *
   * 为什么必须记录来源：只在颜色恰好等于某个主题底色时迁移，会把「用户主动
   * 选了同一个色值」也当成自动值，同时漏掉历史版本播种后又被别的逻辑改偏的值。
   * — English: track whether the colour was auto-seeded from the theme or chosen
   * explicitly; auto-seeded colours follow theme switches, user colours never do.
   */
  colorSource: 'theme' | 'user';
  /** 背景图 data URL（仅图片模式使用）。 */
  image: string;
  /** 背景图可见度（0–1）：1 = 图完全透出，0 = 只剩中性遮罩。 */
  imageOpacity: number;
  /** 图片铺满方式。 */
  imageFit: 'cover' | 'contain';
  /**
   * 图片模式下用来给界面表面染色的主色调（`#rrggbb`）。
   * 选图时从图片采样，用户也可以自己改；它**不会**被铺到画布上。
   */
  imageTint: string;
}

/**
 * 把存量 / 不完整的背景配置补齐成当前形状。
 *
 * 老配置没有 `mode`：按"有没有图"推断成图片模式，并让 `imageTint` 退回画布色，
 * 这样升级后观感最接近原来那张图。缺 `imageTint` 的走同一条兜底。
 * — English: normalise legacy configs — a missing `mode` is inferred from whether
 * an image exists, and a missing tint falls back to the old canvas colour.
 */
export function normalizeCustomBackground(
  value: Partial<CustomBackgroundConfig> | undefined,
  fallback: CustomBackgroundConfig,
): CustomBackgroundConfig {
  const image = typeof value?.image === 'string' ? value.image : fallback.image;
  const color = typeof value?.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.color) ? value.color : fallback.color;
  const mode: CustomBackgroundMode = value?.mode === 'image' || value?.mode === 'solid'
    ? value.mode
    : (image ? 'image' : 'solid');
  return {
    enabled: value?.enabled ?? fallback.enabled,
    mode,
    color,
    /* 老配置没有来源字段：只有颜色恰好是某套内置画布色时才按自动值处理，
       其余一律视为用户选过的颜色，避免升级后把用户的配色改掉。 */
    // — English: legacy configs infer the source from the seeded sentinel colours.
    colorSource: value?.colorSource === 'user' || value?.colorSource === 'theme'
      ? value.colorSource
      : (color.toLowerCase() === THEME_CANVAS_COLOURS.light || color.toLowerCase() === THEME_CANVAS_COLOURS.dark
        ? 'theme'
        : 'user'),
    image,
    imageOpacity: typeof value?.imageOpacity === 'number' ? value.imageOpacity : fallback.imageOpacity,
    imageFit: value?.imageFit === 'contain' ? 'contain' : 'cover',
    imageTint: typeof value?.imageTint === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.imageTint) ? value.imageTint : color,
  };
}

/**
 * 内置主题的画布底色；自定义背景首次开启时用它播种，切主题时用它判断是否跟随。
 * — English: built-in canvas colours used to seed and follow the theme.
 */
export const THEME_CANVAS_COLOURS = { light: '#ffffff', dark: '#18191b' } as const;

/** 界面切换动画的三个独立开关。 */
export interface TransitionAnimationConfig {
  /** 对话切换：转录区淡入。 */
  conversation: boolean;
  /** 右栏面板 / tab 切换。 */
  panel: boolean;
  /** 主题（深浅色）切换。 */
  theme: boolean;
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
  /* 自定义背景与切换动画是纯本地外观设置，和上面几项同源：既不能从服务器
     默认值里拿（服务端没有这两个字段），也不能被上一个线程的残留值覆盖。
     — English: same localStorage-only lineage as the tiers above. */
  'customBackground',
  'transitionAnimations',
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
