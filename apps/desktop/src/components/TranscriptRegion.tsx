import type { RefObject } from 'react';
import type { VirtuosoHandle } from 'react-virtuoso';
import { Virtuoso } from 'react-virtuoso';
import type { Locale } from '../config/config.js';
import type { ThreadItem } from '../shared/types.js';
import { ConversationIdleAnimation } from './ConversationIdleAnimation.js';
import { TranscriptSkeleton } from './TranscriptSkeleton.js';
import { TranscriptTurnRail, type TranscriptTurnRailEntry } from './TranscriptTurnRail.js';
import { OpsTaskAnchorCard, type OpsAnchorAction, type OpsTaskAnchor } from './OpsTaskAnchorCard.js';
import { AssistantTurnView, ItemView, TurnPreparingIndicator } from './ItemView.js';
import type { SubagentDirectoryEntry } from '../features/agents/subagentActivity.js';
import {
  TRANSCRIPT_FOLLOW_TOUCH_PX,
  nextTranscriptFollowState,
  type TranscriptFollowState,
} from '../features/chat/transcriptFollow.js';
import type { TranscriptGroup } from '../features/chat/threadView.js';

/** 转录区当前该显示哪一屏：空闲 / 加载骨架 / 空态文案 / 内容。
 *  — English: which screen the transcript shows: idle, loading skeleton,
 *  empty copy, or content. */
export type TranscriptRegionView = 'idle' | 'loading' | 'empty' | 'content';

export interface TranscriptViewInput {
  /** 是否已选中线程。— Whether a thread is selected. */
  hasActiveThread: boolean;
  /** 快照是否仍在加载。— Whether the snapshot is still loading. */
  loading: boolean;
  /** 转录条目数。— Number of transcript items. */
  itemCount: number;
  /** 是否正在等本回合首条可见事件（preparingTurn 属于当前线程）。
   *  — English: waiting for this turn's first visible event (the preparing
   *  turn belongs to the active thread). */
  preparing: boolean;
  /** 是否处于工作流视图。— Whether the workflow view is active. */
  workflowView: boolean;
}

/**
 * 把「线程 / 加载中 / 条目数 / 准备中 / 工作流」收敛成唯一一个状态。
 *
 * 改动前这是嵌在 JSX 里的四段三元。第一分支
 * `!hasActiveThread || (!transcriptLoading && items.length === 0 && preparingTurn?.threadId !== threadId)`
 * 已经把「有线程但没消息」整类情况吞进空闲动画；第三分支的条件与它完全
 * 重叠，永远走不到，是死代码——可是 appStructure.test.ts 仍断言它那句
 * 工作流空态文案，说明那段界面本来就是想要的，只是被分支顺序吃掉了。
 * 收敛成单点判定后四个状态互斥且完整，不会再出现不可达分支。
 *
 * 两处空态刻意分开：没选线程时给原型那一种空闲动画（落叶 + 像素李子，
 * new-ui.html:466-470），工作流项目还没有消息时给它自己的输入引导文案
 * （「从下方输入工作流目标」），因为那句提示只对工作流视图成立。
 *
 * — English: collapse the four nested ternaries into one exhaustive state
 * decision. The old first branch already swallowed every "thread open but no
 * messages" case, so the structurally identical third branch was unreachable
 * dead code — yet a passing test still asserts its workflow copy, so that
 * screen was the intent and only lost to branch ordering. After collapsing,
 * the four states are mutually exclusive and complete.
 *
 * The two empty cases stay separate on purpose: with no thread selected the
 * prototype's single idle animation is shown (leaves + pixel plum,
 * new-ui.html:466-470); a workflow project that has no messages yet shows its
 * own input-guidance copy, because that hint only holds in the workflow view.
 */
export function resolveTranscriptView(input: TranscriptViewInput): TranscriptRegionView {
  /* 还没选中线程：整块空闲动画。— No thread selected: the idle animation. */
  if (!input.hasActiveThread) return 'idle';
  const noItems = input.itemCount === 0;
  /* 快照还在路上：先给骨架。必须排在空态之前，否则切对话会先闪一下空态。
     — English: skeleton first while the snapshot is in flight, otherwise
       switching threads flashes the empty state. */
  if (input.loading && noItems) return 'loading';
  if (noItems && !input.preparing) {
    /* 有线程但确实没有消息：工作流给引导文案，聊天沿用原型唯一的空闲动画。 */
    return input.workflowView ? 'empty' : 'idle';
  }
  /* 其余情况（含「已发出、等首条事件」）都渲染内容区，底部显示准备指示器。
     — English: everything else renders the content view; a turn that is still
       waiting for its first visible event shows the preparing indicator in
       the footer. */
  return 'content';
}

