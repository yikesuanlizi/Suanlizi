import { create } from 'zustand';
import type { OpsTaskAnchor } from '../../components/OpsTaskAnchorCard.js';
import type { OpsTaskTimelineEvent } from '../../components/workbench/OpsTaskInspector.js';
import type { KnowledgeScopeSelection } from '../../api/knowledgeClient.js';
import type { OpsTaskSession } from '@suanlizi/protocol';
import type { WorkflowBlueprintCompileResult, WorkflowComponentDefinition, WorkflowPlanDraft } from './workflow.js';

/** zustand setter 与 useState setter 签名兼容：支持值或 (current) => next。 */
type Setter<T> = (next: T | ((current: T) => T)) => void;

export type WorkspaceView = 'chat' | 'workflow';
export type OpsTaskDetail = { threadId: string; task: OpsTaskSession; events: OpsTaskTimelineEvent[] } | null;

export type WorkflowState = {
  workflowPlanning: boolean;
  workflowSaving: boolean;
  workflowRuntimeBusy: boolean;
  workflowComponents: WorkflowComponentDefinition[];
  workflowBlueprint: WorkflowBlueprintCompileResult | null;
  workflowPlanDraft: WorkflowPlanDraft | null;
  workflowSelectedNodeIds: string[];
  workspaceView: WorkspaceView;
  opsTaskAnchor: OpsTaskAnchor | null;
  opsTaskAnchorBusy: boolean;
  opsTaskDetail: OpsTaskDetail;
  opsKnowledgeScope: KnowledgeScopeSelection | null;

  setWorkflowPlanning: Setter<boolean>;
  setWorkflowSaving: Setter<boolean>;
  setWorkflowRuntimeBusy: Setter<boolean>;
  setWorkflowComponents: Setter<WorkflowComponentDefinition[]>;
  setWorkflowBlueprint: Setter<WorkflowBlueprintCompileResult | null>;
  setWorkflowPlanDraft: Setter<WorkflowPlanDraft | null>;
  setWorkflowSelectedNodeIds: Setter<string[]>;
  setWorkspaceView: Setter<WorkspaceView>;
  setOpsTaskAnchor: Setter<OpsTaskAnchor | null>;
  setOpsTaskAnchorBusy: Setter<boolean>;
  setOpsTaskDetail: Setter<OpsTaskDetail>;
  setOpsKnowledgeScope: Setter<KnowledgeScopeSelection | null>;
};

function setter<T>(set: (fn: (s: WorkflowState) => Partial<WorkflowState>) => void, key: keyof WorkflowState): Setter<T> {
  return (next) => set((s) => ({ [key]: typeof next === 'function' ? (next as (c: T) => T)(s[key] as T) : next }) as Partial<WorkflowState>);
}

export const useWorkflowStore = create<WorkflowState>()((set) => ({
  workflowPlanning: false,
  workflowSaving: false,
  workflowRuntimeBusy: false,
  workflowComponents: [],
  workflowBlueprint: null,
  workflowPlanDraft: null,
  workflowSelectedNodeIds: [],
  workspaceView: 'chat',
  opsTaskAnchor: null,
  opsTaskAnchorBusy: false,
  opsTaskDetail: null,
  opsKnowledgeScope: null,

  setWorkflowPlanning: setter<boolean>(set, 'workflowPlanning'),
  setWorkflowSaving: setter<boolean>(set, 'workflowSaving'),
  setWorkflowRuntimeBusy: setter<boolean>(set, 'workflowRuntimeBusy'),
  setWorkflowComponents: setter<WorkflowComponentDefinition[]>(set, 'workflowComponents'),
  setWorkflowBlueprint: setter<WorkflowBlueprintCompileResult | null>(set, 'workflowBlueprint'),
  setWorkflowPlanDraft: setter<WorkflowPlanDraft | null>(set, 'workflowPlanDraft'),
  setWorkflowSelectedNodeIds: setter<string[]>(set, 'workflowSelectedNodeIds'),
  setWorkspaceView: setter<WorkspaceView>(set, 'workspaceView'),
  setOpsTaskAnchor: setter<OpsTaskAnchor | null>(set, 'opsTaskAnchor'),
  setOpsTaskAnchorBusy: setter<boolean>(set, 'opsTaskAnchorBusy'),
  setOpsTaskDetail: setter<OpsTaskDetail>(set, 'opsTaskDetail'),
  setOpsKnowledgeScope: setter<KnowledgeScopeSelection | null>(set, 'opsKnowledgeScope'),
}));
