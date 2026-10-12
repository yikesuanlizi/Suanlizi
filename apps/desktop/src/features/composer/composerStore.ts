import { create } from 'zustand';
import type { SlashCommandOption } from '../slash/slashCommands.js';
import type { ComposerDraftTextFile } from '../../api/composerDraftClient.js';
import type { ComposerExecutionMode, ComposerThinkingMode } from './executionMode.js';
import { defaultConfig } from '../../config/defaults.js';
import { readStored } from '../../shared/storage.js';
import { RUN_CONFIG_STORAGE_KEY, type RunConfig } from '../../config/config.js';

/** main.tsx 原内联类型 — 与 useState 声明处的形状保持一致。 */
export type ComposerImage = { name: string; dataUrl: string; draftId?: string };
export type ComposerTextFile = ComposerDraftTextFile;
export type PreparingTurn = { threadId: string; turnId?: string };
export type ComposerTextPreview = { fileId: string; name: string; content: string } | null;

/** zustand setter 与 useState setter 签名兼容：支持值或 (current) => next。 */
type Setter<T> = (next: T | ((current: T) => T)) => void;

export type ComposerState = {
  input: string;
  images: ComposerImage[];
  composerTextFiles: ComposerTextFile[];
  composerFileReferences: string[];
  composerTextPreview: ComposerTextPreview;
  draggingImage: boolean;
  activeSlashOption: SlashCommandOption | null;
  executionMode: ComposerExecutionMode;
  thinkingMode: ComposerThinkingMode;
  busy: boolean;
  preparingTurn: PreparingTurn | null;
  actionBusy: boolean;

  setInput: Setter<string>;
  setImages: Setter<ComposerImage[]>;
  setComposerTextFiles: Setter<ComposerTextFile[]>;
  setComposerFileReferences: Setter<string[]>;
  setComposerTextPreview: Setter<ComposerTextPreview>;
  setDraggingImage: Setter<boolean>;
  setActiveSlashOption: Setter<SlashCommandOption | null>;
  setExecutionMode: Setter<ComposerExecutionMode>;
  setThinkingMode: Setter<ComposerThinkingMode>;
  setBusy: Setter<boolean>;
  setPreparingTurn: Setter<PreparingTurn | null>;
  setActionBusy: Setter<boolean>;
};

function setter<T>(set: (fn: (s: ComposerState) => Partial<ComposerState>) => void, key: keyof ComposerState): Setter<T> {
  return (next) => set((s) => ({ [key]: typeof next === 'function' ? (next as (c: T) => T)(s[key] as T) : next }) as Partial<ComposerState>);
}

/** thinkingMode 初始值等价于 main.tsx 的 () => config.reasoningEffort（读取本地存储的 run config）。 */
function initialThinkingMode(): ComposerThinkingMode {
  const config: RunConfig = { ...defaultConfig, ...readStored<Partial<RunConfig>>(RUN_CONFIG_STORAGE_KEY, {}) };
  return config.reasoningEffort;
}

export const useComposerStore = create<ComposerState>()((set) => ({
  input: '',
  images: [],
  composerTextFiles: [],
  composerFileReferences: [],
  composerTextPreview: null,
  draggingImage: false,
  activeSlashOption: null,
  executionMode: 'chat',
  thinkingMode: initialThinkingMode(),
  busy: false,
  preparingTurn: null,
  actionBusy: false,

  setInput: setter<string>(set, 'input'),
  setImages: setter<ComposerImage[]>(set, 'images'),
  setComposerTextFiles: setter<ComposerTextFile[]>(set, 'composerTextFiles'),
  setComposerFileReferences: setter<string[]>(set, 'composerFileReferences'),
  setComposerTextPreview: setter<ComposerTextPreview>(set, 'composerTextPreview'),
  setDraggingImage: setter<boolean>(set, 'draggingImage'),
  setActiveSlashOption: setter<SlashCommandOption | null>(set, 'activeSlashOption'),
  setExecutionMode: setter<ComposerExecutionMode>(set, 'executionMode'),
  setThinkingMode: setter<ComposerThinkingMode>(set, 'thinkingMode'),
  setBusy: setter<boolean>(set, 'busy'),
  setPreparingTurn: setter<PreparingTurn | null>(set, 'preparingTurn'),
  setActionBusy: setter<boolean>(set, 'actionBusy'),
}));
