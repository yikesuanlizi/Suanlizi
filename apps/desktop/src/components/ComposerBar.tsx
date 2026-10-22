import React, { memo } from 'react';
import type { RunConfig } from '../config/config.js';
import { extractUrlTokens, summarizeUrlToken } from '../features/input/composerInput.js';
import type { SlashCommandOption } from '../features/slash/slashCommands.js';
import type { ComposerExecutionMode, ComposerThinkingMode } from '../features/composer/executionMode.js';
import { executionModePlaceholderText } from '../features/composer/executionMode.js';
import { resizeTextareaToContent } from '../shared/composer.js';
import { t } from '../shared/i18n.js';
import type { ComposerDraftTextFile } from '../api/composerDraftClient.js';
import { DropdownSelect } from './DropdownSelect.js';
import { ExecutionModePill } from './ExecutionModePill.js';
import { MenuSurface } from './MenuSurface.js';
import { ThinkingEffortSlider } from './ThinkingEffortSlider.js';
import { ModelThinkingSelect } from './ModelThinkingSelect.js';
import './composerBar.css';

/* 命令列表的类别字形：靠首字母 + 类别色，避免每行都画图标 */
const SLASH_GLYPH: Record<string, string> = {
  usage: '◴', 'usage-cache': '◴', 'usage-context': '◵',
  skills: '✦', 'skills-add': '✦',
  mcp: '⬡', 'mcp-add': '⬡',
  'web-search': '◎',
  plan: '◇', review: '◇', debug: '◇', frontend: '◇',
  goal: '◎', workflow: '⬢', ops: '⬢',
};
function slashOptionGlyph(id: string): string {
  if (id.startsWith('skill:')) return '✦';
  if (id.startsWith('mcp:')) return '⬡';
  return SLASH_GLYPH[id] ?? '›';
}
import { Icon } from './Icon.js';
import { ModelBrandIcon } from './ModelBrandIcon.js';
import type { BotConfig, BotStatus, ModelPreset, ProviderEntry } from '../shared/types.js';
import type { ThreadConfigOverrides } from '../api/threadConfigClient.js';

export type RemoteAssistantPlatform = 'weixin' | 'dingtalk';

export type PaletteOption = SlashCommandOption & (
  | { action?: 'command' }
  | { action: 'insert_skill'; skillName: string; hideCommand: true }
  | { action: 'enable_mcp'; mcpId: string; hideCommand: true }
);

export const COMPOSER_HISTORY_STORAGE_KEY = 'suanlizi.composer.history.v1';
const COMPOSER_HISTORY_LIMIT = 100;

// 输入框模型下拉的厂商图标：自定义厂商用其 favicon，内置厂商用品牌图标。
// 没有任何品牌时回退到中性连接图标，绝不留空。
function providerIcon(
  providers: ProviderEntry[],
  providerId: string | undefined,
  model: string | undefined,
): React.ReactNode {
  const selected = providers.find((provider) => provider.id === providerId);
  return <ModelBrandIcon model={model} provider={providerId} providerName={selected?.name} iconUrl={selected?.iconUrl} baseUrl={selected?.baseUrl} />;
}

export type ComposerImage = { name: string; dataUrl: string; draftId?: string };

type FileMentionEntry = {
  kind: 'directory' | 'file';
  name: string;
  path: string;
};

type ComposerTextFile = ComposerDraftTextFile;
type ComposerTextPreview = { fileId: string; name: string; content: string } | null;

