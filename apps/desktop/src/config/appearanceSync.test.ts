import { describe, expect, it } from 'vitest';
import {
  appearanceRecordsEqual,
  applyAppearanceRecord,
  findNonAppearanceKeys,
  followThemeCanvasColour,
  repairLegacyBackgroundSource,
  flattenAppearanceConfig,
  mergeThreadSnapshotConfig,
  pickAppearanceConfig,
} from './appearanceSync.js';
import { defaultConfig } from './defaults.js';
import type { RunConfig } from './config.js';

describe('flattenAppearanceConfig', () => {
  it('flattens the appearance subset into dotted keys', () => {
    const record = flattenAppearanceConfig(defaultConfig);
    expect(record).toMatchObject({
      themeMode: defaultConfig.themeMode,
      density: defaultConfig.density,
      fontScale: defaultConfig.fontScale,
      'customBackground.color': defaultConfig.customBackground.color,
      'transitionAnimations.theme': defaultConfig.transitionAnimations.theme,
    });
  });

  it('never carries the background image data URL', () => {
    const record = flattenAppearanceConfig({
      ...defaultConfig,
      customBackground: { ...defaultConfig.customBackground, image: 'data:image/png;base64,AAAA' },
    }) as Record<string, unknown>;
    expect(record['customBackground.image']).toBeUndefined();
    expect(JSON.stringify(record)).not.toContain('data:image');
  });
});

