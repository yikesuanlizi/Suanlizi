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
  status: string;
  /** 对话正在载入（切换对话、快照还没落地）。空态要避开这段时间，
   *  否则切对话时会先闪一下「未选择对话」的背景。 */
  loading: boolean;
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
  setStatus: Setter<string>;
  setLoading: Setter<boolean>;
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
  status: 'Idle',
  loading: false,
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
  setStatus: setter<string>(set, 'status'),
  setLoading: setter<boolean>(set, 'loading'),
  setTranscriptFollow: setter<TranscriptFollowState>(set, 'transcriptFollow'),
  setThreads: setter<ThreadMeta[]>(set, 'threads'),
  setThreadFilter: setter<string>(set, 'threadFilter'),
}));