export const ComposerBar = memo(function ComposerBar({
  activeSlashOption,
  activeThreadId,
  addFileReference = () => undefined,
  applyModelPreset,
  botConfig,
  botStatus,
  busy,
  actionBusy = false,
  composerInputRef,
  config,
  draggingImage,
  filteredSlashOptions,
  handleDrop,
  handleFileSelect,
  pickComposerFiles,
  handlePaste,
  images,
  input,
  fileReferences = [],
  composerTextFiles = [],
  composerTextPreview = null,
  onOpenTextFile = () => undefined,
  onRemoveTextFile = () => undefined,
  modelPresets,
  providers = [],
  openRemoteAssistants,
  persistThreadConfigOverrides = async () => undefined,
  saveDraftText = () => undefined,
  saveDraftImages = () => undefined,
  saveDraftFileReferences = () => undefined,
  removeImage,
  removeFileReference = () => undefined,
  rightPaneVisible,
  selectSlashOption,
  setActiveSlashOption,
  setConfig,
  setDraggingImage,
  setInput,
  slashVisible,
  stopTurn,
  submitComposer,
  executionMode = 'chat',
  thinkingMode = config.reasoningEffort as ComposerThinkingMode,
  onThinkingModeChange = () => undefined,
  onExecutionModeChange = () => undefined,
  activityLabel = '',
  onClearExecutionMode = () => undefined,
  workflowMode = false,
  workflowPlanning = false,
  workspaceRoot = '',
  usageStrip,
  memoryExcluded = false,
  onToggleMemoryExcluded,
}: {
  activeSlashOption: SlashCommandOption | null;
  activeThreadId: string;
  addFileReference?: (path: string) => void;
  applyModelPreset: (preset: ModelPreset) => void;
  botConfig: BotConfig | null;
  botStatus: BotStatus | null;
  busy: boolean;
  actionBusy?: boolean;
  composerInputRef: React.RefObject<HTMLTextAreaElement | null>;
  config: RunConfig;
  draggingImage: boolean;
  filteredSlashOptions: PaletteOption[];
  handleDrop: (event: React.DragEvent<HTMLElement>) => void;
  handleFileSelect: (event: React.ChangeEvent<HTMLInputElement>) => void;
  pickComposerFiles?: () => Promise<boolean>;
  handlePaste: (event: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  images: ComposerImage[];
  input: string;
  fileReferences?: string[];
  composerTextFiles?: ComposerTextFile[];
  composerTextPreview?: ComposerTextPreview;
  modelPresets: ModelPreset[];
  providers?: ProviderEntry[];
  openRemoteAssistants: (platform: RemoteAssistantPlatform) => void;
  persistThreadConfigOverrides?: (overrides: ThreadConfigOverrides) => Promise<void>;
  saveDraftText?: (text: string) => void;
  saveDraftImages?: (images: ComposerImage[]) => void;
  saveDraftFileReferences?: (paths: string[]) => void;
  removeImage: (index: number) => void;
  removeFileReference?: (path: string) => void;
  rightPaneVisible: boolean;
  selectSlashOption: (option: PaletteOption) => void;
  setActiveSlashOption: (option: SlashCommandOption | null) => void;
  setConfig: React.Dispatch<React.SetStateAction<RunConfig>>;
  setDraggingImage: (dragging: boolean) => void;
  setInput: (value: string) => void;
  slashVisible: boolean;
  /** 当前对话是否标记为「不生成记忆」；缺省时不渲染这枚 chip。 */
  memoryExcluded?: boolean;
  onToggleMemoryExcluded?: (next: boolean) => void;
  stopTurn: () => Promise<void>;
  submitComposer: () => Promise<boolean | void>;
  /** 输入栏的用户创建入口；与线程历史模式无关。 */
  executionMode?: ComposerExecutionMode;
  /** Dynamic Workflow 是思考程度的第四档，不属于执行入口。 */
  thinkingMode?: ComposerThinkingMode;
  onThinkingModeChange?: (mode: ComposerThinkingMode) => void;
  /** 执行模式胶囊的唯一入口；四个模式都在，只是收进了一枚胶囊。 */
  onExecutionModeChange?: (mode: ComposerExecutionMode) => void;
  /** 胶囊活动条的当前文案；空串表示 Agent 空闲，活动条隐藏。 */
  activityLabel?: string;
  onClearExecutionMode?: () => void;
  onOpenTextFile?: (file: ComposerTextFile) => void;
  onRemoveTextFile?: (fileId: string) => void;
  workflowMode?: boolean;
  workflowPlanning?: boolean;
  workspaceRoot?: string;
  usageStrip?: React.ReactNode;
}) {
  const historyRef = React.useRef<string[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [historyCursor, setHistoryCursor] = React.useState<number | null>(null);
  const [assistantMenuOpen, setAssistantMenuOpen] = React.useState(false);
  const [fileMentions, setFileMentions] = React.useState<FileMentionEntry[]>([]);
  const [fileMentionIndex, setFileMentionIndex] = React.useState(0);
  const [fileMentionDirectory, setFileMentionDirectory] = React.useState('');
  const remoteBinding = remoteBindingView(botConfig, botStatus, activeThreadId, config.locale);
  const matchedModelPreset = modelPresets.find((preset) => modelPresetMatchesConfig(preset, config));
  const modelPresetValue = matchedModelPreset?.id ?? '__current__';
  const currentModelPresetOptions = matchedModelPreset
    ? []
    : [{
      value: '__current__',
      label: modelDisplayName(config.model),
      icon: providerIcon(providers, config.provider, config.model),
      title: modelPresetTooltip(config),
      current: true,
    }];
  const modelPresetOptions = [
    ...currentModelPresetOptions,
    ...modelPresets.map((preset) => ({
      value: preset.id,
      label: modelDisplayName(preset.config.model ?? config.model),
      icon: providerIcon(providers, preset.config.provider ?? config.provider, preset.config.model ?? config.model),
      title: modelPresetTooltip({ ...config, ...preset.config }),
      current: matchedModelPreset?.id === preset.id,
    })),
  ];
  const workflowBusy = workflowMode && workflowPlanning;
  const modeIndicator: { className: string; label: string; icon?: React.ReactNode } | null = executionMode === 'plan'
    ? { className: 'modeIndicatorPlan', label: config.locale === 'zh' ? '计划' : 'Plan', icon: <Icon name="listChecks" /> }
    : executionMode === 'goal'
      ? { className: 'modeIndicatorGoal', label: 'Goal' }
      : executionMode === 'ops'
        ? { className: 'modeIndicatorOps', label: 'Ops', icon: <Icon name="monitor" /> }
        : null;
  const urlTokens = React.useMemo(() => extractUrlTokens(input), [input]);
  const commandInputClassName = [
    'commandInputRow',
    !workflowMode && activeSlashOption ? 'active' : '',
    urlTokens.length > 0 || composerTextFiles.length > 0 ? 'withTokens' : '',
  ].filter(Boolean).join(' ');
  const formatDraftTextFileLabel = (name: string): string => {
    const base = name.trim() || '折叠文本';
    const firstLine = base.split(/\r?\n/, 1)[0]?.trim() || base;
    return firstLine.length > 16 ? `${firstLine.slice(0, 16)}...` : firstLine;
  };

  const formatTextFileSize = (size: number): string => size < 1024
    ? `${size} B`
    : size < 1024 * 1024
      ? `${(size / 1024).toFixed(1)} KB`
      : `${(size / (1024 * 1024)).toFixed(1)} MB`;
  const fileMentionMatch = !workflowMode ? input.match(/(?:^|\s)@([^\s@"]*)$/) : null;
  const fileMentionQuery = fileMentionMatch?.[1] ?? '';

  React.useEffect(() => {
    if (!fileMentionMatch || !workspaceRoot) {
      setFileMentions([]);
      return undefined;
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      const params = new URLSearchParams({ root: workspaceRoot });
      if (fileMentionQuery) params.set('query', fileMentionQuery);
      else if (fileMentionDirectory) params.set('path', fileMentionDirectory);
      fetch(`/api/workspaces/files?${params}`, { signal: controller.signal })
        .then((response) => response.ok ? response.json() : Promise.reject(new Error('File search failed')))
        .then((data: { entries?: FileMentionEntry[] }) => {
          setFileMentions((data.entries ?? []).filter((entry) => entry.kind === 'file' || entry.kind === 'directory'));
          setFileMentionIndex(0);
        })
        .catch(() => {
          if (!controller.signal.aborted) setFileMentions([]);
        });
    }, 120);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [fileMentionQuery, fileMentionDirectory, Boolean(fileMentionMatch), workspaceRoot]);

  function insertFileMention(path: string): void {
    if (!fileMentionMatch) return;
    updateComposerInput(input.slice(0, fileMentionMatch.index! + fileMentionMatch[0].lastIndexOf('@')));
    addFileReference(path);
    setFileMentions([]);
    window.requestAnimationFrame(() => composerInputRef.current?.focus());
  }

  function openFileMentionDirectory(path: string): void {
    setFileMentionDirectory(path);
    setFileMentionIndex(0);
  }

  function moveToFileMentionParent(): void {
    setFileMentionDirectory((current) => current.includes('/') ? current.slice(0, current.lastIndexOf('/')) : '');
    setFileMentionIndex(0);
  }

  function startComposerResize(event: React.PointerEvent<HTMLElement>): void {
    const textarea = composerInputRef.current;
    if (!textarea) return;
    event.preventDefault();
    const startY = event.clientY;
    const startHeight = textarea.getBoundingClientRect().height;
    const composer = textarea.closest<HTMLElement>('.composer');
    const minHeight = 44;
    const maxHeight = Math.min(420, Math.floor(window.innerHeight * 0.42));
    const controls = composer?.querySelector<HTMLElement>('.composerBottom');
    const viewportBottom = Math.min(window.innerHeight, document.documentElement.clientHeight) - 8;
    const maximumControlsBottom = Math.min(controls?.getBoundingClientRect().bottom ?? viewportBottom, viewportBottom);
    const onMove = (moveEvent: PointerEvent) => {
      const nextHeight = Math.max(minHeight, Math.min(maxHeight, startHeight + startY - moveEvent.clientY));
      textarea.dataset.userResized = 'true';
      textarea.style.height = `${Math.round(nextHeight)}px`;

      // Keep the composer controls inside the live viewport even when zoom or layout changes.
      const visibleBottom = controls?.getBoundingClientRect().bottom ?? composer?.getBoundingClientRect().bottom ?? 0;
      const overflow = Math.max(0, visibleBottom - maximumControlsBottom);
      if (overflow > 0) {
        textarea.style.height = `${Math.round(Math.max(minHeight, nextHeight - overflow))}px`;
      }
    };
    const onEnd = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  }

  React.useEffect(() => {
    historyRef.current = readComposerHistory();
  }, []);

  function updateComposerInput(next: string) {
    setHistoryCursor(null);
    // Once a command is selected, typing a new slash command starts a fresh
    // palette flow instead of leaving the previous command chip latched.
    if (activeSlashOption && next.trimStart().startsWith('/')) setActiveSlashOption(null);
    setInput(next);
    saveDraftText(next);
    window.requestAnimationFrame(() => resizeTextareaToContent(composerInputRef.current));
  }

  async function handleSubmitComposer() {
    const text = input.trim();
    // Ops is an explicit command flow. Existing task metadata or an open
    // inspector must never reroute ordinary conversation messages.
    const submitted = await submitComposer();
    if (submitted === false) return;
    if (text) {
      historyRef.current = writeComposerHistory(text, historyRef.current);
    }
    setHistoryCursor(null);
    saveDraftText('');
  }

  function browseComposerHistory(direction: 'up' | 'down'): boolean {
    const history = historyRef.current;
    if (history.length === 0) return false;
    if (direction === 'up') {
      if (input.trim() && historyCursor === null) return false;
      const nextCursor = historyCursor === null ? history.length - 1 : Math.max(0, historyCursor - 1);
      setHistoryCursor(nextCursor);
      setInput(history[nextCursor]);
      saveDraftText(history[nextCursor]);
      window.requestAnimationFrame(() => resizeTextareaToContent(composerInputRef.current));
      return true;
    }
    if (historyCursor === null) return false;
    const nextCursor = historyCursor + 1;
    if (nextCursor >= history.length) {
      setHistoryCursor(null);
      setInput('');
      saveDraftText('');
    } else {
      setHistoryCursor(nextCursor);
      setInput(history[nextCursor]);
      saveDraftText(history[nextCursor]);
    }
    window.requestAnimationFrame(() => resizeTextareaToContent(composerInputRef.current));
    return true;
  }

  async function openAttachmentPicker(): Promise<void> {
    if (pickComposerFiles && await pickComposerFiles()) return;
    fileInputRef.current?.click();
  }

  function selectRemoteAssistant(platform: RemoteAssistantPlatform): void {
    setAssistantMenuOpen(false);
    openRemoteAssistants(platform);
  }

  function updateThinkingMode(next: ComposerThinkingMode): void {
    onThinkingModeChange(next);
  }

  function updateThreadChoice<K extends 'permissions' | 'reasoningEffort'>(
    key: K,
    value: NonNullable<ThreadConfigOverrides[K]>,
  ): void {
    setConfig((current) => ({ ...current, [key]: value }));
    void persistThreadConfigOverrides({ [key]: value } as Pick<ThreadConfigOverrides, K>);
  }

  const sendButtonClassName = ['sendButton', busy || workflowPlanning ? 'busy' : '', busy ? 'stopButton' : '', workflowPlanning ? 'planningButton' : ''].filter(Boolean).join(' ');

  return (
    <footer
      className={['composer', draggingImage ? 'dragging' : '', !rightPaneVisible ? 'compactWidth' : 'balancedWidth'].filter(Boolean).join(' ')}
      onDragEnter={(event) => { event.preventDefault(); setDraggingImage(true); }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={() => setDraggingImage(false)}
      onDrop={handleDrop}
    >
      {/* 胶囊活动条：贴在输入框正上方，表示 Agent 正在做什么。
          光环缓慢旋转 + 三点跳动 + 波形起伏 + 实时计时。 */}
      {activityLabel ? <ComposerActivityCapsule label={activityLabel} /> : null}
      <div className="composerMain">
        <div className="composerInner">
          {images.length > 0 ? (
            <div className="imageStrip">
              {images.map((img, i) => (
                <div className="imageThumb" key={i}>
                  <img src={img.dataUrl} alt={img.name} />
                  <button className="imageRemove" onClick={() => removeImage(i)} title={t(config.locale, 'remove')} aria-label={t(config.locale, 'remove')}>
                    <Icon name="x" />
                  </button>
                  <span>{img.name}</span>
                </div>
              ))}
            </div>
          ) : null}
          {!workflowMode && slashVisible && filteredSlashOptions.length > 0 ? (
            <div className="slashPalette" role="listbox" aria-label="Slash commands">
              <div className="slashPaletteHint">
                <span>{config.locale === 'zh' ? '命令' : 'Commands'}</span>
                <kbd>↑↓</kbd>
                <kbd>Enter</kbd>
              </div>
              {filteredSlashOptions.map((option) => {
                const hidden = 'hideCommand' in option && option.hideCommand;
                return (
                  <button
                    className={hidden ? 'slashOption compact' : 'slashOption'}
                    key={option.id}
                    role="option"
                    aria-selected={false}
                    onClick={() => selectSlashOption(option)}
                  >
                    <span className="slashOptionGlyph" aria-hidden="true">{slashOptionGlyph(option.id)}</span>
                    <span className="slashOptionText">
                      <strong>{option.title}</strong>
                      {hidden ? null : <code className="slashOptionCommand">{option.command}</code>}
                      <small>{option.detail}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
          <div className={commandInputClassName}>
            {fileMentionMatch && fileMentions.length > 0 ? (
              <div className="fileMentionPalette" role="listbox" aria-label={config.locale === 'zh' ? '项目文件' : 'Project files'}>
                <div className="fileMentionPaletteHeader">
                  <span>{fileMentionDirectory || (fileMentionQuery ? (config.locale === 'zh' ? '搜索项目文件' : 'Search project files') : (config.locale === 'zh' ? '项目根目录' : 'Project root'))}</span>
                  {fileMentionDirectory ? <button type="button" onClick={moveToFileMentionParent} title={config.locale === 'zh' ? '返回上级目录' : 'Parent directory'} aria-label={config.locale === 'zh' ? '返回上级目录' : 'Parent directory'}><Icon name="chevron" /></button> : null}
                </div>
                {fileMentions.map((file, index) => (
                  <button className={index === fileMentionIndex ? 'active' : ''} key={file.path} type="button" role="option" aria-selected={index === fileMentionIndex} onClick={() => file.kind === 'directory' ? openFileMentionDirectory(file.path) : insertFileMention(file.path)}>
                    <Icon name={file.kind === 'directory' ? 'folderOutline' : 'fileOutline'} />
                    <span><strong>{file.name}</strong><small>{file.path}</small></span>
                    {file.kind === 'directory' ? <Icon name="chevronRight" /> : null}
                  </button>
                ))}
              </div>
            ) : null}
            {!workflowMode && activeSlashOption ? (
              <div className="commandInputMeta">
                <div className="commandChip" title={activeSlashOption.command.trim()}>
                  <span>{activeSlashOption.command.trim()}</span>
                  <button type="button" title={t(config.locale, 'cancel')} aria-label={t(config.locale, 'cancel')} onClick={() => { setActiveSlashOption(null); setInput(''); composerInputRef.current?.focus(); }}>
                    <Icon name="x" />
                  </button>
                </div>
                {urlTokens.length > 0 ? (
                  <div className="commandTokenRow" aria-label={config.locale === 'zh' ? '已识别链接' : 'Detected links'}>
                    {urlTokens.map((token) => (
                      <span className="commandUrlChip" key={token.value} title={token.value}>
                        <span>{summarizeUrlToken(token.value)}</span>
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : urlTokens.length > 0 ? (
              <div className="commandTokenRow" aria-label={config.locale === 'zh' ? '已识别链接' : 'Detected links'}>
                {urlTokens.map((token) => (
                  <span className="commandUrlChip" key={token.value} title={token.value}>
                    <span>{summarizeUrlToken(token.value)}</span>
                  </span>
                ))}
              </div>
            ) : null}
            {composerTextFiles.length > 0 ? (
              <div className="composerTextFileRow" aria-label={config.locale === 'zh' ? '已折叠长文本' : 'Folded long text'}>
                {composerTextFiles.map((file) => (
                  <span className={'composerTextFileChip' + (composerTextPreview?.fileId === file.id ? ' active' : '')} key={file.id} title={file.path}>
                    <button type="button" className="composerTextFileButton" onClick={() => onOpenTextFile(file)}>
                      <Icon name="fileOutline" />
                      <span>{formatDraftTextFileLabel(file.name)}</span>
                      <small>{formatTextFileSize(file.size)}</small>
                    </button>
                    <button type="button" className="composerTextFileRemove" onClick={() => onRemoveTextFile(file.id)} title={config.locale === 'zh' ? '移除折叠文本' : 'Remove folded text'} aria-label={config.locale === 'zh' ? '移除折叠文本' : 'Remove folded text'}>
                      <Icon name="x" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
            {composerTextPreview ? (
              <div className="composerTextPreview" role="region" aria-label={config.locale === 'zh' ? '长文本预览' : 'Long text preview'}>
                <div className="composerTextPreviewHeader">
                  <strong>{composerTextPreview.name}</strong>
                  <button type="button" onClick={() => onRemoveTextFile(composerTextPreview.fileId)} title={config.locale === 'zh' ? '关闭并移除' : 'Close and remove'} aria-label={config.locale === 'zh' ? '关闭并移除' : 'Close and remove'}>
                    <Icon name="x" />
                  </button>
                </div>
                <pre>{composerTextPreview.content}</pre>
              </div>
            ) : null}
            {fileReferences.length > 0 ? (
              <div className="commandFileTokenRow" aria-label={config.locale === 'zh' ? '已引用文件' : 'Referenced files'}>
                {fileReferences.map((path) => (
                  <span className="commandFileToken" key={path} title={path}><Icon name="fileOutline" /><span>@{path}</span><button type="button" onClick={() => removeFileReference(path)} title={config.locale === 'zh' ? '移除引用' : 'Remove reference'} aria-label={config.locale === 'zh' ? '移除引用' : 'Remove reference'}><Icon name="x" /></button></span>
                ))}
              </div>
            ) : null}
            <div className="composerResizeHandle" onPointerDown={startComposerResize} role="separator" title={config.locale === 'zh' ? '向上拖拽扩大输入框' : 'Drag up to expand composer'} aria-label={config.locale === 'zh' ? '拖拽调整输入框高度' : 'Drag to resize composer'} />
            <textarea
              ref={composerInputRef}
              value={input}
              rows={1}
              onChange={(event) => updateComposerInput(event.target.value)}
              onInput={() => resizeTextareaToContent(composerInputRef.current)}
              onPaste={handlePaste}
              onKeyDown={(event) => {
                if (fileMentionMatch && fileMentions.length > 0) {
                  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault();
                    setFileMentionIndex((current) => event.key === 'ArrowDown' ? (current + 1) % fileMentions.length : (current - 1 + fileMentions.length) % fileMentions.length);
                    return;
                  }
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    const selected = fileMentions[fileMentionIndex];
                    if (selected.kind === 'directory') openFileMentionDirectory(selected.path);
                    else insertFileMention(selected.path);
                    return;
                  }
                  if (event.key === 'ArrowRight' && fileMentions[fileMentionIndex]?.kind === 'directory') {
                    event.preventDefault();
                    openFileMentionDirectory(fileMentions[fileMentionIndex].path);
                    return;
                  }
                  if (event.key === 'ArrowLeft' && fileMentionDirectory && !fileMentionQuery) {
                    event.preventDefault();
                    moveToFileMentionParent();
                    return;
                  }
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    setFileMentions([]);
                    return;
                  }
                }
                if (event.key === 'ArrowUp' && browseComposerHistory('up')) {
                  event.preventDefault();
                  return;
                }
                if (event.key === 'ArrowDown' && browseComposerHistory('down')) {
                  event.preventDefault();
                  return;
                }
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  if (!busy && !actionBusy) void handleSubmitComposer();
                  return;
                }
                if (event.key === 'Escape' && activeSlashOption) {
                  event.preventDefault();
                  setActiveSlashOption(null);
                  updateComposerInput('');
                }
              }}
              placeholder={workflowMode
                ? (config.locale === 'zh' ? '输入工作流目标或节点修改要求...' : 'Describe a workflow goal or node change...')
                : activeSlashOption
                  ? (config.locale === 'zh' ? '输入自然语言参数...' : 'Describe what to add...')
                  : thinkingMode === 'workflow'
                    ? (config.locale === 'zh' ? '输入动态工作流目标…' : 'Describe a Dynamic Workflow…')
                    : executionModePlaceholder(executionMode, config.locale)}
            />
          </div>
        <button className={sendButtonClassName} onClick={() => busy ? void stopTurn() : actionBusy ? undefined : void handleSubmitComposer()} disabled={workflowBusy || actionBusy || (!busy && (!input.trim() && images.length === 0 && fileReferences.length === 0))} title={workflowBusy ? (config.locale === 'zh' ? '生成计划中' : 'Planning workflow') : busy ? t(config.locale, 'stop') : t(config.locale, 'send')} aria-label={workflowBusy ? (config.locale === 'zh' ? '生成计划中' : 'Planning workflow') : busy ? t(config.locale, 'stop') : t(config.locale, 'send')}>
        <Icon name={workflowBusy ? 'refresh' : busy ? 'stopCircle' : 'send'} />
        </button>
        </div>
      </div>
      <div className={workflowMode ? 'composerBottom workflowMode' : 'composerBottom'}>
        {workflowMode ? (
          <div className="workflowComposerPlan">
            <span>{config.locale === 'zh' ? '首次创建必须先生成计划' : 'First creation must start with a plan'}</span>
            <button className="solidButton" type="button" onClick={() => void handleSubmitComposer()} disabled={workflowBusy || busy || actionBusy || (!input.trim() && images.length === 0)}>
              {workflowBusy ? (config.locale === 'zh' ? '生成计划中' : 'Planning') : (config.locale === 'zh' ? '计划模式' : 'Plan mode')}
            </button>
          </div>
        ) : (
        <>
          {/* 中文注释：原型 new-ui.html:2573-2599 —— `.composerTools` 是单一
              flex 容器（display:flex;align-items:center;gap:6px;flex-wrap:wrap），
              全部元素平铺左对齐，顺序为：对话胶囊 → 权限 chip → 模型 →
              思考度 → 添加文件 → 远程助手 → 命令。
              本应用原先拆成 composerLeft + composerActions 两组并各自靠边，
              造成两端分布、顺序也与原型不符。
              — Chinese: one flat flex row in prototype order. */}
          <div className="composerToolsRow">
          <div className="remoteAssistantPicker">
            <button
              className={`weixinBindingButton remoteBindingButton ${remoteBinding.tone}`}
              title={remoteBinding.title}
              aria-label={remoteBinding.title}
              aria-haspopup="menu"
              aria-expanded={assistantMenuOpen}
              onClick={() => setAssistantMenuOpen((open) => !open)}
              type="button"
            >
              {remoteBinding.boundPlatforms.length > 0 ? (
                remoteBinding.boundPlatforms.map((platform) => <RemotePlatformIcon key={platform} platform={platform} />)
              ) : (
                <span className="remoteBindingRobot" aria-hidden="true"><Icon name="assistant" /></span>
              )}
              {/* 中文注释：原型 new-ui.html:2597 的 chip 带「远程助手」文字标签。
                  — Chinese: prototype chip carries a text label. */}
              <span className="remoteBindingLabel">{config.locale === 'zh' ? '远程助手' : 'Remote'}</span>
            </button>
            {assistantMenuOpen ? (
              <MenuSurface
                role="menu"
                ariaLabel={config.locale === 'zh' ? '选择远程助手' : 'Select remote assistant'}
                placement="top"
                className="remoteAssistantMenu"
                groups={[{
                  items: [
                    {
                      key: 'weixin',
                      label: config.locale === 'zh' ? '微信' : 'WeChat',
                      detail: remoteBinding.weixinHint,
                      icon: <RemotePlatformIcon platform="weixin" />,
                      onSelect: () => selectRemoteAssistant('weixin'),
                    },
                    {
                      key: 'dingtalk',
                      label: config.locale === 'zh' ? '钉钉' : 'DingTalk',
                      detail: remoteBinding.dingtalkHint,
                      icon: <RemotePlatformIcon platform="dingtalk" />,
                      onSelect: () => selectRemoteAssistant('dingtalk'),
                    },
                  ],
                }]}
              />
            ) : null}
          </div>
          {/* 中文注释：原型是 .chip 形态——图标 + 「添加文件」文字标签
              （new-ui.html:2595），不是 23px 纯图标按钮。照搬其结构。
              — Chinese: prototype renders this as a labelled chip, not a bare icon button. */}
          <button className="fileButton chip" type="button" title={t(config.locale, 'attachFile')} aria-label={t(config.locale, 'attachFile')} onClick={() => void openAttachmentPicker()}>
            <Icon name="plus" />
            <span>{config.locale === 'zh' ? '添加文件' : 'Attach file'}</span>
          </button>
          {/* 命令入口：原型 new-ui.html:2599 的 chip，文案是一个斜杠。
              命令面板由「输入框以 / 开头」触发（App.tsx 的 shouldShowSlashList），
              此前这个按钮只聚焦输入框、什么都不插，面板永远不弹（用户反馈
              「输入框下的斜杠命令按钮功能触发有点问题」）。
              现在插入 / 并聚焦，面板随即打开。 */}
          <button className="commandChip chip" type="button"
            title={config.locale === 'zh' ? '命令' : 'Command'}
            aria-label={config.locale === 'zh' ? '命令' : 'Command'}
            onClick={() => {
              if (!input.startsWith('/')) setInput('/');
              composerInputRef.current?.focus();
            }}
          >
            {/* 原型 new-ui.html:2599：图标（三横线菜单）+ 斜杠文字，chip 宽 42px。
                只有 span 里的斜杠时按钮缩到 24.7px，斜杠看着像个空框。
                Icon 库里无「三横线」项，这里内联原型原始 path。
                — English: inline the prototype's three-line icon. */}
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
            <span>/</span>
          </button>
          {/* 「此线程不生成记忆」：从工作台底部挪到这里，做成和其它入口一致的 chip。
              开启时用 plum 高亮，悬停给完整说明。
              — English: the exclude-from-memory toggle as a composer chip. */}
          {onToggleMemoryExcluded ? (
            <button
              className={`memoryChip chip${memoryExcluded ? ' on' : ''}`}
              type="button"
              aria-pressed={memoryExcluded}
              title={config.locale === 'zh'
                ? '此线程不生成记忆：开启后这段对话不会被提取到长期记忆库'
                : 'Exclude from memory: this conversation will not be saved to long-term memory'}
              aria-label={config.locale === 'zh' ? '此线程不生成记忆' : 'Exclude from memory'}
              onClick={() => onToggleMemoryExcluded(!memoryExcluded)}
            >
              <Icon name="eyeOff" />
              <span>{config.locale === 'zh' ? '不生成记忆' : 'No memory'}</span>
            </button>
          ) : null}
          <input ref={fileInputRef} type="file" multiple onChange={handleFileSelect} hidden />
          {/* 执行模式：四个模式收成一枚胶囊，点开才选。 */}
          <ExecutionModePill locale={config.locale} mode={executionMode} onChange={(mode) => onExecutionModeChange(mode)} />
          {modeIndicator ? (
            <span className={`modeIndicator ${modeIndicator.className}`} aria-label={modeIndicator.label} title={modeIndicator.label}>
              {modeIndicator.icon ? <span className="modeIndicatorIcon">{modeIndicator.icon}</span> : null}
              <span>{modeIndicator.label}</span>
              <button
                type="button"
                className="modeIndicatorDismiss"
                aria-label={config.locale === 'zh' ? '关闭当前模式' : 'Clear current mode'}
                title={config.locale === 'zh' ? '关闭当前模式' : 'Clear current mode'}
                onClick={onClearExecutionMode}
              >
                <Icon name="x" />
              </button>
            </span>
          ) : null}
          <DropdownSelect ariaLabel={config.locale === 'zh' ? '权限模式' : 'Permission mode'} className="modeSelect permissionSelect chip--perm" title={config.locale === 'zh' ? '权限模式' : 'Permission mode'} value={config.permissions} onChange={(permissions) => updateThreadChoice('permissions', permissions as NonNullable<ThreadConfigOverrides['permissions']>)} options={[{ value: 'read_only', label: config.locale === 'zh' ? '只读审阅' : 'Read only', icon: <Icon name="hand" /> }, { value: 'workspace', label: config.locale === 'zh' ? '工作区写入' : 'Workspace write', icon: <Icon name="messageShield" /> }, { value: 'danger_full_access', label: config.locale === 'zh' ? '完全自主' : 'Full autonomy', icon: <Icon name="shieldAlert" />, tone: 'warning' }]} />
          <ModelThinkingSelect
            locale={config.locale}
            thinkingMode={thinkingMode}
            modelLabel={modelDisplayName(config.model)}
            modelIcon={providerIcon(providers, config.provider, config.model)}
            onChange={(mode) => updateThinkingMode(mode)}
            modelValue={modelPresetValue}
            modelOptions={modelPresetOptions}
            onModelChange={(presetId) => {
              if (presetId === '__current__') return;
              const preset = modelPresets.find((item) => item.id === presetId);
              if (preset) applyModelPreset(preset);
            }}
          />
          {/* 思考档位：横向拖动的粒子加速滑轨，不是下拉菜单。 */}
          <ThinkingEffortSlider
            ariaLabel={config.locale === 'zh' ? '思考程度' : 'Reasoning effort'}
            value={thinkingMode}
            onChange={(mode) => updateThinkingMode(mode)}
          />
          </div>
        </>
        )}
      </div>
      {usageStrip}
    </footer>
  );
});

/**
 * 胶囊活动条：贴在输入框正上方，表示 Agent 正在做什么。
 * 文案由调用方给（App 从当前 turn 的工具/思考状态推导），
 * 这里只负责光环、三点、波形和实时计时，hover 时暂停。
 */
function ComposerActivityCapsule({ label }: { label: string }) {
  const [elapsed, setElapsed] = React.useState(0);
  React.useEffect(() => {
    setElapsed(0);
    const timer = window.setInterval(() => setElapsed((value) => value + 0.1), 100);
    return () => window.clearInterval(timer);
  }, [label]);
  return (
    <div className="composerCapsule" role="status" aria-live="polite">
      <span className="composerCapsuleGlow" aria-hidden="true" />
      <span className="composerCapsuleOrb" aria-hidden="true"><i /><i /><i /></span>
      <span className="composerCapsuleText">{label}</span>
      <span className="composerCapsuleWave" aria-hidden="true"><b /><b /><b /><b /><b /></span>
      <span className="composerCapsuleElapsed">{elapsed.toFixed(1)}s</span>
    </div>
  );
}

/** 让输入提示直接说明当前提交会创建什么，避免把 Goal / Workflow 误当普通聊天。 */
function executionModePlaceholder(mode: ComposerExecutionMode, locale: RunConfig['locale']): string {
  return executionModePlaceholderText(mode, locale) ?? t(locale, 'placeholder');
}

function modelPresetMatchesConfig(preset: ModelPreset, config: RunConfig): boolean {
  const entries = Object.entries(preset.config) as Array<[keyof RunConfig, RunConfig[keyof RunConfig] | undefined]>;
  return entries.length > 0 && entries.every(([key, value]) => value === undefined || config[key] === value);
}

function readComposerHistory(): string[] {
  try {
    const raw = window.localStorage.getItem(COMPOSER_HISTORY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function writeComposerHistory(text: string, current: string[]): string[] {
  const next = [...current.filter((item) => item !== text), text].slice(-COMPOSER_HISTORY_LIMIT);
  try {
    window.localStorage.setItem(COMPOSER_HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // localStorage can fail in private or constrained browser contexts.
    // 浏览器隐私模式或受限环境下 localStorage 可能会失败，这里保持静默。
  }
  return next;
}

function modelPresetSummary(config: Partial<RunConfig>): string {
  return [config.provider, config.model].filter(Boolean).join(' / ') || 'model';
}

function modelDisplayName(model?: string): string {
  const value = model?.trim() ?? '';
  if (!value) return 'model';
  const segments = value.split(/\s*\/\s*/).filter(Boolean);
  return (segments.at(-1) ?? value).replace(/:(?:featherless-ai)$/i, '');
}

function modelPresetTooltip(config: Partial<RunConfig>): string {
  return [
    modelPresetSummary(config),
    config.baseUrl ? `API: ${config.baseUrl}` : '',
    config.reasoningEffort ? `Reasoning: ${config.reasoningEffort}` : '',
  ].filter(Boolean).join('\n');
}

function RemotePlatformIcon({ platform }: { platform: RemoteAssistantPlatform }) {
  return (
    <span className={`remotePlatformIcon ${platform}`} aria-hidden="true">
      {platform === 'weixin' ? '微' : '钉'}
    </span>
  );
}

function remoteBindingView(
  botConfig: BotConfig | null,
  botStatus: BotStatus | null,
  activeThreadId: string,
  locale: RunConfig['locale'],
): {
  boundPlatforms: RemoteAssistantPlatform[];
  dingtalkHint: string;
  title: string;
  tone: 'ok' | 'warn' | 'muted';
  weixinHint: string;
} {
  const connected = Boolean(botConfig?.weixin.accountId) || botStatus?.weixin?.connected === true;
  const dingtalkConfigured = Boolean(botConfig?.dingtalk.enabled && botConfig.dingtalk.clientId && botConfig.dingtalk.clientSecret)
    || botStatus?.dingtalk?.configured === true;
  const platforms = [
    {
      name: locale === 'zh' ? '微信' : 'WeChat',
      platform: 'weixin' as const,
      boundThreadId: botConfig?.weixin.activeThreadId?.trim() ?? '',
    },
    {
      name: locale === 'zh' ? '钉钉' : 'DingTalk',
      platform: 'dingtalk' as const,
      boundThreadId: botConfig?.dingtalk.activeThreadId?.trim() ?? '',
    },
  ];
  const current = platforms.filter((platform) => activeThreadId && platform.boundThreadId === activeThreadId);
  const weixinHint = connected
    ? (locale === 'zh' ? '绑定到当前对话' : 'Bind to this chat')
    : (locale === 'zh' ? '扫码连接并绑定' : 'Scan to connect and bind');
  const dingtalkHint = dingtalkConfigured
    ? (locale === 'zh' ? '绑定到当前对话' : 'Bind to this chat')
    : (locale === 'zh' ? '先在设置中配置' : 'Configure in settings first');
  if (current.length > 0) {
    const names = current.map((platform) => platform.name).join(locale === 'zh' ? '、' : ', ');
    return {
      boundPlatforms: current.map((platform) => platform.platform),
      dingtalkHint,
      title: locale === 'zh' ? `${names}已绑定到当前对话` : `${names} bound to this chat`,
      tone: 'ok',
      weixinHint,
    };
  }
  const elsewhere = platforms.filter((platform) => platform.boundThreadId);
  if (elsewhere.length > 0) {
    return {
      boundPlatforms: [],
      dingtalkHint,
      title: locale === 'zh' ? '选择远程助手平台' : 'Select a remote assistant',
      tone: 'warn',
      weixinHint,
    };
  }
  return {
    boundPlatforms: [],
    dingtalkHint,
    title: locale === 'zh' ? '选择远程助手平台' : 'Select a remote assistant',
    tone: 'muted',
    weixinHint,
  };
}