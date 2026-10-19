// 设置面板：外观页（主题、语言、界面布局、用户头像、空闲背景动画）
import React from 'react';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import type { Locale, RunConfig, ThemeMode } from '../../config/config.js';
import { t } from '../../shared/i18n.js';
import { CUSTOM_USER_AVATAR_ID, DEFAULT_USER_AVATAR_ID, USER_AVATAR_OPTIONS, UserAvatar } from '../UserAvatar.js';
import { SetGroup, SetSegmentRow, SetSwitchRow } from './SetPrimitives.js';

export interface AppearancePageProps {
  locale: Locale;
  config: RunConfig;
  setConfig: React.Dispatch<React.SetStateAction<RunConfig>>;
  markDirty: (field: string, dirty: boolean) => void;
  // P2.2 dirty 跟踪：每个字段标记是否未保存
  dirtyFields: Record<string, boolean>;
}

const THEME_OPTIONS: { value: ThemeMode; label: string }[] = [
  { value: 'dark', label: '深色' },
  { value: 'light', label: '浅色' },
  { value: 'system', label: '跟随系统' },
];

const DENSITY_OPTIONS: { value: 'compact' | 'comfortable'; label: string }[] = [
  { value: 'compact', label: '紧凑' },
  { value: 'comfortable', label: '标准' },
];

const FONT_SIZE_OPTIONS: { value: 'small' | 'normal' | 'large'; label: string }[] = [
  { value: 'small', label: '小' },
  { value: 'normal', label: '标准' },
  { value: 'large', label: '大' },
];

function text(locale: Locale, zh: string, en: string): string {
  return locale === 'zh' ? zh : en;
}

export function AppearancePage({ locale, config, setConfig, markDirty, dirtyFields }: AppearancePageProps) {
  function selectUserAvatar(userAvatarId: RunConfig['userAvatarId']) {
    setConfig((current) => ({ ...current, userAvatarId }));
    markDirty('userAvatarId', true);
  }

  function resetUserAvatar() {
    setConfig((current) => ({
      ...current,
      userAvatarId: DEFAULT_USER_AVATAR_ID,
      customUserAvatarDataUrl: '',
    }));
    markDirty('userAvatarId', true);
    markDirty('customUserAvatarDataUrl', true);
  }

  function handleUserAvatarUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      setConfig((current) => ({
        ...current,
        userAvatarId: CUSTOM_USER_AVATAR_ID,
        customUserAvatarDataUrl: result,
      }));
      markDirty('userAvatarId', true);
      markDirty('customUserAvatarDataUrl', true);
    };
    reader.readAsDataURL(file);
  }

  const themeDirty = dirtyFields.themeMode ? 'dirty' : '';
  const localeDirty = dirtyFields.locale ? 'dirty' : '';
  const idleDirty = dirtyFields.idleAnimationLeaf || dirtyFields.idleAnimationPetal ? 'dirty' : '';
  const density = config.density ?? 'comfortable';
  const fontScale = config.fontScale ?? 'normal';
  const themeLabel = THEME_OPTIONS.find((option) => option.value === config.themeMode)?.label
    ?? (locale === 'zh' ? '跟随系统' : 'System');

  return (
    <section className="setMain" id="settings-appearance">
      <SettingsPageHeader
        title={text(locale, '外观', '外观')}
        hint={text(locale, '主题 · 语言 · 布局 · 头像', '主题 · 语言 · 布局 · 头像')}
      />
      <div className="setMainScroll">
        <SetGroup
          title={locale === 'zh' ? '主题与语言' : 'Theme and language'}
          iconPath="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"
        >
          <SetSegmentRow
            label={locale === 'zh' ? '主题' : 'Theme'}
            sub={locale === 'zh' ? `当前：${themeLabel}` : `Current: ${themeLabel}`}
            value={config.themeMode}
            options={THEME_OPTIONS}
            onChange={(value) => {
              setConfig((current) => ({ ...current, themeMode: value as ThemeMode }));
              markDirty('themeMode', true);
            }}
          />
          <SetSegmentRow
            label={t(locale, 'language')}
            value={config.locale}
            options={[{ value: 'zh', label: '中文' }, { value: 'en', label: 'English' }]}
            onChange={(value) => {
              setConfig((current) => ({ ...current, locale: value as Locale }));
              markDirty('locale', true);
            }}
          />
        </SetGroup>

        <SetGroup
          title={locale === 'zh' ? '界面布局' : 'Layout'}
          iconPath="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"
        >
          <SetSegmentRow
            label={locale === 'zh' ? '界面密度' : 'Density'}
            sub={locale === 'zh' ? '行距与内距' : 'Row and panel spacing'}
            value={density}
            options={DENSITY_OPTIONS}
            onChange={(value) => {
              setConfig((current) => ({ ...current, density: value as 'compact' | 'comfortable' }));
              markDirty('density', true);
            }}
          />
          <SetSegmentRow
            label={locale === 'zh' ? '字体大小' : 'Font size'}
            value={fontScale}
            options={FONT_SIZE_OPTIONS}
            onChange={(value) => {
              setConfig((current) => ({ ...current, fontScale: value as 'small' | 'normal' | 'large' }));
              markDirty('fontScale', true);
            }}
          />
        </SetGroup>

        <SetGroup
          title={locale === 'zh' ? '用户头像' : 'User avatar'}
          iconPath="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0"
        >
          <div className="setRow">
            <span className="setRowLabel">
              <span>{locale === 'zh' ? '头像' : 'Avatar'}</span>
              <span className="setRowSub">{locale === 'zh' ? '默认取系统账号首字' : 'Defaults to your account initial'}</span>
            </span>
            <span className="setRowCtl">
              <UserAvatar avatarId={config.userAvatarId} customDataUrl={config.customUserAvatarDataUrl} size="sm" />
              <label className="setGhost">
                <input className="userAvatarUploadInput" accept="image/*" type="file" onChange={handleUserAvatarUpload} />
                {locale === 'zh' ? '上传自定义' : 'Upload'}
              </label>
              <button className="setGhost" type="button" onClick={resetUserAvatar}>
                {locale === 'zh' ? '恢复默认头像' : 'Reset'}
              </button>
            </span>
          </div>
        </SetGroup>

        <SetGroup
          title={locale === 'zh' ? '空闲背景动画' : 'Idle background animation'}
          iconPath="M12 3v18M5 8l14 8M19 8 5 16"
          className={idleDirty}
        >
          <SetSwitchRow
            label={locale === 'zh' ? '落叶' : 'Falling leaves'}
            on={config.idleAnimationLeaf !== false}
            onChange={(next) => {
              setConfig((current) => ({ ...current, idleAnimationLeaf: next }));
              markDirty('idleAnimationLeaf', true);
            }}
          />
          <SetSwitchRow
            label={locale === 'zh' ? '花瓣' : 'Falling petals'}
            on={config.idleAnimationPetal === true}
            onChange={(next) => {
              setConfig((current) => ({ ...current, idleAnimationPetal: next }));
              markDirty('idleAnimationPetal', true);
            }}
          />
        </SetGroup>
      </div>
    </section>
  );
}
