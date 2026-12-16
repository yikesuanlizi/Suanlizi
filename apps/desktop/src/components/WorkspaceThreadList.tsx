import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Locale } from '../config/config.js';
import { formatListTimestamp, formatTimestamp, t } from '../shared/i18n.js';
import type { ThreadMeta } from '../shared/types.js';
import {
  buildPlainChatThreads,
  buildWorkspaceThreadGroups,
  readWorkspaceNames,
  type ThreadActivityState,
  type WorkspaceThreadGroup,
} from '../features/workspaces/workspaces.js';
import { isWorkflowProjectThread } from '../features/workflow/workflow.js';
import { Icon, SidebarIcon, SidebarIconSprite, type SidebarIconName } from './Icon.js';
import './composerBar.css';

type RemoteThreadBinding = {
  activeThreadId: string;
  className: string;
  label: Record<Locale, string>;
  name: Record<Locale, string>;
};

const SIDEBAR_SECTIONS_KEY = 'suanlizi.sidebar.sections.v1';
type SectionState = { chat: boolean; project: boolean; workflow: boolean; workspaces: Record<string, boolean> };

function readSections(): SectionState {
  const defaults: SectionState = { chat: true, project: true, workflow: true, workspaces: {} };
  try {
    const stored = JSON.parse(localStorage.getItem(SIDEBAR_SECTIONS_KEY) ?? '{}');
    return {
      chat: stored.chat !== false,
      project: stored.project !== false,
      workflow: stored.workflow !== false,
      workspaces: stored.workspaces && typeof stored.workspaces === 'object' ? stored.workspaces : {},
    };
  } catch { return defaults; }
}

