/**
 * 待发送消息（pending user message）
 *
 * 中文注释：Agent 正在执行任务时，用户回车发出的消息不应该被丢弃，
 * 也不应该打断当前任务。消息先进入客户端队列，在输入框上方显示成一张
 * 「待发送」卡片，用户可以选择立即发送 / 编辑 / 删除；不操作则在当前
 * 回合自然结束后自动发出。
 * — English: messages typed while the agent is busy are queued client-side,
 * shown above the composer, and auto-delivered when the active turn ends.
 */

export type PendingComposerImage = { name: string; dataUrl: string; draftId?: string };

export type PendingComposerMode = 'chat' | 'plan' | 'goal' | 'workflow' | 'ops';

export type PendingComposerMessage = {
  id: string;
  threadId: string;
  text: string;
  images: PendingComposerImage[];
  fileReferences: string[];
  mode: PendingComposerMode;
  createdAt: number;
  /** 用户点了「立即发送」：回合一结束就发，不再等自动时机判定。 */
  sendNow: boolean;
};

export type PendingComposerDraft = {
  threadId: string;
  text: string;
  images: PendingComposerImage[];
  fileReferences: string[];
  mode: PendingComposerMode;
};

let pendingSequence = 0;

export function createPendingComposerMessage(
  draft: PendingComposerDraft,
  now: number = Date.now(),
): PendingComposerMessage | null {
  const text = draft.text.trim();
  const images = draft.images.slice();
  const fileReferences = draft.fileReferences.slice();
  if (!text && images.length === 0 && fileReferences.length === 0) return null;
  pendingSequence += 1;
  return {
    id: `pending_${now}_${pendingSequence}`,
    threadId: draft.threadId,
    text,
    images,
    fileReferences,
    mode: draft.mode,
    createdAt: now,
    sendNow: false,
  };
}

export function pendingMessagesForThread(
  messages: PendingComposerMessage[],
  threadId: string,
): PendingComposerMessage[] {
  return messages.filter((message) => message.threadId === threadId);
}

export function nextPendingMessageForThread(
  messages: PendingComposerMessage[],
  threadId: string,
): PendingComposerMessage | null {
  return messages.find((message) => message.threadId === threadId && message.sendNow)
    ?? messages.find((message) => message.threadId === threadId) ?? null;
}

export function appendPendingMessage(
  messages: PendingComposerMessage[],
  message: PendingComposerMessage,
): PendingComposerMessage[] {
  return [...messages, message];
}

export function removePendingMessage(
  messages: PendingComposerMessage[],
  threadId: string,
  id: string,
): PendingComposerMessage[] {
  return messages.filter((message) => message.threadId !== threadId || message.id !== id);
}

export function markPendingSendNow(
  messages: PendingComposerMessage[],
  threadId: string,
  id: string,
): PendingComposerMessage[] {
  return messages.map((message) => (
    message.threadId === threadId && message.id === id
      ? { ...message, sendNow: true }
      : message
  ));
}

/** 卡片正文只显示有限行；完整内容靠 title 悬浮查看。 */
export function pendingMessagePreview(text: string, limit = 160): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= limit) return normalized;
  return `${normalized.slice(0, limit - 1)}…`;
}

/** 忙碌时按回车是否应该进入队列（而不是继续什么都不做）。 */
export function shouldQueueComposerMessage(input: {
  busy: boolean;
  text: string;
  imageCount: number;
  fileReferenceCount: number;
}): boolean {
  if (!input.busy) return false;
  return Boolean(input.text.trim()) || input.imageCount > 0 || input.fileReferenceCount > 0;
}
