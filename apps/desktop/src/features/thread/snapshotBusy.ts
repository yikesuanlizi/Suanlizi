export interface BusySnapshotTurn {
  turnId: string;
  status?: string | null;
}

export interface BusySnapshotDecisionInput {
  turns: BusySnapshotTurn[];
  runtimeStatus?: string | null;
  reconcileBusy?: boolean;
  knownTurnIds?: ReadonlySet<string>;
  terminalTurnId?: string | null;
  requestEpoch?: number;
  watchEpoch?: number;
}

export interface BusySnapshotDecision {
  /** Stale reconciliation polls may merge items, but must not change lifecycle state. */
  applyLifecycle: boolean;
  busy: boolean;
  clearPreparingTurn: boolean;
}

const ACTIVE_RUNTIME_STATUSES = new Set(['running', 'stopping', 'waiting_user_input']);

/**
 * POST /turn can remain in flight after the turn has already reached storage.
 * Reconciliation uses the persisted turn list as the source of truth: once a
 * new turn exists and no turn is running, the composer must be released even
 * if the older POST response or runtime status is still stale.
 */
export function resolveSnapshotBusy(input: BusySnapshotDecisionInput): BusySnapshotDecision {
  const reconcileRequested = input.reconcileBusy === true;
  const epochCurrent = input.requestEpoch === undefined
    || input.watchEpoch === undefined
    || input.requestEpoch === input.watchEpoch;
  if (!epochCurrent) {
    return { applyLifecycle: false, busy: false, clearPreparingTurn: false };
  }

  const turns = input.turns ?? [];
  const runningTurns = turns.filter((turn) => turn.status === 'running');
  const otherRunningTurn = input.terminalTurnId
    ? runningTurns.some((turn) => turn.turnId !== input.terminalTurnId)
    : false;
  if (input.terminalTurnId && !otherRunningTurn) {
    return { applyLifecycle: true, busy: false, clearPreparingTurn: true };
  }
  if (!reconcileRequested) {
    return { applyLifecycle: true, busy: ACTIVE_RUNTIME_STATUSES.has(input.runtimeStatus ?? ''), clearPreparingTurn: false };
  }
  if (ACTIVE_RUNTIME_STATUSES.has(input.runtimeStatus ?? '')) {
    return { applyLifecycle: true, busy: true, clearPreparingTurn: false };
  }
  /* 已落盘但状态仍是 running 的回合同样意味着忙碌。旧逻辑在 reconcile 分支里
     只看「是否出现了新 turn」，于是快照/校准一到就把正在流式输出的回合误判成
     结束，思考条和头像随之闪烁下线。 */
  // — English: a persisted turn that is still running also means busy; the old
  // reconcile branch ignored it and briefly marked a live turn as finished.
  if (runningTurns.length > 0) {
    return { applyLifecycle: true, busy: true, clearPreparingTurn: false };
  }
  const knownTurnIds = input.knownTurnIds ?? new Set<string>();
  if (!turns.some((turn) => !knownTurnIds.has(turn.turnId))) {
    return { applyLifecycle: true, busy: true, clearPreparingTurn: false };
  }
  return { applyLifecycle: true, busy: false, clearPreparingTurn: true };
}
