/**
 * 权限设置的动作层：只管「新对话的默认权限」这一件事。
 *
 * 用户原话：「它只需要一个开关，权限在新对话的默认模式。」
 * —— 之前权限页是三选一（只读 / 工作区 / 完全解放）+ 一段「生效范围」说明，
 * 而且写的是**当前对话**的线程级策略。用户要的是两态开关，写**全局默认**。
 *
 * 为什么必须一次写两处：
 * 服务端 `resolveConfig` 里 `permissions` 会覆盖 `accessPolicy.mode`
 * （read_only → chat，danger_full_access → danger_full_access，
 * workspace 才轮到 accessPolicy.mode 说话）。分两次 PATCH 会互相打架：
 * 先写 permissions=danger_full_access 再写 accessPolicy.mode=workspace，
 * 第二步会被第一步顶回 danger_full_access。所以两者必须同批落盘。
 *
 * 为什么还要写 ACCESS_POLICY_KEY：
 * 服务端 `getGlobalAccessPolicy()` 优先读 `ACCESS_POLICY_KEY`，
 * 兜底才读默认 run config。只 PATCH /api/settings 的话这份索引会过期。
 *
 * — English: one switch, written as a global default so new chats inherit it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AccessPolicyConfig } from '@suanlizi/protocol';
import type { Locale, RunConfig } from '../../config/config.js';
import { RUN_CONFIG_STORAGE_KEY } from '../../config/config.js';
import { globalConfigRef } from '../chat/sessionRefs.js';
import { saveGlobalAccessPolicy, saveGlobalDefaults } from './settingsClient.js';

export type AccessMode = AccessPolicyConfig['mode'];

export interface UseAccessPolicyActionsInput {
  config: RunConfig;
  locale: Locale;
  setConfig: (next: RunConfig | ((current: RunConfig) => RunConfig)) => void;
}

export interface UseAccessPolicyActionsResult {
  /** 当前全局默认权限策略。 */
  value: AccessPolicyConfig;
  saving: boolean;
  notice: string;
  /** 重新读一次全局配置（设置面板切到权限页时调）。 */
  reload: () => void;
  /** 切换默认权限模式。 */
  changeMode: (mode: AccessMode) => Promise<void>;
}

/** 从运行配置里取出全局权限策略（拿不到就退回工作区模式）。 */
export function accessPolicyFromConfig(config: RunConfig): AccessPolicyConfig {
  const mode: AccessMode = config.accessPolicy?.mode
    ?? (config.permissions === 'read_only'
      ? 'chat'
      : config.permissions === 'danger_full_access'
        ? 'danger_full_access'
        : 'workspace');
  return {
    mode,
    workspaceRoot: config.accessPolicy?.workspaceRoot || config.workspaceRoot || '',
    persistentRules: config.accessPolicy?.persistentRules ?? [],
    temporaryGrants: [],
  };
}

export function useAccessPolicyActions({
  config,
  locale,
  setConfig,
}: UseAccessPolicyActionsInput): UseAccessPolicyActionsResult {
  const [value, setValue] = useState<AccessPolicyConfig>(() => accessPolicyFromConfig(config));
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  /* 最新配置放 ref 里：reload 要保持引用稳定，否则设置页一进权限页
     就会跟着每次 config 变动反复重置开关状态和提示文案。
     — English: keep reload stable; a changing dependency would reset the switch. */
  const configRef = useRef(config);
  configRef.current = config;

  const reload = useCallback(() => {
    setNotice('');
    setValue(accessPolicyFromConfig(configRef.current));
  }, []);

  /* 配置从服务端回流时（开关已落盘、随后 hydrate 到新值）同步一次，
     但不能覆盖用户正在操作的中间态 —— 只在值真的不同时才写。
     — English: follow the config when it settles, but never fight the user. */
  useEffect(() => {
    const incoming = accessPolicyFromConfig(config);
    setValue((current) => (current.mode === incoming.mode ? current : incoming));
  }, [config]);

  const changeMode = useCallback(async (mode: AccessMode) => {
    const current = accessPolicyFromConfig(configRef.current);
    const next: AccessPolicyConfig = { ...current, mode };
    /* permissions 与 accessPolicy.mode 必须一起改，否则服务端 resolveConfig
       会用旧的 permissions 把新 mode 顶掉。 — English: both fields travel together. */
    const permissions = mode === 'danger_full_access' ? 'danger_full_access' : 'workspace';
    setValue(next);
    setSaving(true);
    setNotice('');
    try {
      await saveGlobalDefaults({ permissions, accessPolicy: next });
      const saved = await saveGlobalAccessPolicy(next);
      const settled: AccessPolicyConfig = saved ?? next;
      /* 全局快照：新对话从这里起手（runtimeConfigPayload(globalConfigRef.current)），
         所以必须同步写进去并落 localStorage，不能只改 React state。
         — English: new chats read the global snapshot, so update it too. */
      const nextGlobal: RunConfig = {
        ...globalConfigRef.current,
        permissions,
        accessPolicy: settled,
      };
      globalConfigRef.current = nextGlobal;
      try {
        window.localStorage.setItem(RUN_CONFIG_STORAGE_KEY, JSON.stringify(nextGlobal));
      } catch {
        /* 存不下也不影响本次会话：服务端已经是新的了。 */
      }
      setConfig((current) => ({ ...current, permissions, accessPolicy: settled }));
      setValue(settled);
      setNotice(locale === 'zh' ? '已保存，新建对话时生效。' : 'Saved; applies to new chats.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error));
      /* 写失败就把界面退回原值，别让开关显示成一个没生效的状态。 */
      setValue(accessPolicyFromConfig(configRef.current));
    } finally {
      setSaving(false);
    }
  }, [locale, setConfig]);

  return { value, saving, notice, reload, changeMode };
}