export function WorkspaceThreadList({
  activeThreadId,
  busy,
  currentWorkspaceRoot,
  locale,
  rememberedRoots,
  runningTurnIds,
  searchQuery,
  sidebarCollapsed,
  threads,
  weixinActiveThreadId,
  dingtalkActiveThreadId,
  onCreatePlainChat,
  onCreateInWorkspace,
  onCreateWorkflowProject,
  onDeleteThread,
  onForgetWorkspace,
  onOpenSettings,
  onPickWorkspace,
  onRenameThread,
  onSearchQueryChange,
  onSelectThread,
  onToggleSidebar,
  onToggleTheme,
  themeShortcutTitle,
}: {
  activeThreadId: string;
  busy: boolean;
  currentWorkspaceRoot: string;
  locale: Locale;
  rememberedRoots: string[];
  runningTurnIds: Set<string>;
  searchQuery: string;
  sidebarCollapsed: boolean;
  threads: ThreadMeta[];
  weixinActiveThreadId?: string;
  dingtalkActiveThreadId?: string;
  onCreatePlainChat(): void;
  onCreateInWorkspace(workspaceRoot: string): void;
  onCreateWorkflowProject(): void;
  onDeleteThread(threadId: string): void;
  onForgetWorkspace(workspaceRoot: string): void;
  onOpenSettings(): void;
  onPickWorkspace(): void;
  onRenameThread(threadId: string, title: string): Promise<void>;
  onSearchQueryChange(query: string): void;
  onSelectThread(threadId: string): void;
  onToggleSidebar(): void;
  /* 主题按钮复用顶栏同一回调与 title 格式；缺省时按钮仍渲染，只是不切换。 */
  onToggleTheme?(): void;
  themeShortcutTitle?: string;
}) {
  const sidebarThemeTitle = themeShortcutTitle ?? (locale === 'zh' ? '主题：浅色，点击切换' : 'Theme: Light. Click to switch');
  const [searchOpen, setSearchOpen] = useState(false);
  const [sections, setSections] = useState(readSections);
  const { chat: plainCollapsed, project: projectsCollapsed, workflow: workflowProjectsCollapsed, workspaces: collapsed } = sections;
  useEffect(() => {
    try { localStorage.setItem(SIDEBAR_SECTIONS_KEY, JSON.stringify(sections)); } catch { /* 仍可在本次会话折叠。 */ }
  }, [sections]);
  function toggleSection(key: 'workflow' | 'chat' | 'project') {
    setSections(current => ({ ...current, [key]: !current[key] }));
  }
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [renaming, setRenaming] = useState<ThreadMeta | null>(null);
  const threadListScrollRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollTopRef = useRef<number | null>(null);
  const workflowThreads = useMemo(() => threads.filter((thread) => isWorkflowThread(thread) && thread.parentThreadId === undefined), [threads]);
  const listedThreads = useMemo(() => threads.filter((thread) => !isWorkflowThread(thread)), [threads]);
  const plainChats = useMemo(() => buildPlainChatThreads({ searchQuery, threads: listedThreads }), [listedThreads, searchQuery]);
  const groups = useMemo(() => buildWorkspaceThreadGroups({
    currentWorkspaceRoot,
    locale,
    rememberedRoots,
    searchQuery,
    threads: listedThreads,
    /* 显示名存 localStorage；工作区列表变化时重新读取，名称即时生效。 */
    workspaceNames: readWorkspaceNames(),
  }), [currentWorkspaceRoot, listedThreads, locale, rememberedRoots, searchQuery]);
  const remoteBindings = useMemo(() => buildRemoteThreadBindings({ dingtalkActiveThreadId, weixinActiveThreadId }), [dingtalkActiveThreadId, weixinActiveThreadId]);
  const searchVisible = searchOpen || searchQuery.trim().length > 0;
  useEffect(() => {
    const pendingTop = pendingScrollTopRef.current;
    if (pendingTop === null) return;
    pendingScrollTopRef.current = null;
    window.requestAnimationFrame(() => {
      if (threadListScrollRef.current) threadListScrollRef.current.scrollTop = pendingTop;
    });
  }, [activeThreadId]);

  function selectThreadPreservingScroll(nextThreadId: string): void {
    pendingScrollTopRef.current = threadListScrollRef.current?.scrollTop ?? 0;
    onSelectThread(nextThreadId);
  }
  const searchResults = useMemo(() => [
    ...workflowThreads.map((thread) => ({ context: locale === 'zh' ? '工作流项目' : 'Workflow projects', thread })),
    ...plainChats.map((thread) => ({ context: locale === 'zh' ? '对话' : 'Chats', thread })),
    ...groups.flatMap((group) => group.threads.map((thread) => ({ context: group.label, thread }))),
  ].sort((a, b) => b.thread.updatedAt.localeCompare(a.thread.updatedAt)), [groups, locale, plainChats, workflowThreads]);

  if (sidebarCollapsed) {
    return (
      <section className="threadListPanel collapsed" aria-label={t(locale, 'conversations')}>
        <button className="sidebarBrandButton" type="button" title={t(locale, 'title')} onClick={onToggleSidebar}>
          <svg aria-hidden="true" viewBox="0 0 16 16"><path d="M14.5001 8C14.5 9.28552 14.1188 10.5422 13.4045 11.611C12.6903 12.6799 11.6752 13.5129 10.4875 14.0049C9.29982 14.4968 7.99295 14.6255 6.73212 14.3747C5.4713 14.124 4.31314 13.505 3.4041 12.596C2.49514 11.687 1.87614 10.5288 1.62537 9.26798C1.37459 8.00716 1.50331 6.70028 1.99525 5.51261C2.48719 4.32494 3.32025 3.30981 4.3891 2.59557C5.45795 1.88134 6.71458 1.50008 8.0001 1.5C9.9001 1.5 11.7001 2.3 13.0001 3.6L14.5001 5.1" /><path d="M14.4999 1.5V5.1H10.8999" /></svg>
        </button>
        <button className="miniIconButton" type="button" title={t(locale, 'settings')} onClick={onOpenSettings}>
          <Icon name="gear" />
        </button>
      </section>
    );
  }

  return (
    <section className="threadListPanel" aria-label={t(locale, 'conversations')}>
      <SidebarIconSprite />
      <div className="workspaceThreadsHeader">
        <span className="sidebarBrandMark" aria-hidden="true">
          <PlumPixelMark />
        </span>
        {/* 品牌区只留产品名：副标题「本地个人工作台」是介绍性文字，
            用户要求去掉（顶栏已经说明这是工作台，重复一行只是噪声）。 */}
        <span className="sidebarBrandText">
          <strong>Suanlizi</strong>
        </span>
        <button className={searchVisible ? 'searchLauncher active' : 'searchLauncher'} type="button" title={locale === 'zh' ? '搜索对话' : 'Search chats'} aria-label={locale === 'zh' ? '搜索对话' : 'Search chats'} aria-haspopup="dialog" aria-expanded={searchVisible} onClick={() => setSearchOpen(true)}>
          <SidebarIcon className="icon" name="search" />
        </button>
      </div>

      {/* 原型 new-ui.html:1891-1895 .sideAct：品牌区下面常驻一枚「新对话」主按钮。 */}
      <div className="sidebarActionRow">
        <button
          className="sidebarActionButton primary"
          type="button"
          title={locale === 'zh' ? '新建任务（可选择工作区）' : 'New task (optionally in a workspace)'}
          aria-label={locale === 'zh' ? '新建任务' : 'New task'}
          onClick={onCreatePlainChat}
        >
          <SidebarIcon className="icon" name="plus" />
          <span>{locale === 'zh' ? '新建任务' : 'New task'}</span>
        </button>
      </div>

      <div className="threadListScroll">
        <div className="workspaceGroupList" ref={threadListScrollRef}>
          <WorkflowProjectList
            activeThreadId={activeThreadId}
            busy={busy}
            collapsed={workflowProjectsCollapsed}
            locale={locale}
            remoteBindings={remoteBindings}
            runningTurnIds={runningTurnIds}
            threads={workflowThreads}
            onCreateWorkflowProject={onCreateWorkflowProject}
            onDeleteThread={onDeleteThread}
            onRenameThread={(thread) => setRenaming(thread)}
            onSelectThread={selectThreadPreservingScroll}
            onToggleCollapsed={() => toggleSection('workflow')}
          />
        <>
        <ThreadModuleView
          activeThreadId={activeThreadId}
          busy={busy}
          collapsed={plainCollapsed}
          locale={locale}
          remoteBindings={remoteBindings}
          runningTurnIds={runningTurnIds}
          threads={plainChats}
          title={locale === 'zh' ? '对话' : 'Chats'}
          onCreate={onCreatePlainChat}
          onDeleteThread={onDeleteThread}
          onRenameThread={(thread) => setRenaming(thread)}
          onSelectThread={selectThreadPreservingScroll}
          onToggleCollapsed={() => toggleSection('chat')}
        />

        <div className="threadModuleTitle" data-module="project">
          <button className="threadModuleToggle" type="button" aria-expanded={!projectsCollapsed} onClick={() => toggleSection('project')}>
            {projectsCollapsed ? <Icon className="icon" name="chevronRight" /> : <SidebarIcon className="icon" name="chevron" />}
            <SidebarIcon className="icon moduleAccentIcon" name="folderOpen" />
            <span>{locale === 'zh' ? '项目' : 'Projects'}</span>
          </button>
          <button className="threadModuleAction" type="button" title={locale === 'zh' ? '选择工作区' : 'Select workspace'} onClick={onPickWorkspace}>
            <SidebarIcon className="icon" name="plus" />
          </button>
        </div>
        {!projectsCollapsed && groups.length === 0 ? (
          <div className="workspaceThreadEmpty">
            {locale === 'zh' ? '暂无工作区对话' : 'No workspace chats'}
          </div>
        ) : null}
        {!projectsCollapsed ? groups.map((group) => (
          <WorkspaceGroupView
            activeThreadId={activeThreadId}
            busy={busy}
            collapsed={collapsed[group.workspaceRoot] === true}
            expanded={expanded[group.workspaceRoot] === true}
            group={group}
            key={group.workspaceRoot || '__default'}
            locale={locale}
            remoteBindings={remoteBindings}
            runningTurnIds={runningTurnIds}
            onCreateInWorkspace={onCreateInWorkspace}
            onDeleteThread={onDeleteThread}
            onForgetWorkspace={onForgetWorkspace}
            pinned={group.pinned === true}
            onRenameThread={(thread) => setRenaming(thread)}
            onSelectThread={selectThreadPreservingScroll}
            onToggleCollapsed={() => setSections(current => ({ ...current, workspaces: { ...current.workspaces, [group.workspaceRoot]: !current.workspaces[group.workspaceRoot] } }))}
            onToggleExpanded={() => setExpanded((current) => ({ ...current, [group.workspaceRoot]: !current[group.workspaceRoot] }))}
          />
        )) : null}
        </>
        </div>
      </div>
      {renaming ? (
        <RenameThreadDialog
          locale={locale}
          thread={renaming}
          onClose={() => setRenaming(null)}
          onSave={async (title) => {
            await onRenameThread(renaming.threadId, title);
            setRenaming(null);
          }}
        />
      ) : null}
      {searchOpen ? (
        <SearchDialog
          locale={locale}
          query={searchQuery}
          results={searchResults}
          onClose={() => setSearchOpen(false)}
          onQueryChange={onSearchQueryChange}
          onSelect={(id) => {
            setSearchOpen(false);
            selectThreadPreservingScroll(id);
          }}
        />
      ) : null}
      <footer className="threadListFooter">
        <button className="settingsButton" type="button" title={t(locale, 'settings')} onClick={onOpenSettings}>
          <SidebarIcon className="icon" name="gear" />
          <span>{t(locale, 'settings')}</span>
        </button>
        {/* 原型 new-ui.html:1975 主题月牙：复用顶栏同一主题回调与同一 title 格式。 */}
        <button
          className="miniIconButton"
          type="button"
          title={sidebarThemeTitle}
          aria-label={sidebarThemeTitle}
          onClick={onToggleTheme ?? undefined}
        >
          <Icon className="icon" name="moon" />
        </button>
        {/* 原型 new-ui.html:1979 关闭侧栏：图标是「面板 + 左侧竖线」，项目图标集
            没有对应项（panel 是 16x16 另一套图形），照搬原型 SVG path。 */}
        <button
          className="miniIconButton"
          type="button"
          title={locale === 'zh' ? '关闭侧栏' : 'Close sidebar'}
          aria-label={locale === 'zh' ? '关闭侧栏' : 'Close sidebar'}
          onClick={onToggleSidebar}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M9 4v16" />
          </svg>
        </button>
      </footer>
    </section>
  );
}

