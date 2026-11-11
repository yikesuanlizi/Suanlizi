/**
 * 文件用途：锁定「自定义背景」派生调色板的两条不变量。
 *
 * 1) 画布必须是用户选的原色 —— 那是「自定义背景」唯一的意义。
 *    早期版本把画布朝白掺到「刚好能承载正文」，用户选深蓝 #1f3a5f 出来是
 *    #72839b，选什么颜色都不再是那个颜色。
 * 2) 任何表面上的文字都必须可读（WCAG AA 4.5:1），包括**半透明界面带压在画布上
 *    之后的实际颜色** —— 只按不透明的 card/panel 拟合是不够的，实测侧栏副标题
 *    落在界面上只有 2.9:1。
 *
 * — English: guard two invariants — the canvas is always the picked colour, and
 * every surface (including the composited translucent band) keeps text readable.
 */
import { describe, expect, it } from 'vitest';
import { contrastRatio, deriveSurfacePalette, type SurfacePalette } from './surfacePalette.js';

/** 覆盖极端与常见背景：纯黑、纯白、高饱和、低饱和、深色、浅色。 */
const BACKGROUNDS = [
  '#f5f7fa', '#18191b', '#f5efe6', '#1f2b26', '#151d2b', '#241c2e',
  '#808080', '#ffffff', '#000000', '#ff8c42', '#00d4ff', '#ffe066',
  '#8b2f2f', '#b8c9de', '#0b3d2e', '#e8d5f2',
];

/** 用户截图里那个中明度蓝：早期按亮度判会把它整套翻成深色界面。 */
const MID_BLUE = '#2f5fd0';

