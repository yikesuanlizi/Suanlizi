import React from 'react';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import type { AccessPolicyConfig } from '@suanlizi/protocol';
import type { Locale } from '../../config/config.js';
import {
  SetActions,
  SetGhostButton,
  SetGroup,
  SetNote,
  SetSegmentRow,
} from './SetPrimitives.js';

export interface AccessPolicyPageProps {
  locale: Locale;
  value: AccessPolicyConfig;
  currentThreadAvailable: boolean;
  saving: boolean;
  notice: string;
  onModeChange: (mode: AccessPolicyConfig['mode']) => void;
  onReload: () => void;
}

function text(locale: Locale, zh: string, en: string): string {
  return locale === 'zh' ? zh : en;
}

function modeDescription(mode: AccessPolicyConfig['mode'], locale: Locale): string {
  if (mode === 'chat') {
    return text(
      locale,
      '只读：允许读取工作区文件；写入、命令、网络等非读取操作一律拒绝。',
      'Read only: reading workspace files is allowed; writes, commands, network and other non-read actions are denied.',
    );
  }
  if (mode === 'danger_full_access') {
    return text(
      locale,
      '完全解放：不再逐次确认，命令、网络和越界操作直接执行。',
      'Full access: no per-action approval; commands, network and out-of-workspace actions run directly.',
    );
  }
  return text(
    locale,
    '工作区：工作区内读写自动允许；越界路径、命令、网络和内部高风险操作需要逐次批准。',
    'Workspace: reads and writes inside the workspace are allowed; out-of-workspace paths, commands, network and higher-risk actions require approval.',
  );
}

export function AccessPolicyPage({
  locale,
  value,
  currentThreadAvailable,
  saving,
  notice,
  onModeChange,
  onReload,
}: AccessPolicyPageProps) {
  return (
    <section className="setMain" id="settings-access">
      <SettingsPageHeader
        title={text(locale, '权限', 'Permissions')}
        hint={text(locale, '当前对话 · 只读 / 工作区 / 完全解放', 'This conversation · Read / Workspace / Full access')}
      />
      <div className="setMainScroll">
        <SetGroup title={text(locale, '权限模式', 'Permission mode')} iconPath="M12 3l8 4v5c0 5-3.5 8.5-8 9-4.5-.5-8-4-8-9V7Z">
          <SetSegmentRow
            label={text(locale, '权限模式', 'Permission mode')}
            sub={modeDescription(value.mode, locale)}
            disabled={!currentThreadAvailable || saving}
            value={value.mode}
            ariaLabel={text(locale, '权限模式', 'Permission mode')}
            options={[
              { value: 'chat', label: text(locale, '只读', 'Read only'), tone: 'plum' },
              { value: 'workspace', label: text(locale, '工作区', 'Workspace'), tone: 'success' },
              { value: 'danger_full_access', label: text(locale, '完全解放', 'Full access'), tone: 'warning' },
            ]}
            onChange={(next) => onModeChange(next as AccessPolicyConfig['mode'])}
          />
          <SetNote>
            {text(
              locale,
              '切换即保存到当前对话，不需要再点保存。',
              'Changes are saved to this conversation immediately; no separate save button.',
            )}
          </SetNote>
        </SetGroup>

        <SetGroup title={text(locale, '生效范围', 'Scope')} iconPath="M4 12h16M12 4v16">
          <SetNote>
            {currentThreadAvailable
              ? text(
                  locale,
                  '权限只作用于当前对话，不会影响其他对话。委派的子智能体默认按工作区模式运行，最高权限需要你单独修改子对话。',
                  'Permissions apply only to this conversation. Other conversations are unaffected. Spawned subagents default to workspace mode; raising their ceiling requires an explicit user change.',
                )
              : text(
                  locale,
                  '请先选择或创建一个对话，再调整权限。',
                  'Select or create a conversation before changing permissions.',
                )}
          </SetNote>
          {notice ? <SetNote>{notice}</SetNote> : null}
          <SetActions>
            <SetGhostButton
              label={text(locale, '重新载入', 'Reload')}
              onClick={onReload}
              disabled={saving}
            />
          </SetActions>
        </SetGroup>
      </div>
    </section>
  );
}
