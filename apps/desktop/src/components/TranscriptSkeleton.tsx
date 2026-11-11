import React from 'react';
import './transcriptSkeleton.css';

/**
 * 对话加载中的骨架屏。
 *
 * 此前切对话是「空白 → 整块弹出」：transcriptLoading 只用来抑制空态，
 * 没有任何加载中的视觉反馈（仓库里 'skeleton' 一词零命中）。快照落地
 * 前转录区完全空着，用户不知道是还在加载还是加载失败了。
 *
 * 骨架刻意保持轻量：几行不同宽度的灰条，无动画开销。呼吸动画交给
 * CSS 的 prefers-reduced-motion 全局兜底处理（animations.css:193）。
 *
 * — English: the transcript had no loading state at all — it went from
 *   blank to fully populated. A few quiet placeholder lines give the
 *   switch something to land on.
 */
export function TranscriptSkeleton() {
  return (
    <div className="transcriptSkeleton" aria-hidden="true">
      <div className="transcriptSkeletonRow">
        <span className="transcriptSkeletonLine" style={{ width: '42%' }} />
      </div>
      <div className="transcriptSkeletonRow transcriptSkeletonRowUser">
        <span className="transcriptSkeletonLine" style={{ width: '58%' }} />
      </div>
      <div className="transcriptSkeletonRow">
        <span className="transcriptSkeletonLine" style={{ width: '86%' }} />
      </div>
      <div className="transcriptSkeletonRow">
        <span className="transcriptSkeletonLine" style={{ width: '64%' }} />
      </div>
    </div>
  );
}
