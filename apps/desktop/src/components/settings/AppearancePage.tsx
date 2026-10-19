// 设置面板：外观页（主题、语言、界面布局、用户头像、空闲背景动画）
import React from 'react';
import type { Locale, RunConfig, ThemeMode } from '../../config/config.js';
import { t } from '../../shared/i18n.js';
import { CUSTOM_USER_AVATAR_ID, DEFAULT_USER_AVATAR_ID, USER_AVATAR_OPTIONS, UserAvatar } from '../UserAvatar.js';
import { SettingsPageHeader } from './SettingsPageHeader.js';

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

  const seg = (key: string, items: { value: string; label: string }[], current: string, onPick: (value: string) => void) => (
    <div className="setSeg" role="group">
      {items.map((item) => (
        <button
          className={['setSegItem', current === item.value ? 'active' : ''].filter(Boolean).join(' ')}
          key={item.value}
          type="button"
          aria-pressed={current === item.value}
          onClick={() => onPick(item.value)}
        >{locale === 'zh' ? item.label : item.label}</button>
      ))}
    </div>
  );

  return (
    <section className="settingsSection appearancePanel" id="settings-appearance">
      <SettingsPageHeader title={locale === 'zh' ? '外观' : 'Appearance'} />

      <div className="settingsCards appearanceGroups">
        <div className="appearanceGroup">
          <div className="setGroupTitle">
            <strong>{locale === 'zh' ? '主题与语言' : 'Theme & language'}</strong>
          </div>
          <div className="setRow">
            <span className="setRowLabel">
              <span>{locale === 'zh' ? '主题' : 'Theme'}</span>
              <small>{locale === 'zh' ? `当前：${themeLabel}` : `Current: ${themeLabel}`}</small>
            </span>
            {seg('themeMode', THEME_OPTIONS, config.themeMode, (value) => {
              setConfig((current) => ({ ...current, themeMode: value as ThemeMode }));
              markDirty('themeMode', true);
            })}
          </div>
          <div className="setRow">
            <span className="setRowLabel">
              <span>{t(locale, 'language')}</span>
            </span>
            {seg('locale', [{ value: 'zh', label: '中文' }, { value: 'en', label: 'English' }], config.locale, (value) => {
              setConfig((current) => ({ ...current, locale: value as Locale }));
              markDirty('locale', true);
            })}
          </div>
        </div>

        <div className="appearanceGroup">
          <div className="setGroupTitle">
            <strong>{locale === 'zh' ? '界面布局' : 'Layout'}</strong>
          </div>
          <div className="setRow">
            <span className="setRowLabel">
              <span>{locale === 'zh' ? '界面密度' : 'Density'}</span>
              <small>{locale === 'zh' ? '行距与内距' : 'Row and panel spacing'}</small>
            </span>
            {seg('density', DENSITY_OPTIONS, density, (value) => {
              setConfig((current) => ({ ...current, density: value as 'compact' | 'comfortable' }));
              markDirty('density', true);
            })}
          </div>
          <div className="setRow">
            <span className="setRowLabel">
              <span>{locale === 'zh' ? '字体大小' : 'Font size'}</span>
            </span>
            {seg('fontScale', FONT_SIZE_OPTIONS, fontScale, (value) => {
              setConfig((current) => ({ ...current, fontScale: value as 'small' | 'normal' | 'large' }));
              markDirty('fontScale', true);
            })}
          </div>
        </div>

        <div className="appearanceGroup">
          <div className="setGroupTitle">
            <strong>{locale === 'zh' ? '用户头像' : 'User avatar'}</strong>
          </div>
          <div className="setRow">
            <span className="setRowLabel">
              <span>{locale === 'zh' ? '头像' : 'Avatar'}</span>
              <small>{locale === 'zh' ? '默认取系统账号首字' : 'Defaults to your account initial'}</small>
            </span>
            <div className="setRowCtl">
              <UserAvatar avatarId={config.userAvatarId} customDataUrl={config.customUserAvatarDataUrl} size="sm" />
              <label className="setGhostBtn">
                <input className="userAvatarUploadInput" accept="image/*" type="file" onChange={handleUserAvatarUpload} />
                {locale === 'zh' ? '上传自定义' : 'Upload'}
              </label>
              <button className="setGhostBtn" type="button" onClick={resetUserAvatar}>
                {locale === 'zh' ? '恢复默认头像' : 'Reset'}
              </button>
            </div>
          </div>
        </div>

        <div className={['appearanceGroup', idleDirty].filter(Boolean).join(' ')}>
          <div className="setGroupTitle">
            <strong>{locale === 'zh' ? '空闲背景动画' : 'Idle background animation'}</strong>
          </div>
          <div className="setRow">
            <span className="setRowLabel">
              <span>{locale === 'zh' ? '落叶' : 'Falling leaves'}</span>
            </span>
            {seg('leaf', [{ value: 'off', label: '关' }, { value: 'on', label: '开' }], config.idleAnimationLeaf !== false ? 'on' : 'off', (value) => {
              setConfig((current) => ({ ...current, idleAnimationLeaf: value === 'on' }));
              markDirty('idleAnimationLeaf', true);
            })}
          </div>
          <div className="setRow">
            <span className="setRowLabel">
              <span>{locale === 'zh' ? '花瓣' : 'Falling petals'}</span>
            </span>
            {seg('petal', [{ value: 'off', label: '关' }, { value: 'on', label: '开' }], config.idleAnimationPetal === true ? 'on' : 'off', (value) => {
              setConfig((current) => ({ ...current, idleAnimationPetal: value === 'on' }));
              markDirty('idleAnimationPetal', true);
            })}
          </div>
        </div>
      </div>
    </section>
  );
}