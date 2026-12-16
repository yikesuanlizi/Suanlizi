/**
 * 模型 / 提供商 / MCP 状态相关动作（从 App 迁出）。
 *
 * 输入沿用原 App 内已有的 state setter、ref 和回调；请求路径、错误文案与
 * 状态更新顺序保持不变。
 */
import { useCallback } from 'react';
import { RUN_CONFIG_STORAGE_KEY, type RunConfig } from '../../config/config.js';
import { defaultConfig } from '../../config/defaults.js';
import { saveGlobalDefaults } from './settingsClient.js';
import { contextTokensForSelectedModel } from '../../api/modelContextReferencesClient.js';
import { patchThreadConfigOverrides, type ThreadConfigOverrides } from '../../api/threadConfigClient.js';
import { parseApiErrorMessage, parseProviderEnvVarSaveFailure } from '@suanlizi/app-core';
import type { AppDialogState } from '../../components/Dialogs.js';
import type { EventDraft } from '../chat/threadView.js';
import { globalConfigRef, threadIdRef } from '../chat/sessionRefs.js';
import { t } from '../../shared/i18n.js';
import type { ApiKeyState, McpServerStatus, ModelPreset, ProviderEntry } from '../../shared/types.js';
import type { Locale } from '../../config/config.js';

type SetState<T> = (next: T | ((current: T) => T)) => void;
type TextDialogRequest = (
  options: Omit<Extract<AppDialogState, { kind: 'text' }>, 'kind' | 'resolve'>,
) => Promise<string | null>;

export type UseModelActionsInput = {
  config: RunConfig;
  locale: Locale;
  setConfig: SetState<RunConfig>;
  setProviders: SetState<ProviderEntry[]>;
  setKeyStates: SetState<ApiKeyState[]>;
  setModelPresets: SetState<ModelPreset[]>;
  setMcpStatuses: SetState<McpServerStatus[]>;
  currentModelConfigRef: { current: RunConfig };
  modelSelectionRef: { current: number };
  addEvent: (event: EventDraft) => void;
  requestTextDialog: TextDialogRequest;
};

