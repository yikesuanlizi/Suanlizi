// 设置面板：外观页（主题、语言、右侧栏、用户头像）
// 结构对齐原型 new-ui.html 的 setGroup / setRow（桌面端已转换的同款页面为准）。
import React from 'react';
import type { Locale, RunConfig, ThemeMode } from '../../config/config.js';
import { t } from '../../shared/i18n.js';
import { DropdownSelect } from '../DropdownSelect.js';
import { CUSTOM_USER_AVATAR_ID, DEFAULT_USER_AVATAR_ID, USER_AVATAR_OPTIONS, UserAvatar, userAvatarLabel } from '../UserAvatar.js';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import { SetGroup, SetRow, SetSwitchRow } from './SetPrimitives.js';

export interface AppearancePageProps {
  locale: Locale;
  config: RunConfig;
  setConfig: React.Dispatch<React.SetStateAction<RunConfig>>;
  markDirty: (field: string, dirty: boolean) => void;
  dirtyFields: Record<string, boolean>;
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

  return (
    <section className="setMain" id="settings-appearance">
      <SettingsPageHeader
        title={locale === 'zh' ? '外观' : 'Appearance'}
        hint={locale === 'zh' ? '主题 · 语言 · 布局 · 头像' : 'Theme · Language · Layout · Avatar'}
      />

      <div className="setMainScroll">
        <SetGroup
          title={locale === 'zh' ? '界面' : 'Interface'}
          iconPath="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"
          className={themeDirty || localeDirty}
        >
          <SetRow label={locale === 'zh' ? '主题' : 'Theme'}>
            <DropdownSelect<ThemeMode>
              value={config.themeMode}
              onChange={(themeMode) => {
                setConfig((current) => ({ ...current, themeMode }));
                markDirty('themeMode', true);
              }}
              options={[{ value: 'dark', label: locale === 'zh' ? '深色' : 'Dark' }, { value: 'light', label: locale === 'zh' ? '浅色' : 'Light' }, { value: 'system', label: locale === 'zh' ? '跟随系统' : 'System' }]}
            />
          </SetRow>
          <SetRow label={t(locale, 'language')}>
            <DropdownSelect<Locale>
              value={config.locale}
              onChange={(nextLocale) => {
                setConfig((current) => ({ ...current, locale: nextLocale }));
                markDirty('locale', true);
              }}
              options={[{ value: 'zh', label: '中文' }, { value: 'en', label: 'English' }]}
            />
          </SetRow>
        </SetGroup>

        <SetGroup title={locale === 'zh' ? '右侧栏' : 'Right panel'}>
          <SetSwitchRow
            label={locale === 'zh' ? '固定活动与智能体标签' : 'Pin activity and agents tabs'}
            on={config.workbenchPinnedTabs !== false}
            onChange={(next) => {
              setConfig((current) => ({ ...current, workbenchPinnedTabs: next }));
              markDirty('workbenchPinnedTabs', true);
            }}
            locale={locale}
          />
        </SetGroup>

        <SetGroup
          title={locale === 'zh' ? '用户头像' : 'User avatar'}
          iconPath="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0"
        >
          <SetRow
            label={locale === 'zh' ? '头像' : 'Avatar'}
            sub={userAvatarLabel(config.userAvatarId, locale)}
          >
            <UserAvatar avatarId={config.userAvatarId} customDataUrl={config.customUserAvatarDataUrl} size="md" />
            <label className="setGhost">
              <input className="userAvatarUploadInput" accept="image/*" type="file" onChange={handleUserAvatarUpload} />
              {locale === 'zh' ? '上传自定义' : 'Upload'}
            </label>
            <button className="setGhost" type="button" title={locale === 'zh' ? '恢复默认头像' : 'Reset to default avatar'} onClick={resetUserAvatar}>
              {locale === 'zh' ? '恢复默认' : 'Reset'}
            </button>
          </SetRow>
          <div className="userAvatarGrid" aria-label={locale === 'zh' ? '选择用户头像' : 'Choose user avatar'}>
            {USER_AVATAR_OPTIONS.map((option) => (
              <button
                className={config.userAvatarId === option.id ? 'userAvatarOption active' : 'userAvatarOption'}
                key={option.id}
                onClick={() => selectUserAvatar(option.id)}
                type="button"
              >
                <UserAvatar avatarId={option.id} size="md" />
                <span>{locale === 'zh' ? option.labelZh : option.labelEn}</span>
              </button>
            ))}
          </div>
        </SetGroup>
      </div>
    </section>
  );
}
