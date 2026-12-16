/**
 * 文件用途：项目内「可调节设置」的统一清单（catalog）与补丁校验。
 *
 * 这份清单是**单一事实来源**：设置抽屉里人能调的每一项都在这里登记一条
 * 描述符（键名、类型、取值域、中英文标签、归属分组、作用域）。两处消费者： *   1) Agent 工具 `read_app_settings` / `update_app_settings` —— 模型据此知道
 *      有哪些设置可调、每个键合法值是什么，补丁先过 `validateAppSettingsPatch`
 *      再落库，非法键/非法值在工具层就被拒绝，不会写进存储。
 *   2) 桌面端/服务端的设置读写双方共享同一份键名与取值域，避免「UI 认的键」
 *      与「agent 写的键」慢慢漂移。
 *
 * 键名用点号分层（`customBackground.color`、`systemMonitorThresholds.cpuSevere`），
 * 补丁是「点号键 → 值」的扁平映射；`expandAppSettingsPatch` 负责还原成嵌套对象。
 *
 * 作用域（scope）：
 *   · `appearance` —— 外观类，只存渲染层 localStorage 的项（主题/背景/字号/…）。
 *     服务端另持一份 `app.appearance.v1` 记录（不含 data URL），agent 改它，
 *     渲染层轮询到差异后即时应用（见 apps/desktop 的 appearance 同步 effect）。
 *   · `runtime` —— 运行时类，服务端 `DEFAULT_RUN_CONFIG_KEY` 已是真源，
 *     agent 改它，后续回合读取配置时自然生效。
 *   · `local` —— 纯本地且体积可能是 data URL 的项（头像图、背景图）。
 *     agent 不可写（工具会拒绝），只能读其是否存在。
 * — English: one catalog of every adjustable setting; the agent tools and the
 *   desktop/server settings layer share it. Dotted keys, flat patches, validated
 *   before they reach any store.
 */

/** 设置项的值类型。 */
export type AppSettingKind = 'boolean' | 'number' | 'string' | 'enum' | 'color' | 'object';

import { RUNTIME_TIMEOUT_LIMITS } from './runtimeLimits.js';

/** 设置项的作用域。 */
export type AppSettingScope = 'appearance' | 'runtime' | 'local';

/** 一条可调设置的描述符。 */
export interface AppSettingDescriptor {
  /** 点号分层键名，如 `themeMode` / `customBackground.color`。 */
  key: string;
  /** 归属分组（与设置抽屉的分区对应）。 */
  group: 'appearance' | 'model' | 'permissions' | 'memory' | 'runtime' | 'monitor';
  kind: AppSettingKind;
  label: { zh: string; en: string };
  description: { zh: string; en: string };
  scope: AppSettingScope;
  /** enum 的合法取值。 */
  values?: readonly string[];
  /** number 的取值域（含端点）。 */
  min?: number;
  max?: number;
  /** 是否允许 agent 写入。`local` 作用域与密钥类一律 false。 */
  agentWritable: boolean;
  /** 读取时是否脱敏（存在性/长度，不回真值）。 */
  secret?: boolean;
}

/** 外观类设置在服务端记录里的键（不含 data URL，见文件头说明）。 */
export const APPEARANCE_SETTING_KEYS = [
  'themeMode',
  'density',
  'fontScale',
  'userAvatarId',
  'monitorPanelVisible',
  'idleAnimationLeaf',
  'idleAnimationPetal',
  'customBackground.enabled',
  'customBackground.mode',
  'customBackground.color',
  'customBackground.colorSource',
  'customBackground.imageOpacity',
  'customBackground.imageFit',
  'customBackground.imageTint',
  'transitionAnimations.conversation',
  'transitionAnimations.panel',
  'transitionAnimations.theme',
] as const;

export type AppearanceSettingKey = typeof APPEARANCE_SETTING_KEYS[number];

/** 服务端 `app.appearance.v1` 记录：点号键 → 值 的扁平映射。 */
export type AppearanceSettingsRecord = Partial<Record<AppearanceSettingKey, unknown>>;

/**
 * 全部可调设置清单。
 *
 * 收录口径：设置抽屉（SettingsDrawer）各分区里用户可改的每一项 + 侧栏/顶栏
 * 的即时开关（主题、监控面板可见性、空闲动画）。模型预设、厂商、密钥、
 * MCP、技能、SSH、远程助手这类「条目级」数据不走本清单 —— 它们有各自的
 * 增删接口，不是「一个键一个值」的设置。
 * — English: every key-value setting the settings drawer exposes. Entry-level
 *   data (presets, providers, keys, MCP, skills) has its own CRUD surfaces and
 *   is intentionally not part of this catalog.
 */