function isWorkflowThread(thread: ThreadMeta): boolean {
  return isWorkflowProjectThread(thread);
}

/**
 * 品牌标记：像素李子。与原型同源（viewBox 0 0 176 246 + clip-path），
 * plum 只做品牌标记，不参与任何交互语义。
 */
function PlumPixelMark() {
  return (
    <svg className="sidebarBrandPlum" viewBox="0 0 176 246" shapeRendering="crispEdges" role="img" aria-label="Suanlizi">
      <defs>
        <clipPath id="plum-body"><path d="M80 94H120V102H136V110H144V118H152V134H160V158H152V182H144V198H120V206H80V198H64V190H56V182H48V166H40V142H48V118H56V110H64V102H80Z" /></clipPath>
      </defs>
      <g fill="#6b4a2a">
        <path d="M24 24h16v8h16v8h8v8h16v8h8v6h-8v-4h-16v-8h-8v-8h-16v-8H24Z" />
        <rect x="86" y="56" width="8" height="8" />
        <rect x="90" y="64" width="8" height="8" />
        <rect x="94" y="72" width="8" height="8" fill="#5a3d20" />
        <rect x="96" y="80" width="8" height="8" fill="#5a3d20" />
        <rect x="98" y="88" width="8" height="10" fill="#4a3018" />
      </g>
      <rect x="64" y="32" width="16" height="8" fill="#3f7031" />
      <path d="M64 32H88V24H96V16H104V8H88V16H80V24H72V32H64Z" fill="#4d8538" />
      <rect x="88" y="16" width="16" height="8" fill="#5a9a42" />
      <rect x="96" y="8" width="8" height="8" fill="#6db252" />
      <g clipPath="url(#plum-body)">
        <rect x="40" y="94" width="120" height="112" fill="#4a2260" />
        <rect x="88" y="124" width="80" height="82" fill="#3a1c52" />
        <rect x="120" y="160" width="48" height="46" fill="#2a1240" />
        <rect x="40" y="102" width="64" height="48" fill="#6b3f86" />
        <rect x="48" y="110" width="40" height="28" fill="#8b5aa8" />
        <rect x="56" y="118" width="16" height="8" fill="#9a6bb8" />
        <rect x="72" y="198" width="64" height="8" fill="#5a2e72" />
        <g fill="#241030">
          <rect x="96" y="102" width="4" height="10" />
          <rect x="90" y="116" width="4" height="12" />
          <rect x="84" y="132" width="4" height="14" />
          <rect x="76" y="150" width="4" height="14" />
          <rect x="70" y="168" width="4" height="14" />
          <rect x="76" y="186" width="4" height="12" />
        </g>
        <g fill="#d8c8e8" opacity=".62">
          <rect x="128" y="168" width="4" height="4" />
          <rect x="140" y="180" width="4" height="4" />
          <rect x="120" y="188" width="4" height="4" />
        </g>
      </g>
      <rect x="92" y="94" width="16" height="8" fill="#2a1240" />
      <rect x="88" y="96" width="4" height="8" fill="#3a1c52" />
      <rect x="108" y="96" width="4" height="8" fill="#3a1c52" />
    </svg>
  );
}

