import { create } from 'zustand';
import type { OpsTaskSession } from '@suanlizi/protocol';
import type { WorkflowBlueprintCompileResult, WorkflowComponentDefinition, WorkflowPlanDraft } from './workflow.js';

/** zustand setter 与 useState setter 签名兼容：支持值或 (current) => next。 */
type Setter<T> = (next: T | ((current: T) => T)) => void;

export type WorkflowState = {
  workflowPlanning: boolean;
  workflowSaving: boolean;
  workflowRuntimeBusy: boolean;
  workflowPlanDraft: WorkflowPlanDraft | null;
  workflowComponents: WorkflowComponentDefinition[];
  workflowBlueprint: WorkflowBlueprintCompileResult | null;
  workflowSelectedNodeIds: string[];
  opsTask: OpsTaskSession | null;
  opsTaskBusy: boolean;

  setWorkflowPlanning: Setter<boolean>;
  setWorkflowSaving: Setter<boolean>;
  setWorkflowRuntimeBusy: Setter<boolean>;
  setWorkflowPlanDraft: Setter<WorkflowPlanDraft | null>;
  setWorkflowComponents: Setter<WorkflowComponentDefinition[]>;
  setWorkflowBlueprint: Setter<WorkflowBlueprintCompileResult | null>;
  setWorkflowSelectedNodeIds: Setter<string[]>;
  setOpsTask: Setter<OpsTaskSession | null>;
  setOpsTaskBusy: Setter<boolean>;
};

function setter<T>(set: (fn: (s: WorkflowState) => Partial<WorkflowState>) => void, key: keyof WorkflowState): Setter<T> {
  return (next) => set((s) => ({ [key]: typeof next === 'function' ? (next as (c: T) => T)(s[key] as T) : next }) as Partial<WorkflowState>);
}

export const useWorkflowStore = create<WorkflowState>()((set) => ({
  workflowPlanning: false,
  workflowSaving: false,
  workflowRuntimeBusy: false,
  workflowPlanDraft: null,
  workflowComponents: [],
  workflowBlueprint: null,
  workflowSelectedNodeIds: [],
  opsTask: null,
  opsTaskBusy: false,

  setWorkflowPlanning: setter<boolean>(set, 'workflowPlanning'),
  setWorkflowSaving: setter<boolean>(set, 'workflowSaving'),
  setWorkflowRuntimeBusy: setter<boolean>(set, 'workflowRuntimeBusy'),
  setWorkflowPlanDraft: setter<WorkflowPlanDraft | null>(set, 'workflowPlanDraft'),
  setWorkflowComponents: setter<WorkflowComponentDefinition[]>(set, 'workflowComponents'),
  setWorkflowBlueprint: setter<WorkflowBlueprintCompileResult | null>(set, 'workflowBlueprint'),
  setWorkflowSelectedNodeIds: setter<string[]>(set, 'workflowSelectedNodeIds'),
  setOpsTask: setter<OpsTaskSession | null>(set, 'opsTask'),
  setOpsTaskBusy: setter<boolean>(set, 'opsTaskBusy'),
}));
