import React from 'react';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import type { AccessPolicyConfig } from '@suanlizi/protocol';
import type { Locale } from '../../config/config.js';
import { SetGroup, SetNote, SetSwitchRow } from './SetPrimitives.js';

export interface AccessPolicyPageProps {
  locale: Locale;
  value: AccessPolicyConfig;
  saving: boolean;
  notice: string;
  onModeChange: (mode: AccessPolicyConfig['mode']) => void;
}

function text(locale: Locale, zh: string, en: string): string {
  return locale === 'zh' ? zh : en;
}

/**
 * 权限设置：新对话的默认权限模式。
 *
 * 用户原话：「这个权限，可以去掉了，它只需要一个开关，权限在新对话的默认模式。
 * 这个生效范围更是累赘。」
 * —— 之前这里是一个三选一的分段控件（只读 / 工作区 / 完全解放），外加一段
 * 「生效范围」的说明文字加一个「重新载入」按钮。用户要的是**一个开关**，语义只有两态：
 * 要不要在新建对话时默认放开权限。
 * 「生效范围」整块删掉：那段话只是解释，没有可操作的内容。
 * — English: one switch, not a three-way picker; the scope note is gone.
 */
export function AccessPolicyPage({
  locale,
  value,
  saving,
  notice,
  onModeChange,
}: AccessPolicyPageProps) {
  const fullAccess = value.mode === 'danger_full_access';

  return (
    <section className="setMain" id="settings-access">
      <SettingsPageHeader
        title={text(locale, '权限', 'Permissions')}
        hint={text(locale, '新对话的默认权限', 'Default permission for new chats')}
      />
      <div className="setMainScroll">
        <SetGroup title={text(locale, '新对话默认权限', 'Default permission for new chats')} iconPath="M12 3l8 4v5c0 5-3.5 8.5-8 9-4.5-.5-8-4-8-9V7Z">
          <SetSwitchRow
            label={text(locale, '完全解放', 'Full access')}
            sub={fullAccess
              ? text(
                  locale,
                  '新建对话直接按完全解放启动：命令、网络和越界操作不再逐次确认。',
                  'New chats start with full access: commands, network and out-of-workspace actions run without per-action approval.',
                )
              : text(
                  locale,
                  '新建对话按工作区模式启动：越界路径、命令、网络需要你逐次批准。',
                  'New chats start in workspace mode: out-of-workspace paths, commands and network need your approval.',
                )}
            on={fullAccess}
            disabled={saving}
            onChange={(next) => onModeChange(next ? 'danger_full_access' : 'workspace')}
          />
          <SetNote>
            {text(
              locale,
              '只决定新对话的起手权限；单个对话的权限在输入区里改。',
              'Sets how new chats start; change an individual chat’s permission from the composer.',
            )}
          </SetNote>
          {notice ? <SetNote>{notice}</SetNote> : null}
        </SetGroup>
      </div>
    </section>
  );
}