describe('applyAppearanceRecord', () => {
  it('applies flat keys onto the nested config', () => {
    const next = applyAppearanceRecord(defaultConfig, { themeMode: 'dark', density: 'compact' });
    expect(next.themeMode).toBe('dark');
    expect(next.density).toBe('compact');
  });

  it('deep-merges nested keys so a colour-only record keeps the local image', () => {
    const withImage: RunConfig = {
      ...defaultConfig,
      customBackground: { ...defaultConfig.customBackground, image: 'data:image/png;base64,AAAA', mode: 'image' },
    };
    const next = applyAppearanceRecord(withImage, { 'customBackground.color': '#123456' });
    expect(next.customBackground.color).toBe('#123456');
    expect(next.customBackground.colorSource).toBe('user');
    // 关键：只改颜色的远端记录不能把本地背景图抹掉
    expect(next.customBackground.image).toBe('data:image/png;base64,AAAA');
    expect(next.customBackground.mode).toBe('image');
    expect(next.customBackground.imageTint).toBe(withImage.customBackground.imageTint);
  });

  it('normalises a partial legacy background record instead of leaving holes', () => {
    // 旧记录只有 enabled + color：缺 mode/imageTint 会让浅色主题读回深色面板。
    const next = applyAppearanceRecord(defaultConfig, {
      'customBackground.enabled': true,
      'customBackground.color': '#18191b',
    });
    expect(next.customBackground.enabled).toBe(true);
    expect(next.customBackground.color).toBe('#18191b');
    expect(next.customBackground.mode).toBe('solid');
    expect(next.customBackground.colorSource).toBe('theme');
    expect(next.customBackground.imageTint).toMatch(/^#[0-9a-f]{6}$/i);
    expect(typeof next.customBackground.imageOpacity).toBe('number');
    expect(next.customBackground.imageFit).toBe('cover');
  });

  it('round-trips through flatten without losing keys', () => {
    const applied = applyAppearanceRecord(defaultConfig, { fontScale: 'large', 'transitionAnimations.panel': false });
    const record = flattenAppearanceConfig(applied);
    expect(record.fontScale).toBe('large');
    expect(record['transitionAnimations.panel']).toBe(false);
  });
});

describe('appearanceRecordsEqual', () => {
  it('compares by content, not key order', () => {
    expect(appearanceRecordsEqual({ themeMode: 'dark' }, { themeMode: 'dark' })).toBe(true);
    expect(appearanceRecordsEqual({ density: 'compact', themeMode: 'dark' }, { themeMode: 'dark', density: 'compact' })).toBe(true);
    expect(appearanceRecordsEqual({ themeMode: 'dark' }, { themeMode: 'light' })).toBe(false);
    // null（服务端无记录）与 {}（空记录）语义不同：前者会让轮询跳过 apply
    expect(appearanceRecordsEqual(null, {})).toBe(false);
    expect(appearanceRecordsEqual(null, null)).toBe(true);
    expect(appearanceRecordsEqual(undefined, { themeMode: 'dark' })).toBe(false);
  });
});

describe('findNonAppearanceKeys', () => {
  it('flags keys outside the appearance whitelist', () => {
    expect(findNonAppearanceKeys({ themeMode: 'dark', model: 'x' })).toEqual(['model']);
    expect(findNonAppearanceKeys({ themeMode: 'dark' })).toEqual([]);
  });
});

describe('pickAppearanceConfig', () => {
  it('keeps only local appearance fields and never thread runtime config', () => {
    const picked = pickAppearanceConfig({
      ...defaultConfig,
      provider: 'thread-provider',
      model: 'thread-model',
      developmentBranch: 'feature/x',
    });
    expect(picked.customBackground).toBe(defaultConfig.customBackground);
    expect(picked.transitionAnimations).toBe(defaultConfig.transitionAnimations);
    expect(picked.themeMode).toBe(defaultConfig.themeMode);
    expect(picked).not.toHaveProperty('provider');
    expect(picked).not.toHaveProperty('model');
    expect(picked).not.toHaveProperty('developmentBranch');
  });
});
describe('followThemeCanvasColour', () => {
  it('carries an auto-seeded dark canvas into the light theme', () => {
    const followed = followThemeCanvasColour({
      ...defaultConfig.customBackground,
      enabled: true,
      mode: 'solid',
      color: '#18191b',
    }, 'light');
    expect(followed?.color).toBe('#f5f7fa');
  });

  it('leaves a user-picked colour alone', () => {
    expect(followThemeCanvasColour({
      ...defaultConfig.customBackground,
      enabled: true,
      mode: 'solid',
      color: '#18191b',
      colorSource: 'user',
    }, 'light')).toBeUndefined();
  });

  it('migrates an auto-seeded colour even if it drifted from the sentinel', () => {
    const followed = followThemeCanvasColour({
      ...defaultConfig.customBackground,
      enabled: true,
      mode: 'solid',
      color: '#1b1d20',
      colorSource: 'theme',
    }, 'light');
    expect(followed?.color).toBe('#f5f7fa');
  });

  it('does nothing while the custom background is disabled or in image mode', () => {
    expect(followThemeCanvasColour({ ...defaultConfig.customBackground, enabled: false, color: '#18191b' }, 'light')).toBeUndefined();
    expect(followThemeCanvasColour({ ...defaultConfig.customBackground, enabled: true, mode: 'image', color: '#18191b' }, 'light')).toBeUndefined();
  });
});


describe('repairLegacyBackgroundSource', () => {
  it('re-marks a frozen theme sentinel as theme so it can follow the theme again', () => {
    const repaired = repairLegacyBackgroundSource({
      ...defaultConfig.customBackground,
      enabled: true,
      mode: 'solid',
      color: '#18191b',
      colorSource: 'user',
    });
    expect(repaired.colorSource).toBe('theme');
  });

  it('leaves a real user colour untouched', () => {
    const background = {
      ...defaultConfig.customBackground,
      enabled: true,
      mode: 'solid' as const,
      color: '#123456',
      colorSource: 'user' as const,
    };
    expect(repairLegacyBackgroundSource(background)).toBe(background);
  });
});

describe('mergeThreadSnapshotConfig', () => {
  it('never lets a thread snapshot override local appearance', () => {
    const live = {
      ...defaultConfig,
      themeMode: 'light' as const,
      customBackground: {
        ...defaultConfig.customBackground,
        enabled: false,
        color: '#f5f7fa',
        colorSource: 'theme' as const,
      },
    } as RunConfig;
    const threadConfig = {
      model: 'thread-model',
      themeMode: 'dark',
      customBackground: {
        ...defaultConfig.customBackground,
        enabled: true,
        color: '#18191b',
        colorSource: 'theme' as const,
      },
    } as Partial<RunConfig>;
    const merged = mergeThreadSnapshotConfig(defaultConfig, live, threadConfig);
    expect(merged.model).toBe('thread-model');
    expect(merged.themeMode).toBe('light');
    expect(merged.customBackground.enabled).toBe(false);
    expect(merged.customBackground.color).toBe('#f5f7fa');
  });
});