export const APP_SETTINGS_CATALOG: readonly AppSettingDescriptor[] = [
  // ── 外观（appearance）───────────────────────────────────────────────
  {
    key: 'themeMode',
    group: 'appearance',
    kind: 'enum',
    label: { zh: '主题模式', en: 'Theme mode' },
    description: {
      zh: '深色 / 浅色 / 跟随系统。影响整个窗口的所有界面。',
      en: 'Dark / light / follow system. Affects every surface in the window.',
    },
    scope: 'appearance',
    values: ['dark', 'light', 'system'],
    agentWritable: true,
  },
  {
    key: 'customBackground.enabled',
    group: 'appearance',
    kind: 'boolean',
    label: { zh: '启用自定义背景', en: 'Enable custom background' },
    description: {
      zh: '关闭时用主题内置色板；开启后画布换成自选色/图，界面表面由它派生。',
      en: 'Off uses the built-in theme palette; on switches the canvas to the chosen colour/image and derives surfaces from it.',
    },
    scope: 'appearance',
    agentWritable: true,
  },
  {
    key: 'customBackground.mode',
    group: 'appearance',
    kind: 'enum',
    label: { zh: '背景模式', en: 'Background mode' },
    description: {
      zh: '纯色与图片是互斥模式：solid 画布=color；image 画布=image，表面色由 imageTint 派生。',
      en: 'Solid and image are exclusive: solid paints color; image paints the picture and derives surfaces from imageTint.',
    },
    scope: 'appearance',
    values: ['solid', 'image'],
    agentWritable: true,
  },
  {
    key: 'customBackground.color',
    group: 'appearance',
    kind: 'color',
    label: { zh: '背景画布色', en: 'Background canvas colour' },
    description: {
      zh: '纯色模式的画布色，#rrggbb。整套界面表面（侧栏/卡片/边框/文字）由它按明度派生。',
      en: 'Canvas colour in solid mode, #rrggbb. All surfaces are derived from it by luminance.',
    },
    scope: 'appearance',
    agentWritable: true,
  },
  {
    key: 'customBackground.colorSource',
    group: 'appearance',
    kind: 'enum',
    label: { zh: '背景色来源', en: 'Background colour source' },
    description: {
      zh: 'theme = 开启时按当前主题自动播种，切主题会继续跟随；user = 用户或 agent 明确选过，切主题不覆盖。',
      en: 'theme = seeded from the current theme and keeps following it; user = explicitly picked and never overwritten by a theme switch.',
    },
    scope: 'appearance',
    values: ['theme', 'user'],
    agentWritable: true,
  },
  {
    key: 'customBackground.imageTint',
    group: 'appearance',
    kind: 'color',
    label: { zh: '图片模式染色', en: 'Image mode tint' },
    description: {
      zh: '图片模式下给界面表面染色的主色调，#rrggbb；不会铺到画布上。',
      en: 'Tint used to derive surfaces in image mode, #rrggbb; never painted on the canvas.',
    },
    scope: 'appearance',
    agentWritable: true,
  },
  {
    key: 'customBackground.imageOpacity',
    group: 'appearance',
    kind: 'number',
    label: { zh: '背景图可见度', en: 'Background image opacity' },
    description: {
      zh: '0–1：1 = 图完全透出，0 = 只剩中性遮罩。',
      en: '0-1: 1 shows the picture fully, 0 leaves only the neutral veil.',
    },
    scope: 'appearance',
    min: 0,
    max: 1,
    agentWritable: true,
  },
  {
    key: 'customBackground.imageFit',
    group: 'appearance',
    kind: 'enum',
    label: { zh: '图片铺满方式', en: 'Image fit' },
    description: { zh: 'cover 裁切铺满 / contain 完整装入。', en: 'cover crops to fill / contain fits whole.' },
    scope: 'appearance',
    values: ['cover', 'contain'],
    agentWritable: true,
  },
  {
    key: 'customBackground.image',
    group: 'appearance',
    kind: 'string',
    label: { zh: '背景图', en: 'Background image' },
    description: {
      zh: '背景图 data URL，仅图片模式使用。体积大且只存本地，agent 不能写。',
      en: 'Background image data URL, image mode only. Large and local-only; not agent-writable.',
    },
    scope: 'local',
    agentWritable: false,
    secret: true,
  },
  {
    key: 'density',
    group: 'appearance',
    kind: 'enum',
    label: { zh: '界面密度', en: 'Interface density' },
    description: { zh: 'compact 收紧行距内距 / comfortable 默认。', en: 'compact tightens rows and padding / comfortable is the default.' },
    scope: 'appearance',
    values: ['compact', 'comfortable'],
    agentWritable: true,
  },
  {
    key: 'fontScale',
    group: 'appearance',
    kind: 'enum',
    label: { zh: '正文字号', en: 'Font size' },
    description: { zh: 'small 12px / normal 13px / large 14px，按根元素缩放。', en: 'small 12px / normal 13px / large 14px, scaled from the root element.' },
    scope: 'appearance',
    values: ['small', 'normal', 'large'],
    agentWritable: true,
  },
  {
    key: 'userAvatarId',
    group: 'appearance',
    kind: 'enum',
    label: { zh: '用户头像', en: 'User avatar' },
    description: {
      zh: '预设头像 id；custom 表示用上传图（customUserAvatarDataUrl）。',
      en: 'Preset avatar id; custom means the uploaded image (customUserAvatarDataUrl).',
    },
    scope: 'appearance',
    values: ['asteroid', 'rocket', 'owl', 'crystal', 'paper-plane', 'fox', 'lightning', 'mushroom', 'jellyfish', 'penguin', 'cactus', 'whale', 'snail', 'firefly', 'custom'],
    agentWritable: true,
  },
  {
    key: 'customUserAvatarDataUrl',
    group: 'appearance',
    kind: 'string',
    label: { zh: '自定义头像图', en: 'Custom avatar image' },
    description: { zh: '上传的头像 data URL，只存本地，agent 不能写。', en: 'Uploaded avatar data URL, local-only, not agent-writable.' },
    scope: 'local',
    agentWritable: false,
    secret: true,
  },
  {
    key: 'monitorPanelVisible',
    group: 'appearance',
    kind: 'boolean',
    label: { zh: '显示监控入口', en: 'Show monitor entry' },
    description: { zh: '顶栏是否显示任务监控按钮。', en: 'Whether the topbar shows the task monitor button.' },
    scope: 'appearance',
    agentWritable: true,
  },
  {
    key: 'idleAnimationLeaf',
    group: 'appearance',
    kind: 'boolean',
    label: { zh: '空闲落叶动画', en: 'Idle leaf animation' },
    description: { zh: '空态对话背景的落叶粒子。', en: 'Falling-leaf particles on the idle conversation backdrop.' },
    scope: 'appearance',
    agentWritable: true,
  },
  {
    key: 'idleAnimationPetal',
    group: 'appearance',
    kind: 'boolean',
    label: { zh: '空闲花瓣动画', en: 'Idle petal animation' },
    description: { zh: '空态对话背景的花瓣粒子。', en: 'Falling-petal particles on the idle conversation backdrop.' },
    scope: 'appearance',
    agentWritable: true,
  },
  {
    key: 'transitionAnimations.conversation',
    group: 'appearance',
    kind: 'boolean',
    label: { zh: '对话切换动画', en: 'Conversation switch animation' },
    description: { zh: '切换对话时转录区淡入。', en: 'Fade the transcript in when switching conversations.' },
    scope: 'appearance',
    agentWritable: true,
  },
  {
    key: 'transitionAnimations.panel',
    group: 'appearance',
    kind: 'boolean',
    label: { zh: '面板切换动画', en: 'Panel switch animation' },
    description: { zh: '右栏面板 / tab 切换淡入。', en: 'Fade the right pane in on panel/tab switches.' },
    scope: 'appearance',
    agentWritable: true,
  },
  {
    key: 'transitionAnimations.theme',
    group: 'appearance',
    kind: 'boolean',
    label: { zh: '主题切换动画', en: 'Theme switch animation' },
    description: { zh: '深浅色切换的交叉淡化。', en: 'Cross-fade when switching dark/light.' },
    scope: 'appearance',
    agentWritable: true,
  },

  // ── 模型（model）────────────────────────────────────────────────────
  {
    key: 'provider',
    group: 'model',
    kind: 'string',
    label: { zh: '模型厂商', en: 'Model provider' },
    description: { zh: 'provider id，如 zhipu / openai / custom_xxx。', en: 'Provider id, e.g. zhipu / openai / custom_xxx.' },
    scope: 'runtime',
    agentWritable: true,
  },
  {
    key: 'model',
    group: 'model',
    kind: 'string',
    label: { zh: '模型', en: 'Model' },
    description: { zh: '模型 id，如 glm-5.3-flash。', en: 'Model id, e.g. glm-5.3-flash.' },
    scope: 'runtime',
    agentWritable: true,
  },
  {
    key: 'baseUrl',
    group: 'model',
    kind: 'string',
    label: { zh: 'API 地址', en: 'API base URL' },
    description: { zh: '自建/兼容端点的 base URL。', en: 'Base URL for self-hosted or compatible endpoints.' },
    scope: 'runtime',
    agentWritable: true,
  },
  {
    key: 'reasoningEffort',
    group: 'model',
    kind: 'enum',
    label: { zh: '推理深度', en: 'Reasoning effort' },
    description: { zh: 'no / medium / high / xhigh / max。', en: 'no / medium / high / xhigh / max.' },
    scope: 'runtime',
    values: ['no', 'medium', 'high', 'xhigh', 'max'],
    agentWritable: true,
  },
  {
    key: 'modelContextTokens',
    group: 'model',
    kind: 'number',
    label: { zh: '上下文 Token 数', en: 'Context tokens' },
    description: { zh: '模型上下文窗口大小；留空表示自动探测。', en: 'Model context window size; empty means auto-detect.' },
    scope: 'runtime',
    min: 1024,
    max: 10_000_000,
    agentWritable: true,
  },
  {
    key: 'modelMaxOutputTokens',
    group: 'model',
    kind: 'number',
    label: { zh: '最大输出 Token 数', en: 'Max output tokens' },
    description: { zh: '单次回复上限；留空表示自动探测。', en: 'Per-reply cap; empty means auto-detect.' },
    scope: 'runtime',
    min: 256,
    max: 200_000,
    agentWritable: true,
  },

  // ── 权限（permissions）──────────────────────────────────────────────
  {
    key: 'permissions',
    group: 'permissions',
    kind: 'enum',
    label: { zh: '权限预设', en: 'Permission preset' },
    description: {
      zh: 'read_only 只读 / workspace 工作区默认 / danger_full_access 自主全访问。本文件的 agent 设置工具就要求最高档。',
      en: 'read_only / workspace / danger_full_access. The agent settings tools in this file require the top tier.',
    },
    scope: 'runtime',
    values: ['read_only', 'workspace', 'danger_full_access'],
    agentWritable: true,
  },

  // ── 记忆（memory）───────────────────────────────────────────────────
  {
    key: 'memoryEnabled',
    group: 'memory',
    kind: 'boolean',
    label: { zh: '启用记忆', en: 'Enable memory' },
    description: { zh: '长期记忆总开关。', en: 'Master switch for long-term memory.' },
    scope: 'runtime',
    agentWritable: true,
  },
  {
    key: 'autoExtractMemories',
    group: 'memory',
    kind: 'boolean',
    label: { zh: '自动提取记忆', en: 'Auto-extract memories' },
    description: { zh: '回合结束后自动从对话提取记忆。', en: 'Extract memories from the conversation after each turn.' },
    scope: 'runtime',
    agentWritable: true,
  },
  {
    key: 'useColdMemories',
    group: 'memory',
    kind: 'boolean',
    label: { zh: '使用冷记忆', en: 'Use cold memories' },
    description: { zh: '是否把归档的冷记忆纳入检索。', en: 'Whether archived cold memories join retrieval.' },
    scope: 'runtime',
    agentWritable: true,
  },
  {
    key: 'memoryInjectLimit',
    group: 'memory',
    kind: 'number',
    label: { zh: '记忆注入条数', en: 'Memory inject limit' },
    description: { zh: '每次注入模型的记忆条数上限。', en: 'Max memories injected per turn.' },
    scope: 'runtime',
    min: 0,
    max: 50,
    agentWritable: true,
  },
  {
    key: 'memoryTokenBudget',
    group: 'memory',
    kind: 'number',
    label: { zh: '记忆 Token 预算', en: 'Memory token budget' },
    description: { zh: '记忆注入占用的 token 预算。', en: 'Token budget for injected memories.' },
    scope: 'runtime',
    min: 0,
    max: 100_000,
    agentWritable: true,
  },
  {
    key: 'episodeMemoryEnabled',
    group: 'memory',
    kind: 'boolean',
    label: { zh: '情景记忆', en: 'Episode memory' },
    description: { zh: '情景记忆总开关。', en: 'Master switch for episode memory.' },
    scope: 'runtime',
    agentWritable: true,
  },
  {
    key: 'episodeInjectLimit',
    group: 'memory',
    kind: 'number',
    label: { zh: '情景记忆注入条数', en: 'Episode inject limit' },
    description: { zh: '每次注入的情景记忆条数上限。', en: 'Max episodes injected per turn.' },
    scope: 'runtime',
    min: 0,
    max: 20,
    agentWritable: true,
  },
  {
    key: 'episodeTokenBudget',
    group: 'memory',
    kind: 'number',
    label: { zh: '情景记忆 Token 预算', en: 'Episode token budget' },
    description: { zh: '情景记忆注入的 token 预算。', en: 'Token budget for injected episodes.' },
    scope: 'runtime',
    min: 0,
    max: 100_000,
    agentWritable: true,
  },
  {
    key: 'episodeSwitchCooldownTurns',
    group: 'memory',
    kind: 'number',
    label: { zh: '情景切换冷却回合', en: 'Episode switch cooldown (turns)' },
    description: { zh: '两次情景切换之间的最小回合数。', en: 'Minimum turns between episode switches.' },
    scope: 'runtime',
    min: 0,
    max: 50,
    agentWritable: true,
  },
  {
    key: 'episodeSealIdleMinutes',
    group: 'memory',
    kind: 'number',
    label: { zh: '情景封存空闲分钟', en: 'Episode seal idle (minutes)' },
    description: { zh: '空闲多少分钟后封存当前情景。', en: 'Idle minutes before the current episode is sealed.' },
    scope: 'runtime',
    min: 1,
    max: 1440,
    agentWritable: true,
  },
  {
    key: 'episodeColdAfterDays',
    group: 'memory',
    kind: 'number',
    label: { zh: '情景转冷天数', en: 'Episode cold after (days)' },
    description: { zh: '多少天后的情景转入冷存储。', en: 'Days before an episode goes cold.' },
    scope: 'runtime',
    min: 1,
    max: 3650,
    agentWritable: true,
  },
  {
    key: 'episodeFtsCandidateLimit',
    group: 'memory',
    kind: 'number',
    label: { zh: '情景全文检索候选数', en: 'Episode FTS candidate limit' },
    description: { zh: '全文检索召回候选上限。', en: 'Max full-text search candidates.' },
    scope: 'runtime',
    min: 1,
    max: 500,
    agentWritable: true,
  },
  {
    key: 'episodeRerankEnabled',
    group: 'memory',
    kind: 'boolean',
    label: { zh: '情景重排', en: 'Episode rerank' },
    description: { zh: '对检索候选做重排。', en: 'Rerank retrieval candidates.' },
    scope: 'runtime',
    agentWritable: true,
  },

  // ── 运行参数（runtime）──────────────────────────────────────────────
  {
    key: 'webSearchMode',
    group: 'runtime',
    kind: 'enum',
    label: { zh: '联网搜索', en: 'Web search' },
    description: { zh: 'auto 按需 / on 始终 / off 关闭。', en: 'auto on demand / on always / off never.' },
    scope: 'runtime',
    values: ['auto', 'on', 'off'],
    agentWritable: true,
  },
  {
    key: 'webProvider',
    group: 'runtime',
    kind: 'enum',
    label: { zh: '网页读取方式', en: 'Web read provider' },
    description: { zh: 'native_fetch 原生抓取 / firecrawl 第三方服务。', en: 'native_fetch / firecrawl.' },
    scope: 'runtime',
    values: ['native_fetch', 'firecrawl'],
    agentWritable: true,
  },
  {
    key: 'webProviderKeySource',
    group: 'runtime',
    kind: 'enum',
    label: { zh: '密钥来源', en: 'Key source' },
    description: { zh: 'config 项目配置 / env 环境变量。', en: 'config project file / env environment variable.' },
    scope: 'runtime',
    values: ['config', 'env'],
    agentWritable: true,
  },
  {
    key: 'maxIterations',
    group: 'runtime',
    kind: 'number',
    label: { zh: '单回合最大迭代', en: 'Max iterations per turn' },
    description: { zh: '一个回合内模型-工具循环上限。', en: 'Cap on the model-tool loop within one turn.' },
    scope: 'runtime',
    min: 1,
    max: 1000,
    agentWritable: true,
  },
  {
    key: 'maxActiveTasks',
    group: 'runtime',
    kind: 'number',
    label: { zh: '最大活动任务', en: 'Max active tasks' },
    description: { zh: '同时进行的顶层回合数上限。', en: 'Cap on concurrent top-level turns.' },
    scope: 'runtime',
    min: 1,
    max: 32,
    agentWritable: true,
  },
  {
    key: 'maxParallelReadonlyTools',
    group: 'runtime',
    kind: 'number',
    label: { zh: '只读工具并发', en: 'Parallel readonly tools' },
    description: { zh: '同一模型步骤里只读工具的并发上限。', en: 'Concurrency cap for readonly tools in one model step.' },
    scope: 'runtime',
    min: 1,
    max: 16,
    agentWritable: true,
  },
  {
    key: 'maxSubagentDepth',
    group: 'runtime',
    kind: 'number',
    label: { zh: '子代理深度', en: 'Subagent depth' },
    description: { zh: '子代理派生层数（1–2）。', en: 'Subagent spawning depth (1-2).' },
    scope: 'runtime',
    min: 1,
    max: 2,
    agentWritable: true,
  },
  {
    key: 'modelTimeoutSeconds',
    group: 'runtime',
    kind: 'number',
    label: { zh: '模型超时（秒）', en: 'Model timeout (s)' },
    description: { zh: '等待模型开始响应（响应头）的时间；不再限制整段流式输出的总时长。', en: 'Time allowed for the model to start responding (headers); no longer caps the whole stream.' },
    scope: 'runtime',
    min: RUNTIME_TIMEOUT_LIMITS.modelTimeoutSeconds.min,
    max: RUNTIME_TIMEOUT_LIMITS.modelTimeoutSeconds.max,
    agentWritable: true,
  },
  {
    key: 'streamIdleTimeoutSeconds',
    group: 'runtime',
    kind: 'number',
    label: { zh: '流空闲超时（秒）', en: 'Stream idle timeout (s)' },
    description: { zh: '模型流多久没有新内容判定为卡死；任何增量都会重置。', en: 'Idle stream seconds before the call is considered stuck; every chunk resets it.' },
    scope: 'runtime',
    min: RUNTIME_TIMEOUT_LIMITS.streamIdleTimeoutSeconds.min,
    max: RUNTIME_TIMEOUT_LIMITS.streamIdleTimeoutSeconds.max,
    agentWritable: true,
  },
  {
    key: 'toolTimeoutSeconds',
    group: 'runtime',
    kind: 'number',
    label: { zh: '工具超时（秒）', en: 'Tool timeout (s)' },
    description: { zh: '单个工具执行超时；MCP 工具同样遵循。', en: 'Timeout for a single tool execution; MCP tools follow it too.' },
    scope: 'runtime',
    min: RUNTIME_TIMEOUT_LIMITS.toolTimeoutSeconds.min,
    max: RUNTIME_TIMEOUT_LIMITS.toolTimeoutSeconds.max,
    agentWritable: true,
  },
  {
    key: 'eventStreamReconnectLimit',
    group: 'runtime',
    kind: 'number',
    label: { zh: '事件流重连上限', en: 'Event stream reconnect limit' },
    description: { zh: '事件流断线重连次数上限。', en: 'Cap on event-stream reconnects.' },
    scope: 'runtime',
    min: 0,
    max: 100,
    agentWritable: true,
  },
  {
    key: 'offlineReconnectLimit',
    group: 'runtime',
    kind: 'number',
    label: { zh: '离线重连上限', en: 'Offline reconnect limit' },
    description: { zh: '离线恢复重连次数上限。', en: 'Cap on offline recovery reconnects.' },
    scope: 'runtime',
    min: 0,
    max: 100,
    agentWritable: true,
  },
  {
    key: 'compactionThreshold',
    group: 'runtime',
    kind: 'number',
    label: { zh: '上下文压缩阈值', en: 'Compaction threshold' },
    description: { zh: '占上下文窗口的比例（0.3–0.95）触发压缩。', en: 'Context-window fraction (0.3-0.95) that triggers compaction.' },
    scope: 'runtime',
    min: 0.3,
    max: 0.95,
    agentWritable: true,
  },

  // ── 监控（monitor）──────────────────────────────────────────────────
  {
    key: 'systemMonitorSamplingEnabled',
    group: 'monitor',
    kind: 'boolean',
    label: { zh: '系统监控采样', en: 'System monitor sampling' },
    description: { zh: '采集 CPU/内存/磁盘采样。', en: 'Sample CPU/memory/disk.' },
    scope: 'runtime',
    agentWritable: true,
  },
  {
    key: 'systemMonitorLogRecordingEnabled',
    group: 'monitor',
    kind: 'boolean',
    label: { zh: '监控日志记录', en: 'Monitor log recording' },
    description: { zh: '把采样写进日志。', en: 'Persist samples to the log.' },
    scope: 'runtime',
    agentWritable: true,
  },
  {
    key: 'systemMonitorGuardEnabled',
    group: 'monitor',
    kind: 'boolean',
    label: { zh: '监控保护', en: 'Monitor guard' },
    description: { zh: '超阈值时限流工具与任务。', en: 'Throttle tools and tasks when thresholds are exceeded.' },
    scope: 'runtime',
    agentWritable: true,
  },
  {
    key: 'systemMonitorThresholds.cpuLight',
    group: 'monitor',
    kind: 'number',
    label: { zh: 'CPU 轻度阈值（%）', en: 'CPU light threshold (%)' },
    description: { zh: 'CPU 占用轻度告警线。', en: 'CPU percent for the light band.' },
    scope: 'runtime',
    min: 1,
    max: 100,
    agentWritable: true,
  },
  {
    key: 'systemMonitorThresholds.cpuModerate',
    group: 'monitor',
    kind: 'number',
    label: { zh: 'CPU 中度阈值（%）', en: 'CPU moderate threshold (%)' },
    description: { zh: 'CPU 占用中度告警线。', en: 'CPU percent for the moderate band.' },
    scope: 'runtime',
    min: 1,
    max: 100,
    agentWritable: true,
  },
  {
    key: 'systemMonitorThresholds.cpuSevere',
    group: 'monitor',
    kind: 'number',
    label: { zh: 'CPU 严重阈值（%）', en: 'CPU severe threshold (%)' },
    description: { zh: 'CPU 占用严重告警线。', en: 'CPU percent for the severe band.' },
    scope: 'runtime',
    min: 1,
    max: 100,
    agentWritable: true,
  },
  {
    key: 'systemMonitorThresholds.memLight',
    group: 'monitor',
    kind: 'number',
    label: { zh: '内存轻度阈值（%）', en: 'Memory light threshold (%)' },
    description: { zh: '内存占用轻度告警线。', en: 'Memory percent for the light band.' },
    scope: 'runtime',
    min: 1,
    max: 100,
    agentWritable: true,
  },
  {
    key: 'systemMonitorThresholds.memModerate',
    group: 'monitor',
    kind: 'number',
    label: { zh: '内存中度阈值（%）', en: 'Memory moderate threshold (%)' },
    description: { zh: '内存占用中度告警线。', en: 'Memory percent for the moderate band.' },
    scope: 'runtime',
    min: 1,
    max: 100,
    agentWritable: true,
  },
  {
    key: 'systemMonitorThresholds.memSevere',
    group: 'monitor',
    kind: 'number',
    label: { zh: '内存严重阈值（%）', en: 'Memory severe threshold (%)' },
    description: { zh: '内存占用严重告警线。', en: 'Memory percent for the severe band.' },
    scope: 'runtime',
    min: 1,
    max: 100,
    agentWritable: true,
  },
  {
    key: 'systemMonitorThresholds.diskSevereBytes',
    group: 'monitor',
    kind: 'number',
    label: { zh: '磁盘严重阈值（字节）', en: 'Disk severe threshold (bytes)' },
    description: { zh: '磁盘剩余低于该值判严重。', en: 'Free disk bytes for the severe band.' },
    scope: 'runtime',
    min: 1024 * 1024,
    max: 1024 * 1024 * 1024 * 1024,
    agentWritable: true,
  },
];