export interface TranscriptRegionProps {
  /** 是否已选中线程。— Whether a thread is selected. */
  hasActiveThread: boolean;
  /** 快照是否仍在加载。— Whether the snapshot is still loading. */
  loading: boolean;
  /** 转录条目数。— Number of transcript items. */
  itemCount: number;
  /** 是否正在等本回合首条可见事件（既是空态判据，也驱动底部准备指示器）。
   *  — English: waiting for this turn's first visible event — drives both the
   *  empty-state decision and the preparing indicator in the footer. */
  preparing: boolean;
  /** 是否处于工作流视图。— Whether the workflow view is active. */
  workflowView: boolean;
  /** 空态文案（已本地化）。— Localized empty-state copy. */
  emptyMessage: string;
  /** 界面语言。— UI locale. */
  locale: Locale;
  /** 空闲动画的两批飘落物开关与配色。— Idle animation switches and theme. */
  idleAnimationLeaf: boolean;
  idleAnimationPetal: boolean;
  idleTheme: 'light' | 'dark';
  /** 轮次梯子的条目。— Turn rail entries. */
  turnEntries: TranscriptTurnRailEntry[];
  /** Virtuoso 数据源。— Virtuoso data source. */
  groups: TranscriptGroup[];
  /** 正在运行的轮次 id 集合（决定气泡 running 态）。— Running turn ids. */
  runningTurnIds: ReadonlySet<string>;
  /** 滚动容器 ref（梯子按它定位当前轮次）。— Scroller ref used by the rail. */
  transcriptRef: RefObject<HTMLElement | null>;
  /** Virtuoso 实例 ref（外部定位/回到最新用）。— Virtuoso handle ref. */
  virtuosoRef: RefObject<VirtuosoHandle | null>;
  /** Virtuoso 内部滚动元素 ref。— Virtuoso's inner scroller element ref. */
  scrollerRef: RefObject<HTMLElement | null>;
  /** 底部哨兵 ref。— Bottom sentinel ref. */
  endRef: RefObject<HTMLDivElement | null>;
  /** 跟随滚动状态 ref（Footer 回调据此切换）。— Follow-state ref read by the footer. */
  followStateRef: RefObject<TranscriptFollowState>;
  /** 更新跟随状态。— Update the follow state. */
  onFollowStateChange: (state: TranscriptFollowState) => void;
  /** 用户点击梯子上的某一轮。— Called when a turn is picked from the rail. */
  onSelectTurn: (turnId: string) => void;
  /** 转录区滚动（更新跟随状态）。— Transcript scroll handler. */
  onScroll: (element: HTMLElement) => void;
  /* —— 向上加载更早消息（任务B 的前端接线，由 App 传入）——
     Earlier-message paging: values come from the transcript store and App
     passes the loader. Kept optional so the region still renders in tests and
     in any caller that has not wired paging yet.
     — 中文：分页状态来自 transcript store，加载函数由 App 传入；保持可选，
       便于未接线时正常渲染。 */
  /** 当前是否处于「只加载了尾部窗口」模式。— Whether only a tail window is loaded. */
  itemsWindowed?: boolean;
  /** 是否还有更早的消息可加载。— Whether earlier messages remain. */
  hasEarlierItems?: boolean;
  /** 更早消息是否正在加载。— Whether earlier messages are loading. */
  loadingEarlier?: boolean;
  /** 加载更早消息。— Load earlier messages. */
  onLoadEarlier?: () => void;
  /** Ops 任务锚点（无则为 null）。— Ops task anchor, if any. */
  opsAnchor: OpsTaskAnchor | null;
  /** Ops 锚点是否忙碌。— Whether the Ops anchor is busy. */
  opsAnchorBusy: boolean;
  /** Ops 锚点动作回调。— Ops anchor action handler. */
  onOpsAction: (action: OpsAnchorAction) => void | Promise<void>;
  /** 中断回复横幅是否显示。— Whether to show the interrupted-reply banner. */
  showResumeBanner: boolean;
  /** 继续被中断的回复。— Resume the interrupted reply. */
  onResumeInterruption: () => void;
  /** 关闭中断横幅。— Dismiss the interruption banner. */
  onDismissResumeBanner: () => void;
  /** 当前可回滚/可重生成的轮次 id。— Turn id eligible for rollback/regenerate. */
  rollbackTurnId?: string;
  /** 是否忙碌（禁止回滚/重生成）。— Busy (blocks rollback/regenerate). */
  busy: boolean;
  /** 动作进行中的额外忙碌标记。— Extra busy flag while an action runs. */
  actionBusy: boolean;
  /** 子线程活动映射。— Child activity by thread. */
  childActivityByThread: Record<string, ThreadItem[]>;
  /** 子 agent 目录。— Sub-agent directory. */
  subagentDirectory: Record<string, SubagentDirectoryEntry>;
  /** 工作区根路径。— Workspace root for file actions. */
  workspaceRoot: string;
  /** 用户头像。— User avatar settings. */
  userAvatarId: string;
  /** 自定义用户头像。— Custom user avatar data URL. */
  customUserAvatarDataUrl?: string;
  /** 消息级动作回调。— Per-message action callbacks. */
  onBranch: (turnId: string) => void;
  onCopy: (text: string) => void;
  onRollback: (turnId: string) => void;
  onRegenerate: (turnId: string) => void;
  onPreviewFile: (path: string) => void;
  onOpenFile: (path: string) => void;
  onOpenAgent: (threadId: string) => void;
  onPreviewCommand: (itemId: string) => void;
}