function SearchDialog({
  locale,
  query,
  results,
  onClose,
  onQueryChange,
  onSelect,
}: {
  locale: Locale;
  query: string;
  results: Array<{ context: string; thread: ThreadMeta }>;
  onClose(): void;
  onQueryChange(query: string): void;
  onSelect(threadId: string): void;
}) {
  const dialog = (
    <div className="dialogLayer searchDialogLayer" role="presentation" onMouseDown={onClose}>
      <section className="appDialog searchDialog" role="dialog" aria-modal="true" aria-label={locale === 'zh' ? '搜索对话' : 'Search chats'} onMouseDown={(event) => event.stopPropagation()}>
        <label className="searchDialogInput">
          <SidebarIcon className="icon" name="search" />
          <input
            autoFocus
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={locale === 'zh' ? '搜索对话' : 'Search chats'}
          />
          {query.trim() ? (
            <button type="button" title={t(locale, 'cancel')} onClick={() => onQueryChange('')}>
              <Icon name="x" />
            </button>
          ) : null}
        </label>
        <div className="searchDialogResults">
          {results.length === 0 ? (
            <p>{locale === 'zh' ? '没有匹配的对话' : 'No matching chats'}</p>
          ) : results.slice(0, 12).map(({ context, thread }, index) => (
            <button key={thread.threadId} type="button" onClick={() => onSelect(thread.threadId)}>
              <span>{thread.title || t(locale, 'untitled')}</span>
              <small>{context}</small>
              <kbd>Ctrl+{index + 1}</kbd>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
  // 侧栏有 transform 动画，会把 fixed 子元素限制在侧栏的坐标系内。
  // 搜索层必须挂到 document.body，才能始终覆盖整个桌面工作区。
  return typeof document === 'undefined' ? dialog : createPortal(dialog, document.body);
}

function ThreadModuleView({
  activeThreadId,
  busy,
  collapsed,
  locale,
  remoteBindings,
  runningTurnIds,
  threads,
  title,
  onCreate,
  onDeleteThread,
  onRenameThread,
  onSelectThread,
  onToggleCollapsed,
}: {
  activeThreadId: string;
  busy: boolean;
  collapsed: boolean;
  locale: Locale;
  remoteBindings: RemoteThreadBinding[];
  runningTurnIds: Set<string>;
  threads: ThreadMeta[];
  title: string;
  onCreate(): void;
  onDeleteThread(threadId: string): void;
  onRenameThread(thread: ThreadMeta): void;
  onSelectThread(threadId: string): void;
  onToggleCollapsed(): void;
}) {
  const visibleThreads = threads.slice(0, 8);
  return (
    <article className="threadModule" data-module="chat">
      <div className="threadModuleHeader">
        <button className="threadModuleToggle" type="button" aria-expanded={!collapsed} onClick={onToggleCollapsed}>
          {collapsed ? <Icon className="icon" name="chevronRight" /> : <SidebarIcon className="icon" name="chevron" />}
          <SidebarIcon className="icon moduleAccentIcon" name="messages" />
          <span>{title}</span>
        </button>
        <button type="button" title={locale === 'zh' ? '新建对话' : 'New chat'} onClick={onCreate}>
          <SidebarIcon className="icon" name="plus" />
        </button>
      </div>
      {!collapsed ? <div className="workspaceThreadRows plain">
        {visibleThreads.length === 0 ? (
          /* 空态只留文案：新建入口已在模块标题行，避免同一区域出现两个加号。 */
          <div className="workspaceThreadEmptyRow">
            <span>{locale === 'zh' ? '暂无对话' : 'No chats'}</span>
          </div>
        ) : visibleThreads.map((thread) => {
          const activity = threadActivityFor(thread, activeThreadId, busy, runningTurnIds);
          return (
            <ThreadRow
              activity={activity}
              active={thread.threadId === activeThreadId}
              remoteBindings={remoteBindingsForThread(remoteBindings, thread.threadId)}
              key={thread.threadId}
              locale={locale}
              thread={thread}
              onDeleteThread={onDeleteThread}
              onRenameThread={onRenameThread}
              onSelectThread={onSelectThread}
            />
          );
        })}
      </div> : null}
    </article>
  );
}

function WorkflowProjectList({
  activeThreadId,
  busy,
  collapsed,
  locale,
  remoteBindings,
  runningTurnIds,
  threads,
  onDeleteThread,
  onCreateWorkflowProject,
  onRenameThread,
  onSelectThread,
  onToggleCollapsed,
}: {
  activeThreadId: string;
  busy: boolean;
  collapsed: boolean;
  locale: Locale;
  remoteBindings: RemoteThreadBinding[];
  runningTurnIds: Set<string>;
  threads: ThreadMeta[];
  onCreateWorkflowProject(): void;
  onDeleteThread(threadId: string): void;
  onRenameThread(thread: ThreadMeta): void;
  onSelectThread(threadId: string): void;
  onToggleCollapsed(): void;
}) {
  const sorted = [...threads].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return (
    <article className="threadModule" data-module="workflow">
      <div className="threadModuleHeader">
        <button className="threadModuleToggle" type="button" aria-expanded={!collapsed} onClick={onToggleCollapsed}>
          {collapsed ? <Icon className="icon" name="chevronRight" /> : <SidebarIcon className="icon" name="chevron" />}
          <SidebarIcon className="icon moduleAccentIcon" name="workflow" />
          <span>{locale === 'zh' ? '工作流项目' : 'Workflow projects'}</span>
        </button>
        <button type="button" title={locale === 'zh' ? '新建工作流' : 'New workflow'} onClick={onCreateWorkflowProject}>
          <SidebarIcon className="icon" name="plus" />
        </button>
      </div>
      {!collapsed ? <div className="workspaceThreadRows plain workflowProjectRows">
        {sorted.length === 0 ? (
          /* 空态只留文案：新建入口已在模块标题行，避免同一区域出现两个加号。 */
          <div className="workspaceThreadEmptyRow">
            <span>{locale === 'zh' ? '暂无工作流项目' : 'No workflow projects'}</span>
          </div>
        ) : sorted.map((thread) => (
          <ThreadRow
            activity={threadActivityFor(thread, activeThreadId, busy, runningTurnIds)}
            active={thread.threadId === activeThreadId}
            remoteBindings={remoteBindingsForThread(remoteBindings, thread.threadId)}
            key={thread.threadId}
            locale={locale}
            thread={thread}
            onDeleteThread={onDeleteThread}
            onRenameThread={onRenameThread}
            onSelectThread={onSelectThread}
          />
        ))}
      </div> : null}
    </article>
  );
}

function WorkspaceGroupView({
  activeThreadId,
  busy,
  collapsed,
  expanded,
  group,
  locale,
  remoteBindings,
  runningTurnIds,
  onCreateInWorkspace,
  onDeleteThread,
  onForgetWorkspace,
  pinned,
  onRenameThread,
  onSelectThread,
  onToggleCollapsed,
  onToggleExpanded,
}: {
  activeThreadId: string;
  busy: boolean;
  collapsed: boolean;
  expanded: boolean;
  group: WorkspaceThreadGroup;
  locale: Locale;
  remoteBindings: RemoteThreadBinding[];
  runningTurnIds: Set<string>;
  onCreateInWorkspace(workspaceRoot: string): void;
  onDeleteThread(threadId: string): void;
  onForgetWorkspace(workspaceRoot: string): void;
  pinned?: boolean;
  onRenameThread(thread: ThreadMeta): void;
  onSelectThread(threadId: string): void;
  onToggleCollapsed(): void;
  onToggleExpanded(): void;
}) {
  const visibleThreads = expanded ? group.threads : group.threads.slice(0, 5);
  const hasOverflow = group.threads.length > 5;
  return (
    <article className="workspaceGroup">
      <div className="workspaceGroupHeader" title={group.workspaceRoot || group.label}>
        <button className="workspaceGroupMain" type="button" aria-expanded={!collapsed} onClick={onToggleCollapsed}>
          <SidebarIcon className="row-icon moduleAccentIcon" name="folderCode" />
          <span>{group.label}</span>
        </button>
        <div className="workspaceGroupActions">
          <button type="button" title={locale === 'zh' ? '新建对话' : 'New chat'} onClick={() => onCreateInWorkspace(group.workspaceRoot)}>
            <SidebarIcon className="icon" name="plus" />
          </button>
          {group.workspaceRoot ? (
            <button type="button" title={locale === 'zh' ? '移除工作区' : 'Remove workspace'} onClick={() => onForgetWorkspace(group.workspaceRoot)}>
              <SidebarIcon className="icon" name="trash" />
            </button>
          ) : null}
        </div>
      </div>
      {!collapsed ? (
        <div className="workspaceThreadRows">
          {visibleThreads.length === 0 ? (
            /* 空态只留文案：新建入口已在工作区分组头，避免重复加号。 */
            <div className="workspaceThreadEmptyRow">
              <span>{locale === 'zh' ? '暂无对话' : 'No chats'}</span>
            </div>
          ) : visibleThreads.map((thread) => {
            const activity = threadActivityFor(thread, activeThreadId, busy, runningTurnIds);
            return (
              <ThreadRow
                activity={activity}
                active={thread.threadId === activeThreadId}
                remoteBindings={remoteBindingsForThread(remoteBindings, thread.threadId)}
                key={thread.threadId}
                locale={locale}
                thread={thread}
                onDeleteThread={onDeleteThread}
                onRenameThread={onRenameThread}
                onSelectThread={onSelectThread}
              />
            );
          })}
          {hasOverflow ? (
            <button className="workspaceMoreButton" type="button" onClick={onToggleExpanded}>
              {expanded
                ? (locale === 'zh' ? '收起' : 'Show less')
                : (locale === 'zh' ? `显示更多 ${group.threads.length - 5}` : `Show ${group.threads.length - 5} more`)}
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function ThreadRow({
  activity,
  active,
  locale,
  remoteBindings,
  thread,
  onDeleteThread,
  onRenameThread,
  onSelectThread,
}: {
  activity: ThreadActivityState;
  active: boolean;
  locale: Locale;
  remoteBindings: RemoteThreadBinding[];
  thread: ThreadMeta;
  onDeleteThread(threadId: string): void;
  onRenameThread(thread: ThreadMeta): void;
  onSelectThread(threadId: string): void;
}) {
  return (
    <div className={active ? 'workspaceThreadRow active' : 'workspaceThreadRow'}>
      <button className="workspaceThreadMain" type="button" title={thread.title} onClick={() => onSelectThread(thread.threadId)}>
        <span className="workspaceThreadTitle">{thread.title || t(locale, 'untitled')}</span>
        <span className="workspaceThreadMeta">
          <small className="workspaceThreadTimestamp" title={formatTimestamp(thread.updatedAt, locale)}>
            {formatListTimestamp(thread.updatedAt, locale)}
          </small>
          {remoteBindings.map((binding) => (
            <em className={binding.className} key={binding.name.en} title={`${locale === 'zh' ? '远程助手已绑定到此对话' : 'Remote assistant bound to this chat'}: ${binding.name[locale]}`}>
              {binding.label[locale]}
            </em>
          ))}
          <ThreadActivityDot state={activity} />
        </span>
      </button>
      <div className="workspaceThreadActions">
        <button type="button" title={t(locale, 'edit')} onClick={() => onRenameThread(thread)}>
          <SidebarIcon className="icon" name="pen" />
        </button>
        <button type="button" title={t(locale, 'deleteConversation')} onClick={() => onDeleteThread(thread.threadId)}>
          <SidebarIcon className="icon" name="trash" />
        </button>
      </div>
    </div>
  );
}

function buildRemoteThreadBindings({
  dingtalkActiveThreadId,
  weixinActiveThreadId,
}: {
  dingtalkActiveThreadId?: string;
  weixinActiveThreadId?: string;
}): RemoteThreadBinding[] {
  return [
    {
      activeThreadId: weixinActiveThreadId ?? '',
      className: 'weixinThreadBadge remoteThreadBadge',
      label: { zh: '微信', en: 'WX' },
      name: { zh: '微信', en: 'WeChat' },
    },
    {
      activeThreadId: dingtalkActiveThreadId ?? '',
      className: 'dingtalkThreadBadge remoteThreadBadge',
      label: { zh: '钉钉', en: 'DT' },
      name: { zh: '钉钉', en: 'DingTalk' },
    },
  ].filter((binding) => binding.activeThreadId.trim().length > 0);
}

function remoteBindingsForThread(bindings: RemoteThreadBinding[], threadId: string): RemoteThreadBinding[] {
  return bindings.filter((binding) => binding.activeThreadId === threadId);
}

export function ThreadActivityDot({ state }: { state: ThreadActivityState }) {
  /* 时间、远程绑定和活动点共用同一个尾列，不产生隐式第二行。 */
  return <span className={state === 'idle' ? 'threadActivityDot idle' : state === 'running' ? 'threadActivityDot running' : 'threadActivityDot unread'} aria-hidden="true" />;
}

function threadActivityFor(thread: ThreadMeta, activeThreadId: string, busy: boolean, runningTurnIds: Set<string>): ThreadActivityState {
  if (thread.status === 'running') return 'running';
  if (thread.threadId === activeThreadId && (busy || runningTurnIds.size > 0)) return 'running';
  return 'idle';
}

function RenameThreadDialog({
  locale,
  thread,
  onClose,
  onSave,
}: {
  locale: Locale;
  thread: ThreadMeta;
  onClose(): void;
  onSave(title: string): Promise<void>;
}) {
  const [value, setValue] = useState(thread.title);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const nextTitle = value.trim();
  const disabled = saving || !nextTitle || nextTitle === thread.title;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    setSaving(true);
    setError('');
    try {
      await onSave(nextTitle);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      setSaving(false);
    }
  }

  return (
    <div className="dialogLayer" role="presentation" onMouseDown={onClose}>
      <form className="appDialog renameThreadDialog" role="dialog" aria-modal="true" aria-labelledby="rename-thread-title" onSubmit={(event) => void submit(event)} onMouseDown={(event) => event.stopPropagation()}>
        <header className="dialogHeader">
          <h2 id="rename-thread-title">{locale === 'zh' ? '重命名对话' : 'Rename chat'}</h2>
          <button className="iconButton" type="button" title={t(locale, 'cancel')} onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>
        <input autoFocus value={value} onChange={(event) => setValue(event.target.value)} onFocus={(event) => event.currentTarget.select()} />
        {error ? <p className="dialogMessage">{error}</p> : null}
        <div className="dialogActions">
          <button className="textButton" type="button" onClick={onClose} disabled={saving}>{t(locale, 'cancel')}</button>
          <button className="solidButton" type="submit" disabled={disabled}>{saving ? t(locale, 'running') : t(locale, 'save')}</button>
        </div>
      </form>
    </div>
  );
}