const DESCRIPTOR_BY_KEY = new Map(APP_SETTINGS_CATALOG.map((item) => [item.key, item]));

/** 取某个键的描述符；未登记返回 undefined。 */
export function appSettingDescriptor(key: string): AppSettingDescriptor | undefined {
  return DESCRIPTOR_BY_KEY.get(key);
}

/** 某个键是否允许 agent 写入。未登记的键一律 false（白名单制）。 */
export function isAgentWritableSetting(key: string): boolean {
  return DESCRIPTOR_BY_KEY.get(key)?.agentWritable === true;
}

/** 某个键是否属于外观作用域。 */
export function isAppearanceSettingKey(key: string): key is AppearanceSettingKey {
  return (APPEARANCE_SETTING_KEYS as readonly string[]).includes(key);
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

/**
 * 校验并归一化一个设置补丁（点号键 → 值）。
 *
 * 规则：
 *   · 键必须在清单里登记过（白名单，未登记直接拒绝）；
 *   · `agentWritable: false` 的键（data URL / 本地项）拒绝写入；
 *   · 类型必须匹配：boolean 收布尔、number 收有限数字、enum 必须命中 values、
 *     color 必须是 `#rrggbb`、string 收非空字符串；
 *   · number 越界（min/max）拒绝，不做夹取 —— 夹取会把 agent 的意图悄悄改掉；
 *   · 空字符串 / null / undefined 视为「清除该键」，仅对可空键开放
 *     （modelContextTokens / modelMaxOutputTokens），其余拒绝。
 * 返回 `{ ok: true, patch }` 或 `{ ok: false, errors }`（每条错误带键与原因，
 * 直接回给模型，它能自我修正）。
 * — English: whitelist-validated patch normalisation; rejects unknown keys,
 *   non-writable keys, type mismatches, out-of-range numbers and bad enums.
 *   Null clears only the two nullable model-limit keys.
 */
export function validateAppSettingsPatch(
  input: Record<string, unknown>,
): { ok: true; patch: Record<string, unknown> } | { ok: false; errors: Array<{ key: string; message: string }> } {
  const errors: Array<{ key: string; message: string }> = [];
  const patch: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    const descriptor = DESCRIPTOR_BY_KEY.get(key);
    if (!descriptor) {
      errors.push({ key, message: `unknown setting key "${key}"` });
      continue;
    }
    if (!descriptor.agentWritable) {
      errors.push({ key, message: `setting "${key}" is not agent-writable` });
      continue;
    }
    if (value === null || value === undefined || value === '') {
      if (key === 'modelContextTokens' || key === 'modelMaxOutputTokens') {
        patch[key] = null;
        continue;
      }
      errors.push({ key, message: `setting "${key}" does not accept an empty value` });
      continue;
    }
    switch (descriptor.kind) {
      case 'boolean':
        if (typeof value !== 'boolean') {
          errors.push({ key, message: `setting "${key}" expects a boolean` });
          break;
        }
        patch[key] = value;
        break;
      case 'number': {
        if (typeof value !== 'number' || !Number.isFinite(value)) {
          errors.push({ key, message: `setting "${key}" expects a finite number` });
          break;
        }
        if (descriptor.min !== undefined && value < descriptor.min) {
          errors.push({ key, message: `setting "${key}" must be >= ${descriptor.min}` });
          break;
        }
        if (descriptor.max !== undefined && value > descriptor.max) {
          errors.push({ key, message: `setting "${key}" must be <= ${descriptor.max}` });
          break;
        }
        patch[key] = value;
        break;
      }
      case 'enum':
        if (typeof value !== 'string' || !descriptor.values?.includes(value)) {
          errors.push({ key, message: `setting "${key}" expects one of: ${(descriptor.values ?? []).join(', ')}` });
          break;
        }
        patch[key] = value;
        break;
      case 'color':
        if (typeof value !== 'string' || !HEX_COLOR.test(value)) {
          errors.push({ key, message: `setting "${key}" expects a #rrggbb colour` });
          break;
        }
        patch[key] = value.toLowerCase();
        break;
      case 'string':
        if (typeof value !== 'string' || !value.trim()) {
          errors.push({ key, message: `setting "${key}" expects a non-empty string` });
          break;
        }
        patch[key] = value.trim();
        break;
      case 'object':
        errors.push({ key, message: `setting "${key}" is structured; patch its leaf keys instead` });
        break;
    }
  }
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, patch };
}

