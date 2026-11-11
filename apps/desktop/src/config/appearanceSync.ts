/**
 * 文件用途：外观设置在桌面端与服务端 `app.appearance.v1` 记录之间的换算与比对。
 *
 * 为什么需要这套换算：外观设置既存浏览器 localStorage（ immediate 生效、无 IO），
 * 又要让 agent 能改（服务端记录）。两边用同一种「点号键 → 值」扁平格式交换
 * （packages/protocol/src/appSettings.ts 的 AppearanceSettingsRecord），
 * 桌面端的嵌套 RunConfig 在边界上展开/还原。
 *
 * 同步策略（三件套，见 App.tsx 的 appearance sync effects）：
 *   1) hydrate：服务端有记录 → 记录盖本地；无记录 → 把本地值上行成首条记录；
 *   2) write-through：本地外观一变化就 PATCH 上去（带回显引用防自反馈）；
 *   3) 轮询：每 2s 比对外观记录，有差异就 apply 远端值（agent 改动由此生效）。
 * — English: flatten/expand between the nested desktop RunConfig and the
 *   server's dotted appearance record, plus stable signatures for diffing.
 */
import {
  APPEARANCE_SETTING_KEYS,
  expandAppSettingsPatch,
  type AppearanceSettingsRecord,
  type AppearanceSettingKey,
} from '@suanlizi/protocol';
import { normalizeCustomBackground, THEME_CANVAS_COLOURS, type CustomBackgroundConfig, type RunConfig } from './config.js';
import { defaultConfig } from './defaults.js';

/** 从嵌套 config 读出外观记录（点号键 → 值；undefined 的键跳过）。 */
export function flattenAppearanceConfig(config: Partial<RunConfig>): AppearanceSettingsRecord {
  const record: Record<string, unknown> = {};
  for (const key of APPEARANCE_SETTING_KEYS) {
    const value = readNestedValue(config as Record<string, unknown>, key);
    if (value !== undefined) record[key] = value;
  }
  return record as AppearanceSettingsRecord;
}

/** 把服务端外观记录还原成嵌套的部分 config（直接展开进 setConfig）。 */
export function expandAppearanceRecord(record: AppearanceSettingsRecord): Partial<RunConfig> {
  return expandAppSettingsPatch(record as Record<string, unknown>) as Partial<RunConfig>;
}

/**
 * 把外观记录深合并进当前 config。
 *
 * 必须深合并而不是展开替换：记录可能只含 `customBackground.color` 一个键
 * （agent 只改了颜色），整体替换会把本地 `customBackground.image`（背景图
 * data URL，记录里根本没有这个键）一起抹掉。
 * — English: deep-merge, never replace: a record carrying only
 *   customBackground.color must not drop the local background image.
 */
export function applyAppearanceRecord(config: RunConfig, record: AppearanceSettingsRecord): RunConfig {
  const expanded = expandAppSettingsPatch(record as Record<string, unknown>) as Record<string, unknown>;
  const next = { ...config } as Record<string, unknown>;
  for (const [key, value] of Object.entries(expanded)) {
    const existing = next[key];
    if (value && typeof value === 'object' && !Array.isArray(value)
      && existing && typeof existing === 'object' && !Array.isArray(existing)) {
      next[key] = { ...(existing as Record<string, unknown>), ...(value as Record<string, unknown>) };
    } else {
      next[key] = value;
    }
  }
  /* customBackground 必须补齐成当前形状：服务端记录（尤其旧版本写下的）可能
     只有 `enabled` + `color`，缺 `mode` / `imageTint` / `imageOpacity`。不补齐的话
     App 读取时 `mode` 落到 undefined 分支、`imageTint` 为空，派生调色板会退回
     兜底路径 —— 浅色主题下拿到深色面板，用户看到的就是「浅色模式内衬是黑的」。
     — English: normalise the background shape after merging; a legacy record
       without `mode` / `imageTint` makes the palette fall back to a dark panel
       even in the light theme. */
  if (next.customBackground && typeof next.customBackground === 'object') {
    const background = next.customBackground as Partial<CustomBackgroundConfig>;
    next.customBackground = normalizeCustomBackground(background, defaultConfig.customBackground);
    /* agent / 远端显式改了颜色时，来源必须切成 user —— 否则下一次切主题会把
       这条明确选择当成「自动播种」再改回去。 */
    // — English: an explicit colour from the record is user-chosen, never auto-seeded.
    if (Object.hasOwn(record, 'customBackground.color')) {
      const explicitSource = record['customBackground.colorSource'];
      const colour = String(record['customBackground.color'] ?? '').toLowerCase();
      const source = explicitSource === 'user' || explicitSource === 'theme'
        ? explicitSource
        : (colour === THEME_CANVAS_COLOURS.light || colour === THEME_CANVAS_COLOURS.dark ? 'theme' : 'user');
      next.customBackground = { ...(next.customBackground as CustomBackgroundConfig), colorSource: source };
    }
  }
  return next as unknown as RunConfig;
}

/** 稳定签名：键排序后 JSON 化，用于「有没有变化」的廉价比对。 */
export function appearanceRecordSignature(record: AppearanceSettingsRecord | null | undefined): string {
  if (!record) return '';
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(record).sort()) {
    sorted[key] = (record as Record<string, unknown>)[key];
  }
  return JSON.stringify(sorted);
}

/** 两条记录是否有差异（键集合或任一值不同）。 */
export function appearanceRecordsEqual(
  a: AppearanceSettingsRecord | null | undefined,
  b: AppearanceSettingsRecord | null | undefined,
): boolean {
  return appearanceRecordSignature(a) === appearanceRecordSignature(b);
}

