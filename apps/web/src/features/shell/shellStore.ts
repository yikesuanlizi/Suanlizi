import { create } from 'zustand';
import type { ApprovalRequest, EventLine, SkillDraft } from '../../shared/types.js';
import type { AppDialogState } from '../../components/Dialogs.js';
import type { ExternalPreviewRequest } from '../../components/WorkspaceFilesPanel.js';
import type { WeixinLoginState } from '../../api/botClient.js';
import { readRememberedWorkspaceRoots } from '../workspaces/workspaces.js';

/** zustand setter 与 useState setter 签名兼容：支持值或 (current) => next。 */
type Setter<T> = (next: T | ((current: T) => T)) => void;

export type RightPaneSizingMode = 'standard' | 'files' | 'terminal';

export type ShellState = {
  sidebarCollapsed: boolean;
  sidebarOpen: boolean;
  settingsOpen: boolean;
  settingsHelpOpen: boolean;
  rightPaneVisible: boolean;
  rightPaneSizingMode: RightPaneSizingMode;
  previewRequest: ExternalPreviewRequest | null;
  taskCenterOpen: boolean;
  responsiveMode: 'side' | 'overlay' | 'sheet';
  pendingApprovals: ApprovalRequest[];
  skillDraft: SkillDraft | null;
  dialog: AppDialogState | null;
  weixinConnectState: WeixinLoginState | null;
  rememberedWorkspaceRoots: string[];
  events: EventLine[];

  setSidebarCollapsed: Setter<boolean>;
  setSidebarOpen: Setter<boolean>;
  setSettingsOpen: Setter<boolean>;
  setSettingsHelpOpen: Setter<boolean>;
  setRightPaneVisible: Setter<boolean>;
  setRightPaneSizingMode: Setter<RightPaneSizingMode>;
  setPreviewRequest: Setter<ExternalPreviewRequest | null>;
  setTaskCenterOpen: Setter<boolean>;
  setResponsiveMode: Setter<'side' | 'overlay' | 'sheet'>;
  setPendingApprovals: Setter<ApprovalRequest[]>;
  setSkillDraft: Setter<SkillDraft | null>;
  setDialog: Setter<AppDialogState | null>;
  setWeixinConnectState: Setter<WeixinLoginState | null>;
  setRememberedWorkspaceRoots: Setter<string[]>;
  setEvents: Setter<EventLine[]>;
};

function setter<T>(set: (fn: (s: ShellState) => Partial<ShellState>) => void, key: keyof ShellState): Setter<T> {
  return (next) => set((s) => ({ [key]: typeof next === 'function' ? (next as (c: T) => T)(s[key] as T) : next }) as Partial<ShellState>);
}

export const useShellStore = create<ShellState>()((set) => ({
  sidebarCollapsed: false,
  sidebarOpen: false,
  settingsOpen: false,
  settingsHelpOpen: false,
  rightPaneVisible: false,
  // 原 useState(() => readStoredRightPaneSizingMode()) 不带 threadId 恒返回 'standard'。
  rightPaneSizingMode: 'standard',
  previewRequest: null,
  taskCenterOpen: false,
  responsiveMode: 'side',
  pendingApprovals: [],
  skillDraft: null,
  dialog: null,
  weixinConnectState: null,
  // 惰性初始化与原 useState(() => ...) 等价：store 模块加载时执行一次。
  rememberedWorkspaceRoots: readRememberedWorkspaceRoots(),
  events: [],

  setSidebarCollapsed: setter<boolean>(set, 'sidebarCollapsed'),
  setSidebarOpen: setter<boolean>(set, 'sidebarOpen'),
  setSettingsOpen: setter<boolean>(set, 'settingsOpen'),
  setSettingsHelpOpen: setter<boolean>(set, 'settingsHelpOpen'),
  setRightPaneVisible: setter<boolean>(set, 'rightPaneVisible'),
  setRightPaneSizingMode: setter<RightPaneSizingMode>(set, 'rightPaneSizingMode'),
  setPreviewRequest: setter<ExternalPreviewRequest | null>(set, 'previewRequest'),
  setTaskCenterOpen: setter<boolean>(set, 'taskCenterOpen'),
  setResponsiveMode: setter<'side' | 'overlay' | 'sheet'>(set, 'responsiveMode'),
  setPendingApprovals: setter<ApprovalRequest[]>(set, 'pendingApprovals'),
  setSkillDraft: setter<SkillDraft | null>(set, 'skillDraft'),
  setDialog: setter<AppDialogState | null>(set, 'dialog'),
  setWeixinConnectState: setter<WeixinLoginState | null>(set, 'weixinConnectState'),
  setRememberedWorkspaceRoots: setter<string[]>(set, 'rememberedWorkspaceRoots'),
  setEvents: setter<EventLine[]>(set, 'events'),
}));
