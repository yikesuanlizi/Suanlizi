import { create } from 'zustand';
import type { ThreadChildInfo, ThreadItem, ThreadMeta, ThreadUsage, TurnMeta } from '../../shared/types.js';
import type { TranscriptFollowState } from './transcriptFollow.js';

/** compactionPressure 的形状（与 main.tsx 原内联类型一致）。 */
export type CompactionPressure = {
  status?: string;
  estimatedTokens?: number;
  hardThreshold?: number;
  maxTokens?: number;
  windowKnown?: boolean;
  softThreshold?: number;
  ratio?: number;
} | null;

/** zustand setter 与 useState setter 签名兼容：支持值或 (current) => next。 */
type Setter<T> = (next: T | ((current: T) => T)) => void;

export type TranscriptState = {
  threadId: string;
  turns: TurnMeta[];
  items: ThreadItem[];
  threadUsage: ThreadUsage | null;
  compactionPressure: CompactionPressure;
  threadChildren: ThreadChildInfo[];
  runningTurnIds: Set<string>;
  unreadThreadIds: Set<string>;
  status: string;
  transcriptFollow: TranscriptFollowState;
  threads: ThreadMeta[];
  threadFilter: string;

  setThreadId: Setter<string>;
  setTurns: Setter<TurnMeta[]>;
  setItems: Setter<ThreadItem[]>;
  setThreadUsage: Setter<ThreadUsage | null>;
  setCompactionPressure: Setter<CompactionPressure>;
  setThreadChildren: Setter<ThreadChildInfo[]>;
  setRunningTurnIds: Setter<Set<string>>;
  setUnreadThreadIds: Setter<Set<string>>;
  setStatus: Setter<string>;
  setTranscriptFollow: Setter<TranscriptFollowState>;
  setThreads: Setter<ThreadMeta[]>;
  setThreadFilter: Setter<string>;
};

function setter<T>(set: (fn: (s: TranscriptState) => Partial<TranscriptState>) => void, key: keyof TranscriptState): Setter<T> {
  return (next) => set((s) => ({ [key]: typeof next === 'function' ? (next as (c: T) => T)(s[key] as T) : next }) as Partial<TranscriptState>);
}

export const useTranscriptStore = create<TranscriptState>()((set) => ({
  threadId: '',
  turns: [],
  items: [],
  threadUsage: null,
  compactionPressure: null,
  threadChildren: [],
  runningTurnIds: new Set<string>(),
  unreadThreadIds: new Set<string>(),
  status: 'Idle',
  transcriptFollow: { following: true, showReturnToBottom: false },
  threads: [],
  threadFilter: '',

  setThreadId: setter<string>(set, 'threadId'),
  setTurns: setter<TurnMeta[]>(set, 'turns'),
  setItems: setter<ThreadItem[]>(set, 'items'),
  setThreadUsage: setter<ThreadUsage | null>(set, 'threadUsage'),
  setCompactionPressure: setter<CompactionPressure>(set, 'compactionPressure'),
  setThreadChildren: setter<ThreadChildInfo[]>(set, 'threadChildren'),
  setRunningTurnIds: setter<Set<string>>(set, 'runningTurnIds'),
  setUnreadThreadIds: setter<Set<string>>(set, 'unreadThreadIds'),
  setStatus: setter<string>(set, 'status'),
  setTranscriptFollow: setter<TranscriptFollowState>(set, 'transcriptFollow'),
  setThreads: setter<ThreadMeta[]>(set, 'threads'),
  setThreadFilter: setter<string>(set, 'threadFilter'),
}));