export function useModelActions(input: UseModelActionsInput) {
  const {
    config,
    locale,
    setConfig,
    setProviders,
    setKeyStates,
    setModelPresets,
    setMcpStatuses,
    currentModelConfigRef,
    modelSelectionRef,
    addEvent,
    requestTextDialog,
  } = input;

  const refreshProviders = useCallback(async () => {
    const [providerResponse, keyResponse] = await Promise.all([
      fetch('/api/providers'),
      fetch('/api/keys'),
    ]);
    if (providerResponse.ok) {
      const data = (await providerResponse.json()) as { providers?: ProviderEntry[] };
      setProviders(data.providers ?? []);
    }
    if (keyResponse.ok) {
      const data = (await keyResponse.json()) as { keys?: ApiKeyState[] };
      setKeyStates(data.keys ?? []);
    }
  }, [setKeyStates, setProviders]);

  // P2.3 单独刷新 keyStates：保存 preset 后用于 server truth reconcile
  const refreshKeyStates = useCallback(async () => {
    const response = await fetch('/api/keys');
    if (!response.ok) return;
    const data = (await response.json()) as { keys?: ApiKeyState[] };
    setKeyStates(data.keys ?? []);
  }, [setKeyStates]);

  const refreshModelPresets = useCallback(async () => {
    const response = await fetch('/api/model-presets');
    if (!response.ok) return;
    const data = (await response.json()) as { presets?: ModelPreset[] };
    setModelPresets(data.presets ?? []);
  }, [setModelPresets]);

  const refreshMcpStatus = useCallback(async (detail: 'light' | 'full' = 'light') => {
    try {
      const response = await fetch(detail === 'full' ? '/api/mcp/status?detail=full' : '/api/mcp/status');
      if (!response.ok) return;
      const data = (await response.json()) as { servers?: McpServerStatus[] };
      setMcpStatuses(data.servers ?? []);
    } catch (error) {
      addEvent({
        kind: 'error',
        title: locale === 'zh' ? 'MCP 状态刷新失败' : 'MCP status refresh failed',
        detail: error instanceof Error ? error.message : String(error),
        tone: 'danger',
      });
    }
  }, [addEvent, locale, setMcpStatuses]);

  async function saveThreadModelOverrides(overrides: ThreadConfigOverrides): Promise<void> {
    const targetThreadId = threadIdRef.current;
    if (!targetThreadId) return;
    try {
      const persisted = await patchThreadConfigOverrides(targetThreadId, overrides);
      if (threadIdRef.current !== targetThreadId) return;
      setConfig((current) => ({ ...current, ...persisted }));
    } catch (error) {
      addEvent({
        kind: 'error',
        title: locale === 'zh' ? '对话配置保存失败' : 'Thread setting save failed',
        detail: error instanceof Error ? error.message : String(error),
        tone: 'warning',
      });
    }
  }

  async function requestModelPresetName(defaultName: string): Promise<string | null> {
    const name = await requestTextDialog({
      title: t(locale, 'saveModelPreset'),
      value: defaultName,
      actionLabel: t(locale, 'save'),
      cancelLabel: t(locale, 'cancel'),
    });
    if (name === null) return null;
    return name.trim() || defaultName;
  }

  async function saveModelPreset(name: string, presetConfig: ModelPreset['config'], presetId?: string): Promise<ModelPreset> {
    const response = await fetch('/api/model-presets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...(presetId ? { id: presetId } : {}), name, config: presetConfig }),
    });
    if (!response.ok) throw new Error('Model preset save failed');
    const data = (await response.json()) as { preset?: ModelPreset; presets?: ModelPreset[] };
    if (!data.preset?.id) throw new Error('Model preset save response missing preset id');
    setModelPresets(data.presets ?? []);
    return data.preset;
  }

  async function recoverDeletedModel(providerId: string, model: string | null, remaining: ModelPreset[]): Promise<void> {
    const matches = (value: RunConfig) => value.provider === providerId && (model === null || value.model === model);
    const currentAffected = matches(config);
    const globalAffected = matches(globalConfigRef.current);
    if (!currentAffected && !globalAffected) return;
    const fallback = remaining[0]?.config ?? defaultConfig;
    const patch: ThreadConfigOverrides = {
      provider: fallback.provider,
      model: fallback.model,
      baseUrl: fallback.baseUrl,
      modelContextTokens: fallback.modelContextTokens,
      modelMaxOutputTokens: fallback.modelMaxOutputTokens,
    };
    if (globalAffected) {
      await saveGlobalDefaults(patch);
      const nextGlobal = { ...globalConfigRef.current, ...patch };
      globalConfigRef.current = nextGlobal;
      localStorage.setItem(RUN_CONFIG_STORAGE_KEY, JSON.stringify(nextGlobal));
    }
    if (currentAffected) {
      setConfig((current) => ({ ...current, ...patch }));
      await saveThreadModelOverrides(patch);
    }
  }

  async function deleteModelPreset(presetId: string): Promise<void> {
    const response = await fetch(`/api/model-presets/${encodeURIComponent(presetId)}`, {
      method: 'DELETE',
    });
    if (!response.ok) throw new Error('Model preset delete failed');
    const data = (await response.json()) as { presets?: ModelPreset[]; providers?: ProviderEntry[] };
    setModelPresets(data.presets ?? []);
    if (data.providers) setProviders(data.providers);
  }

  async function deleteCustomProvider(providerId: string): Promise<void> {
    const response = await fetch('/api/providers/' + encodeURIComponent(providerId), { method: 'DELETE' });
    if (!response.ok) {
      // 透出后端真实原因（如 404 孤儿厂商），不要把所有失败压成固定文案。
      const payload = await response.json().catch(() => undefined);
      throw new Error(parseApiErrorMessage(payload, locale === 'zh' ? '删除厂商失败' : 'Provider delete failed', locale));
    }
    const data = (await response.json()) as { providers?: ProviderEntry[]; presets?: ModelPreset[] };
    setProviders(data.providers ?? []);
    setModelPresets(data.presets ?? []);
  }

  function applyModelPreset(preset: ModelPreset) {
    const selection = ++modelSelectionRef.current;
    const patch: ThreadConfigOverrides = {
      provider: preset.config.provider,
      model: preset.config.model,
      baseUrl: preset.config.baseUrl,
      modelContextTokens: preset.config.modelContextTokens,
      modelMaxOutputTokens: preset.config.modelMaxOutputTokens,
    };
    currentModelConfigRef.current = { ...currentModelConfigRef.current, ...patch };
    setConfig((current) => ({ ...current, ...patch }));
    if (patch.modelContextTokens !== undefined) {
      void saveThreadModelOverrides(patch);
      return;
    }
    // 无显式长度的旧预设：先尝试服务端，再从独立参考列表复制一次。
    void contextTokensForSelectedModel(preset.config).then((contextTokens) => {
      const latest = currentModelConfigRef.current;
      if (selection !== modelSelectionRef.current
        || latest.provider !== patch.provider || latest.model !== patch.model || latest.baseUrl !== patch.baseUrl
        || latest.modelContextTokens !== undefined) return;
      const assigned = { ...patch, modelContextTokens: contextTokens };
      currentModelConfigRef.current = { ...latest, ...assigned };
      setConfig((current) => current.provider === patch.provider && current.model === patch.model && current.baseUrl === patch.baseUrl
        ? { ...current, ...assigned } : current);
      void saveThreadModelOverrides(assigned);
    });
  }

  async function saveProviderKey(providerId: string, apiKey: string) {
    const response = await fetch(`/api/keys/${providerId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey }),
    });
    if (response.ok) {
      const data = (await response.json()) as { keys?: ApiKeyState[] };
      setKeyStates(data.keys ?? []);
    }
  }

  async function clearProviderKey(providerId: string) {
    const response = await fetch(`/api/keys/${providerId}`, { method: 'DELETE' });
    if (response.ok) {
      const data = (await response.json()) as { keys?: ApiKeyState[] };
      setKeyStates(data.keys ?? []);
    }
  }

  async function saveProviderEnvVar(providerId: string, envVar: string) {
    const response = await fetch(`/api/keys/${encodeURIComponent(providerId)}/env-var`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ envVar }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      const reason = parseProviderEnvVarSaveFailure(detail);
      throw new Error(reason ? `Provider env var save failed: ${reason}` : 'Provider env var save failed');
    }
    if (response.ok) {
      const data = (await response.json()) as { keys?: ApiKeyState[] };
      setKeyStates(data.keys ?? []);
    }
  }

  function saveGlobalModelConfig(nextConfig: RunConfig): void {
    const currentGlobal = globalConfigRef.current;
    const nextGlobal: RunConfig = {
      ...currentGlobal,
      provider: nextConfig.provider,
      model: nextConfig.model,
      baseUrl: nextConfig.baseUrl,
      modelContextTokens: nextConfig.modelContextTokens,
      modelMaxOutputTokens: nextConfig.modelMaxOutputTokens,
    };
    globalConfigRef.current = nextGlobal;
    localStorage.setItem(RUN_CONFIG_STORAGE_KEY, JSON.stringify(nextGlobal));
    setConfig(nextGlobal);
  }

  return {
    refreshProviders,
    refreshKeyStates,
    refreshModelPresets,
    refreshMcpStatus,
    requestModelPresetName,
    saveModelPreset,
    recoverDeletedModel,
    deleteModelPreset,
    deleteCustomProvider,
    applyModelPreset,
    saveProviderKey,
    clearProviderKey,
    saveProviderEnvVar,
    saveThreadModelOverrides,
    saveGlobalModelConfig,
  };
}
