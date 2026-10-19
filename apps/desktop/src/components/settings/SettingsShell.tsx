// 设置面板 modal 外壳：管理 open/close、Esc 关闭、tab 导航
// P2.4 a11y：role=dialog/aria-modal、焦点进入/回收、Tab 焦点陷阱、aria-live 状态广播
// v3 预览对齐：topbar 跨栏 + brand mark + 主题切换 + rail-label + nav 图标
import React, { useEffect, useRef, useState } from 'react';
import type { Locale } from '../../config/config.js';
import { t } from '../../shared/i18n.js';
import { Icon, type IconName } from '../Icon.js';

export type SettingsScope = 'global' | 'currentThread' | 'newThread';

export interface SettingsScopeInfo {
  value: SettingsScope;
  onChange: (scope: SettingsScope) => void;
  currentThreadAvailable: boolean;
}

export interface SettingsSaveState {
  dirty: boolean;
  saving: boolean;
  error: string | null;
  savedToastAt: number | null;
}

// 设置导航 tab → 图标映射，对齐预览的 nav-icon 设计
const SETTINGS_TAB_ICONS: Record<string, IconName> = {
  agent: 'modelGroup',
  accessPolicy: 'shield',
  appearance: 'paintbrush',
  memory: 'brain',
  knowledge: 'knowledge',
  performance: 'gauge',
  runtime: 'gauge',
  monitor: 'activity',
  ssh: 'terminal',
  about: 'question',
  plugins: 'puzzle',
  remote: 'messages',
};

export interface SettingsTab {
  id: string;
  label: string;
  /** 左导航分组标题（智能体 / 运行时 / 关于）。缺省归入第一个分组。 */
  group?: string;
}

export interface SettingsShellProps {
  locale: Locale;
  open: boolean;
  onClose: () => void;
  settingsTabs: SettingsTab[];
  activeSection: string;
  setActiveSection: (id: string) => void;
  saveState: SettingsSaveState;
  onSave: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
  pluginMode?: boolean;
  busyLayer?: boolean;
  saveLabel?: string;
  visualThemeMode?: 'light' | 'dark';
  onToggleTheme?: () => void;
}

// 左导航默认分组：与原型的「智能体 / 运行时 / 关于」三段一致。
// 分组只影响小标题，不改变标签顺序，任何未列出的 tab 都保留在第一组。
const SETTINGS_TAB_GROUPS: Record<string, string> = {
  agent: 'agents',
  accessPolicy: 'agents',
  appearance: 'agents',
  memory: 'agents',
  knowledge: 'agents',
  runtime: 'runtime',
  ssh: 'runtime',
  monitor: 'runtime',
  plugins: 'runtime',
  remote: 'runtime',
  about: 'about',
};

const SETTINGS_GROUP_LABELS: Record<string, { zh: string; en: string }> = {
  agents: { zh: '智能体', en: 'Agent' },
  runtime: { zh: '运行时', en: 'Runtime' },
  about: { zh: '关于', en: 'About' },
};

