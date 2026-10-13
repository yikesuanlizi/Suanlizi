import { useRef, type ComponentProps, type WheelEvent } from 'react';
import type { Locale } from '../../config/config.js';
import { Icon } from '../Icon.js';

export type PrimaryWorkbenchTab = 'ops';
export type UtilityWorkbenchTabKind = 'activity' | 'agents' | 'files' | 'browser' | 'terminal' | 'new-tab';
export type TerminalUtilityWorkbenchTab = `terminal:${string}`;
export type NewTabWorkbenchTab = `new-tab:${string}`;
export type UtilityWorkbenchTab = 'activity' | 'agents' | 'files' | 'browser' | TerminalUtilityWorkbenchTab | NewTabWorkbenchTab;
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

export function isUtilityWorkbenchTab(tab: WorkbenchTab): tab is UtilityWorkbenchTab {
  return tab === 'activity' || tab === 'agents' || tab === 'files' || tab === 'browser' || isTerminalUtilityWorkbenchTab(tab) || isNewTabWorkbenchTab(tab);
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
  const tabs: Array<{ id: PrimaryWorkbenchTab; icon: ComponentProps<typeof Icon>['name']; label: string; badge?: number }> = [
    ...(showOps ? [{ id: 'ops' as const, icon: 'monitor' as const, label: zh ? '运维' : 'Ops' }] : []),
  ];
  const utilityTabs: Array<{ id: Exclude<UtilityWorkbenchTabKind, 'new-tab'>; icon: ComponentProps<typeof Icon>['name']; label: string }> = [
    { id: 'activity', icon: 'pulse', label: zh ? '活动' : 'Activity' },
    { id: 'agents', icon: 'agentGroup', label: zh ? '智能体' : 'Agents' },
    { id: 'browser', icon: 'browser', label: zh ? '浏览器' : 'Browser' },
    { id: 'files', icon: 'folderOpen', label: zh ? '文件' : 'Files' },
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
    if (isTerminalUtilityWorkbenchTab(tabId)) {
      const terminalIndex = openUtilityTabs.filter(isTerminalUtilityWorkbenchTab).indexOf(tabId);
      return zh ? `终端 ${terminalIndex + 1}` : `Terminal ${terminalIndex + 1}`;
    }
    return utilityTabs.find((item) => item.id === tabId)?.label ?? tabId;
  };

  const getTabIcon = (tabId: UtilityWorkbenchTab): ComponentProps<typeof Icon>['name'] => {
    if (isNewTabWorkbenchTab(tabId)) return 'plus';
    if (isTerminalUtilityWorkbenchTab(tabId)) return 'terminal';
    return utilityTabs.find((item) => item.id === tabId)?.icon ?? 'folderOpen';
  };

  return (
    <div className="workbenchTabs" role="tablist" aria-label={zh ? '工作台' : 'Workbench'}>
      <div className="workbenchPrimaryTabs">
        {tabs.map(tab => (
          <span className="workbenchPrimaryTabWrap" key={tab.id}>
            <button
              type="button"
              role="tab"
              className={activeTab === tab.id ? 'active' : ''}
              aria-selected={activeTab === tab.id}
              aria-label={tab.label}
              title={tab.label}
              onClick={() => onTabChange(tab.id)}
            >
              <Icon name={tab.icon} />
              <span>{tab.label}</span>
              {tab.badge != null ? <span className="workbenchTabBadge">{tab.badge}</span> : null}
            </button>
          </span>
        ))}
      </div>
      <div ref={dynamicTabsScrollerRef} className="workbenchTabsScrollable" onWheel={handleWheel}>
        <div className="workbenchUtilityTabs">
          {openUtilityTabs.map((tabId) => {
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
                  <span>{label}</span>
                  {badge != null ? <span className="workbenchTabBadge">{badge}</span> : null}
                </button>
                <button
                  type="button"
                  className="workbenchDynamicTabClose"
                  aria-label={zh ? `关闭${label}` : `Close ${label}`}
                  title={zh ? '关闭' : 'Close'}
                  onClick={() => onCloseUtilityTab(tabId)}
                >
                  <Icon name="x" />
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