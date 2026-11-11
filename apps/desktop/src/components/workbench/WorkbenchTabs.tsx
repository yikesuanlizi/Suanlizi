import { useRef, useState, type ComponentProps, type WheelEvent } from 'react';
import type { Locale } from '../../config/config.js';
import { Icon } from '../Icon.js';

export type PrimaryWorkbenchTab = 'ops';
export type UtilityWorkbenchTabKind = 'activity' | 'agents' | 'files' | 'browser' | 'terminal' | 'knowledge' | 'new-tab';
export type TerminalUtilityWorkbenchTab = `terminal:${string}`;
export type NewTabWorkbenchTab = `new-tab:${string}`;
/* 文件预览的动态标签：files:<路径>。多开文件时每个文件是标签条上的一枚
   标签，而不是文件面板内部再套一层 tab（用户要求：多文件是顶部 tab 的功能）。
   — Chinese: one top-level tab per open file; the file panel has no inner tab strip. */
export type FilesUtilityWorkbenchTab = `files:${string}`;
/* 常驻五标签的 id。'terminal' 是固定组那枚终端的字面量 id，与
   'terminal:<id>' 的动态实例区分 —— 原型 new-ui.html:2024 的固定
   「终端」标签没有关闭按钮，不进 openUtilityTabs。此前联合类型里
   缺了它，调用点只能到处写 `'terminal' as UtilityWorkbenchTab`，
   workbenchPanelClassName 也因此把它误判成文件面板。
   — Chinese: 'terminal' is the resident tab id; the union now says so. */
export type ResidentUtilityWorkbenchTab = 'activity' | 'agents' | 'files' | 'browser' | 'terminal' | 'knowledge';
export type UtilityWorkbenchTab = ResidentUtilityWorkbenchTab | TerminalUtilityWorkbenchTab | NewTabWorkbenchTab | FilesUtilityWorkbenchTab;
export type WorkbenchTab = PrimaryWorkbenchTab | UtilityWorkbenchTab;

let terminalTabSequence = 0;

export function createTerminalUtilityWorkbenchTab(): TerminalUtilityWorkbenchTab {
  terminalTabSequence += 1;
  const id = globalThis.crypto?.randomUUID?.()
    ?? `${Date.now().toString(36)}-${terminalTabSequence.toString(36)}`;
  return `terminal:${id}`;
}

export function isTerminalUtilityWorkbenchTab(tab: string): tab is TerminalUtilityWorkbenchTab {
  return tab.startsWith('terminal:');
}

export function createNewTabWorkbenchTab(): NewTabWorkbenchTab {
  terminalTabSequence += 1;
  const id = globalThis.crypto?.randomUUID?.()
    ?? `${Date.now().toString(36)}-nt${terminalTabSequence.toString(36)}`;
  return `new-tab:${id}`;
}

export function isNewTabWorkbenchTab(tab: string): tab is NewTabWorkbenchTab {
  return tab.startsWith('new-tab:');
}

export function createFilesUtilityWorkbenchTab(path: string): FilesUtilityWorkbenchTab {
  return `files:${path}`;
}

export function isFilesUtilityWorkbenchTab(tab: string): tab is FilesUtilityWorkbenchTab {
  return tab.startsWith('files:');
}

/** files:<path> 里取回原始路径。 */
export function filesUtilityWorkbenchTabPath(tab: FilesUtilityWorkbenchTab): string {
  return tab.slice('files:'.length);
}

export function isUtilityWorkbenchTab(tab: WorkbenchTab): tab is UtilityWorkbenchTab {
  return tab === 'activity' || tab === 'agents' || tab === 'files' || tab === 'browser' || tab === 'knowledge' || isTerminalUtilityWorkbenchTab(tab) || isNewTabWorkbenchTab(tab) || isFilesUtilityWorkbenchTab(tab);
}

/* 原型 new-ui.html:2016-2025 的五枚常驻标签（活动/智能体/浏览器/文件/终端）
   没有关闭按钮，只有 .tabScroller 末尾的动态标签（npm run dev / 新标签页）
   才带 .tabX。它们同时也是面板的渲染开关，见 WorkspaceWorkbench.tsx 的
   shouldRender*Panel。
   — English: these five are the fixed strip; only dynamic tabs are closable. */