export function SettingsShell({
  locale,
  open,
  onClose,
  settingsTabs,
  activeSection,
  setActiveSection,
  saveState,
  onSave,
  onCancel,
  children,
  pluginMode = false,
  busyLayer = true,
  saveLabel,
  visualThemeMode = 'light',
  onToggleTheme,
}: SettingsShellProps) {
  const drawerRef = useRef<HTMLElement>(null);
  const settingsFieldsetRef = useRef<HTMLFieldSetElement>(null);
  const previousActiveElementRef = useRef<HTMLElement | null>(null);
  const scrollIndicatorDragRef = useRef<{ startY: number; startScrollTop: number } | null>(null);
  const [scrollIndicator, setScrollIndicator] = useState({ visible: false, top: 0, right: 0 });
  const [scrollIndicatorDragging, setScrollIndicatorDragging] = useState(false);

  function handleCancel() {
    if (saveState.saving) return;
    if (onClose) onClose();
    else onCancel();
  }

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      if (saveState.saving) return;
      handleCancel();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, saveState.saving, onCancel]);

  useEffect(() => {
    if (!open) return;
    previousActiveElementRef.current = document.activeElement as HTMLElement | null;
    const rafId = requestAnimationFrame(() => {
      const drawer = drawerRef.current;
      if (!drawer) return;
      const firstFocusable = drawer.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (firstFocusable) {
        firstFocusable.focus();
      } else {
        drawer.focus();
      }
    });
    return () => {
      cancelAnimationFrame(rafId);
      const trigger = previousActiveElementRef.current;
      previousActiveElementRef.current = null;
      if (trigger && typeof trigger.focus === 'function') {
        trigger.focus();
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      setScrollIndicator({ visible: false, top: 0, right: 0 });
      return;
    }
    const fieldset = settingsFieldsetRef.current;
    const content = fieldset?.parentElement;
    if (!fieldset || !content) return;
    let frame = 0;
    const update = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = 0;
        const scrollRange = Math.max(0, fieldset.scrollHeight - fieldset.clientHeight);
        const thumbHeight = 38;
        const trackHeight = Math.max(thumbHeight, fieldset.clientHeight - 4);
        const maxOffset = Math.max(0, trackHeight - thumbHeight);
        const progress = scrollRange > 0 ? fieldset.scrollTop / scrollRange : 0;
        const fieldsetRect = fieldset.getBoundingClientRect();
        const contentRect = content.getBoundingClientRect();
        const top = Math.max(0, fieldsetRect.top - contentRect.top + 2 + progress * maxOffset);
        const right = Math.max(6, contentRect.right - fieldsetRect.right - 10);
        setScrollIndicator((current) => (
          current.visible === (scrollRange > 0)
          && Math.abs(current.top - top) < 0.5
          && Math.abs(current.right - right) < 0.5
            ? current
            : { visible: scrollRange > 0, top, right }
        ));
      });
    };
    update();
    fieldset.addEventListener('scroll', update, { passive: true });
    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    resizeObserver?.observe(fieldset);
    const mutationObserver = typeof MutationObserver === 'undefined' ? null : new MutationObserver(update);
    mutationObserver?.observe(fieldset, { childList: true, subtree: true, attributes: true });
    return () => {
      fieldset.removeEventListener('scroll', update);
      if (frame) cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    };
  }, [open, activeSection, pluginMode]);

  useEffect(() => {
    function handlePointerMove(event: PointerEvent) {
      const drag = scrollIndicatorDragRef.current;
      const fieldset = settingsFieldsetRef.current;
      if (!drag || !fieldset) return;
      const scrollRange = Math.max(0, fieldset.scrollHeight - fieldset.clientHeight);
      const maxOffset = Math.max(0, fieldset.clientHeight - 4 - 38);
      if (scrollRange <= 0 || maxOffset <= 0) return;
      fieldset.scrollTop = drag.startScrollTop + ((event.clientY - drag.startY) * scrollRange) / maxOffset;
    }

    function handlePointerEnd() {
      if (!scrollIndicatorDragRef.current) return;
      scrollIndicatorDragRef.current = null;
      setScrollIndicatorDragging(false);
    }

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, []);

  function handleScrollIndicatorPointerDown(event: React.PointerEvent<HTMLSpanElement>) {
    const fieldset = settingsFieldsetRef.current;
    if (!fieldset || fieldset.scrollHeight <= fieldset.clientHeight) return;
    event.preventDefault();
    event.stopPropagation();
    scrollIndicatorDragRef.current = { startY: event.clientY, startScrollTop: fieldset.scrollTop };
    setScrollIndicatorDragging(true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  const showSavedToast = saveState.savedToastAt !== null && Date.now() - saveState.savedToastAt < 2000;

  if (!open) return null;

  function handleKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    if (event.key !== 'Tab') return;
    const drawer = drawerRef.current;
    if (!drawer) return;
    const focusable = drawer.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey) {
      if (document.activeElement === first) {
        event.preventDefault();
        last.focus();
      }
    } else {
      if (document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  const ariaLiveMessage = saveState.saving
    ? t(locale, 'saving')
    : saveState.error
      ? `${t(locale, 'failedToSave')}: ${saveState.error}`
      : showSavedToast
        ? t(locale, 'saved')
        : '';

  const closeLabel = locale === 'zh' ? '关闭设置' : 'Close settings';
  const themeToggleLabel = visualThemeMode === 'dark'
    ? (locale === 'zh' ? '切换浅色' : 'Switch to light')
    : (locale === 'zh' ? '切换深色' : 'Switch to dark');

  // 左导航分组：按 SETTINGS_TAB_GROUPS 归组，保持 settingsTabs 的原始顺序。
  // 未登记的 id 落到首个出现的分组（没有则落到 agents），保证新增分区不会被丢弃。
  const railGroups = (() => {
    const order: string[] = [];
    const buckets = new Map<string, SettingsTab[]>();
    for (const tab of settingsTabs) {
      const firstGroupId = order[0] ?? 'agents';
      const groupId = tab.group ?? SETTINGS_TAB_GROUPS[tab.id] ?? firstGroupId;
      if (!buckets.has(groupId)) {
        buckets.set(groupId, []);
        order.push(groupId);
      }
      buckets.get(groupId)!.push(tab);
    }
    return order.map((groupId) => ({
      id: groupId,
      label: SETTINGS_GROUP_LABELS[groupId]
        ? SETTINGS_GROUP_LABELS[groupId][locale === 'zh' ? 'zh' : 'en']
        : groupId,
      tabs: buckets.get(groupId) ?? [],
    }));
  })();

  // 保存态文案：与 data-state 一一对应，语义色由 CSS 决定。
  const saveStateLabel = saveState.saving
    ? t(locale, 'saving')
    : saveState.error
      ? `${t(locale, 'failedToSave')}: ${saveState.error}`
      : showSavedToast
        ? t(locale, 'saved')
        : saveState.dirty
          ? t(locale, 'hasUnsavedChanges')
          : (locale === 'zh' ? '没有未保存的更改' : 'No unsaved changes');

  return (
    <div className={`settingsLayer theme-${visualThemeMode}`} role="presentation">
      <button className="scrim" aria-label={t(locale, 'cancel')} onClick={handleCancel} type="button" />
      <aside
        className={`settingsDrawer theme-${visualThemeMode}`}
        style={{
          width: 'min(1080px, calc(100vw - 48px)) !important',
          height: 'min(680px, calc(100vh - 48px)) !important',
          minWidth: '0 !important',
          minHeight: '0 !important',
          maxWidth: 'none !important',
          maxHeight: 'none !important',
          borderRadius: '14px !important',
          boxShadow: 'rgba(15, 23, 42, 0.14) 0 20px 56px 0 !important',
        }}
        role="dialog"
        aria-modal="true"
        aria-label={t(locale, 'settings')}
        tabIndex={-1}
        ref={drawerRef}
        onKeyDown={handleKeyDown}
      >
        <header className="settingsHeader settingsTopbar">
          {/* 原型 new-ui.html:2096 的 .setTopId：只有两行文字（Suanlizi / 设置），
              没有左侧 plum 色块 logo —— 那是侧栏顶部的 .setRailHead。
              — English: the header identity is text-only in the prototype;
                  the plum mark lives at the top of the left rail instead. */}
          <div className="settingsTopId">
            <b>Suanlizi</b>
            <span>{t(locale, 'settings')}</span>
          </div>
          <div className="settingsTopActions">
            {/* 保存态：未改动 / 已改动 / 已保存。语义色只用于状态本身。 */}
            <span
              className="settingsSaveState"
              data-state={saveState.saving ? 'dirty' : saveState.error ? 'dirty' : saveState.dirty ? 'dirty' : showSavedToast ? 'saved' : 'clean'}
              role="status"
              aria-live="polite"
            >
              <i aria-hidden="true" />
              <span>{saveStateLabel}</span>
            </span>
            <button
              className="settingsSaveAll"
              onClick={onSave}
              disabled={saveState.saving}
              type="button"
            >
              <Icon name="check" />
              {saveLabel ?? (locale === 'zh' ? '保存全部' : 'Save all')}
            </button>
            <span className="settingsHeadDiv" aria-hidden="true" />
            {/* 原型 .setTopTools 右侧两个 28x28 图标钮：主题切换 + 关闭。
                只用 settingsTopIcon 一个类：旧类名（settingsThemeToggle /
                settingsCloseButton）被 components.css 用 (0,4,0)+!important 钉死
                34x34/r10，会把原型规格压掉。 */}
            {onToggleTheme ? (
              <button
                className="iconButton settingsTopIcon"
                title={themeToggleLabel}
                aria-label={themeToggleLabel}
                onClick={onToggleTheme}
                type="button"
              >
                <Icon name={visualThemeMode === 'dark' ? 'sun' : 'moon'} />
              </button>
            ) : null}
            <button
              className="iconButton settingsTopIcon"
              title={closeLabel}
              aria-label={closeLabel}
              onClick={handleCancel}
              type="button"
            >
              <Icon name="x" />
            </button>
          </div>
        </header>

        <div className="settingsBody">
          <aside className="settingsRail">
            {/* 原型 new-ui.html:2118 的 .setRailHead：plum 标记 + 「设置」标题。
                原来这里是自加的英文小标题「配置工作台」，原型没有。 */}
            <div className="settingsRailHead">
              <span className="settingsRailMark" aria-hidden="true">
                <Icon name="settingsSliders" />
              </span>
              <b>{t(locale, 'settings')}</b>
            </div>
            <nav className="settingsNav" aria-label={t(locale, 'settings')}>
              {railGroups.map((group) => (
                <div key={group.id} className="settingsNavGroupBlock">
                  <div className="settingsNavGroup">{group.label}</div>
                  {group.tabs.map((tab) => (
                    <button
                      className={activeSection === tab.id ? 'active' : ''}
                      key={tab.id}
                      aria-current={activeSection === tab.id ? 'page' : undefined}
                      onClick={() => setActiveSection(tab.id)}
                      type="button"
                    >
                      <span className="settingsNavIcon" aria-hidden="true">
                        <Icon name={SETTINGS_TAB_ICONS[tab.id] ?? 'gear'} />
                      </span>
                      <span className="settingsNavLabel">{tab.label}</span>
                    </button>
                  ))}
                </div>
              ))}
            </nav>
            <div className="settingsRailFoot">
              <button className="settingsRailClose" type="button" onClick={handleCancel} title={closeLabel}>
                <Icon name="x" />
                {locale === 'zh' ? '关闭' : 'Close'}
              </button>
            </div>
          </aside>

          <div className={`settingsContent ${pluginMode ? 'pluginContentMode' : ''}`}>
            <fieldset ref={settingsFieldsetRef} className="settingsFieldset" disabled={saveState.saving && busyLayer}>
              {children}
            </fieldset>
            <span
              aria-hidden="true"
              className={`settingsScrollIndicator${scrollIndicator.visible ? ' is-scrollable' : ''}${scrollIndicatorDragging ? ' is-dragging' : ''}`}
              onPointerDown={handleScrollIndicatorPointerDown}
              style={{ top: scrollIndicator.top, right: scrollIndicator.right }}
            />
          </div>
        </div>

      </aside>

      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {ariaLiveMessage}
      </div>

      {showSavedToast ? (
        <div className="settingsSaveToast" role="status" aria-live="polite">
          {t(locale, 'saved')}
        </div>
      ) : null}
    </div>
  );
}
