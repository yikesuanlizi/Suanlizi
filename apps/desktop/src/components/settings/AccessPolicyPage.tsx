import React from 'react';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import type { AccessKind, AccessPolicyConfig, AccessRule, AccessRuleScope, AccessTarget } from '@suanlizi/protocol';
import type { Locale } from '../../config/config.js';
import {
  SetActions,
  SetGhostButton,
  SetGroup,
  SetIconButton,
  SetNote,
  SetRow,
  SetSegment,
  SetSegmentRow,
  SetTextRow,
} from './SetPrimitives.js';

export type AccessPolicySettingsScope = 'global' | 'workspace' | 'currentThread';

export interface AccessPolicyPageProps {
  locale: Locale;
  value: AccessPolicyConfig;
  scope: AccessPolicySettingsScope;
  currentWorkspaceAvailable?: boolean;
  currentWorkspaceRoot?: string;
  workspaceRoots?: string[];
  selectedWorkspaceRoot?: string;
  currentThreadAvailable: boolean;
  currentThreadId?: string;
  saving: boolean;
  notice: string;
  onScopeChange: (scope: AccessPolicySettingsScope) => void;
  onWorkspaceChange?: (workspaceRoot: string) => void;
  onChange: (value: AccessPolicyConfig) => void;
  onSave: () => void;
  onReload: () => void;
}

function text(locale: Locale, zh: string, en: string): string {
  return locale === 'zh' ? zh : en;
}

function modeLabel(mode: AccessPolicyConfig['mode'], locale: Locale): string {
  if (mode === 'chat') return text(locale, '对话', 'Chat');
  if (mode === 'danger_full_access') return text(locale, '完全访问', 'Full access');
  return text(locale, '工作区', 'Workspace');
}

function modeDescription(mode: AccessPolicyConfig['mode'], locale: Locale): string {
  if (mode === 'chat') return text(locale, '仅允许对话相关的有限操作', 'Limited actions for chat only');
  if (mode === 'danger_full_access') return text(locale, '可读写任意路径并执行命令', 'Can read/write any path and run commands');
  return text(locale, '限制在工作区目录内操作', 'Restrict operations to the workspace directory');
}

function defaultTargetForAccess(access: AccessKind): AccessTarget {
  if (access === 'network') return { kind: 'network', host: '' };
  if (access === 'command') return { kind: 'command', command: '' };
  if (access === 'tool_call') return { kind: 'tool', toolName: '' };
  return { kind: 'path', path: '' };
}

function targetValue(target: AccessTarget): string {
  if (target.kind === 'network') return target.host ?? '';
  if (target.kind === 'command') return target.command ?? '';
  if (target.kind === 'tool') return target.toolName ?? '';
  return target.path ?? '';
}

function targetFromValue(access: AccessKind, value: string): AccessTarget {
  if (access === 'network') return { kind: 'network', host: value };
  if (access === 'command') return { kind: 'command', command: value };
  if (access === 'tool_call') return { kind: 'tool', toolName: value };
  return { kind: 'path', path: value };
}

function ruleScope(scope: AccessPolicySettingsScope): AccessRuleScope {
  if (scope === 'currentThread') return 'thread';
  if (scope === 'workspace') return 'workspace';
  return 'global';
}

function scopeLabel(scope: AccessPolicySettingsScope, locale: Locale): string {
  if (scope === 'workspace') return text(locale, '当前工作区', 'Current workspace');
  if (scope === 'currentThread') return text(locale, '当前线程', 'Current thread');
  return text(locale, '全局规则', 'Global rules');
}

