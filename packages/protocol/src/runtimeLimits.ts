/**
 * Runtime timeout limits shared by the API, the protocol metadata and the
 * desktop settings page. Keeping one source avoids the settings UI drifting
 * away from the server clamp (the old tool-timeout UI allowed more than the
 * server actually accepted, and the value was silently reduced on save).
 */
export interface RuntimeTimeoutLimit {
  min: number;
  max: number;
  default: number;
}

export const RUNTIME_TIMEOUT_LIMITS = {
  /** Time until the model starts responding (response headers). */
  modelTimeoutSeconds: { min: 10, max: 3_600, default: 120 } as RuntimeTimeoutLimit,
  /** Idle time between streamed chunks; every chunk resets it. */
  streamIdleTimeoutSeconds: { min: 5, max: 3_600, default: 300 } as RuntimeTimeoutLimit,
  /** A single tool execution, including MCP tools. */
  toolTimeoutSeconds: { min: 10, max: 3_600, default: 120 } as RuntimeTimeoutLimit,
} as const;
