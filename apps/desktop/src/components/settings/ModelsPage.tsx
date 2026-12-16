// 设置面板：模型页（provider、API key、model preset、env var）
// P3：三区卡片布局（预设管理 / 密钥状态 / 默认模型配置）
import React from 'react';
import { createPortal } from 'react-dom';
import type { Locale, SecretSource, RunConfig } from '../../config/config.js';
import { assignedModelContextTokens, isGuessedProviderIcon, matchingProviderTabFavicon, modelContextReferenceFor, validProviderIconUrl, type ModelContextReference, type ModelPresetConfig, type ProviderBrowserTab } from '@suanlizi/protocol';
import type { ApiKeyState, ModelPreset, ProviderEntry } from '../../shared/types.js';
import { t } from '../../shared/i18n.js';
import { Icon } from '../Icon.js';
import { DropdownSelect, type DropdownOption } from '../DropdownSelect.js';
import { ModelBrandIcon } from '../ModelBrandIcon.js';
import { ConfirmPanel } from './ConfirmPanel.js';
import { fetchModelContextReferences } from '../../api/modelContextReferencesClient.js';
import { fetchProviderModels } from '../../api/providerModelsClient.js';
import { mergeModelSuggestions } from '../../features/settings/modelSuggestions.js';
import { ModelContextReferencesPanel } from './ModelContextReferencesPanel.js';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import { SetNote, SetRow } from './SetPrimitives.js';
import { SectionHeader } from './SectionHeader.js';
import { modelPresetDisplayName, modelPresetMatchesRunConfig, normalizeModelConfigDraftForSettings, providerDropdownOptions, type ModelConfigDraft, type ModelPresetSaveResult } from './shared.js';

export interface ModelsPageProps {
  locale: Locale;
  config: RunConfig;
  modelConfigDraft: ModelConfigDraft;
  setModelConfigDraft: React.Dispatch<React.SetStateAction<ModelConfigDraft>>;
  providers: ProviderEntry[];
  keyStates: ApiKeyState[];
  modelPresets: ModelPreset[];
  deleteModelPreset: (presetId: string) => Promise<void>;
  deleteCustomProvider: (providerId: string) => Promise<void>;
  listProviderIconTabs: () => Promise<ProviderBrowserTab[]>;
  saveProviderIcon: (providerId: string, iconUrl: string) => Promise<void>;
  apiKeyDraft: string;
  setApiKeyDraft: React.Dispatch<React.SetStateAction<string>>;
  modelKeySource: SecretSource;
  setModelKeySource: React.Dispatch<React.SetStateAction<SecretSource>>;
  showSavedModelKey: boolean;
  setShowSavedModelKey: React.Dispatch<React.SetStateAction<boolean>>;
  modelKeyNotice: string;
  setModelKeyNotice: React.Dispatch<React.SetStateAction<string>>;
  hasSavedModelKey: boolean;
  hasConfiguredModelEnvVar: boolean;
  modelEnvVarDraft: string;
  setModelEnvVarDraft: React.Dispatch<React.SetStateAction<string>>;
  modelEnvVarOptions: string[];
  customProviderName: string;
  setCustomProviderName: React.Dispatch<React.SetStateAction<string>>;
  selectModelProviderDraft: (providerId: string) => void;
  loadModelPresetIntoDraft: (presetId: string) => void;
  selectPreset: (presetId: string) => Promise<void>;
  startNewModelPreset: () => void;
  handleSaveModelConfig: (presetId?: string, contextTokens?: number) => Promise<ModelPresetSaveResult | null>;
  resetModelDraft: (deleted?: { providerId: string; model?: string }) => void;
  handleSetCurrentModelConfig: (savedConfig: ModelPresetConfig) => Promise<boolean>;
  markDirty: (field: string, dirty: boolean) => void;
  dirtyFields: Record<string, boolean>;
}

function text(locale: Locale, zh: string, en: string): string {
  return locale === 'zh' ? zh : en;
}

/** 厂商折叠状态的存储键。 */
const COLLAPSED_PROVIDERS_STORAGE_KEY = 'suanlizi.settings.models.collapsedProviders';

/** 读回上次折叠的厂商集合；坏数据当没折叠，不让设置页打不开。 */
function loadCollapsedProviders(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(COLLAPSED_PROVIDERS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const next: Record<string, boolean> = {};
    for (const [providerId, collapsed] of Object.entries(parsed as Record<string, unknown>)) {
      if (collapsed === true) next[providerId] = true;
    }
    return next;
  } catch {
    return {};
  }
}

/** 写回折叠状态。localStorage 在隐私模式 / 受限环境可能抛错，静默忽略。 */
function saveCollapsedProviders(collapsedProviders: Record<string, boolean>): void {
  try {
    const onlyCollapsed: Record<string, boolean> = {};
    for (const [providerId, collapsed] of Object.entries(collapsedProviders)) {
      if (collapsed) onlyCollapsed[providerId] = true;
    }
    window.localStorage.setItem(COLLAPSED_PROVIDERS_STORAGE_KEY, JSON.stringify(onlyCollapsed));
  } catch {
    /* 存不下就当没存：折叠只是视图偏好，不该因此报错。 */
  }
}

function imageLoads(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const image = new Image();
    image.referrerPolicy = 'no-referrer';
    const timer = window.setTimeout(() => finish(false), 5000);
    function finish(loaded: boolean) {
      window.clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      resolve(loaded);
    }
    image.onload = () => finish(true);
    image.onerror = () => finish(false);
    image.src = url;
  });
}