export function AccessPolicyPage({
  locale,
  value,
  scope,
  currentWorkspaceAvailable = false,
  currentWorkspaceRoot,
  workspaceRoots = [],
  selectedWorkspaceRoot = currentWorkspaceRoot ?? '',
  currentThreadAvailable,
  currentThreadId,
  saving,
  notice,
  onScopeChange,
  onWorkspaceChange,
  onChange,
  onSave,
  onReload,
}: AccessPolicyPageProps) {
  const persistentRules = value.persistentRules ?? [];

  function patchPolicy(patch: Partial<AccessPolicyConfig>) {
    onChange({
      ...value,
      ...patch,
      temporaryGrants: [],
    });
  }

  function patchRule(index: number, patch: Partial<AccessRule>) {
    patchPolicy({
      persistentRules: persistentRules.map((rule, ruleIndex) => (ruleIndex === index ? { ...rule, ...patch } : rule)),
    });
  }

  function addRule() {
    const now = new Date().toISOString();
    const access: AccessKind = 'read';
    patchPolicy({
      persistentRules: [
        ...persistentRules,
        {
          id: `rule_${Date.now()}`,
          effect: 'allow',
          access,
          target: defaultTargetForAccess(access),
          scope: ruleScope(scope),
          ...(scope === 'workspace' && currentWorkspaceRoot ? { workspaceRoot: currentWorkspaceRoot } : {}),
          ...(scope === 'currentThread' && currentThreadId ? { threadId: currentThreadId } : {}),
          createdAt: now,
          updatedAt: now,
        },
      ],
    });
  }

  function removeRule(index: number) {
    patchPolicy({ persistentRules: persistentRules.filter((_, ruleIndex) => ruleIndex !== index) });
  }

  const scopeSub = scope === 'workspace' && currentWorkspaceRoot
    ? `${scopeLabel(scope, locale)} · ${currentWorkspaceRoot}`
    : `${scopeLabel(scope, locale)}`;

  return (
    <section className="setMain" id="settings-access">
      <SettingsPageHeader
        title={text(locale, '权限', '权限')}
        hint={text(locale, '规则范围 · 工作模式 · 命令权限', '规则范围 · 工作模式 · 命令权限')}
      />
      <div className="setMainScroll">
        <SetGroup title={text(locale, '规则范围', 'Rule scope')} iconPath="M4 12h16">
          <SetSegmentRow
            label={text(locale, '规则范围', 'Rule scope')}
            sub={text(locale, '当前生效：', 'Active: ') + scopeSub}
            value={scope}
            ariaLabel={text(locale, '规则范围', 'Rule scope')}
            options={[
              { value: 'global', label: text(locale, '全局规则', 'Global rules') },
              { value: 'workspace', label: text(locale, '当前工作区', 'Current workspace') },
              { value: 'currentThread', label: text(locale, '当前线程', 'Current thread') },
            ]}
            onChange={(next) => {
              if (next === 'workspace' && !currentWorkspaceAvailable) return;
              if (next === 'currentThread' && !currentThreadAvailable) return;
              onScopeChange(next as AccessPolicySettingsScope);
            }}
          />
          {scope === 'workspace' ? (
            workspaceRoots.length > 0 ? (
              <SetRow label={text(locale, '工作区', 'Workspace')}>
                <select
                  className="setField setField--sel"
                  aria-label={text(locale, '工作区', 'Workspace')}
                  value={selectedWorkspaceRoot}
                  onChange={(event) => onWorkspaceChange?.(event.target.value)}
                >
                  {workspaceRoots.map((root) => (
                    <option key={root} value={root}>{root}</option>
                  ))}
                </select>
              </SetRow>
            ) : (
              <SetRow label={text(locale, '工作区', 'Workspace')}>
                <span className="setRowNote">{text(locale, '暂无可用工作区', 'No workspace available')}</span>
              </SetRow>
            )
          ) : null}
        </SetGroup>

        <SetGroup title={text(locale, '工作模式', 'Work mode')} iconPath="M12 3l8 4v5c0 5-3.5 8.5-8 9-4.5-.5-8-4-8-9V7Z">
          <SetSegmentRow
            label={text(locale, '工作模式', 'Work mode')}
            sub={modeDescription(value.mode, locale)}
            value={value.mode}
            ariaLabel={text(locale, '工作模式', 'Work mode')}
            options={[
              { value: 'chat', label: text(locale, '对话', 'Chat') },
              { value: 'workspace', label: text(locale, '工作区', 'Workspace') },
              { value: 'danger_full_access', label: text(locale, '完全访问', 'Full access') },
            ]}
            onChange={(next) => patchPolicy({ mode: next as AccessPolicyConfig['mode'] })}
          />
        </SetGroup>

        <SetGroup
          title={text(locale, '持久规则', 'Persistent rules')}
          meta={persistentRules.length > 0 ? String(persistentRules.length) : undefined}
          iconPath="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 2v3M12 19v3M2 12h3M19 12h3"
        >
          {persistentRules.length === 0 ? (
            <SetNote>{text(locale, '暂无规则', 'No rules')}</SetNote>
          ) : persistentRules.map((rule, index) => (
            <div className="setItem" key={`\${rule.id}:\${index}`}>
              <span className="setRuleId" title={rule.id}>{rule.id}</span>
              <span className="setRowCtl">
                <SetSegment
                  value={rule.effect}
                  ariaLabel={text(locale, '效果', 'Effect')}
                  options={[
                    { value: 'allow', label: text(locale, '允许', 'Allow') },
                    { value: 'deny', label: text(locale, '禁止', 'Deny') },
                  ]}
                  onChange={(next) => patchRule(index, { effect: next as AccessRule['effect'] })}
                />
                <SetSegment
                  value={rule.access}
                  ariaLabel={text(locale, '权限', 'Access')}
                  options={[
                    { value: 'read', label: text(locale, '读取', 'Read') },
                    { value: 'write', label: text(locale, '改写', 'Write') },
                    { value: 'command', label: text(locale, '命令', 'Command') },
                    { value: 'network', label: text(locale, '网络', 'Network') },
                    { value: 'tool_call', label: text(locale, '工具', 'Tool') },
                  ]}
                  onChange={(next) => {
                    const access = next as AccessKind;
                    patchRule(index, { access, target: defaultTargetForAccess(access) });
                  }}
                />
                <input
                  className="setField setField--n"
                  style={{ width: '150px', textAlign: 'left' }}
                  aria-label={text(locale, '目标', 'Target')}
                  value={targetValue(rule.target)}
                  onChange={(event) => patchRule(index, { target: targetFromValue(rule.access, event.target.value) })}
                  placeholder={rule.access === 'network' ? 'api.example.com' : rule.access === 'command' ? 'git status' : 'E:\\langchain\\dexin-agent'}
                />
                <SetIconButton
                  label={text(locale, '删除规则', 'Delete rule')}
                  path="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"
                  onClick={() => removeRule(index)}
                />
              </span>
            </div>
          ))}
          <SetActions>
            <SetGhostButton
              label={text(locale, '新增规则', 'Add rule')}
              onClick={addRule}
            />
          </SetActions>
        </SetGroup>

        {notice ? <SetNote>{notice}</SetNote> : null}

        <SetActions>
          <SetGhostButton label={text(locale, '重新载入', 'Reload')} onClick={onReload} disabled={saving} />
          <SetGhostButton
            label={saving
              ? text(locale, '保存中…', 'Saving…')
              : text(locale, '保存', 'Save')}
            onClick={onSave}
            disabled={saving}
          />
        </SetActions>
      </div>
    </section>
  );
}
