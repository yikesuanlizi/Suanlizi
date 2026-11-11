import { describe, expect, it } from 'vitest';
import {
  APP_SETTINGS_CATALOG,
  APPEARANCE_SETTING_KEYS,
  appSettingDescriptor,
  describeAppSettings,
  expandAppSettingsPatch,
  isAgentWritableSetting,
  isAppearanceSettingKey,
  redactAppSettingValue,
  validateAppSettingsPatch,
} from './appSettings.js';

describe('app settings catalog', () => {
  it('has unique keys and a complete descriptor shape', () => {
    const keys = APP_SETTINGS_CATALOG.map((item) => item.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const item of APP_SETTINGS_CATALOG) {
      expect(item.key).toMatch(/^[a-zA-Z][\w.]*$/);
      expect(item.label.zh.length).toBeGreaterThan(0);
      expect(item.label.en.length).toBeGreaterThan(0);
      expect(item.description.zh.length).toBeGreaterThan(0);
      expect(item.description.en.length).toBeGreaterThan(0);
      if (item.kind === 'enum') expect(item.values?.length).toBeGreaterThan(1);
      if (item.kind === 'number') {
        expect(item.min).toBeDefined();
        expect(item.max).toBeDefined();
        expect(item.min!).toBeLessThan(item.max!);
      }
      if (item.scope === 'local') expect(item.agentWritable).toBe(false);
    }
  });

  it('keeps every appearance key agent-writable and excludes data URLs', () => {
    for (const key of APPEARANCE_SETTING_KEYS) {
      expect(isAppearanceSettingKey(key)).toBe(true);
      expect(isAgentWritableSetting(key)).toBe(true);
      expect(key).not.toBe('customBackground.image');
      expect(key).not.toBe('customUserAvatarDataUrl');
    }
    expect(isAppearanceSettingKey('customBackground.image')).toBe(false);
    expect(isAppearanceSettingKey('model')).toBe(false);
  });

  it('marks data-URL keys local-only and secret', () => {
    expect(appSettingDescriptor('customBackground.image')).toMatchObject({ scope: 'local', secret: true });
    expect(appSettingDescriptor('customUserAvatarDataUrl')).toMatchObject({ scope: 'local', secret: true });
    expect(isAgentWritableSetting('customBackground.image')).toBe(false);
  });

  it('lists the settings grouped for the model', () => {
    const text = describeAppSettings('zh');
    expect(text).toContain('## appearance');
    expect(text).toContain('themeMode');
    expect(text).toContain('customBackground.color');
    expect(text).toContain('（只读）'); // data URL keys are read-only
    const enText = describeAppSettings('en');
    expect(enText).toContain('## model');
    expect(enText).toContain('(read-only)');
  });
});

describe('validateAppSettingsPatch', () => {
  it('accepts valid values and normalises colours', () => {
    const result = validateAppSettingsPatch({
      themeMode: 'dark',
      'customBackground.color': '#A1B2C3',
      'customBackground.imageOpacity': 0.5,
      'transitionAnimations.theme': true,
      maxIterations: 40,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.patch).toEqual({
      themeMode: 'dark',
      'customBackground.color': '#a1b2c3',
      'customBackground.imageOpacity': 0.5,
      'transitionAnimations.theme': true,
      maxIterations: 40,
    });
  });

  it('rejects unknown keys', () => {
    const result = validateAppSettingsPatch({ notASetting: 1 });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0]).toMatchObject({ key: 'notASetting' });
  });

  it('rejects writes to non-writable (data URL) keys', () => {
    const result = validateAppSettingsPatch({ 'customBackground.image': 'data:image/png;base64,AAA' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors[0]?.message).toContain('not agent-writable');
  });

  it('rejects out-of-range numbers without clamping', () => {
    expect(validateAppSettingsPatch({ 'customBackground.imageOpacity': 1.5 }).ok).toBe(false);
    expect(validateAppSettingsPatch({ maxIterations: 0 }).ok).toBe(false);
    expect(validateAppSettingsPatch({ compactionThreshold: 0.99 }).ok).toBe(false);
  });

  it('rejects bad enums, colours and type mismatches', () => {
    expect(validateAppSettingsPatch({ themeMode: 'neon' }).ok).toBe(false);
    expect(validateAppSettingsPatch({ 'customBackground.color': 'red' }).ok).toBe(false);
    expect(validateAppSettingsPatch({ 'customBackground.color': '#abc' }).ok).toBe(false);
    expect(validateAppSettingsPatch({ themeMode: true }).ok).toBe(false);
    expect(validateAppSettingsPatch({ maxIterations: '40' }).ok).toBe(false);
  });

  it('clears only the two nullable model-limit keys', () => {
    const cleared = validateAppSettingsPatch({ modelContextTokens: null, modelMaxOutputTokens: '' });
    expect(cleared.ok).toBe(true);
    if (!cleared.ok) return;
    expect(cleared.patch).toEqual({ modelContextTokens: null, modelMaxOutputTokens: null });
    expect(validateAppSettingsPatch({ themeMode: null }).ok).toBe(false);
    expect(validateAppSettingsPatch({ themeMode: '' }).ok).toBe(false);
  });

  it('collects every error instead of stopping at the first', () => {
    const result = validateAppSettingsPatch({ nope: 1, themeMode: 'x', maxIterations: -1 });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toHaveLength(3);
  });
});

describe('expandAppSettingsPatch', () => {
  it('restores dotted keys into nested objects', () => {
    expect(expandAppSettingsPatch({
      'customBackground.color': '#000000',
      'systemMonitorThresholds.cpuSevere': 97,
      themeMode: 'light',
    })).toEqual({
      customBackground: { color: '#000000' },
      systemMonitorThresholds: { cpuSevere: 97 },
      themeMode: 'light',
    });
  });

  it('merges siblings under the same parent', () => {
    expect(expandAppSettingsPatch({
      'transitionAnimations.conversation': true,
      'transitionAnimations.theme': false,
    })).toEqual({ transitionAnimations: { conversation: true, theme: false } });
  });
});

describe('redactAppSettingValue', () => {
  it('hides secret values but reports presence and length', () => {
    const dataUrl = 'data:image/png;base64,AAAA';
    expect(redactAppSettingValue('customBackground.image', dataUrl))
      .toBe(`[set, ${dataUrl.length} chars]`);
    expect(redactAppSettingValue('customBackground.image', '')).toBe('');
  });

  it('passes non-secret values through untouched', () => {
    expect(redactAppSettingValue('themeMode', 'dark')).toBe('dark');
    expect(redactAppSettingValue('customBackground.image', undefined)).toBeUndefined();
  });
});