/**
 * 对话转录区的内容：空闲 / 加载骨架 / 空态 / 内容四屏，外加底部常驻区。
 * 分支判定收在 resolveTranscriptView；App 只传值与回调。
 *
 * 外层 `<section className="transcript">` 刻意留在 App 里：那是布局接线
 * （栅格的第 1 列、滚动容器 ref 的挂点），而 appStructure.test.ts 也把
 * 这个 class 当作「An App 仍负责转录区布局」的断言。组件只负责屏内分支。
 *
 * — English: the transcript region's content. Branch resolution lives in
 * resolveTranscriptView; App only passes values and callbacks. The outer
 * `<section className="transcript">` deliberately stays in App: it is layout
 * wiring (grid column 1, scroller ref anchor) and appStructure.test.ts uses
 * that class to assert App still owns transcript layout. The component only
 * owns the in-region branches.
 */
export function TranscriptRegion({
  hasActiveThread,
  loading,
  itemCount,
  preparing,
  workflowView,
  emptyMessage,
  locale,
  idleAnimationLeaf,
  idleAnimationPetal,
  idleTheme,
  turnEntries,
  groups,
  runningTurnIds,
  transcriptRef,
  virtuosoRef,
  scrollerRef,
  endRef,
  followStateRef,
  onFollowStateChange,
  onSelectTurn,
  onScroll,
  itemsWindowed = false,
  hasEarlierItems = false,
  loadingEarlier = false,
  onLoadEarlier,
  opsAnchor,
  opsAnchorBusy,
  onOpsAction,
  showResumeBanner,
  onResumeInterruption,
  onDismissResumeBanner,
  rollbackTurnId,
  busy,
  actionBusy,
  childActivityByThread,
  subagentDirectory,
  workspaceRoot,
  userAvatarId,
  customUserAvatarDataUrl,
  onBranch,
  onCopy,
  onRollback,
  onRegenerate,
  onPreviewFile,
  onOpenFile,
  onOpenAgent,
  onPreviewCommand,
}: TranscriptRegionProps) {
  const view = resolveTranscriptView({ hasActiveThread, loading, itemCount, preparing, workflowView });
  /* 任务锚点卡片是业务功能，空闲态和内容区底部都要有。
     — English: the Ops anchor is a business feature; it appears on the idle
       screen and at the bottom of the content view. */
  const opsAnchorCard = opsAnchor && hasActiveThread
    ? <OpsTaskAnchorCard locale={locale} task={opsAnchor} busy={opsAnchorBusy} onAction={onOpsAction} />
    : null;

  return (
    <>
      {view === 'idle' ? (
        <>
          <ConversationIdleAnimation showLeaf={idleAnimationLeaf} showPetal={idleAnimationPetal} theme={idleTheme} />
          {opsAnchorCard}
        </>
      ) : view === 'loading' ? (
        <TranscriptSkeleton />
      ) : view === 'empty' ? (
        <>
          <div className="empty">{emptyMessage}</div>
          {opsAnchorCard}
        </>
      ) : (
        <>
          <TranscriptTurnRail entries={turnEntries} transcriptRef={transcriptRef} onSelect={onSelectTurn} />
          <Virtuoso
            ref={virtuosoRef}
            scrollerRef={(element) => { scrollerRef.current = element as HTMLElement | null; }}
            data={groups}
            initialTopMostItemIndex={Math.max(0, groups.length - 1)}
            /* initialTopMostItemIndex 是把「最后一条」对齐到视口**顶部**。
               对话只有一两轮时，顶部对齐会把前面的轮次顶到视口外，只剩一条
               边露着。alignToBottom 让内容不足一屏时贴着底排布，早先的轮次
               完整可见；超过一屏时仍由 initialTopMostItemIndex 定位到底部。
               — English: align short transcripts to the bottom so early turns
                 are not pushed out of view. */
            alignToBottom
            followOutput={(isAtBottom: boolean) => (isAtBottom || followStateRef.current.following ? 'auto' : false)}
            atBottomStateChange={(atBottom: boolean) => {
              if (atBottom && !followStateRef.current.following) {
                const nextFollow = nextTranscriptFollowState({ following: false, distanceFromBottom: 0, source: 'user' });
                followStateRef.current = nextFollow;
                onFollowStateChange(nextFollow);
              } else if (!atBottom && followStateRef.current.following) {
                const nextFollow = nextTranscriptFollowState({ following: true, distanceFromBottom: TRANSCRIPT_FOLLOW_TOUCH_PX + 1, source: 'user' });
                followStateRef.current = nextFollow;
                onFollowStateChange(nextFollow);
              }
            }}
            onScroll={(event) => { onScroll(event.currentTarget as HTMLElement); }}
            itemContent={(index, group) => (
              group.kind === 'user' ? (
                <div className="transcriptTurnAnchor">
                  <ItemView
                    item={group.item as ThreadItem}
                    locale={locale}
                    canRollback={Boolean(group.item.turnId && group.item.turnId === rollbackTurnId && !busy && !actionBusy)}
                    onBranch={onBranch}
                    onCopy={onCopy}
                    onRollback={onRollback}
                    onPreviewFile={onPreviewFile}
                    onOpenFile={onOpenFile}
                    userAvatarId={userAvatarId}
                    customUserAvatarDataUrl={customUserAvatarDataUrl}
                  />
                </div>
              ) : (
                <AssistantTurnView
                  group={{ ...group, items: group.items as ThreadItem[], status: group.turnId && runningTurnIds.has(group.turnId) ? 'running' : group.status }}
                  locale={locale}
                  canRegenerate={Boolean(group.turnId && group.turnId === rollbackTurnId && !busy && !actionBusy)}
                  childActivityByThread={childActivityByThread}
                  directory={subagentDirectory}
                  onOpenAgent={onOpenAgent}
                  onPreviewCommand={onPreviewCommand}
                  onBranch={onBranch}
                  onCopy={onCopy}
                  onRegenerate={onRegenerate}
                  onPreviewFile={onPreviewFile}
                  onOpenFile={onOpenFile}
                  workspaceRoot={workspaceRoot}
                />
              )
            )}
            computeItemKey={(index, group) => (group.kind === 'user' ? group.item.id : group.id)}
            components={{
              /* 向上加载更早消息：只在「只装了尾部窗口、还有更早消息、且 App 已
                 接线」时出现。缺任何一条都不渲染——没接线时摆一个点了没反应的
                 按钮比没有更糟，对话本身没几轮时顶一行加载条也是噪声。
                 — English: the load-earlier row appears only when a tail window
                   is loaded, earlier messages remain, and App wired the
                   callback. A dead button is worse than none, and short threads
                   should not carry a meaningless control. */
              Header: itemsWindowed && hasEarlierItems && onLoadEarlier
                ? () => (
                  <div className="transcriptEarlier">
                    <button
                      type="button"
                      className="transcriptEarlierButton"
                      onClick={onLoadEarlier}
                      disabled={loadingEarlier}
                    >
                      {loadingEarlier
                        ? (locale === 'zh' ? '正在加载更早消息…' : 'Loading earlier messages…')
                        : (locale === 'zh' ? '加载更早消息' : 'Load earlier messages')}
                    </button>
                  </div>
                )
                : undefined,
              Footer: () => (
                <>
                  {opsAnchorCard}
                  {showResumeBanner ? (
                    <div className="resumeInterruptionBanner" role="group" aria-label={locale === 'zh' ? '回复意外中断' : 'Reply interrupted'}>
                      <div className="resumeInterruptionText">
                        <strong>{locale === 'zh' ? '回复意外中断' : 'Reply interrupted unexpectedly'}</strong>
                        <span>{locale === 'zh' ? '上一次回复没有正常结束，可以继续。' : 'The last reply did not finish. Continue it?'}</span>
                      </div>
                      <div className="resumeInterruptionActions">
                        <button type="button" className="resumeActionButton" onClick={onResumeInterruption}>
                          {locale === 'zh' ? '继续本次' : 'Continue'}
                        </button>
                        <button type="button" className="resumeActionButton resumeDismissButton" onClick={onDismissResumeBanner}>
                          {locale === 'zh' ? '关闭' : 'Dismiss'}
                        </button>
                      </div>
                    </div>
                  ) : null}
                  {preparing ? <TurnPreparingIndicator locale={locale} /> : null}
                  <div ref={endRef} className="transcriptEndSentinel" aria-hidden="true" />
                </>
              ),
            }}
          />
        </>
      )}
    </>
  );
}
