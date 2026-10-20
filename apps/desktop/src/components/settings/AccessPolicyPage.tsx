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
  SetSegmentRow,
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

function kindLabel(access: AccessKind, locale: Locale): string {
  if (access === 'read') return text(locale, '读取', 'Read');
  if (access === 'write') return text(locale, '改写', 'Write');
  if (access === 'command') return text(locale, '命令', 'Command');
  if (access === 'network') return text(locale, '网络', 'Network');
  return text(locale, '工具', 'Tool');
}

function kindPlaceholder(access: AccessKind, locale: Locale): string {
  if (access === 'network') return text(locale, '主机名', 'host');
  if (access === 'command') return text(locale, '命令前缀', 'command');
  if (access === 'tool_call') return text(locale, '工具名', 'tool name');
  return text(locale, '路径', 'path');
}

const ACCESS_KINDS: AccessKind[] = ['read', 'write', 'command', 'network', 'tool_call'];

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

  function addRule(access: AccessKind) {
    const now = new Date().toISOString();
    patchPolicy({
      persistentRules: [
        ...persistentRules,
        {
          id: `rule_${Date.now()}_${access}`,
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

  function toggleEffect(index: number, rule: AccessRule) {
    patchRule(index, { effect: rule.effect === 'allow' ? 'deny' : 'allow' });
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
          title={text(locale, '命令权限', 'Command permissions')}
          meta={persistentRules.length > 0 ? String(persistentRules.length) : undefined}
          iconPath="M4 6h16M4 12h16M4 18h16"
        >
          {ACCESS_KINDS.map((kind) => {
            const kindRules = persistentRules
              .map((rule, index) => ({ rule, index }))
              .filter((entry) => entry.rule.access === kind);
            const allowed = kindRules.filter((entry) => entry.rule.effect === 'allow');
            const denied = kindRules.filter((entry) => entry.rule.effect !== 'allow');
            return (
              <div className="permCat" key={kind}>
                <div className="permCatHead">
                  <span>{kindLabel(kind, locale)}</span>
                  <SetIconButton
                    label={text(locale, '新增规则', 'Add rule')}
                    path="M12 5v14M5 12h14"
                    onClick={() => addRule(kind)}
                  />
                </div>
                <div className="permCols">
                  <div className="permCol">
                    <h4>{text(locale, '允许', 'Allow')}</h4>
                    {allowed.map((entry) => (
                      <span className="permItemWrap" key={`${entry.rule.id}:${entry.index}`}>
                        <span className="permItem">
                          <input
                            className="permItemInput"
                            value={targetValue(entry.rule.target)}
                            placeholder={kindPlaceholder(kind, locale)}
                            aria-label={text(locale, '规则目标', 'Rule target')}
                            onChange={(event) => patchRule(entry.index, {
                              target: targetFromValue(kind, event.target.value),
                            })}
                          />
                        </span>
                        <button
                          type="button"
                          className="permItemAct"
                          title={text(locale, '在允许与拒绝之间移动', 'Move between allow and deny')}
                          aria-label={text(locale, '在允许与拒绝之间移动', 'Move between allow and deny')}
                          onClick={() => toggleEffect(entry.index, entry.rule)}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h11l-3-3M17 17H6l3 3" /></svg>
                        </button>
                        <button
                          type="button"
                          className="permItemAct permItemAct--danger"
                          title={text(locale, '删除规则', 'Delete rule')}
                          aria-label={text(locale, '删除规则', 'Delete rule')}
                          onClick={() => removeRule(entry.index)}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13" /></svg>
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="permCol">
                    <h4>{text(locale, '拒绝', 'Deny')}</h4>
                    {denied.map((entry) => (
                      <span className="permItemWrap permItemWrap--no" key={`${entry.rule.id}:${entry.index}`}>
                        <span className="permItem permItem--no">
                          <input
                            className="permItemInput"
                            value={targetValue(entry.rule.target)}
                            placeholder={kindPlaceholder(kind, locale)}
                            aria-label={text(locale, '规则目标', 'Rule target')}
                            onChange={(event) => patchRule(entry.index, {
                              target: targetFromValue(kind, event.target.value),
                            })}
                          />
                        </span>
                        <button
                          type="button"
                          className="permItemAct"
                          title={text(locale, '在允许与拒绝之间移动', 'Move between allow and deny')}
                          aria-label={text(locale, '在允许与拒绝之间移动', 'Move between allow and deny')}
                          onClick={() => toggleEffect(entry.index, entry.rule)}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h11l-3-3M17 17H6l3 3" /></svg>
                        </button>
                        <button
                          type="button"
                          className="permItemAct permItemAct--danger"
                          title={text(locale, '删除规则', 'Delete rule')}
                          aria-label={text(locale, '删除规则', 'Delete rule')}
                          onClick={() => removeRule(entry.index)}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13" /></svg>
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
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