describe('deriveSurfacePalette', () => {
  it('keeps the picked colour as the canvas, for every colour', () => {
    // 画布 = 用户选的原色，不掺白也不掺黑。这是「自定义背景」的底线：
    // 一旦为了对比度去改画布，用户选的颜色就不再是他选的那个颜色。
    for (const background of BACKGROUNDS) {
      for (const isDark of [false, true]) {
        expect(deriveSurfacePalette(background, { isDark }).canvas).toBe(background.toLowerCase());
      }
    }
  });

  it('keeps body text readable on every derived surface for any background', () => {
    const failures: string[] = [];
    for (const background of BACKGROUNDS) {
      for (const isDark of [false, true]) {
        const palette = deriveSurfacePalette(background, { isDark });
        for (const [surfaceName, surface] of [['card', palette.card], ['panel', palette.panel]] as const) {
          const ratio = contrastRatio(palette.ink, surface);
          if (ratio < 4.5) failures.push(`${background}(${isDark ? 'dark' : 'light'}) ink on ${surfaceName}=${surface} → ${ratio.toFixed(2)}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it('keeps body and muted text readable on the translucent bands over the canvas', () => {
    /* 界面带是半透明的：真实底色 = 卡片/面板色按 alpha 压在画布上，比卡片本身深一档。
       只按不透明面拟合时，侧栏副标题（--sl-ink-muted）压上去实测只有 2.9:1。 */
    const failures: string[] = [];
    for (const background of BACKGROUNDS) {
      for (const isDark of [false, true]) {
        const palette = deriveSurfacePalette(background, { isDark });
        for (const [name, band] of [['band', palette.band], ['bandPanel', palette.bandPanel]] as const) {
          const composite = compositeOverCanvas(band, palette.canvas);
          const ink = contrastRatio(palette.ink, composite);
          const muted = contrastRatio(palette.inkMuted, composite);
          if (ink < 4.5) failures.push(`${background}(${isDark ? 'dark' : 'light'}) ink on ${name} → ${ink.toFixed(2)}`);
          if (muted < 4.5) failures.push(`${background}(${isDark ? 'dark' : 'light'}) muted on ${name} → ${muted.toFixed(2)}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it('keeps the content band more opaque than the chrome band', () => {
    // 层级靠这个差建立：内容带更实（正文直接排在上面），界面框更透（背景从这一圈透出来）。
    for (const background of BACKGROUNDS) {
      for (const isDark of [false, true]) {
        for (const imagePresent of [false, true]) {
          const palette = deriveSurfacePalette(background, { isDark, imagePresent });
          expect(bandAlpha(palette.band)).toBeGreaterThan(bandAlpha(palette.bandPanel));
          expect(bandAlpha(palette.bandStrong)).toBeGreaterThan(bandAlpha(palette.band));
        }
      }
    }
  });

  it('takes light/dark from the theme mode, never from the background luminance', () => {
    // 用户截图暴露的问题：一个中明度蓝（亮度 0.13）在浅色主题下曾被判成 isDark，
    // 整套浅色界面翻成黑面板 —— 看起来就是"只改了一块背景、组件全黑了"。
    // 自定义背景只染色，不改主题。
    const light = deriveSurfacePalette(MID_BLUE, { isDark: false });
    const dark = deriveSurfacePalette(MID_BLUE, { isDark: true });
    expect(light.isDark).toBe(false);
    expect(dark.isDark).toBe(true);
    // 浅色主题下面层必须显著亮于画布
    expect(luminanceOf(light.panel)).toBeGreaterThan(luminanceOf(light.canvas) + 40);
    expect(contrastRatio(light.ink, light.panel)).toBeGreaterThan(4.5);
    // 深色主题下反过来
    expect(luminanceOf(dark.panel)).toBeLessThan(luminanceOf(dark.canvas));
    expect(contrastRatio(dark.ink, dark.panel)).toBeGreaterThan(4.5);
  });

  it('still tints surfaces toward the background hue instead of leaving them grey', () => {
    // 染色要看得见：面层不能等于"不掺色时的纯基色"。
    for (const background of [MID_BLUE, '#ff8c42', '#0b3d2e']) {
      expect(deriveSurfacePalette(background, { isDark: false }).panel).not.toBe('#ffffff');
      expect(deriveSurfacePalette(background, { isDark: true }).panel).not.toBe('#16181c');
    }
  });

  it('picks dark or light ink from the background luminance', () => {
    expect(deriveSurfacePalette('#ffffff', { isDark: false }).isDark).toBe(false);
    expect(deriveSurfacePalette('#000000', { isDark: true }).isDark).toBe(true);
    expect(deriveSurfacePalette('#18191b', { isDark: true }).isDark).toBe(true);
    expect(deriveSurfacePalette('#f5f7fa', { isDark: false }).isDark).toBe(false);
    // 亮背景配深字、暗背景配浅字，方向不能反
    const light = deriveSurfacePalette('#ffffff', { isDark: false });
    const dark = deriveSurfacePalette('#000000', { isDark: true });
    expect(contrastRatio(light.ink, light.card)).toBeGreaterThan(4.5);
    expect(contrastRatio(dark.ink, dark.card)).toBeGreaterThan(4.5);
  });

  it('falls back to a usable palette when the colour cannot be parsed', () => {
    const fallback = deriveSurfacePalette('#f5f7fa', { isDark: false });
    expect(deriveSurfacePalette('not-a-colour', { fallback })).toBe(fallback);
    // 没有 fallback 时也不能抛，要给出一套能用的颜色
    const derived = deriveSurfacePalette('#zzz');
    expect(contrastRatio(derived.ink, derived.card)).toBeGreaterThan(4.5);
  });

  it('reports contrast ratios with the standard WCAG formula', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
  });

  it('keeps canvas text readable on the raw background colour', () => {
    // 空态、窗口留边这些地方会直接在画布上排字，所以这组颜色必须按画布本身算，
    // 不能复用按内容层调的 ink —— ink 在高饱和橙上只剩 1.9:1。
    const failures: string[] = [];
    for (const background of BACKGROUNDS) {
      for (const isDark of [false, true]) {
        const palette = deriveSurfacePalette(background, { isDark });
        const main = contrastRatio(palette.canvasInk, palette.canvas);
        const muted = contrastRatio(palette.canvasInkMuted, palette.canvas);
        if (main < 4.5) failures.push(`${background}(${isDark ? 'dark' : 'light'}) canvasInk → ${main.toFixed(2)}`);
        if (muted < 4.5) failures.push(`${background}(${isDark ? 'dark' : 'light'}) canvasInkMuted → ${muted.toFixed(2)}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it('mutes canvas ink toward the canvas instead of just dimming it', () => {
    // 次级色必须是「掺向画布」的结果：既比主色淡，又不能变成同色。
    for (const background of ['#ff8c42', '#f5f7fa', '#0b3d2e']) {
      const palette = deriveSurfacePalette(background, { isDark: false });
      expect(palette.canvasInkMuted).not.toBe(palette.canvasInk);
      expect(contrastRatio(palette.canvasInk, palette.canvas))
        .toBeGreaterThanOrEqual(contrastRatio(palette.canvasInkMuted, palette.canvas));
    }
  });
});

/** 从 `color-mix(in srgb, #rrggbb NN%, transparent)` 里取透明度。 */
function bandAlpha(band: string): number {
  const match = band.match(/(\d+)%\s*,\s*transparent/);
  expect(match, `无法解析界面带：${band}`).not.toBeNull();
  return Number(match![1]) / 100;
}

/** 把界面带按 alpha 压在画布上，得到真实底色。 */
function compositeOverCanvas(band: string, canvas: string): string {
  const alpha = bandAlpha(band);
  const bandHex = (band.match(/#[0-9a-fA-F]{6}/) ?? [canvas])[0];
  const top = toRgb(bandHex);
  const bottom = toRgb(canvas);
  const blend = [0, 1, 2].map((i) => Math.round(top[i] * alpha + bottom[i] * (1 - alpha)));
  return `#${blend.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function toRgb(hex: string): number[] {
  const value = parseInt(hex.replace('#', ''), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** 粗略明度量纲，只用于「面层比画布亮/暗」这类方向性断言。 */
function luminanceOf(hex: string): number {
  const [r, g, b] = toRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export type { SurfacePalette };