export function isResidentWorkbenchTab(tab: string): boolean {
  /* 知识不再是常驻标签：它和浏览器/文件等入口一样，从 ＋ 新标签页打开，
     打开后是可关闭的动态标签（用户要求：不要默认占一枚标签位）。 */
  return tab === 'activity' || tab === 'agents' || tab === 'files' || tab === 'browser' || tab === 'terminal';
}

/* 原型 new-ui.html:2026-2028 的 .tabX 是 `<span>` 标签按钮的**内部**子节点：
   `.tab` 是 `display:inline-flex; gap:5px; padding:0 9px`，
   `.tabX` 是 `display:grid; 15×15; flex:0 0 15px; radius:3px`。
   写在按钮内，图标与文字、文字与关闭键之间都只隔 5px；写成兄弟节点时
   flex 容器的 gap 会把它推开，标签与关闭键之间出现一道空档（用户截图）。
   — Chinese: the close control is a child of the tab button, so all
     internal spacing is the prototype's uniform 5px gap. */
function TabClose({ label, zh, onClose }: { label: string; zh: boolean; onClose(): void }) {
  return (
    <span
      className="workbenchTabClose"
      role="button"
      tabIndex={0}
      title={zh ? `关闭${label}` : `Close ${label}`}
      aria-label={zh ? `关闭${label}` : `Close ${label}`}
      onClick={(event) => {
        // 关闭键嵌在 role=tab 的按钮里，必须阻断冒泡，否则会同时切到该标签。
        event.stopPropagation();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      <Icon name="x" />
    </span>
  );
}

export function WorkbenchTabs({
  activeTab,
  onTabChange,
  openUtilityTabs,
  onOpenUtilityTab,
  onCloseUtilityTab,
  runningAgentCount,
  utilitiesEnabled = true,
  showOps = false,
  wide = false,
  onToggleWidth,
  locale,
}: {
  activeTab: WorkbenchTab;
  onTabChange(tab: WorkbenchTab): void;
  openUtilityTabs: UtilityWorkbenchTab[];
  onOpenUtilityTab(tab: UtilityWorkbenchTabKind): UtilityWorkbenchTab;
  onCloseUtilityTab(tab: UtilityWorkbenchTab): void;
  runningAgentCount: number;
  utilitiesEnabled?: boolean;
  showOps?: boolean;
  /** 侧边栏当前档位：紧凑（1 倍）/ 宽（2.5 倍）。 */
  wide?: boolean;
  onToggleWidth?: () => void;
  locale: Locale;
}) {
  const zh = locale === 'zh';
  const dynamicTabsScrollerRef = useRef<HTMLDivElement | null>(null);
  /* 用户指示：所有标签都要有关闭按钮，不只动态标签。
     常驻标签关闭后从标签条隐去，可从 ＋ 新标签页重新打开
     （workbenchNewTabItems 列的就是这五项）。 */
  const [closedResidentTabs, setClosedResidentTabs] = useState<ReadonlySet<string>>(() => new Set<string>());
  const onCloseResidentTab = (tabId: PrimaryWorkbenchTab): void => {
    setClosedResidentTabs((current) => {
      if (current.has(tabId)) return current;
      const next = new Set(current);
      next.add(tabId);
      return next;
    });
  };
  /* 用户指示：原型右栏的「活动 / 智能体 / 浏览器 / 文件 / 终端」都是
     常驻标签，一直排在标签条最前面（new-ui.html 的 .tabRow 首组）。
     现状这条固定标签数组里只有 ops，其余五个被当成动态标签、
     要手动打开才出现，导致选中对话后标签条只剩「新标签页」。
     — Chinese: the prototype lists these five as resident tabs; they were
       modelled as on-demand dynamic tabs, so the strip looked empty. */
  const tabs: Array<{ id: PrimaryWorkbenchTab; icon: ComponentProps<typeof Icon>['name']; label: string; badge?: number }> = [
    { id: 'activity' as PrimaryWorkbenchTab, icon: 'pulse', label: zh ? '活动' : 'Activity' },
    { id: 'agents' as PrimaryWorkbenchTab, icon: 'agentGroup', label: zh ? '智能体' : 'Agents' },
    { id: 'browser' as PrimaryWorkbenchTab, icon: 'browser', label: zh ? '浏览器' : 'Browser' },
    /* 第一层是「类型导航」，恒定显示类型名（原型 new-ui.html:2022 的
       .tabLbl 固定「文件」）。具体文件名只由文件面板第二行的文件 tab
       承载 —— 此前这一层会跟着预览的文件改名，用户反馈第一层不该出现
       具体文件名。
       — English: the top strip names panel types; file names live in the
         file panel's own tab row. */
    { id: 'files' as PrimaryWorkbenchTab, icon: 'folderOpen', label: zh ? '文件' : 'Files' },
    { id: 'terminal' as PrimaryWorkbenchTab, icon: 'terminal', label: zh ? '终端' : 'Terminal' },
    ...(showOps ? [{ id: 'ops' as const, icon: 'monitor' as const, label: zh ? '运维' : 'Ops' }] : []),
  ];
  const utilityTabs: Array<{ id: Exclude<UtilityWorkbenchTabKind, 'new-tab'>; icon: ComponentProps<typeof Icon>['name']; label: string }> = [
    { id: 'activity', icon: 'pulse', label: zh ? '活动' : 'Activity' },
    { id: 'agents', icon: 'agentGroup', label: zh ? '智能体' : 'Agents' },
    { id: 'browser', icon: 'browser', label: zh ? '浏览器' : 'Browser' },
    { id: 'files', icon: 'folderOpen', label: zh ? '文件' : 'Files' },
    { id: 'knowledge', icon: 'knowledge', label: zh ? '知识' : 'Knowledge' },
    { id: 'terminal', icon: 'terminal', label: zh ? '终端' : 'Terminal' },
  ];

  const handleWheel = (event: WheelEvent<HTMLDivElement>): void => {
    const tabList = dynamicTabsScrollerRef.current;
    if (!tabList || tabList.scrollWidth <= tabList.clientWidth) return;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (delta === 0) return;
    tabList.scrollLeft += delta;
    event.preventDefault();
  };

  const getTabLabel = (tabId: UtilityWorkbenchTab): string => {
    if (isNewTabWorkbenchTab(tabId)) return zh ? '新标签页' : 'New Tab';
    if (isFilesUtilityWorkbenchTab(tabId)) {
      const path = filesUtilityWorkbenchTabPath(tabId);
      return path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;
    }
    if (isTerminalUtilityWorkbenchTab(tabId)) {
      const terminalIndex = openUtilityTabs.filter(isTerminalUtilityWorkbenchTab).indexOf(tabId);
      return zh ? `终端 ${terminalIndex + 1}` : `Terminal ${terminalIndex + 1}`;
    }
    return utilityTabs.find((item) => item.id === tabId)?.label ?? tabId;
  };

  const getTabIcon = (tabId: UtilityWorkbenchTab): ComponentProps<typeof Icon>['name'] => {
    if (isNewTabWorkbenchTab(tabId)) return 'plus';
    if (isFilesUtilityWorkbenchTab(tabId)) return 'file';
    if (isTerminalUtilityWorkbenchTab(tabId)) return 'terminal';
    return utilityTabs.find((item) => item.id === tabId)?.icon ?? 'folderOpen';
  };

  /* 文件标签搬到了文件面板自己的第一行（用户要求），顶部标签条里不再
     单独列它们。但那枚常驻「文件」按钮在文件标签激活时仍要点亮 ——
     否则用户看着顶栏没有任何高亮，不知道当前在看文件。
     — Chinese: file tabs moved into the file panel's own first row; the
       resident Files button still lights up when one of them is active. */
  const isTabActive = (tabId: string): boolean => (
    activeTab === tabId
    || (tabId === 'files' && isFilesUtilityWorkbenchTab(activeTab))
  );

  return (
    <div className="workbenchTabs" role="tablist" aria-label={zh ? '工作台' : 'Workbench'}>
      {/* 常驻标签与动态标签放进同一个容器（.workbenchUtilityTabs）。
          此前分成 .workbenchPrimaryTabs 与 .workbenchTabsScrollable 两块，
          两个独立的 flex 容器各居各的，永远对不齐一条基线（用户截图：
          文件标签比左边那排低一截）。而且分开的理由是「常驻五枚要固定在
          左边、动态的横向滚动」—— 可如今每枚标签都带关闭键、常驻标签也
          能关掉，固定与动态的区分早已名存实亡。
          现在合成一行，天然同一条基线，横向滚动时一起滚。
          — English: one container for every tab, so they share a baseline. */}
      <div ref={dynamicTabsScrollerRef} className="workbenchTabsScrollable" onWheel={handleWheel}>
        <div className="workbenchUtilityTabs">
          {tabs.map(tab => (
            <span className={`workbenchPrimaryTabWrap${closedResidentTabs.has(tab.id) ? ' closed' : ''}`} key={tab.id}>
              {closedResidentTabs.has(tab.id) ? null : (
                <button
                  type="button"
                  role="tab"
                  className={isTabActive(tab.id) ? 'active' : ''}
                  aria-selected={isTabActive(tab.id)}
                  aria-label={tab.label}
                  title={tab.label}
                  onClick={() => onTabChange(tab.id)}
                >
                  <Icon name={tab.icon} />
                  <span className="workbenchTabLabel">{tab.label}</span>
                  {tab.badge != null ? <span className="workbenchTabBadge">{tab.badge}</span> : null}
                  <TabClose
                    label={tab.label}
                    zh={zh}
                    onClose={() => onCloseResidentTab(tab.id)}
                  />
                </button>
              )}
            </span>
          ))}
          {/* Resident tabs are already drawn above. Listing
              them again here rendered a second copy of the same id in the dynamic
              strip (user screenshot: two 智能体 tabs, the right one highlighted).
              Fix them by filter, not by mutating the list, so the parent's
              openUtilityTabs stays the source of truth.
              Chinese: 常驻标签已在上方画过一遍，动态区再画一次就会出现重复副本；
                这里只过滤显示，不改父级状态。 */}
          {openUtilityTabs.filter((tabId) => !isResidentWorkbenchTab(tabId) && !isFilesUtilityWorkbenchTab(tabId)).map((tabId) => {
            const label = getTabLabel(tabId);
            const icon = getTabIcon(tabId);
            const badge = tabId === 'agents' && runningAgentCount > 0 ? runningAgentCount : null;
            return (
              <div className={`workbenchDynamicTab${activeTab === tabId ? ' active' : ''}`} key={tabId}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tabId}
                  aria-label={label}
                  title={label}
                  onClick={() => onTabChange(tabId)}
                >
                  <Icon name={icon} />
                  <span className="workbenchTabLabel">{label}</span>
                  {badge != null ? <span className="workbenchTabBadge">{badge}</span> : null}
                  <TabClose
                    label={label}
                    zh={zh}
                    onClose={() => onCloseUtilityTab(tabId)}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <div className="workbenchUtilityActions">
        <button
          type="button"
          className="workbenchWidthToggle"
          aria-label={wide ? (zh ? '切换为窄侧边栏' : 'Narrow pane') : (zh ? '切换为宽侧边栏' : 'Wide pane')}
          aria-pressed={wide}
          title={wide ? (zh ? '窄（1 倍）' : 'Narrow (1x)') : (zh ? '宽（2.5 倍）' : 'Wide (2.5x)')}
          onClick={() => onToggleWidth?.()}
        >
          <Icon name="panel" />
          <span className="workbenchWidthToggleLabel">{wide ? '2.5×' : '1×'}</span>
        </button>
        <button
          type="button"
          className={isNewTabWorkbenchTab(activeTab) ? 'active' : ''}
          aria-label={zh ? '新建标签页' : 'New tab'}
          aria-disabled={!utilitiesEnabled}
          disabled={!utilitiesEnabled}
          title={zh ? '新建标签页' : 'New tab'}
          onClick={() => onOpenUtilityTab('new-tab')}
        >
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
}