/** 记录里是否存在非外观键（防御性检查，正常流程不会触发）。 */
export function findNonAppearanceKeys(record: Record<string, unknown>): string[] {
  const known = new Set<string>(APPEARANCE_SETTING_KEYS as readonly string[]);
  return Object.keys(record).filter((key) => !known.has(key));
}

export type { AppearanceSettingKey };

function readNestedValue(source: Record<string, unknown>, dottedKey: string): unknown {
  const segments = dottedKey.split('.');
  let cursor: unknown = source;
  for (const segment of segments) {
    if (!cursor || typeof cursor !== 'object') return undefined;
    cursor = (cursor as Record<string, unknown>)[segment];
  }
  return cursor;
}

/**
 * 本机外观字段：主题、密度、字号、头像、自定义背景、切换动画。
 *
 * 这些字段只属于这台机器上的界面外观 —— 既不随线程覆盖，也不能进
 * `threadConfig`。切换对话时重建配置必须把它们从当前 config 带过去，
 * 否则会退回上一次「无对话」时拍下的旧快照，表现为「换个对话背景又开了」
 * 或「一个对话一个背景」。
 * — English: local-only appearance fields. They must survive thread switches;
 *   otherwise the stale global snapshot resurrects the old background.
 */
export const LOCAL_APPEARANCE_CONFIG_KEYS = [
  'themeMode',
  'density',
  'fontScale',
  'userAvatarId',
  'customUserAvatarDataUrl',
  'customBackground',
  'transitionAnimations',
] as const;

export type LocalAppearanceConfig = Pick<RunConfig, typeof LOCAL_APPEARANCE_CONFIG_KEYS[number]>;

/**
 * 主题切换时把「仍在跟随主题」的自定义背景色带到新主题。
 *
 * 为什么必须做：纯色自定义背景是全局值，用户在深色主题下开启时会把画布播种成
 * #18191b；切到浅色主题后这个深色仍留在配置里，而空态转录区是透明的 ——
 * 于是整个聊天区显示成黑色，用户看到的就是「浅色模式下内衬背景是黑的」。
 * 只迁移与另一主题内置底色完全相等的值，用户自己挑过的颜色不动。
 * — English: migrate only the auto-seeded sentinel colour, never a colour the
 * user picked; otherwise switching to light keeps a dark canvas and the
 * transparent idle transcript shows a black chat area.
 */
export function followThemeCanvasColour(
  background: CustomBackgroundConfig | undefined,
  theme: 'light' | 'dark',
): CustomBackgroundConfig | undefined {
  if (!background?.enabled || background.mode !== 'solid') return undefined;
  /* 只有「自动跟随主题」的颜色才迁移。用户用取色器明确选过的颜色（哪怕恰好
     等于某个内置底色）必须保留 —— 否则在浅色主题里选深色会被立刻改回去。 */
  // — English: only auto-seeded colours follow the theme; explicit picks stay.
  if (background.colorSource !== 'theme') return undefined;
  const target = THEME_CANVAS_COLOURS[theme];
  return background.color.toLowerCase() === target ? undefined : { ...background, color: target };
}

/**
 * 修复旧版外观记录留下的错误来源标记。
 *
 * 旧版 applyAppearanceRecord 只要记录里带颜色就一律标成 user，导致深色主题
 * 自动播种的 #18191b 被钉死，切到浅色主题后空态转录区的透明画布仍是黑的。
 * 这里只修「已知的内置画布哨兵色 + 仍是 user」这一种确定的历史残留，
 * 用户自己挑的其它颜色原样保留。调用方只在首次升级时执行一次。
 * — English: one-time repair for records that wrongly marked a built-in
 * sentinel as user; only the two known sentinels are touched.
 */
export function repairLegacyBackgroundSource(background: CustomBackgroundConfig): CustomBackgroundConfig {
  if (!background.enabled || background.mode !== 'solid' || background.colorSource !== 'user') return background;
  const colour = background.color.toLowerCase();
  if (colour !== THEME_CANVAS_COLOURS.light && colour !== THEME_CANVAS_COLOURS.dark) return background;
  return { ...background, colorSource: 'theme' };
}

/**
 * 把线程快照合并进当前配置，但永远不用线程里的外观字段覆盖本机外观。
 *
 * 背景、主题、字号等是全局本机设置，不是对话属性。历史版本可能把
 * customBackground 写进线程配置或服务端默认配置，这里必须在应用线程快照的
 * 最后一刻再挡一次，否则「一个对话一个背景」会从旧数据里复现。
 * — English: thread snapshots may carry legacy local-appearance fields; strip them
 * and re-apply the live local appearance so the background can never follow a
 * conversation.
 */
export function mergeThreadSnapshotConfig(
  globalConfig: RunConfig,
  liveConfig: RunConfig,
  threadConfig: Partial<RunConfig> | null | undefined,
): RunConfig {
  const sanitized = { ...(threadConfig ?? {}) } as Record<string, unknown>;
  for (const key of LOCAL_APPEARANCE_CONFIG_KEYS) delete sanitized[key];
  return {
    ...globalConfig,
    ...pickAppearanceConfig(liveConfig),
    ...sanitized,
  } as RunConfig;
}

/** 从完整 config 里取出本机外观切片（对象引用保持，便于浅比较）。 */
export function pickAppearanceConfig(config: RunConfig): LocalAppearanceConfig {
  return {
    themeMode: config.themeMode,
    density: config.density,
    fontScale: config.fontScale,
    userAvatarId: config.userAvatarId,
    customUserAvatarDataUrl: config.customUserAvatarDataUrl,
    customBackground: config.customBackground,
    transitionAnimations: config.transitionAnimations,
  };
}
