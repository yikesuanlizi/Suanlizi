// 设置面板：外观页（主题、语言、界面布局、用户头像、自定义背景、切换动画、空闲背景动画）
import React, { useState } from 'react';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import type { CustomBackgroundConfig, Locale, RunConfig, ThemeMode, UserAvatarId } from '../../config/config.js';
import { t } from '../../shared/i18n.js';
import { prepareBackgroundImage } from '../../shared/backgroundImage.js';
import { BACKGROUND_PRESETS } from '../../shared/backgroundPresets.js';
import { CUSTOM_USER_AVATAR_ID, DEFAULT_USER_AVATAR_ID, USER_AVATAR_OPTIONS, UserAvatar, userAvatarLabel } from '../UserAvatar.js';
import { SetColorRow, SetGroup, SetNote, SetRangeRow, SetSegmentRow, SetSwitchRow } from './SetPrimitives.js';
import { UserAvatarPicker } from './UserAvatarPicker.js';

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

/** 背景图铺法。 */
const BG_FIT_OPTIONS: { value: NonNullable<CustomBackgroundConfig['imageFit']>; label: string }[] = [
  { value: 'cover', label: '铺满' },
  { value: 'contain', label: '完整' },
];

/** 只改背景里的某一项；undefined 表示保持不变。 */
function patchBackground(
  background: CustomBackgroundConfig,
  patch: Partial<CustomBackgroundConfig>,
): CustomBackgroundConfig {
  return { ...background, ...patch };
}

/**
 * 取当前画布色，作为「刚开启自定义背景」的初始颜色。
 *
 * 不这么做的话，开启瞬间会从深色主题跳到浅色：配置的出厂默认是 `#f5f7fa`
 * （浅色画布），深色模式下用户一打开关，派生调色板按这个亮色算出 isDark=false，
 * 整个界面立刻变白 —— 用户会以为是 bug。从现状起手才符合「自定义背景」的预期。
 * 解析失败（比如主题把它写成了 rgb()）就退回浅色默认，不影响可用性。
 * — English: seed the colour from the live canvas, otherwise flipping the switch
 * in dark mode jumps the whole UI to light (the factory default is a light
 * canvas), which reads as a bug. Starting from what's on screen is the intent.
 */
function currentCanvasColour(): string {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--nx-window-bg').trim();
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw.toLowerCase() : '#ffffff';
}

