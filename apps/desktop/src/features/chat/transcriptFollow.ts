export const TRANSCRIPT_FOLLOW_GAP_PX = 72;
export const TRANSCRIPT_FOLLOW_TOUCH_PX = 24;

export interface TranscriptFollowState {
  following: boolean;
  showReturnToBottom: boolean;
}

export function nextTranscriptFollowState(input: {
  following: boolean;
  distanceFromBottom: number;
  source: 'user' | 'content' | 'return-action';
}): TranscriptFollowState {
  if (input.source === 'return-action') return { following: true, showReturnToBottom: false };
  /* distanceFromBottom 是正数表示「离底部还有多远」，用户往上滚它就变大。
     所以「离没离底」要用 **大于** 判断。
     此前 'user' 分支写的是 `distanceFromBottom < -TRANSCRIPT_FOLLOW_TOUCH_PX`，
     符号反了：向上滚永远不成立 → 「跟随」永不解除 → 「回到底部」的箭头
     也永不出现（用户反馈：聊天区没有快速回到底部的按钮）。
     — Chinese: distanceFromBottom grows as the user scrolls up, so the
       comparison must be `>`; it was inverted, which pinned the follow
       forever and kept the arrow hidden. */
  if (input.source === 'content') {
    // Streamed content grows the scroll height on its own. Never treat that as
    // the user scrolling away; the caller keeps the bottom pinned in follow mode.
    if (input.following) return { following: true, showReturnToBottom: false };
  }
  if (input.following) {
    if (input.distanceFromBottom <= TRANSCRIPT_FOLLOW_TOUCH_PX) {
      return { following: true, showReturnToBottom: false };
    }
    /* 刚离开底部一点点：解除跟随但还不用箭头。 */
    return {
      following: false,
      showReturnToBottom: input.distanceFromBottom > TRANSCRIPT_FOLLOW_GAP_PX + TRANSCRIPT_FOLLOW_TOUCH_PX,
    };
  }
  /* 已经不在跟随：回到底部附近就重新跟随，远了就挂出「回到底部」箭头。 */
  if (input.distanceFromBottom <= TRANSCRIPT_FOLLOW_GAP_PX + TRANSCRIPT_FOLLOW_TOUCH_PX) {
    return { following: true, showReturnToBottom: false };
  }
  return { following: false, showReturnToBottom: true };
}
