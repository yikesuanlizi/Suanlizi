import React, { memo } from 'react';
import { deriveModelDisplayName } from '@suanlizi/protocol';
import type { RunConfig } from '../config/config.js';
import { extractUrlTokens, summarizeUrlToken } from '../features/input/composerInput.js';
import type { SlashCommandOption } from '../features/slash/slashCommands.js';
import type { ComposerExecutionMode, ComposerThinkingMode } from '../features/composer/executionMode.js';
import { executionModePlaceholderText } from '../features/composer/executionMode.js';
import TextareaAutosize from 'react-textarea-autosize';
import { t } from '../shared/i18n.js';
import type { ComposerDraftTextFile } from '../api/composerDraftClient.js';
import { DevelopmentBranchPicker } from './DevelopmentBranchPicker.js';
import { WorkspacePicker } from './WorkspacePicker.js';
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
import { pendingMessagePreview, shouldQueueComposerMessage, type PendingComposerMessage } from '../features/composer/pendingMessage.js';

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
  workflowMode = false,
  workflowPlanning = false,
  workspaceRoot = '',
  workspaceOptions = [],
  workspaceNames = {},
  onSelectWorkspace = () => undefined,
  onPickWorkspaceFolder = async () => null,
  onCreateWorkspace = async () => undefined,
  developmentBranch = '',
  onSelectDevelopmentBranch = () => undefined,
  onDevelopmentBranchError = () => undefined,
  usageStrip,
  subagents = [],
  selectedSubagentId,
  onOpenSubagent,
  pendingMessages = [],
  onQueueMessage = () => false,
  onSendPendingMessage = () => undefined,
  onEditPendingMessage = () => undefined,
  onDeletePendingMessage = () => undefined,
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
  onOpenTextFile?: (file: ComposerTextFile) => void;
  onRemoveTextFile?: (fileId: string) => void;
  workflowMode?: boolean;
  workflowPlanning?: boolean;
  workspaceRoot?: string;
  /** 可选的工作区列表（历史工作区 + 当前工作区）。 */
  workspaceOptions?: string[];
  /** 切换当前线程的工作区；空串表示切回纯对话模式。 */
  onSelectWorkspace?: (workspaceRoot: string) => void | Promise<void>;
  /** 工作区显示名（路径是键，名称只是标签）。 */
  workspaceNames?: Record<string, string>;
  /** 打开系统文件夹选择器，返回选中的目录；取消返回 null。 */
  onPickWorkspaceFolder?: () => Promise<string | null>;
  /** 新建工作区：写入显示名并把当前线程切到该工作区。 */
  onCreateWorkspace?: (workspaceRoot: string, name: string) => void | Promise<void>;
  /** 当前线程选定的开发分支；为空表示尚未选择。 */
  developmentBranch?: string;
  /** 选定开发分支后的回调（负责写入线程配置）；失败时应抛错以便回滚。 */
  onSelectDevelopmentBranch?: (branch: string) => void | Promise<void>;
  /** 分支相关失败时的回调（用于把原因写进事件流）。 */
  onDevelopmentBranchError?: (message: string) => void;
  usageStrip?: React.ReactNode;
  /** 当前线程的待发送消息；按入队顺序显示在输入框上方。 */
  subagents?: import('../shared/types.js').SubagentStatusRow[];
  selectedSubagentId?: string;
  onOpenSubagent?(threadId: string): void;
  pendingMessages?: PendingComposerMessage[];
  /** Agent 忙时按回车：把当前输入暂存为待发送消息（不打断当前任务）。 */
  onQueueMessage?: () => Promise<boolean> | boolean;
  onSendPendingMessage?: (id: string) => void | Promise<void>;
  onEditPendingMessage?: (id: string) => void;
  onDeletePendingMessage?: (id: string) => void;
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

  /** 忙时回车：把输入放进待发送队列，而不是静默丢弃。 */
  async function queueCurrentComposerMessage(): Promise<void> {
    if (!shouldQueueComposerMessage({
      busy,
      text: input,
      imageCount: images.length,
      fileReferenceCount: fileReferences.length,
    })) return;
    const queuedText = input.trim();
    const queued = await onQueueMessage();
    if (queued === false) return;
    if (queuedText) historyRef.current = writeComposerHistory(queuedText, historyRef.current);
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

  /* 权限 chip 的三个选项提出来：Chip 定宽后标签会被截断，
     title 要用当前选项的完整名字，这样悬浮仍能看到全文。
     — English: extracted so the truncated chip can still show the full label on hover. */
  const permissionOptions = [
    { value: 'read_only', label: config.locale === 'zh' ? '只读审阅' : 'Read only', icon: <Icon name="hand" />, tone: 'plum' as const },
    { value: 'workspace', label: config.locale === 'zh' ? '工作区写入' : 'Workspace write', icon: <Icon name="messageShield" />, tone: 'success' as const },
    { value: 'danger_full_access', label: config.locale === 'zh' ? '完全自主' : 'Full autonomy', icon: <Icon name="shieldAlert" />, tone: 'warning' as const },
  ];
  const permissionLabel = permissionOptions.find((option) => option.value === config.permissions)?.label
    ?? (config.locale === 'zh' ? '权限模式' : 'Permission mode');

  const composerAccessories = (<>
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
                {/* 键盘提示收在右侧：按键片 + 一句动词，光秃秃两个键帽
                    没人知道「Enter 是干什么的」。 */}
                <span className="slashPaletteHintKeys">
                  <kbd>↑↓</kbd>
                  <em>{config.locale === 'zh' ? '选择' : 'Select'}</em>
                  <kbd>Enter</kbd>
                  <em>{config.locale === 'zh' ? '执行' : 'Run'}</em>
                </span>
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
  </>);

  return (
    <footer
      className={['composer', draggingImage ? 'dragging' : '', !rightPaneVisible ? 'compactWidth' : 'balancedWidth'].filter(Boolean).join(' ')}
      onDragEnter={(event) => { event.preventDefault(); setDraggingImage(true); }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={() => setDraggingImage(false)}
      onDrop={handleDrop}
    >
      {subagents.length > 0 && onOpenSubagent ? (
        <div className="composerAgents" role="group" aria-label={config.locale === 'zh' ? '子智能体' : 'Sub-agents'}
          onWheel={event => {
            const strip = event.currentTarget;
            if (!event.deltaX && strip.scrollWidth > strip.clientWidth) strip.scrollLeft += event.deltaY;
          }}>
          {subagents.map(row => (
            <button type="button" key={row.threadId} aria-pressed={selectedSubagentId === row.threadId}
              title={[row.role, row.title, row.statusLabel].filter(Boolean).join(' · ')}
              onClick={() => onOpenSubagent(row.threadId)}>
              <Icon name="agentGroup" />
              <span>{row.role || row.title}</span>
              <small className="agentState" data-tone={row.tone}>{row.statusLabel}</small>
            </button>
          ))}
        </div>
      ) : null}
      {activityLabel ? <ComposerActivityCapsule label={activityLabel} /> : null}
      {pendingMessages.length > 0 ? (
            <div className="pendingMessageStack" role="region" aria-label={config.locale === 'zh' ? '待发送消息' : 'Pending messages'}>
              {pendingMessages.map((message) => (
                <div className={message.sendNow ? 'pendingMessageCard priority' : 'pendingMessageCard'} key={message.id}>
                  <span className="pendingMessageAccent" aria-hidden="true" />
                  <div className="pendingMessageBody">
                    <div className="pendingMessageMeta">
                      <strong>{config.locale === 'zh' ? '待发送' : 'Pending'}</strong>
                      <span className="pendingMessagePhase">{busy ? (config.locale === 'zh' ? '当前回复结束后发送' : 'After this reply') : (config.locale === 'zh' ? '等待发送' : 'Ready to send')}</span>
                      {message.sendNow ? <span className="pendingMessageBadge">{config.locale === 'zh' ? '回合结束后优先' : 'Next'}</span> : null}
                      {message.images.length > 0 ? <span className="pendingMessageBadge">{config.locale === 'zh' ? `${message.images.length} 张图片` : `${message.images.length} image(s)`}</span> : null}
                      {message.fileReferences.length > 0 ? <span className="pendingMessageBadge">{config.locale === 'zh' ? `${message.fileReferences.length} 个文件` : `${message.fileReferences.length} file(s)`}</span> : null}
                    </div>
                    <p className="pendingMessageText" title={message.text || (config.locale === 'zh' ? '仅附件消息' : 'Attachments only')}>
                      {pendingMessagePreview(message.text) || (config.locale === 'zh' ? '仅附件消息' : 'Attachments only')}
                    </p>
                  </div>
                  <div className="pendingMessageActions">
                    <button type="button" className="pendingMessageAction primary" onClick={() => void onSendPendingMessage(message.id)} title={config.locale === 'zh' ? '本轮结束后优先发送' : 'Send after this turn'} aria-label={config.locale === 'zh' ? '本轮结束后优先发送' : 'Send after this turn'}>
                      <Icon name="send" />
                    </button>
                    <button type="button" className="pendingMessageAction" onClick={() => onEditPendingMessage(message.id)} title={config.locale === 'zh' ? '编辑待发送消息' : 'Edit pending message'} aria-label={config.locale === 'zh' ? '编辑待发送消息' : 'Edit pending message'}>
                      <Icon name="pen" />
                    </button>
                    <button type="button" className="pendingMessageAction danger" onClick={() => onDeletePendingMessage(message.id)} title={config.locale === 'zh' ? '删除待发送消息' : 'Delete pending message'} aria-label={config.locale === 'zh' ? '删除待发送消息' : 'Delete pending message'}>
                      <Icon name="trash" />
                    </button>
                  </div>
                </div>
              ))}
              <p className="pendingMessageHint">
                {config.locale === 'zh' ? '不操作时将在当前回合结束后自动发送，不中断任务。' : 'Left untouched, it sends automatically after the current turn without interrupting the task.'}
              </p>
            </div>
          ) : null}
      <div className="composerMain">
        <div className="composerInner">
          {composerAccessories}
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
            {/* 中文注释：输入框左侧只有一个加号，点开是「选择开发分支」。
                这一行是「加号 + 输入框 + 发送按钮」的横向行；上面的命令面板、
                chip、折叠文本各自占一行。
                附件入口不再占工具条的位置：拖拽、粘贴与 @ 引用仍可用。
                — Chinese: the plus on the left of the input opens the branch
                  picker; the attach chip no longer occupies the tool row. */}
            <div className="composerInputLine">
              <button
                className="composerAttachButton"
                type="button"
                title={t(config.locale, 'attachFile')}
                aria-label={t(config.locale, 'attachFile')}
                onClick={() => void openAttachmentPicker()}
              >
                <Icon name="plus" />
              </button>
              <TextareaAutosize
                ref={composerInputRef}
                minRows={1}
                maxRows={8}
                value={input}
                placeholder={workflowMode
                  ? (config.locale === 'zh' ? '输入工作流目标或节点修改要求...' : 'Describe a workflow goal or node change...')
                  : activeSlashOption
                    ? (config.locale === 'zh' ? '输入自然语言参数...' : 'Describe what to add...')
                    : thinkingMode === 'workflow'
                      ? (config.locale === 'zh' ? '输入动态工作流目标…' : 'Describe a Dynamic Workflow…')
                      : executionModePlaceholder(executionMode, config.locale)}
                onChange={(event) => updateComposerInput(event.target.value)}
                onPaste={handlePaste}
                onKeyDown={(event) => {
                  if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
                  if (event.key === 'Enter' && (event.repeat || workflowBusy)) {
                    event.preventDefault();
                    return;
                  }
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
                    if (busy) {
                      void queueCurrentComposerMessage();
                      return;
                    }
                    if (!actionBusy) void handleSubmitComposer();
                    return;
                  }
                  if (event.key === 'Escape' && activeSlashOption) {
                    event.preventDefault();
                    setActiveSlashOption(null);
                    updateComposerInput('');
                  }
                }}
              />
              <button
                className={sendButtonClassName}
                type="button"
                onClick={() => busy ? void stopTurn() : actionBusy ? undefined : void handleSubmitComposer()}
                disabled={workflowBusy || actionBusy || (!busy && !input.trim() && images.length === 0 && fileReferences.length === 0)}
                title={workflowBusy ? (config.locale === 'zh' ? '生成计划中' : 'Planning workflow') : busy ? t(config.locale, 'stop') : t(config.locale, 'send')}
                aria-label={workflowBusy ? (config.locale === 'zh' ? '生成计划中' : 'Planning workflow') : busy ? t(config.locale, 'stop') : t(config.locale, 'send')}
              >
                <Icon name={workflowBusy ? 'refresh' : busy ? 'stopCircle' : 'arrowUp'} />
              </button>
            </div>
          </div>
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
          {/* 中文注释：输入框底部的工作区入口。新建任务先进入新对话页，
              在这里选择已有工作区 / 不使用工作区 / 新建工作区（选文件夹 +
              名称，留空与文件夹同名）。 — English: workspace chip below the
              composer; a new task starts as a chat page and binds a workspace here. */}
          <WorkspacePicker
            locale={config.locale}
            workspaceRoot={workspaceRoot}
            options={workspaceOptions}
            workspaceNames={workspaceNames}
            onSelect={onSelectWorkspace}
            onPickFolder={onPickWorkspaceFolder}
            onCreateWorkspace={onCreateWorkspace}
            disabled={workflowBusy || actionBusy}
          />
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
          <DevelopmentBranchPicker
            locale={config.locale}
            workspaceRoot={workspaceRoot}
            branch={developmentBranch}
            onSelect={onSelectDevelopmentBranch}
            onError={onDevelopmentBranchError}
          />
          <input ref={fileInputRef} type="file" multiple onChange={handleFileSelect} hidden />
          {/* 命令入口：原型 new-ui.html:2599 的 chip，文案是一个斜杠。
              命令面板由「输入框以 / 开头」触发（App.tsx 的 shouldShowSlashList），
              此前这个按钮只聚焦输入框、什么都不插，面板永远不弹（用户反馈
              「输入框下的斜杠命令按钮功能触发有点问题」）。
              现在插入 / 并聚焦，面板随即打开。 */}
          <button className="commandChip chip" type="button"
            title={config.locale === 'zh' ? '命令' : 'Command'}
            aria-label={config.locale === 'zh' ? '命令' : 'Command'}
            onClick={() => {
              /* 走 updateComposerInput 而不是裸 setInput：它会把遗留的
                 activeSlashOption 清掉，否则斜杠列表会被 hasActiveSlashOption
                 条件永久压住（用户反馈「斜杠命令不显示了」）。 */
              if (!input.startsWith('/')) {
                updateComposerInput('/');
              } else {
                setActiveSlashOption(null);
              }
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
          {/* 执行模式：唯一状态入口。四个模式收成一枚胶囊，点开才选；
              此前这里还并列画了一份「计划 / Goal / Ops」指示器，同一状态出现
              两处，且手动选档位因为没接 onExecutionModeChange 而不会回写。
              — Chinese: the pill is the single source of truth for the mode. */}
          <ExecutionModePill locale={config.locale} mode={executionMode} onChange={(mode) => onExecutionModeChange(mode)} />
          {/* 权限 chip 是定宽的：`完全自主`/`工作区写入`/`只读审阅` 三个长度
              不同的标签会让这枚 chip 反复伸缩，把右边一串控件推着走；
              长度固定后截断显示，完整值放在 title 里悬浮可见。
              — English: fixed-width chip; the full label lives in `title`. */}
          <DropdownSelect ariaLabel={config.locale === 'zh' ? '权限模式' : 'Permission mode'} className="modeSelect permissionSelect chip--perm" title={permissionLabel} value={config.permissions} onChange={(permissions) => updateThreadChoice('permissions', permissions as NonNullable<ThreadConfigOverrides['permissions']>)} options={permissionOptions} />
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

/* 模型短名派生已收进协议层（packages/protocol/src/modelDisplayName.ts），
   agent 的 resolve_model_name 工具与这里共用同一份规则；本地不再保留私有
   副本，避免两边慢慢漂移。
   — English: the display-name derivation now lives in the protocol package and
     is shared with the resolve_model_name agent tool. */
const modelDisplayName = deriveModelDisplayName;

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