export function AppearancePage({ locale, config, setConfig, markDirty, dirtyFields }: AppearancePageProps) {
  const [backgroundNotice, setBackgroundNotice] = useState('');
  /* 背景图要缩放重编码后才写进配置，是异步的；期间禁住入口避免重复选图，
     否则两张图会竞争同一次写入、后完成的覆盖先完成的。 */
  const [backgroundBusy, setBackgroundBusy] = useState(false);
  const background = config.customBackground
    ?? { enabled: false, mode: 'solid' as const, color: '#ffffff', colorSource: 'theme' as const, image: '', imageOpacity: 0.85, imageFit: 'cover' as const, imageTint: '#ffffff' };

  function updateBackground(patch: Partial<CustomBackgroundConfig>) {
    setConfig((current) => ({
      ...current,
      customBackground: patchBackground(current.customBackground ?? background, patch),
    }));
    markDirty('customBackground', true);
  }

  /* 首次开启时把画布色播种成当前主题的实际底色（见 currentCanvasColour 注释），
     之后再开关就沿用用户自己选过的值，不覆盖。 */
  const seedingFromTheme = !background.enabled;

  async function handleBackgroundImagePick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    setBackgroundBusy(true);
    setBackgroundNotice('');
    try {
      const prepared = await prepareBackgroundImage(file);
      if (!prepared.ok) {
        setBackgroundNotice(prepared.reason === 'unsupported'
          ? text(locale, '只能选择图片文件。', 'Only image files can be used.')
          : text(locale, '这张图压缩后仍然太大，换一张小一点的试试。', 'This image is still too large after compression. Try a smaller one.'));
        return;
      }
      /* 选图即进入图片模式，并把界面色调播种成从这张图采样出来的主色调 ——
         换一张图，整套界面跟着图的气质走，而不是所有图都配同一套灰白界面。 */
      updateBackground({
        mode: 'image',
        image: prepared.image.dataUrl,
        imageTint: prepared.image.tint,
        enabled: true,
      });
    } finally {
      setBackgroundBusy(false);
    }
  }

  /* 切换背景类型：纯色 ↔ 图片。两种模式各自保留自己的设置，切换不互相覆盖 ——
     这也是「不要把纯色和图片混在一起」的核心：图不是叠在纯色上的遮罩。 */
  function selectBackgroundMode(mode: CustomBackgroundConfig['mode']) {
    setBackgroundNotice('');
    if (mode === 'image') {
      updateBackground({ mode, enabled: true });
      return;
    }
    /* 切回纯色时，只有「自动跟随主题」的颜色才按当前主题重新播种。
       图片模式不参与纯色计算，它的旧 color 可能还是上一个主题的深色；
       直接沿用会让浅色主题下出现一块黑画布。用户手选的纯色保持不动。 */
    // — English: re-seed only auto colours; an explicit user colour is preserved.
    const followsTheme = seedingFromTheme || background.colorSource === 'theme';
    updateBackground(followsTheme
      ? { mode, enabled: true, color: currentCanvasColour(), colorSource: 'theme' }
      : { mode, enabled: true, color: background.color });
  }

  function updateAnimations(patch: Partial<RunConfig['transitionAnimations']>) {
    setConfig((current) => ({
      ...current,
      transitionAnimations: { ...current.transitionAnimations, ...patch },
    }));
    markDirty('transitionAnimations', true);
  }

  const animations = config.transitionAnimations ?? { conversation: true, panel: true, theme: true };

  function resetUserAvatar() {
    setConfig((current) => ({
      ...current,
      userAvatarId: DEFAULT_USER_AVATAR_ID,
      customUserAvatarDataUrl: '',
    }));
    markDirty('userAvatarId', true);
    markDirty('customUserAvatarDataUrl', true);
  }

  /* 选内置头像不清 customUserAvatarDataUrl：用户可能只是切出去看看，
     保留上传图才能在瓦片末尾点回「自定义」，不用重新选文件。 */
  function selectUserAvatar(id: UserAvatarId) {
    setConfig((current) => ({ ...current, userAvatarId: id }));
    markDirty('userAvatarId', true);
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
          className="avatarGroup"
        >
          <div className="setRow">
            <span className="setRowLabel">
              <span>{locale === 'zh' ? '头像' : 'Avatar'}</span>
              <span className="setRowSub">{userAvatarLabel(config.userAvatarId, locale)}</span>
            </span>
            <span className="setRowCtl">
              <UserAvatar avatarId={config.userAvatarId} customDataUrl={config.customUserAvatarDataUrl} size="md" />
              <label className="setGhost">
                <input className="userAvatarUploadInput" accept="image/*" type="file" onChange={handleUserAvatarUpload} />
                {locale === 'zh' ? '上传自定义' : 'Upload'}
              </label>
              <button className="setGhost" type="button" onClick={resetUserAvatar}>
                {locale === 'zh' ? '恢复默认头像' : 'Reset'}
              </button>
            </span>
          </div>
          {/* 内置头像选择：14 款平铺，点一下即生效。 */}
          <div className="avatarPickerBlock">
            <span className="avatarPickerBlockLabel">
              {locale === 'zh' ? '内置头像' : 'Built-in avatars'}
              <em>{locale === 'zh' ? `${USER_AVATAR_OPTIONS.length} 款` : `${USER_AVATAR_OPTIONS.length} styles`}</em>
            </span>
            <UserAvatarPicker
              avatarId={config.userAvatarId}
              customDataUrl={config.customUserAvatarDataUrl}
              locale={locale}
              onSelect={selectUserAvatar}
            />
          </div>
        </SetGroup>

        <SetGroup
          title={locale === 'zh' ? '自定义背景' : 'Custom background'}
          iconPath="M3 4h18v16H3zM3 4l7 7 4-4 7 5"
        >
          <SetSwitchRow
            label={locale === 'zh' ? '启用自定义背景' : 'Enable custom background'}
            on={background.enabled}
            onChange={(next) => {
              // 图片模式但还没选图时，开启后整窗只剩一层中性遮罩 —— 直接落回纯色模式，
              // 等用户选了图再自动切回图片模式（见 handleBackgroundImagePick）。
              const mode = background.mode === 'image' && !background.image ? 'solid' : background.mode;
              updateBackground(next && seedingFromTheme
                ? { enabled: true, mode, color: currentCanvasColour(), colorSource: 'theme' }
                : { enabled: next, mode });
            }}
          />
          {background.enabled ? (
            <>
              {/* 背景类型是**模式选择**，不是叠加开关：选纯色就只有颜色，选图片就只有图。 */}
              <SetSegmentRow
                label={locale === 'zh' ? '背景类型' : 'Background type'}
                value={background.mode}
                ariaLabel={locale === 'zh' ? '背景类型' : 'Background type'}
                options={[
                  { value: 'solid', label: locale === 'zh' ? '纯色' : 'Colour' },
                  { value: 'image', label: locale === 'zh' ? '图片' : 'Image' },
                ]}
                onChange={(value) => selectBackgroundMode(value as CustomBackgroundConfig['mode'])}
              />
              {background.mode === 'solid' ? (
                <SetColorRow
                  label={locale === 'zh' ? '背景颜色' : 'Background colour'}
                  value={background.color}
                  onChange={(value) => updateBackground({ color: value, colorSource: 'user' })}
                />
              ) : (
                <>
                  <div className="setRow">
                    <span className="setRowLabel">
                      <span>{locale === 'zh' ? '内置背景' : 'Built-in backgrounds'}</span>
                    </span>
                    <span className="setRowCtl">
                      {/* 预设存在产物里（public/），选一下就生效，不占 localStorage 配额。 */}
                      <span className="backgroundPresetList">
                        {BACKGROUND_PRESETS.map((preset) => {
                          const active = background.image === preset.url;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              className={`backgroundPresetThumb${active ? ' active' : ''}`}
                              aria-pressed={active}
                              title={locale === 'zh' ? preset.labelZh : preset.labelEn}
                              onClick={() => {
                                setBackgroundNotice('');
                                updateBackground({
                                  mode: 'image',
                                  image: preset.url,
                                  imageTint: preset.tint,
                                  enabled: true,
                                });
                              }}
                            >
                              <img src={preset.url} alt="" />
                              <span className="backgroundPresetName">
                                {locale === 'zh' ? preset.labelZh : preset.labelEn}
                              </span>
                            </button>
                          );
                        })}
                      </span>
                    </span>
                  </div>
                  <div className="setRow">
                    <span className="setRowLabel">
                      <span>{locale === 'zh' ? '背景图片' : 'Background image'}</span>
                    </span>
                    <span className="setRowCtl">
                      <label className="setGhost">
                        {/* 刻意不复用头像那枚 .userAvatarUploadInput 类名：两个输入框同类
                            会让"选背景图"的选择器先命中页面上更早的头像框（实测踩到）。 */}
                        <input className="backgroundImageInput" accept="image/*" type="file" disabled={backgroundBusy}
                          onChange={(event) => void handleBackgroundImagePick(event)} />
                        {backgroundBusy
                          ? text(locale, '处理中…', 'Processing…')
                          : text(locale, '选择图片', 'Choose image')}
                      </label>
                      {background.image ? (
                        <button className="setGhost" type="button"
                          onClick={() => { updateBackground({ image: '' }); setBackgroundNotice(''); }}>
                          {text(locale, '移除图片', 'Remove image')}
                        </button>
                      ) : null}
                    </span>
                  </div>
                  {backgroundNotice ? <SetNote>{backgroundNotice}</SetNote> : null}
                  {background.image ? (
                    <>
                      <SetRangeRow
                        label={locale === 'zh' ? '图片可见度' : 'Image visibility'}
                        value={background.imageOpacity}
                        min={0}
                        max={1}
                        step={0.05}
                        onChange={(value) => updateBackground({ imageOpacity: value })}
                      />
                      <SetSegmentRow
                        label={locale === 'zh' ? '图片铺法' : 'Image sizing'}
                        value={background.imageFit}
                        options={BG_FIT_OPTIONS.map((option) => ({
                          value: option.value,
                          label: locale === 'zh' ? option.label : option.value,
                        }))}
                        onChange={(value) => updateBackground({ imageFit: value as CustomBackgroundConfig['imageFit'] })}
                      />
                      {/* 界面色调：默认取图片采样的主色，用户可覆盖。它只染界面表面，
                          不会被铺到画布上 —— 所以改它不会改变那张图本身。 */}
                      <SetColorRow
                        label={locale === 'zh' ? '界面色调' : 'Interface tint'}
                        sub={locale === 'zh' ? '从图片采样，可自行调整' : 'Sampled from the image'}
                        value={background.imageTint}
                        onChange={(value) => updateBackground({ imageTint: value })}
                      />
                    </>
                  ) : (
                    <SetNote>{text(locale, '先选择一张图片作为背景。', 'Choose an image to use as the background.')}</SetNote>
                  )}
                </>
              )}
            </>
          ) : null}
        </SetGroup>

        <SetGroup
          title={locale === 'zh' ? '切换动画' : 'Transition animations'}
          iconPath="M4 12h16M12 4l8 8-8 8"
        >
          <SetSwitchRow
            label={locale === 'zh' ? '对话切换动画' : 'Conversation switching'}
            on={animations.conversation}
            onChange={(next) => updateAnimations({ conversation: next })}
          />
          <SetSwitchRow
            label={locale === 'zh' ? '面板切换动画' : 'Panel switching'}
            on={animations.panel}
            onChange={(next) => updateAnimations({ panel: next })}
          />
          <SetSwitchRow
            label={locale === 'zh' ? '主题切换动画' : 'Theme switching'}
            on={animations.theme}
            onChange={(next) => updateAnimations({ theme: next })}
          />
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
