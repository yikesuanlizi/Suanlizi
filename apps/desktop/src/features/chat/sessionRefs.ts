/**
 * 会话域共享 ref 的模块级单例。
 *
 * 这些 ref 原本在 App 组件内用 useRef 保存，被会话簇（loadThread/sendMessage/SSE 编排等）
 * 和 App 内多个 effect 共享。由于 App 是单实例桌面应用，把它们提升为模块级单例与 useRef
 * 行为等价（跨渲染保持引用、不指向 DOM、无需随组件卸载重置）。
 *
 * 指向 DOM 的 ref（transcriptRef/virtuosoRef/composerInputRef 等）仍留在组件内，不在此处。
 */
import type { RunConfig } from '../../config/config.js';
import { createLatestRequestGuard } from './latestRequestGuard.js';
import { useConfigStore } from '../config/configStore.js';
import { useTranscriptStore } from './transcriptStore.js';

export type TurnWatch = { epoch: number; timer: number | null; threadId: string; knownTurnIds: Set<string> } | null;

export const globalConfigRef: { current: RunConfig } = { current: useConfigStore.getState().config };
export const persistedThreadIdRef: { current: string } = { current: '' };
export const threadIdRef: { current: string } = { current: useTranscriptStore.getState().threadId };
export const eventCounter: { current: number } = { current: 0 };
export const eventSourceRef: { current: EventSource | null } = { current: null };
export const activeTurnThreadIdRef: { current: string } = { current: '' };
export const activeTurnIdRef: { current: string } = { current: '' };
export const threadLoadGuardRef = { current: createLatestRequestGuard() };
export const sendMessageGuardRef = { current: createLatestRequestGuard() };
export const turnWatchRef: { current: TurnWatch } = { current: null };
export const turnWatchEpochRef: { current: number } = { current: 0 };
export const threadEventSourceGenerationRef: { current: number } = { current: 0 };
export const eventSourceRecoveryTimerRef: { current: number | null } = { current: null };
export const eventStreamRafRef: { current: number | null } = { current: null };
export const opsStartGenerationRef: { current: number } = { current: 0 };
export const opsActionOwnerRef: { current: number | null } = { current: null };
export const opsStartLoadTargetRef: { current: string | null } = { current: null };