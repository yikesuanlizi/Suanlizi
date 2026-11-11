import type { ThreadId, TurnId } from './types.js';

export type ContextCardKind =
  | 'pinned_file'
  | 'knowledge_doc'
  | 'preference'
  | 'episode'
  | 'conversation_handoff';

export type ContextScope = 'global' | 'workspace' | 'thread' | 'session';
export type ContextMode = 'chat' | 'ops';
export type ContextTrust = 'user' | 'derived' | 'untrusted';
export type ContextTier = 'hot' | 'warm' | 'cold';

export interface ContextSourceRef {
  store: string;
  id: string;
  path?: string;
}

export interface ContextCardSpan {
  threadId: ThreadId;
  turnStartIndex: number;
  turnEndIndex: number;
  startedAt: string;
  endedAt: string;
}

export interface ContextCardConflict {
  key: string;
  values: Array<{ text: string; sourceId: string }>;
}

/**
 * Unified recall card. It is an index/projection over an original source:
 * `sourceRefs` must point back to that source, which remains authoritative.
 */
export interface ContextCard {
  id: string;
  kind: ContextCardKind;
  title: string;
  l0: string;
  l1: string;
  l2Uri?: string;
  scope: ContextScope;
  modes: ContextMode[];
  trust: ContextTrust;
  tier: ContextTier;
  sourceRefs: ContextSourceRef[];
  topicKey?: string;
  spans?: ContextCardSpan[];
  revision?: number;
  mergedFrom?: string[];
  supersedes?: string[];
  conflicts?: ContextCardConflict[];
  contentHash: string;
  updatedAt: string;
}

export interface ContextRecallContext {
  threadId: ThreadId;
  turnId?: TurnId;
  workspaceRoot: string;
  mode: ContextMode;
  userInput: string;
  pinnedPaths: string[];
  knowledgeBaseIds?: string[];
  activeGoal?: string;
  selectedArtifacts?: string[];
}

export interface ContextCardProvider {
  id: string;
  phase: 'prefetch' | 'before_turn' | 'before_model';
  priority?: number;
  budgetTokens: number;
  timeoutMs: number;
  provide(ctx: ContextRecallContext, signal: AbortSignal): Promise<ContextCard[]>;
}