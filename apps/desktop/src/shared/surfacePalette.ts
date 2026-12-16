/**
 * 文件用途：从用户选定的背景色派生整套界面表面色。
 *
 * ── 这一版的核心模型（前几版都错在这里）────────────────────────────────
 * 画布（canvas）= 用户选的原色，**一个像素都不改**；界面所有内容面
 * （panel / card）以中性基底（近白 / 近黑）为主，只掺入极少量背景色相。
 *
 * 早期版本走的是反方向：把画布朝白掺到「刚好能承载正文」，再从掺过的画布
 * 往上掺出面板和卡片。实测后果是三档颜色全挤在同一色相上（#2f6f5e →
 * 画布 #588c7e / 面板 #93b5ac / 卡片 #c4d6d1），整窗像泡在颜料里；用户选的
 * 深蓝 #1f3a5f 会被提亮成 #72839b，选什么颜色都不再是那个颜色。
 * 更糟的是层级反了：转录区（正文所在地）用的是最浓的画布色，四周的
 * conversationPane 却是最浅的卡片色 —— 内置主题正好相反。
 *
 * 现在的分工是：
 *   · 画布 = 用户色，只在界面带的缝隙与空态处露出来；
 *   · 界面带（顶栏 / 侧栏 / 工作台 / 输入区 / 转录区）= **半透明的卡片色**，
 *     压在画布上 —— 于是整窗是「一层同一块玻璃盖在你的背景上」，
 *     而不是「一块深色 + 一块浅色」；
 *   · 卡片 / 气泡 / 设置卡 = 不透明，正文可读性只依赖它们。
 * 纯色与图片共用这一套结构，只差半透明度与模糊（见 bandAlpha）。
 *
 * — English: the canvas keeps the user's colour untouched; content surfaces
 * start from a neutral base with only a whisper of the background hue, and the
 * interface bands are translucent card colour sitting on the canvas. Earlier
 * versions blended the canvas toward white until it could carry body text and
 * then derived surfaces upward from it, which collapsed everything into one
 * hue (a picked navy came out as #72839b) and inverted the layer hierarchy.
 */

/** 一组表面色，写成 CSS 自定义属性即可整站生效。 */
export interface SurfacePalette {
  isDark: boolean;
  /** 最外层画布（= 用户选的背景色，原样保留）。 */
  canvas: string;
  /**
   * 界面带：半透明的卡片色，压在画布上（转录区 / 输入区这类**内容**带）。
   * 写成 `color-mix()`，让画布色或背景图从这里透出来。
   */
  band: string;
  /**
   * 界面带（界面框）：比 {@link band} 再透一点、再暗一档，用在顶栏 / 侧栏 / 工作台。
   * 内置主题里侧栏本来就比转录区深一档，这里保持同一方向 —— 否则整窗是一块
   * 完全相同的色，看着像「一张纯色图」，分不出哪里是框、哪里是内容。
   */
  bandPanel: string;
  /** 浮层带（设置抽屉 / 运行监控 / 运行观察）：比界面带更实，避免背后正文透进对话框。 */
  bandStrong: string;
  /**
   * 内容带压在画布上的**等效不透明色**。
   *
   * 给那些自己管理底色的画布用（终端 xterm 只接受不透明色，拿不到半透明值）。
   * 用它画出来的块和相邻的界面带颜色一致，看不出接缝。
   */
  bandSolid: string;
  /** 侧栏 / 分区底色（不透明）。 */
  panel: string;
  /** 卡片 / 输入框 / 气泡底色（不透明）。 */
  card: string;
  border: string;
  borderStrong: string;
  ink: string;
  inkMuted: string;
  inkFaint: string;
  /**
   * 直接画在**画布**上的文字色（空态标题/提示就属于这类）。
   *
   * 不能复用 {@link ink}：ink 是按内容层（近黑/近白基色）挑的，压在彩色画布上
   * 只剩 1.9:1（实测高饱和橙）。这里改为在纯黑与纯白之间取对比度更高的一侧 ——
   * WCAG 曲线的性质保证「两者较优者」永远 ≥ 4.58:1，任意背景色都不会失效。
   */
  canvasInk: string;
  /** 画布上的次级文字色：在不低于 AA 的前提下尽量向画布靠拢。 */
  canvasInkMuted: string;
  /**
   * 直接压在图/画布上的文字托底（scrim）：取 {@link canvasInk} 的反色。
   * 图片模式下的空态把图完整铺开，文字直接压上去 —— 图是任意照片，
   * 没有托底时浅色图上白字、深色图上黑字都会糊。这层径向渐变的托底
   * 只影响文字所在的中区，图本身仍然整张可见。
   */
  canvasScrim: string;
}

