import { create } from 'zustand';
import type { AppDialogState } from '../../components/Dialogs.js';
import type { ExternalPreviewRequest } from '../../components/WorkspaceFilesPanel.js';
import type { WeixinLoginState } from '../../api/botClient.js';
import { readRememberedWorkspaceRoots } from '../workspaces/workspaces.js';
import type { AgentDecisionRequest } from '@suanlizi/protocol';
import type { ApprovalRequest, EventLine, SkillDraft } from '../../shared/types.js';

/** zustand setter 与 useState setter 签名兼容：支持值或 (current) => next。 */
type Setter<T> = (next: T | ((current: T) => T)) => void;

/** standard = 紧凑档（1 倍）；wide = 宽档（2.5 倍）。其余值只作为历史兼容的
 *  标签名透传，宽度不再按标签分别存储。 */
export type RightPaneSizingMode = 'standard' | 'wide' | 'files' | 'browser' | 'terminal';
export type BrowserRequest = { threadId: string; version: number } | null;
/** Agent/用户请求打开终端面板；version 自增以触发重复请求。 */
export type TerminalRequest = { threadId: string; version: number } | null;
export type AgentDetailRequest = { ownerThreadId: string; threadId: string; nonce: number } | null;
/** Agent 请求打开的右侧面板；threadId 用于丢弃跨线程的迟到请求。 */
export type AgentPanelRequest = { threadId: string; panel: 'files' | 'browser' | 'terminal'; path?: string; nonce: number } | null;
export type ResponsiveMode = 'side' | 'overlay' | 'sheet';

/** 等价于 main.tsx 的 readStoredRightPaneSizingMode()：首帧未知线程时固定为 standard。 */
function readStoredRightPaneSizingMode(): RightPaneSizingMode {
  return 'standard';
}

export type ShellState = {
  sidebarCollapsed: boolean;
  sidebarOpen: boolean;
  topbarMenuOpen: boolean;
  settingsOpen: boolean;
  settingsHelpOpen: boolean;
  rightPaneVisible: boolean;
  rightPaneSizingMode: RightPaneSizingMode;
  previewRequest: ExternalPreviewRequest | null;
  browserRequest: BrowserRequest;
  terminalRequest: TerminalRequest;
  agentDetailRequest: AgentDetailRequest;
  agentPanelRequest: AgentPanelRequest;
  taskCenterOpen: boolean;
  responsiveMode: ResponsiveMode;
  pendingApprovals: ApprovalRequest[];
  pendingDecision: AgentDecisionRequest | null;
  skillDraft: SkillDraft | null;
  dialog: AppDialogState | null;
  weixinConnectState: WeixinLoginState | null;
  rememberedWorkspaceRoots: string[];

  setSidebarCollapsed: Setter<boolean>;
  setSidebarOpen: Setter<boolean>;
  setTopbarMenuOpen: Setter<boolean>;
  setSettingsOpen: Setter<boolean>;
  setSettingsHelpOpen: Setter<boolean>;
  setRightPaneVisible: Setter<boolean>;
  setRightPaneSizingMode: Setter<RightPaneSizingMode>;
  setPreviewRequest: Setter<ExternalPreviewRequest | null>;
  setBrowserRequest: Setter<BrowserRequest>;
  setTerminalRequest: Setter<TerminalRequest>;
  setAgentDetailRequest: Setter<AgentDetailRequest>;
  setAgentPanelRequest: Setter<AgentPanelRequest>;
  setTaskCenterOpen: Setter<boolean>;
  setResponsiveMode: Setter<ResponsiveMode>;
  setPendingApprovals: Setter<ApprovalRequest[]>;
  setPendingDecision: Setter<AgentDecisionRequest | null>;
  setSkillDraft: Setter<SkillDraft | null>;
  setDialog: Setter<AppDialogState | null>;
  setWeixinConnectState: Setter<WeixinLoginState | null>;
  setRememberedWorkspaceRoots: Setter<string[]>;
  // 事件行只写不订阅（原 const [, setEvents]）：状态存于 store 私有字段，组件不订阅。
  _events: EventLine[];
  setEvents: Setter<EventLine[]>;
};

function setter<T>(set: (fn: (s: ShellState) => Partial<ShellState>) => void, key: keyof ShellState): Setter<T> {
  return (next) => set((s) => ({ [key]: typeof next === 'function' ? (next as (c: T) => T)(s[key] as T) : next }) as Partial<ShellState>);
}

export const useShellStore = create<ShellState>()((set) => ({
  sidebarCollapsed: false,
  sidebarOpen: false,
  topbarMenuOpen: false,
  settingsOpen: false,
  settingsHelpOpen: false,
  rightPaneVisible: false,
  rightPaneSizingMode: readStoredRightPaneSizingMode(),
  previewRequest: null,
  browserRequest: null,
  terminalRequest: null,
  agentDetailRequest: null,
  agentPanelRequest: null,
  taskCenterOpen: false,
  responsiveMode: 'side',
  pendingApprovals: [],
  pendingDecision: null,
  skillDraft: null,
  dialog: null,
  weixinConnectState: null,
  rememberedWorkspaceRoots: readRememberedWorkspaceRoots(),
  _events: [],

  setSidebarCollapsed: setter<boolean>(set, 'sidebarCollapsed'),
  setSidebarOpen: setter<boolean>(set, 'sidebarOpen'),
  setTopbarMenuOpen: setter<boolean>(set, 'topbarMenuOpen'),
  setSettingsOpen: setter<boolean>(set, 'settingsOpen'),
  setSettingsHelpOpen: setter<boolean>(set, 'settingsHelpOpen'),
  setRightPaneVisible: setter<boolean>(set, 'rightPaneVisible'),
  setRightPaneSizingMode: setter<RightPaneSizingMode>(set, 'rightPaneSizingMode'),
  setPreviewRequest: setter<ExternalPreviewRequest | null>(set, 'previewRequest'),
  setBrowserRequest: setter<BrowserRequest>(set, 'browserRequest'),
  setTerminalRequest: setter<TerminalRequest>(set, 'terminalRequest'),
  setAgentDetailRequest: setter<AgentDetailRequest>(set, 'agentDetailRequest'),
  setAgentPanelRequest: setter<AgentPanelRequest>(set, 'agentPanelRequest'),
  setTaskCenterOpen: setter<boolean>(set, 'taskCenterOpen'),
  setResponsiveMode: setter<ResponsiveMode>(set, 'responsiveMode'),
  setPendingApprovals: setter<ApprovalRequest[]>(set, 'pendingApprovals'),
  setPendingDecision: setter<AgentDecisionRequest | null>(set, 'pendingDecision'),
  setSkillDraft: setter<SkillDraft | null>(set, 'skillDraft'),
  setDialog: setter<AppDialogState | null>(set, 'dialog'),
  setWeixinConnectState: setter<WeixinLoginState | null>(set, 'weixinConnectState'),
  setRememberedWorkspaceRoots: setter<string[]>(set, 'rememberedWorkspaceRoots'),
  setEvents: setter<EventLine[]>(set, '_events'),
}));