export function ModelsPage({
  locale,
  config,
  modelConfigDraft,
  setModelConfigDraft,
  providers,
  keyStates,
  modelPresets,
  deleteModelPreset,
  deleteCustomProvider,
  listProviderIconTabs,
  saveProviderIcon,
  apiKeyDraft,
  setApiKeyDraft,
  modelKeySource,
  setModelKeySource,
  showSavedModelKey,
  setShowSavedModelKey,
  modelKeyNotice,
  setModelKeyNotice,
  hasSavedModelKey,
  hasConfiguredModelEnvVar,
  modelEnvVarDraft,
  setModelEnvVarDraft,
  modelEnvVarOptions,
  customProviderName,
  setCustomProviderName,
  selectModelProviderDraft,
  loadModelPresetIntoDraft,
  selectPreset,
  startNewModelPreset,
  handleSaveModelConfig,
  resetModelDraft,
  handleSetCurrentModelConfig,
  markDirty,
  dirtyFields,
}: ModelsPageProps) {
  const selectedProvider = providers.find((provider) => provider.id === modelConfigDraft.provider);
  const selectedKeyState = keyStates.find((state) => state.providerId === modelConfigDraft.provider);
  // 下拉框直接使用真实 provider id：已注册的自定义厂商显示自己的名字，
  // 只有选择通用项时才进入“新建自定义厂商”的状态。
  const providerSelectValue = modelConfigDraft.provider;
  const isNewCustomVendor = providerSelectValue === 'openai_compatible';
  const displayedCustomProviderName = customProviderName || (isNewCustomVendor ? '' : (selectedProvider?.name ?? ''));
  const matchedCurrentPreset = modelPresets.find((preset) => modelPresetMatchesRunConfig(preset, config));
  // 右栏小标题显示当前厂商及其模型数（原型 .setSubHead）。
  const activeProviderId = modelConfigDraft.provider.trim();
  const activeProviderModelCount = modelPresets.filter((preset) => preset.config.provider === activeProviderId).length;
  const activeProviderName = providers.find((item) => item.id === activeProviderId)?.name ?? activeProviderId;

  const groupedPresets = Array.from(modelPresets.reduce((groups, preset) => {
    const providerId = preset.config.provider;
    const existing = groups.get(providerId) ?? [];
    existing.push(preset);
    groups.set(providerId, existing);
    return groups;
  }, new Map<string, ModelPreset[]>()).entries()).map(([providerId, presets]) => ({ providerId, presets }));
  // 厂商分组可折叠：用户原话「模型为什么不能根据厂商折叠呢？」——
  // 左列按厂商分组，每组前面一个 ▸/▾，点它只收起该厂商下面的模型。
  // 折叠状态要跨会话保留：用户原话「这个折叠不是存储状态，我关了设置页面
  // 下次就重置展开了」—— 纯组件 state 活不过一次设置面板开关，
  // 所以落到 localStorage，按厂商 id 记「哪些收起了」。
  // — English: collapse state is persisted per provider id, so it survives
  //   closing and reopening the settings drawer.
  const [collapsedProviders, setCollapsedProviders] = React.useState<Record<string, boolean>>(() => loadCollapsedProviders());
  const isProviderCollapsed = (providerId: string) => collapsedProviders[providerId] === true;
  const toggleProviderCollapsed = (providerId: string) => {
    setCollapsedProviders((current) => ({ ...current, [providerId]: !current[providerId] }));
  };
  const allProvidersCollapsed = groupedPresets.length > 0
    && groupedPresets.every((group) => collapsedProviders[group.providerId] === true);
  const toggleAllProviders = () => {
    setCollapsedProviders((current) => {
      const next: Record<string, boolean> = {};
      if (allProvidersCollapsed) return next;
      for (const group of groupedPresets) next[group.providerId] = true;
      return next;
    });
  };
  // 写回存储：折叠是用户的长期偏好，改完立刻落盘，不等面板关闭。
  React.useEffect(() => {
    saveCollapsedProviders(collapsedProviders);
  }, [collapsedProviders]);
  const modelListId = React.useId();
  const availableProviders = providers.filter((provider) => !provider.id.startsWith('custom_') || modelPresets.some((preset) => preset.config.provider === provider.id));
  const presetModels = modelPresets.filter((preset) => preset.config.provider === modelConfigDraft.provider)
    .map((preset) => preset.config.model);
  const [providerModels, setProviderModels] = React.useState<{ provider: string; baseUrl: string; models: string[] } | null>(null);
  const [providerModelsError, setProviderModelsError] = React.useState(false);
  const [referenceEntries, setReferenceEntries] = React.useState<ModelContextReference[] | null>(null);
  const [referenceEditorOpen, setReferenceEditorOpen] = React.useState(false);
  const modelSuggestions = mergeModelSuggestions({
    presetModels,
    remoteModels: providerModels?.models,
    remoteReady: providerModels?.provider === modelConfigDraft.provider
      && providerModels?.baseUrl === modelConfigDraft.baseUrl && !providerModelsError,
  });
  React.useEffect(() => {
    const controller = new AbortController();
    void fetchModelContextReferences(controller.signal).then((entries) => {
      if (!controller.signal.aborted) setReferenceEntries(entries);
    }).catch(() => { /* 保持未加载：提交时重试读取，避免把离线内置值当成已保存列表。 */ });
    return () => controller.abort();
  }, []);
  const selectedReference = modelContextReferenceFor(referenceEntries ?? [], modelConfigDraft.model);
  const [deletingPresetId, setDeletingPresetId] = React.useState('');
  const [pendingDeletePreset, setPendingDeletePreset] = React.useState<ModelPreset | null>(null);
  const [pendingDeleteProvider, setPendingDeleteProvider] = React.useState<string | null>(null);
  const [busyAction, setBusyAction] = React.useState(false);
  const [iconEditorProvider, setIconEditorProvider] = React.useState<ProviderEntry | null>(null);
  const [iconDraft, setIconDraft] = React.useState('');
  const [iconTabs, setIconTabs] = React.useState<ProviderBrowserTab[]>([]);
  const [iconError, setIconError] = React.useState('');
  const [iconSaving, setIconSaving] = React.useState(false);
  const iconRequestRef = React.useRef(0);
  const iconSaveLockRef = React.useRef(false);
  // React state 在同一事件循环内不能可靠拦住双击；同步锁保证一次提交只有一条保存链。
  const submitLockRef = React.useRef(false);
  // 保存成功后记住 preset id；应用失败重试时更新原记录，不再新建重复项。
  const persistedPresetIdRef = React.useRef<string | undefined>(undefined);

  const envVarName = modelEnvVarDraft.trim() || selectedProvider?.apiKeyEnvVar || selectedKeyState?.envVar || '';
  const credentialStatus = modelKeySource === 'env'
    ? (!envVarName ? 'missing-name' : !hasConfiguredModelEnvVar ? 'missing-env' : 'ok')
    : (!hasSavedModelKey ? 'missing-key' : 'ok');

  function savedModelKeyPlaceholder() {
    if (!hasSavedModelKey) return locale === 'zh' ? '未保存密钥' : 'No saved key';
    if (showSavedModelKey) return selectedKeyState?.masked ?? (locale === 'zh' ? '已保存密钥' : 'Saved key');
    return '••••••••••••••••';
  }

  const providerDirty = dirtyFields.provider ? 'fieldDirty' : '';
  const modelDirty = dirtyFields.model ? 'fieldDirty' : '';
  const baseUrlDirty = dirtyFields.baseUrl ? 'fieldDirty' : '';
  const envVarDirty = dirtyFields.modelEnvVar ? 'fieldDirty' : '';

  // 模型只有“新建/编辑/删除”；面板关闭不会自动保存，也没有草稿回写链。
  const [isCreating, setIsCreating] = React.useState(false);
  const [editingPresetId, setEditingPresetId] = React.useState<string | null>(null);
  const panelOpen = isCreating || editingPresetId !== null;
  const contextProbeKey = JSON.stringify([
    modelConfigDraft.provider.trim(), modelConfigDraft.model.trim(), modelConfigDraft.baseUrl.trim(),
  ]);
  const [contextInputDraft, setContextInputDraft] = React.useState<string | null>(null);
  const [contextProbe, setContextProbe] = React.useState<{
    key: string; contextTokens?: number; source?: 'server' | 'model' | 'unavailable'; pending: boolean;
  } | null>(null);
  React.useEffect(() => {
    if (!panelOpen || !modelConfigDraft.provider.trim() || !modelConfigDraft.model.trim()) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setContextProbe({ key: contextProbeKey, pending: true });
      const timeout = window.setTimeout(() => controller.abort(), 12_000);
      void fetch('/api/model-capabilities', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: modelConfigDraft.provider.trim(), model: modelConfigDraft.model.trim(), baseUrl: modelConfigDraft.baseUrl.trim() }),
        signal: controller.signal,
      }).then(async (response) => {
        if (!response.ok) throw new Error('probe failed');
        return response.json() as Promise<{ contextTokens?: number; source?: 'server' | 'model' | 'unavailable' }>;
      }).then((result) => {
        if (!controller.signal.aborted) setContextProbe({ key: contextProbeKey, contextTokens: result.contextTokens, source: result.source, pending: false });
      }).catch(() => {
        if (!controller.signal.aborted) setContextProbe({ key: contextProbeKey, source: 'unavailable', pending: false });
      }).finally(() => window.clearTimeout(timeout));
    }, 350);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [panelOpen, contextProbeKey]);
  const activeContextProbe = contextProbe?.key === contextProbeKey ? contextProbe : null;
  const probeContextTokens = activeContextProbe?.source === 'server' || activeContextProbe?.source === 'model'
    ? activeContextProbe.contextTokens : undefined;
  const displayedContextTokens = modelConfigDraft.modelContextTokens ?? probeContextTokens ?? selectedReference?.contextTokens;

  React.useEffect(() => {
    if (!panelOpen || !modelConfigDraft.provider.trim()) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setProviderModels(null);
      setProviderModelsError(false);
      fetchProviderModels({
        provider: modelConfigDraft.provider,
        baseUrl: modelConfigDraft.baseUrl,
      }, controller.signal).then((result) => {
        if (!controller.signal.aborted) {
          setProviderModels({ provider: result.provider, baseUrl: modelConfigDraft.baseUrl, models: result.models });
        }
      }).catch(() => {
        if (!controller.signal.aborted) setProviderModelsError(true);
      });
    }, 350);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [panelOpen, modelConfigDraft.provider, modelConfigDraft.baseUrl]);


  function beginCreate(providerId?: string) {
    if (submitLockRef.current) return;
    persistedPresetIdRef.current = undefined;
    setContextProbe(null);
    setContextInputDraft(null);
    setIsCreating(true);
    setEditingPresetId(null);
    setCustomProviderName('');
    setModelKeyNotice('');
    startNewModelPreset();
    if (providerId) {
      selectModelProviderDraft(providerId);
      const provider = providers.find((item) => item.id === providerId);
      setModelConfigDraft((current) => ({ ...current, provider: providerId, model: '', baseUrl: provider?.baseUrl ?? '', modelContextTokens: undefined }));
    }
  }

  function beginEdit(preset: ModelPreset) {
    if (submitLockRef.current) return;
    persistedPresetIdRef.current = preset.id;
    setContextProbe(null);
    setContextInputDraft(null);
    setIsCreating(false);
    setEditingPresetId(preset.id);
    loadModelPresetIntoDraft(preset.id);
    setModelKeyNotice('');
  }

  function closePanel(force = false) {
    if (!force && submitLockRef.current) return;
    setIsCreating(false);
    setEditingPresetId(null);
    setContextInputDraft(null);
    persistedPresetIdRef.current = undefined;
    setModelKeyNotice('');
  }

  async function submitPanel() {
    if (submitLockRef.current || busyAction) return;
    if (!modelConfigDraft.provider.trim() || !modelConfigDraft.model.trim()) {
      setModelKeyNotice(locale === 'zh' ? '请填写模型提供方与模型名称。' : 'Provider and model are required.');
      return;
    }
    if (modelConfigDraft.modelContextTokens !== undefined
      && (!Number.isSafeInteger(modelConfigDraft.modelContextTokens) || modelConfigDraft.modelContextTokens < 1 || modelConfigDraft.modelContextTokens > 100_000_000)) {
      setModelKeyNotice(locale === 'zh' ? '上下文长度必须是 1 至 100000000 的整数。' : 'Context length must be an integer from 1 to 100000000.');
      return;
    }
    if (isNewCustomVendor && !customProviderName.trim()) {
      setModelKeyNotice(locale === 'zh' ? '请填写厂商名称。' : 'Vendor name is required.');
      return;
    }
    submitLockRef.current = true;
    setBusyAction(true);
    try {
      let probe = activeContextProbe?.pending ? null : activeContextProbe;
      if (!modelConfigDraft.modelContextTokens && !probe) {
        try {
          const response = await fetch('/api/model-capabilities', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provider: modelConfigDraft.provider.trim(), model: modelConfigDraft.model.trim(), baseUrl: modelConfigDraft.baseUrl.trim() }),
            signal: AbortSignal.timeout(12_000),
          });
          if (response.ok) probe = await response.json() as typeof activeContextProbe;
        } catch { /* 端点不可用时只允许显式参考或手动配置，不猜测模型上限。 */ }
      }
      let references = referenceEntries;
      if (references === null) {
        try { references = await fetchModelContextReferences(); setReferenceEntries(references); }
        catch { references = []; }
      }
      const assignedContext = assignedModelContextTokens({
        model: modelConfigDraft.model, configured: modelConfigDraft.modelContextTokens,
        probe: probe ?? undefined, references,
      });
      const saved = await handleSaveModelConfig(persistedPresetIdRef.current, assignedContext);
      if (!saved) return;
      if (saved.id) persistedPresetIdRef.current = saved.id;
      const applied = await handleSetCurrentModelConfig(saved.config);
      if (applied) closePanel(true);
    } catch (error) {
      setModelKeyNotice(error instanceof Error ? error.message : String(error));
    } finally {
      setBusyAction(false);
      submitLockRef.current = false;
    }
  }

  async function handleDeletePreset() {
    if (!pendingDeletePreset) return;
    try {
      setDeletingPresetId(pendingDeletePreset.id);
      await deleteModelPreset(pendingDeletePreset.id);
      // 删除后回落到仍然存在的预设或当前生效配置，绝不留下半截状态。
      const remaining = modelPresets.filter((preset) => preset.id !== pendingDeletePreset.id);
      const fallback = remaining.find((preset) => modelPresetMatchesRunConfig(preset, config)) ?? remaining[0];
      if (fallback) loadModelPresetIntoDraft(fallback.id);
      else resetModelDraft({ providerId: pendingDeletePreset.config.provider, model: pendingDeletePreset.config.model });
      setPendingDeletePreset(null);
    } catch (error) {
      setModelKeyNotice(error instanceof Error ? error.message : String(error));
    } finally {
      setDeletingPresetId('');
    }
  }
  async function handleDeleteProvider() {
    if (!pendingDeleteProvider) return;
    setBusyAction(true);
    try {
      await deleteCustomProvider(pendingDeleteProvider);
      if (modelConfigDraft.provider === pendingDeleteProvider) resetModelDraft({ providerId: pendingDeleteProvider });
      setPendingDeleteProvider(null);
    } catch (error) {
      setModelKeyNotice(error instanceof Error ? error.message : String(error));
    } finally {
      setBusyAction(false);
    }
  }

  async function openIconEditor(provider: ProviderEntry) {
    const request = ++iconRequestRef.current;
    setIconEditorProvider(provider);
    setIconDraft(provider.iconUrl ?? '');
    setIconTabs([]);
    setIconError('');
    try {
      const tabs = await listProviderIconTabs();
      if (request !== iconRequestRef.current) return;
      setIconTabs(tabs);
      // 匹配 API 站点的 Tab 可以预填；跨站点图标必须由用户亲自点击选择。
      if (!provider.iconUrl || isGuessedProviderIcon(provider.baseUrl, provider.iconUrl)) {
        const matched = matchingProviderTabFavicon(provider.baseUrl, tabs);
        if (matched) setIconDraft(matched);
      }
    } catch {
      if (request === iconRequestRef.current) setIconError(locale === 'zh' ? '读取浏览器 Tab 失败，可手动填写图标地址。' : 'Could not read browser tabs. Enter an icon URL.');
    }
  }

  function closeIconEditor() {
    ++iconRequestRef.current;
    setIconEditorProvider(null);
  }

  async function submitIcon() {
    if (!iconEditorProvider || iconSaveLockRef.current) return;
    const url = iconDraft.trim();
    if (url && !validProviderIconUrl(url)) {
      setIconError(locale === 'zh' ? '请输入 HTTPS 图片地址或受支持的图片 data URL。' : 'Enter an HTTPS image URL or a supported image data URL.');
      return;
    }
    iconSaveLockRef.current = true;
    setIconSaving(true);
    setIconError('');
    try {
      if (url && !(await imageLoads(url))) {
        setIconError(locale === 'zh' ? '图标无法加载，请填写网页实际使用的图标地址。' : 'Icon cannot be loaded. Enter the URL used by the website.');
        return;
      }
      await saveProviderIcon(iconEditorProvider.id, url);
      closeIconEditor();
    } catch (error) {
      setIconError(error instanceof Error ? error.message : String(error));
    } finally {
      iconSaveLockRef.current = false;
      setIconSaving(false);
    }
  }

  return (
    <section className="setMain" id="settings-models">
      {/* 「厂商 · 模型 · 上下文」这类副标题只是把页面功能重复一遍，
          不提供任何信息，按极简风格去掉。 */}
      <SettingsPageHeader title={locale === 'zh' ? '模型' : 'Model'} />
      <div className="setMainScroll">
      {/* 左厂商列表 / 右编辑表单（原型 new-ui.html:4231-4252 的 .setSplit 两栏）。
          操作按钮不再浮在两栏之上：它们属于「当前编辑的模型」，
          所以放在表单下方（用户原话：「这个保存修改和折叠放在表单下面」）。 */}
      <div className="setSplit">
        <div className="setSplitL">
          {/* 左列顶部：厂商分组可以整体折叠 / 展开。
              用户原话：「模型为什么不能根据厂商折叠呢？」
              — English: collapse every provider group at once. */}
          <div className="provListHead">
            <span className="provListHeadTitle">{locale === 'zh' ? '厂商' : 'Providers'}</span>
            <button
              type="button"
              className="provListToggle"
              onClick={toggleAllProviders}
              disabled={groupedPresets.length === 0}
              title={allProvidersCollapsed ? (locale === 'zh' ? '展开全部厂商' : 'Expand all providers') : (locale === 'zh' ? '折叠全部厂商' : 'Collapse all providers')}
            >
              <Icon name={allProvidersCollapsed ? 'chevronRight' : 'chevronDown'} />
              <span>{allProvidersCollapsed ? (locale === 'zh' ? '展开全部' : 'Expand all') : (locale === 'zh' ? '折叠全部' : 'Collapse all')}</span>
            </button>
          </div>
          <div className="provList">
            {modelPresets.length === 0 ? (
              <p className="setNote">{locale === 'zh' ? '暂无模型，点击上方加号新建。' : 'No models yet. Use the plus button to add one.'}</p>
            ) : groupedPresets.map(({ providerId, presets }) => {
            const provider = providers.find((item) => item.id === providerId);
            // 厂商行本身不承载选中态。之前把 prov--on 打在厂商容器上，
            // 而模型行是它的子元素，于是「选中一个模型」看起来像「整块厂商被选中」——
            // 用户原话：「怎么选中模型只是厂商范围不是模型行？」
            // 现在：厂商行只标记「这一组里有正在编辑的模型」（弱化），真正的选中态
            // 落在具体模型行上（provM--on）。
            const groupHasEditing = editingPresetId
              ? presets.some((preset) => preset.id === editingPresetId)
              : modelConfigDraft.provider.trim() === providerId;
            const collapsed = isProviderCollapsed(providerId);
            const groupLabel = provider?.name ?? providerId;
            return (
              <div
                key={providerId}
                className={['prov', groupHasEditing ? 'prov--has-editing' : ''].filter(Boolean).join(' ')}
                role="button"
                tabIndex={0}
                aria-expanded={!collapsed}
                onClick={() => toggleProviderCollapsed(providerId)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleProviderCollapsed(providerId); }
                }}
                aria-label={groupLabel}
              >
                <span className="provName">
                  {/* 折叠箭头：只收起这一组模型，不触发「新建该厂商的模型」。
                      用户原话：「模型为什么不能根据厂商折叠呢？」
                      — English: collapse one provider's models without
                        starting a new model for that provider. */}
                  <button
                    className="provToggle"
                    type="button"
                    aria-expanded={!collapsed}
                    title={collapsed
                      ? (locale === 'zh' ? `展开 ${groupLabel}` : `Expand ${groupLabel}`)
                      : (locale === 'zh' ? `折叠 ${groupLabel}` : `Collapse ${groupLabel}`)}
                    aria-label={collapsed
                      ? (locale === 'zh' ? `展开 ${groupLabel}` : `Expand ${groupLabel}`)
                      : (locale === 'zh' ? `折叠 ${groupLabel}` : `Collapse ${groupLabel}`)}
                    onClick={(event) => { event.stopPropagation(); toggleProviderCollapsed(providerId); }}
                  >
                    <Icon name={collapsed ? 'chevronRight' : 'chevronDown'} />
                  </button>
                  <span className="provIcon"><ModelBrandIcon provider={providerId} providerName={groupLabel} iconUrl={provider?.iconUrl} baseUrl={provider?.baseUrl} /></span>
                  <span className="provN">{groupLabel}</span>
                </span>
                <span className="provC">{presets.length}</span>
                <span className="provActions">
                  <button className="miniIconButton" type="button" title={locale === 'zh' ? '添加模型' : 'Add model'} aria-label={locale === 'zh' ? '为' + groupLabel + '添加模型' : 'Add model to ' + groupLabel} onClick={(event) => { event.stopPropagation(); beginCreate(providerId); }}><Icon name="plus" /></button>
                  {/* ⚠️ 自定义厂商的"设置厂商图标"按钮——用户明确要求保留此入口，禁止擅自删除。 */}
                  {providerId.startsWith('custom_') && provider ? <button className="miniIconButton" type="button" title={locale === 'zh' ? '设置厂商图标' : 'Set provider icon'} aria-label={locale === 'zh' ? '设置 ' + provider.name + ' 的图标' : 'Set icon for ' + provider.name} onClick={(event) => { event.stopPropagation(); void openIconEditor(provider); }}><Icon name="images" /></button> : null}
                  {providerId.startsWith('custom_') ? <button className="miniIconButton danger" type="button" title={locale === 'zh' ? '删除厂商' : 'Delete provider'} aria-label={locale === 'zh' ? '删除厂商 ' + groupLabel : 'Delete provider ' + groupLabel} onClick={(event) => { event.stopPropagation(); setPendingDeleteProvider(providerId); }}><Icon name="trash" /></button> : null}
                </span>
                {collapsed ? null : presets.map((preset) => {
                  const isActive = matchedCurrentPreset?.id === preset.id;
                  // 正在编辑的模型行才是真正被选中的那一行。
                  const isEditing = editingPresetId === preset.id;
                  const rowLabel = modelPresetDisplayName(preset, providers);
                  return (
                    <span
                      className={['provM', isEditing ? 'provM--on' : '', isActive ? 'provM--use' : ''].filter(Boolean).join(' ')}
                      key={preset.id}
                      role="button"
                      tabIndex={0}
                      aria-current={isEditing ? 'true' : undefined}
                      onClick={(event) => { event.stopPropagation(); beginEdit(preset); }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); beginEdit(preset); }
                      }}
                      aria-label={rowLabel}
                    >
                      <span className="provMText">{preset.config.model}</span>
                      {isActive ? <em>{locale === 'zh' ? '使用中' : 'In use'}</em> : null}
                      <button className="miniIconButton" type="button" disabled={deletingPresetId === preset.id} title={locale === 'zh' ? '删除' : 'Delete'} aria-label={locale === 'zh' ? '删除 ' + rowLabel : 'Delete ' + rowLabel} onClick={(event) => { event.stopPropagation(); setPendingDeletePreset(preset); }}><Icon name="trash" /></button>
                    </span>
                  );
                })}
              </div>
            );
          })}
          </div>
        </div>

        <div className="setSplitR">
          {/* 原型 .setSubHead 是「厂商名 + 右侧 N 个模型计数」。 */}
          <div className="setSubHead">
            <span>{activeProviderName}</span>
            <em>{locale === 'zh' ? activeProviderModelCount + ' 个模型' : activeProviderModelCount + ' model(s)'}</em>
          </div>

          <SetRow label={t(locale, 'provider')}>
            <DropdownSelect
              className={['modelProviderSelect', providerDirty].filter(Boolean).join(' ')}
              value={providerSelectValue}
              onChange={selectModelProviderDraft}
              options={providerDropdownOptions(availableProviders, locale)}
            />
          </SetRow>
          {isNewCustomVendor ? (
            <SetRow label={locale === 'zh' ? '厂商名称' : 'Vendor name'}>
              <input
                className="setField"
                placeholder={locale === 'zh' ? '例如：ai.gitee、OpenRouter、LMStudio' : 'e.g. ai.gitee, OpenRouter, LMStudio'}
                value={displayedCustomProviderName}
                onChange={(event) => { setCustomProviderName(event.target.value); markDirty('provider', true); }}
              />
            </SetRow>
          ) : null}
          <SetRow label={t(locale, 'model')}>
            <input
              className={['setField', modelDirty].filter(Boolean).join(' ')}
              list={modelListId}
              value={modelConfigDraft.model}
              onChange={(event) => {
                setContextInputDraft(null);
                setModelConfigDraft((current) => ({ ...current, model: event.target.value, modelContextTokens: undefined }));
                markDirty('model', true);
                markDirty('modelContextTokens', false);
              }}
            />
            <datalist id={modelListId}>{modelSuggestions.map((name) => <option key={name} value={name} />)}</datalist>
          </SetRow>
          <SetRow label={t(locale, 'baseUrl')}>
            <input
              className={['setField', baseUrlDirty].filter(Boolean).join(' ')}
              placeholder="provider default"
              value={modelConfigDraft.baseUrl}
              onChange={(event) => {
                setModelConfigDraft((current) => ({ ...current, baseUrl: event.target.value }));
                markDirty('baseUrl', true);
              }}
            />
          </SetRow>
          <SetRow label={locale === 'zh' ? '上下文长度' : 'Context length'}>
            <input
              className="setField setField--n"
              aria-label={locale === 'zh' ? '此模型的上下文长度' : 'Context length for this model'}
              type="number" min="1" max="100000000" step="1"
              placeholder={activeContextProbe?.pending ? (locale === 'zh' ? '识别中…' : 'Detecting…') : (locale === 'zh' ? '未识别' : 'Unknown')}
              value={contextInputDraft ?? displayedContextTokens ?? ''}
              onChange={(event) => {
                setContextInputDraft(event.target.value);
                const value = event.target.value === '' ? undefined : Number(event.target.value);
                setModelConfigDraft((current) => ({ ...current, modelContextTokens: value }));
                markDirty('modelContextTokens', true);
              }}
              onBlur={() => { if (contextInputDraft === '') setContextInputDraft(null); }}
            />
          </SetRow>
          <SetRow label={locale === 'zh' ? '密钥来源' : 'Key source'}>
            <DropdownSelect<SecretSource>
              value={modelKeySource}
              onChange={(source) => {
                markDirty('modelKeySource', true);
                setModelKeySource(source);
                if (source === 'env' && !modelEnvVarDraft.trim()) {
                  setModelEnvVarDraft(selectedKeyState?.envVar || selectedProvider?.apiKeyEnvVar || '');
                }
                setApiKeyDraft('');
                setShowSavedModelKey(false);
              }}
              options={[
                { value: 'env', label: locale === 'zh' ? '环境变量' : 'Environment' },
                { value: 'config', label: locale === 'zh' ? '已保存密钥' : 'Saved key' },
              ]}
            />
          </SetRow>
          {modelKeySource === 'env' ? (
            <SetRow
              label={locale === 'zh' ? '环境变量名' : 'Env var name'}
              sub={credentialStatus !== 'ok' ? (credentialStatus === 'missing-name' ? (locale === 'zh' ? '未指定环境变量' : 'Environment variable is not specified') : (locale === 'zh' ? '未发现环境变量' : 'Environment variable not found')) : undefined}
            >
              <input
                className={['setField', envVarDirty].filter(Boolean).join(' ')}
                list="model-env-var-options"
                value={modelEnvVarDraft}
                onChange={(event) => { setModelEnvVarDraft(event.target.value); markDirty('modelEnvVar', true); }}
                placeholder={selectedProvider?.apiKeyEnvVar || 'OPENAI_API_KEY'}
              />
              <datalist id="model-env-var-options">
                {modelEnvVarOptions.map((envVar) => <option key={envVar} value={envVar} />)}
              </datalist>
            </SetRow>
          ) : (
            <SetRow label={locale === 'zh' ? '已保存密钥' : 'Saved key'}>
              <input
                className="setField setField--secret"
                placeholder={savedModelKeyPlaceholder()}
                value={apiKeyDraft}
                onChange={(event) => { setApiKeyDraft(event.target.value); markDirty('apiKey', true); }}
                type={showSavedModelKey ? 'text' : 'password'}
              />
              <button
                className="setIcon"
                aria-label={showSavedModelKey ? (locale === 'zh' ? '隐藏密钥' : 'Hide key') : (locale === 'zh' ? '显示密钥' : 'Show key')}
                title={showSavedModelKey ? (locale === 'zh' ? '隐藏密钥' : 'Hide key') : (locale === 'zh' ? '显示密钥' : 'Show key')}
                onClick={() => setShowSavedModelKey((current) => !current)}
                type="button"
              >
                <Icon name={showSavedModelKey ? 'eyeOff' : 'eye'} />
              </button>
            </SetRow>
          )}
          {modelKeyNotice ? <SetNote>{modelKeyNotice}</SetNote> : null}

          {/* 操作区：表单下方一排。用户原话：「这个保存修改和折叠放在表单下面」。
              「全部折叠 / 展开」在左列顶部（那里才是它作用的对象），
              这里只留与「当前编辑的模型」有关的动作。 */}
          <div className="setActions setActions--form">
            <button className="setGhost setGhost--pri" type="button" onClick={() => void submitPanel()} disabled={busyAction}>
              <Icon name="check" />
              <span>{isCreating ? (locale === 'zh' ? '创建' : 'Create') : (locale === 'zh' ? '保存修改' : 'Save changes')}</span>
            </button>
            <button className="setIcon" type="button" onClick={() => setReferenceEditorOpen(true)} disabled={busyAction}
                    title={locale === 'zh' ? '编辑上下文参考' : 'Edit context references'}
                    aria-label={locale === 'zh' ? '编辑上下文参考' : 'Edit context references'}>
              <Icon name="fileText" />
            </button>
            <button className="setIcon" type="button" onClick={() => beginCreate()} disabled={busyAction}
                    title={locale === 'zh' ? '新建模型配置' : 'New model configuration'}
                    aria-label={locale === 'zh' ? '新建模型配置' : 'New model configuration'}>
              <Icon name="plus" />
            </button>
            {matchedCurrentPreset && !isCreating ? (
              <button className="setIcon" type="button" disabled={busyAction || deletingPresetId === matchedCurrentPreset.id}
                      onClick={() => setPendingDeletePreset(matchedCurrentPreset)}
                      title={locale === 'zh' ? '删除此模型' : 'Delete this model'}
                      aria-label={locale === 'zh' ? '删除 ' + (matchedCurrentPreset.config.model ?? '') : 'Delete ' + (matchedCurrentPreset.config.model ?? '')}>
                <Icon name="trash" />
              </button>
            ) : null}
            {/* 「取消」退回普通图标按钮：实心主按钮应当是「保存修改」，
                之前主次反了，黑色 X 看着像关闭窗口的主按钮，容易误点。 */}
            <button className="setIcon" type="button" onClick={() => closePanel()} disabled={busyAction}
                    title={locale === 'zh' ? '取消' : 'Cancel'}
                    aria-label={locale === 'zh' ? '取消' : 'Cancel'}>
              <Icon name="x" />
            </button>
          </div>
        </div>
      </div>
      </div>


      {referenceEditorOpen && typeof document !== 'undefined' ? createPortal((
        <ModelContextReferencesPanel locale={locale} onClose={() => setReferenceEditorOpen(false)} onSaved={setReferenceEntries} />
      ), document.querySelector('.settingsLayer') ?? document.body) : null}

      {iconEditorProvider && typeof document !== 'undefined' ? createPortal((
        <div className="modelEditorLayer" role="presentation">
          <button className="modelEditorScrim" type="button" aria-label={locale === 'zh' ? '取消' : 'Cancel'} onClick={closeIconEditor} disabled={iconSaving} />
          <div className="modelEditorPanel modelIconEditorPanel" role="dialog" aria-modal="true" aria-label={locale === 'zh' ? '厂商图标' : 'Provider icon'}>
            <header className="modelEditorHeader">
              <h3>{iconEditorProvider.name} · {locale === 'zh' ? '图标' : 'Icon'}</h3>
              <button className="miniIconButton" type="button" aria-label={locale === 'zh' ? '关闭' : 'Close'} onClick={closeIconEditor} disabled={iconSaving}><Icon name="x" /></button>
            </header>
            <label className="settingsField">
              <span className="settingsFieldLabel">{locale === 'zh' ? '图标 URL' : 'Icon URL'}</span>
              <input value={iconDraft} onChange={(event) => setIconDraft(event.target.value)} placeholder="https://…/brand/icon.svg" />
            </label>
            {iconTabs.length > 0 ? (
              <div className="modelIconCandidates">
                {iconTabs.map((tab) => (
                  <button className="modelIconCandidate" type="button" key={tab.url} onClick={() => setIconDraft(tab.favicon ?? '')}>
                    <img alt="" src={tab.favicon} referrerPolicy="no-referrer" />
                    <span>{tab.title || new URL(tab.url).hostname}</span>
                    <small>{new URL(tab.url).hostname}</small>
                  </button>
                ))}
              </div>
            ) : <p className="modelIconEmpty">{locale === 'zh' ? '没有可用的内置浏览器 Tab，可填写厂商图标地址。' : 'No browser tabs with icons. Enter the provider icon URL.'}</p>}
            {iconError ? <p className="settingsNotice" role="alert">{iconError}</p> : null}
            <div className="modelEditorActions">
              <button className="textButton" type="button" onClick={closeIconEditor} disabled={iconSaving}>{locale === 'zh' ? '取消' : 'Cancel'}</button>
              <button className="solidButton" type="button" onClick={() => void submitIcon()} disabled={iconSaving}>{locale === 'zh' ? '保存图标' : 'Save icon'}</button>
            </div>
          </div>
        </div>
      ), document.querySelector('.settingsLayer') ?? document.body) : null}

      <ConfirmPanel
        locale={locale}
        open={Boolean(pendingDeleteProvider)}
        title={locale === 'zh' ? '删除厂商及其所有模型？' : 'Delete provider and all its models?'}
        description={providers.find((item) => item.id === pendingDeleteProvider)?.name}
        confirmLabel={locale === 'zh' ? '删除' : 'Delete'}
        cancelLabel={locale === 'zh' ? '取消' : 'Cancel'}
        tone="danger"
        busy={busyAction}
        onCancel={() => setPendingDeleteProvider(null)}
        onConfirm={() => void handleDeleteProvider()}
      />
      <ConfirmPanel
        locale={locale}
        open={Boolean(pendingDeletePreset)}
        title={locale === 'zh' ? '删除这个配置？' : 'Delete this configuration?'}
        description={pendingDeletePreset ? (locale === 'zh'
          ? '「' + pendingDeletePreset.name + '」会从列表中移除。'
          : '"' + pendingDeletePreset.name + '" will be removed from the list.') : undefined}
        confirmLabel={locale === 'zh' ? '删除' : 'Delete'}
        cancelLabel={locale === 'zh' ? '取消' : 'Cancel'}
        tone="danger"
        busy={Boolean(pendingDeletePreset && deletingPresetId === pendingDeletePreset.id)}
        onCancel={() => setPendingDeletePreset(null)}
        onConfirm={() => void handleDeletePreset()}
      />
    </section>
  );
}