import { create } from 'zustand';
import type { ComposerDraftTextFile } from '../../api/composerDraftClient.js';
import type { ComposerExecutionMode, ComposerThinkingMode } from './executionMode.js';
import type { SlashCommandOption } from '../slash/slashCommands.js';

type ComposerImage = { name: string; dataUrl: string; draftId?: string };
type ComposerTextFile = ComposerDraftTextFile;
type PreparingTurn = { threadId: string; turnId?: string };

/** zustand setter 与 useState setter 签名兼容：支持值或 (current) => next。 */
type Setter<T> = (next: T | ((current: T) => T)) => void;

export type ComposerState = {
  input: string;
  images: ComposerImage[];
  composerTextFiles: ComposerTextFile[];
  composerFileReferences: string[];
  composerTextPreview: { fileId: string; name: string; content: string } | null;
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
  setComposerTextPreview: Setter<{ fileId: string; name: string; content: string } | null>;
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

export const useComposerStore = create<ComposerState>()((set) => ({
  input: '',
  images: [],
  composerTextFiles: [],
  composerFileReferences: [],
  composerTextPreview: null,
  draggingImage: false,
  activeSlashOption: null,
  executionMode: 'chat',
  // 惰性初值原本是 config.reasoningEffort（跨 slice 依赖）；main.tsx 用
  // useEffect 在 config hydration 后同步真实值。
  thinkingMode: 'medium',
  busy: false,
  preparingTurn: null,
  actionBusy: false,

  setInput: setter<string>(set, 'input'),
  setImages: setter<ComposerImage[]>(set, 'images'),
  setComposerTextFiles: setter<ComposerTextFile[]>(set, 'composerTextFiles'),
  setComposerFileReferences: setter<string[]>(set, 'composerFileReferences'),
  setComposerTextPreview: setter<{ fileId: string; name: string; content: string } | null>(set, 'composerTextPreview'),
  setDraggingImage: setter<boolean>(set, 'draggingImage'),
  setActiveSlashOption: setter<SlashCommandOption | null>(set, 'activeSlashOption'),
  setExecutionMode: setter<ComposerExecutionMode>(set, 'executionMode'),
  setThinkingMode: setter<ComposerThinkingMode>(set, 'thinkingMode'),
  setBusy: setter<boolean>(set, 'busy'),
  setPreparingTurn: setter<PreparingTurn | null>(set, 'preparingTurn'),
  setActionBusy: setter<boolean>(set, 'actionBusy'),
}));