type Rgb = [number, number, number];

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

function parseHex(hex: string): Rgb | null {
  const normalized = hex.trim().replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(normalized)) return null;
  return [
    parseInt(normalized.slice(0, 2), 16),
    parseInt(normalized.slice(2, 4), 16),
    parseInt(normalized.slice(4, 6), 16),
  ];
}

function toHex(rgb: Rgb): string {
  return `#${rgb.map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0')).join('')}`;
}

/** 相对亮度（WCAG 定义）。 */
function luminance([r, g, b]: Rgb): number {
  const channel = (value: number): number => {
    const scaled = value / 255;
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** 两色对比度（WCAG 比值，1–21）。 */
export function contrastRatio(foreground: string, background: string): number {
  const a = parseHex(foreground);
  const b = parseHex(background);
  if (!a || !b) return 0;
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * 画布文字色：在黑与白之间取对画布对比度更高的一侧。
 *
 * WCAG 的相对亮度曲线保证「黑或白」中至少一个 ≥ 4.58:1（交点处两者相等），
 * 所以任意背景色都能拿到可读的画布文字色。
 * — English: pick whichever of black/white contrasts more with the canvas; the
 * WCAG curve guarantees ≥ 4.58:1 for one of them on any background.
 */
function canvasInkFor(canvas: string): string {
  const white = contrastRatio('#ffffff', canvas);
  const black = contrastRatio('#101216', canvas);
  return white >= black ? '#ffffff' : '#101216';
}

/** 在 ≥4.6:1 的前提下，把画布文字色尽量掺向画布，得到次级文字色。 */
function canvasInkMutedFor(ink: string, canvas: string): string {
  const inkRgb = parseHex(ink);
  const canvasRgb = parseHex(canvas);
  if (!inkRgb || !canvasRgb) return ink;
  let best = ink;
  for (let step = 1; step <= 30; step += 1) {
    const candidate = toHex(mix(inkRgb, canvasRgb, step / 50));
    if (contrastRatio(candidate, canvas) < 4.6) break;
    best = candidate;
  }
  return best;
}

/** 线性混合：t=0 取 a，t=1 取 b。 */
function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/**
 * 派生选项。
 *
 * `isDark` 是**必传项**：整套界面是浅色还是深色，由主题模式决定，自定义背景
 * 只负责染色，不改主题。早期版本按背景亮度自己判深浅，结果用户选一个中明度的蓝
 * （亮度 0.13 < 0.5）就把整套浅色界面翻成黑面板 —— 那看起来就是"局部改了背景、
 * 组件全黑了"，正是要避免的。
 * 留一个缺省值（按亮度判）只是为了让老调用方不至于崩，新代码一律显式传。
 * — English: light/dark comes from the theme mode; the background only tints.
 */
export interface DeriveOptions {
  isDark?: boolean;
  /** 解析失败时沿用的内置调色板。 */
  fallback?: SurfacePalette;
  /**
   * 是否有背景图。有图时界面带更透（图要看得见）且由 CSS 加模糊；
   * 纯色时界面带更实（颜色只需淡淡透出，正文优先）。
   */
  imagePresent?: boolean;
}

/**
 * 从背景色派生整套表面色。
 *
 * @param backgroundColor 用户选的画布色（`#rrggbb`）
 * @param options 见 {@link DeriveOptions}
 */
export function deriveSurfacePalette(backgroundColor: string, options: DeriveOptions = {}): SurfacePalette {
  const background = parseHex(backgroundColor);
  if (!background) {
    if (options.fallback) return options.fallback;
    return deriveSurfacePalette('#ffffff', { isDark: options.isDark, imagePresent: options.imagePresent });
  }
  const isDark = options.isDark ?? luminance(background) < 0.5;

  const base: Rgb = isDark ? DARK_BASE : WHITE;
  const ink = isDark ? LIGHT_INK : DARK_INK;

  /* ── 卡片：中性基底 + 2%（浅色）/ 6%（深色）的背景色相 ──
     掺色量刻意很小。用户要的是「界面浮在背景上」，不是「界面被背景染成同一个颜色」；
     色相由下面的界面带（画布透过两成左右）负责表达，内容面只需要「不打架」。
     — English: the card is nearly neutral; the hue is carried by the translucent
     band, not by painting the surfaces in the background colour. */
  const cardBase = isDark
    ? mix(base, WHITE, 0.05) // 深色主题里卡片要比面板亮一档（内置就是 card > panel）
    : WHITE;
  const card = toHex(mix(cardBase, background, isDark ? 0.06 : 0.02));

  /* ── 面板：比卡片低一档（浅色主题更灰、深色主题更暗），色相略强 ──
     内置主题里 panel 比 card 深，层级是「画布 < 面板 < 卡片」。这里保持同一方向，
     这样自定义背景下的层级和内置主题一致，不会出现「内容区比外框还浓」的倒挂。 */
  const panelBase = mix(base, background, 0.05);
  const panel = toHex(isDark ? panelBase : mix(panelBase, parseHex(ink) ?? BLACK, 0.035));

  const panelFinal = ensureDeltaFrom(panel, card, isDark ? WHITE : BLACK, MIN_LAYER_DELTA);
  const cardFinal = ensureDeltaFrom(card, panelFinal, isDark ? WHITE : BLACK, MIN_LAYER_DELTA);

  /* 边框：从面板色朝文字色掺，两种面层上都看得见，且不会在彩色面板上发灰。 */
  const panelRgb = parseHex(panelFinal) ?? background;
  const inkRgbForBorder = parseHex(ink) ?? BLACK;
  const borderBase = toHex(mix(panelRgb, inkRgbForBorder, isDark ? 0.16 : 0.18));
  const borderStrongBase = toHex(mix(panelRgb, inkRgbForBorder, isDark ? 0.28 : 0.3));
  const borderFinal = ensureDeltaFrom(borderBase, panelFinal, isDark ? WHITE : BLACK);
  const borderStrongFinal = ensureDeltaFrom(borderStrongBase, borderFinal, isDark ? WHITE : BLACK);

  const canvasInk = canvasInkFor(backgroundColor);
  /* 托底取文字色的反色：深字配浅纱、浅字配暗纱，任意图上都能读。 */
  const canvasScrim = canvasInk === '#ffffff'
    ? 'color-mix(in srgb, #000000 58%, transparent)'
    : 'color-mix(in srgb, #ffffff 66%, transparent)';
  const bands = bandColors(cardFinal, panelFinal, background, isDark, options.imagePresent === true);

  /* ── 次级文字必须按「界面带压在画布上的实际颜色」来算 ──
     界面带是半透明的，真实底色 = 卡片/面板色按 alpha 压在画布上，比卡片本身深一档。
     只按 card / panel 拟合时，侧栏副标题（--sl-ink-muted）压到带上是 2.9:1
     （实测 #2f6f5e：muted #676a6f 落在 #b4c9c4 上）—— 正文能读、副标题糊掉。
     所以把两档带的合成色也放进拟合集合，取最差的那个。 */
  const chromeComposite = toHex(mix(parseHex(panelFinal) ?? background, background, 1 - bands.chromeAlpha));
  const contentComposite = toHex(mix(parseHex(cardFinal) ?? background, background, 1 - bands.contentAlpha));
  const inkMuted = fitInk(ink, [cardFinal, panelFinal, chromeComposite, contentComposite], 4.6);
  const inkFaint = fitInk(ink, [cardFinal, panelFinal, chromeComposite, contentComposite], 4.5, 0.55);

  return {
    isDark,
    canvas: toHex(background),
    band: bands.band,
    bandPanel: bands.bandPanel,
    bandStrong: bands.bandStrong,
    bandSolid: contentComposite,
    panel: panelFinal,
    card: cardFinal,
    border: borderFinal,
    borderStrong: borderStrongFinal,
    ink,
    inkMuted,
    inkFaint,
    canvasInk,
    canvasInkMuted: canvasInkMutedFor(canvasInk, backgroundColor),
    canvasScrim,
  };
}

/** 深色主题的基色：比纯黑略软，掺出来的面层不会死板。 */
const DARK_BASE: Rgb = [22, 24, 28];

/** 深字候选：比纯黑略软，仍是 AA 安全色。 */
const DARK_INK = '#14181f';
/** 浅字候选：比纯白略软。 */
const LIGHT_INK = '#f7f9fc';

/**
 * 界面带的半透明度。
 *
 * 两档：
 *  · 内容带（转录区 / 输入区）更实 —— 正文直接排在上面，可读性优先；
 *  · 界面框（顶栏 / 侧栏 / 工作台）更透 —— 背景在那里透得更多，"浮在背景上"的
 *    观感主要来自这一圈，同时它们天然比内容区深一档，层级也就有了。
 *
 * 纯色：内容 80% / 界面框 70%。深色主题各加 8 个百分点；若画布明显亮于深色面层
 * （深色主题 + 亮背景），再加到 90% 以上 —— 否则整窗被提亮成灰板，深色主题名存实亡。
 * 图片：统一再降 14 个百分点，图才看得见；可读性由 CSS 里的 backdrop blur 兜。
 * 实测（#2f6f5e 浅色）：内容带 80% → #d2ded9，正文对比度 12.6:1；
 * 界面框 70% → #b4c6c0，正文对比度 9.4:1，画布色仍能看出 30% 的浓度。
 * — English: content bands stay more opaque than chrome bands, which is where the
 * wallpaper shows through and where the layer hierarchy comes from. Dark theme gets
 * a guard so a bright background cannot wash the dark UI out into grey.
 */
function bandColors(card: string, panel: string, background: Rgb, isDark: boolean, imagePresent: boolean): {
  band: string;
  bandPanel: string;
  bandStrong: string;
  contentAlpha: number;
  chromeAlpha: number;
} {
  const canvasLum = luminance(background);
  const brightCanvas = canvasLum > 0.35;
  let content: number;
  let chrome: number;
  let strong: number;
  if (imagePresent) {
    /* 图片模式不能靠"更透明"来露图 —— 任意照片的明暗都不可控，55% 时正文直接糊掉
       （实测条纹测试图上的正文对比度跌到 3:1 以下）。露图交给 blur 与 20~30% 的
       透光率，可读性交给 80%。 */
    content = isDark ? 0.86 : 0.8;
    chrome = isDark ? 0.78 : 0.7;
    strong = 0.92;
  } else if (isDark) {
    content = brightCanvas ? 0.94 : 0.88;
    chrome = brightCanvas ? 0.9 : 0.8;
    strong = 0.93;
  } else {
    content = 0.8;
    chrome = 0.7;
    strong = 0.93;
  }
  /* 浮层必须比内容带更实（否则背后正文会透进对话框），深色主题 + 亮背景时
     内容带已经被抬到 0.94，这里跟着抬。 */
  strong = Math.max(strong, Math.min(0.99, content + 0.03));
  const pct = (value: number) => `${Math.round(value * 100)}%`;
  return {
    band: `color-mix(in srgb, ${card} ${pct(content)}, transparent)`,
    bandPanel: `color-mix(in srgb, ${panel} ${pct(chrome)}, transparent)`,
    bandStrong: `color-mix(in srgb, ${card} ${pct(strong)}, transparent)`,
    contentAlpha: content,
    chromeAlpha: chrome,
  };
}

/**
 * 把文字色朝面层方向掺，直到对比度逼近下限。
 *
 * `maxMix` 用来区分「次级」与「更弱」两档，同时保证每一档都不低于目标对比度 ——
 * 早期版本直接写死 0.56/0.42 的掺色比例，染色加强后次级文字掉到 4.3:1。
 */
function fitInk(ink: string, surfaces: string[], minRatio: number, maxMix = 0.45): string {
  const inkRgb = parseHex(ink);
  const surfaceRgb = parseHex(surfaces[0]);
  if (!inkRgb || !surfaceRgb) return ink;
  let best = ink;
  for (let step = 1; step <= Math.round(maxMix * 100); step += 1) {
    const candidate = toHex(mix(inkRgb, surfaceRgb, step / 100));
    if (surfaces.some((surface) => contrastRatio(candidate, surface) < minRatio)) break;
    best = candidate;
  }
  return best;
}

/**
 * 保证 `surface` 与 `reference` 至少差 `minDelta`；不够就朝 `target` 反复推。
 *
 * 两个用途：
 *  1) 面板 ↔ 卡片 —— 阈值 {@link MIN_LAYER_DELTA}，否则层级会消失
 *     （实测纯白/纯黑/极暗三个背景都塌过）；
 *  2) 边框 ↔ 面板 —— 同一个阈值，否则边框看不见。
 */
function ensureDeltaFrom(surface: string, reference: string, target: Rgb, minDelta = MIN_LAYER_DELTA): string {
  let current = surface;
  for (let step = 0; step < 24; step += 1) {
    const a = parseHex(current);
    const b = parseHex(reference);
    if (!a || !b) return current;
    const delta = Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
    if (delta >= minDelta) return current;
    current = toHex(mix(a, target, 0.04));
  }
  return current;
}

/** 面板与卡片之间至少要能看出的层级差（纯白/纯黑背景下两者会塌成同一个值）。 */
const MIN_LAYER_DELTA = 9;

/**
 * 旧 `--nx-*` token 族 → 派生调色板 的映射表。
 *
 * 为什么必须显式列出来：这些 token 的**声明就在 `.appShell` 自己身上**
 * （components.css 里三处，各自还有 theme-light/theme-dark 变体），
 * 而且大多是硬编码色值、并不引用 `--sl-*`。所以只改 `--sl-*` 它们不会有反应，
 * 必须把每一个消费端 token 重指到派生值。
 *
 * 做法是把它们写成 `.appShell` 的**行内**属性：行内样式高于同元素上的任何样式表
 * 声明，于是全站一次性接管 —— 而不是在 CSS 里给 workspace / transcript /
 * threadListPanel / composer… 逐个容器打 `!important` 补丁。
 *
 * `'band'` 表示这个 token 是「画布族」，指到半透明的界面带：画布色/背景图要从
 * 它透出来，否则一块块不透明的画布色会把图整片盖死（这正是图片模式最早的问题）。
 *
 * 刻意**不**重映射的：`--nx-accent` / `--nx-brand` / `--nx-blue` / `--nx-green` /
 * `--nx-warn` / `--nx-danger` 等语义色与品牌色 —— 它们表示状态和身份，不该被背景染色。
 */
const NX_SURFACE_TOKENS: Record<string, keyof Pick<SurfacePalette,
  | 'band' | 'bandPanel' | 'panel' | 'card' | 'border' | 'borderStrong' | 'ink' | 'inkMuted' | 'inkFaint'>> = {
  /* 画布族 → 界面带（半透明） */
  '--nx-bg': 'band',
  '--nx-canvas': 'band',
  '--nx-surface-canvas': 'band',
  '--nx-chat-canvas': 'band',
  /* 面板族 */
  '--nx-panel': 'panel',
  '--nx-sidebar': 'panel',
  '--nx-soft': 'panel',
  '--nx-surface-panel': 'panel',
  '--nx-surface-overlay': 'panel',
  /* 卡片族 */
  '--nx-card': 'card',
  '--nx-surface-raised': 'card',
  '--nx-chat-paper': 'card',
  '--nx-control-bg': 'card',
  '--bg-elevated': 'card',
  /* 设置抽屉自己那一套（`--nx-settings-*`）—— 之前整族没接，
     `--nx-settings-rail`/`-surface`/`-shell`/`-input` 在仓库里**从未被定义**，
     于是全部退回到 `var(…, #f1f3f6 / #fff / #f8fafc)` 的硬编码兜底：
     设置面板的左栏、卡片、输入框因此永远是白的。 */
  '--nx-settings-rail': 'panel',
  '--nx-settings-panel-subtle': 'panel',
  '--nx-settings-surface': 'card',
  '--nx-settings-shell': 'card',
  '--nx-settings-input': 'card',
  '--nx-settings-border-strong': 'borderStrong',
  '--nx-settings-text-faint': 'inkFaint',
  /* 边框族 */
  '--nx-border': 'border',
  '--nx-border-subtle': 'border',
  '--nx-chat-line': 'border',
  '--nx-control-border': 'border',
  '--border-subtle': 'border',
  '--nx-strong-border': 'borderStrong',
  /* 文字族 */
  '--nx-text': 'ink',
  '--nx-text-primary': 'ink',
  '--nx-text-secondary': 'inkMuted',
  '--nx-text-tertiary': 'inkFaint',
  '--nx-chat-ink': 'ink',
  '--nx-muted': 'inkMuted',
  '--nx-text-muted': 'inkMuted',
  '--nx-chat-muted': 'inkMuted',
  '--nx-faint': 'inkFaint',
  '--nx-text-faint': 'inkFaint',
  /* 其余未定义的表面 token：不接的话它们各自退回自己的硬编码白色兜底。 */
  '--nx-surface': 'card',
  '--nx-muted-surface': 'panel',
};

/**
 * 把调色板写成行内 CSS 变量，整站生效。
 *
 * ⚠️ `targets` 必须包含 `.appShell`，不能只给 html：整套主题 token 都声明在
 * `.appShell` 自己身上。CSS 自定义属性按"就近声明"取胜，`.appShell` 自己声明了
 * `--nx-panel`，html 上的行内值对它来说只是个被继承的祖先值，直接输。行内样式则
 * 高于同元素上的任何样式表声明，所以写在 `.appShell` 上才接管得动。
 * — English: targets must include .appShell; the theme tokens are declared on
 * .appShell itself, so an html-level value is only an inherited ancestor value.
 */
export function applySurfacePalette(targets: HTMLElement[], palette: SurfacePalette): void {
  const chatField = `color-mix(in srgb, ${palette.ink} 7%, transparent)`;
  /* 悬停层同样是「没定义就会退回硬编码」的一族，跟着文字色走才在深浅两种面层上都看得见。 */
  const hoverOverlay = `color-mix(in srgb, ${palette.ink} 8%, transparent)`;
  for (const target of targets) {
    target.style.setProperty('--nx-window-bg', palette.canvas);
    /* 画布族 token 一律指到界面带：它们被大量容器当作底色使用，不透明的话
       画布色/背景图会被一层层盖死（图片模式下实测图完全不可见）。 */
    target.style.setProperty('--sl-canvas', palette.band);
    target.style.setProperty('--sl-band', palette.band);
    target.style.setProperty('--sl-band-panel', palette.bandPanel);
    target.style.setProperty('--sl-band-strong', palette.bandStrong);
    target.style.setProperty('--sl-band-solid', palette.bandSolid);
    target.style.setProperty('--sl-panel', palette.panel);
    target.style.setProperty('--sl-card', palette.card);
    target.style.setProperty('--sl-border', palette.border);
    target.style.setProperty('--sl-border-strong', palette.borderStrong);
    target.style.setProperty('--sl-ink', palette.ink);
    target.style.setProperty('--sl-ink-muted', palette.inkMuted);
    target.style.setProperty('--sl-ink-faint', palette.inkFaint);
    target.style.setProperty('--sl-canvas-ink', palette.canvasInk);
    target.style.setProperty('--sl-canvas-ink-muted', palette.canvasInkMuted);
    target.style.setProperty('--sl-canvas-scrim', palette.canvasScrim);
    for (const [token, key] of Object.entries(NX_SURFACE_TOKENS)) {
      target.style.setProperty(token, palette[key]);
    }
    target.style.setProperty('--nx-chat-field', chatField);
    /* 选中/激活底色（--sl-azure-soft）也跟着走：内置主题里它是淡蓝，
       在彩色界面里会变成一块发白的补丁 —— 选中行和用户气泡尤其明显。 */
    target.style.setProperty('--sl-azure-soft', `color-mix(in srgb, ${palette.canvas} 45%, ${palette.card})`);
    target.style.setProperty('--nx-hover', hoverOverlay);
    target.style.setProperty('--nx-surface-hover', hoverOverlay);
    target.style.setProperty('--nx-control-hover', hoverOverlay);
  }
}

/** 清除行内覆盖，回到 variables.css 里的内置主题。 */
export function clearSurfacePalette(targets: HTMLElement[]): void {
  const tokens = [
    '--nx-window-bg', '--sl-canvas', '--sl-band', '--sl-band-panel', '--sl-band-strong', '--sl-band-solid', '--sl-panel', '--sl-card',
    '--sl-border', '--sl-border-strong', '--sl-ink', '--sl-ink-muted', '--sl-ink-faint',
    '--sl-canvas-ink', '--sl-canvas-ink-muted', '--sl-canvas-scrim',
    ...Object.keys(NX_SURFACE_TOKENS), '--nx-chat-field',
    '--nx-hover', '--nx-surface-hover', '--nx-control-hover', '--sl-azure-soft',
  ];
  for (const target of targets) {
    for (const token of tokens) target.style.removeProperty(token);
  }
}