/** 把点号键补丁还原成嵌套对象（`customBackground.color` → `{ customBackground: { color } }`）。 */
export function expandAppSettingsPatch(patch: Record<string, unknown>): Record<string, unknown> {
  const nested: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    const segments = key.split('.');
    let cursor = nested;
    for (let index = 0; index < segments.length - 1; index += 1) {
      const segment = segments[index];
      const next = cursor[segment];
      if (!next || typeof next !== 'object') cursor[segment] = {};
      cursor = cursor[segment] as Record<string, unknown>;
    }
    cursor[segments[segments.length - 1]] = value;
  }
  return nested;
}

/** 读取当前值时对 secret 项脱敏：只回是否存在与长度。 */
export function redactAppSettingValue(key: string, value: unknown): unknown {
  const descriptor = DESCRIPTOR_BY_KEY.get(key);
  if (!descriptor?.secret || typeof value !== 'string') return value;
  return value ? `[set, ${value.length} chars]` : '';
}

/** 生成给模型看的清单文本（按分组罗列键名、类型、取值域）。 */
export function describeAppSettings(locale: 'zh' | 'en' = 'zh'): string {
  const groups = new Map<string, AppSettingDescriptor[]>();
  for (const item of APP_SETTINGS_CATALOG) {
    const list = groups.get(item.group) ?? [];
    list.push(item);
    groups.set(item.group, list);
  }
  const lines: string[] = [];
  for (const [group, items] of groups) {
    lines.push(locale === 'zh' ? `## ${group}` : `## ${group}`);
    for (const item of items) {
      const label = item.label[locale];
      const kind = item.kind === 'enum' ? `enum(${(item.values ?? []).join('|')})` : item.kind;
      const range = item.kind === 'number' && (item.min !== undefined || item.max !== undefined)
        ? ` [${item.min ?? '-inf'}..${item.max ?? 'inf'}]`
        : '';
      const writable = item.agentWritable ? '' : (locale === 'zh' ? '（只读）' : ' (read-only)');
      lines.push(`- ${item.key}: ${label} — ${kind}${range}${writable}`);
    }
  }
  return lines.join('\n');
}
