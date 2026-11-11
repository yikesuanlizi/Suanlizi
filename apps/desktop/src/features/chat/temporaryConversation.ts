/**
 * 「新建对话」的临时会话语义。
 *
 * 新建后尚未发送的对话只是草稿容器：没有输入内容时再次新建就删除它；
 * 有输入内容时再次新建应回到同一个对话，恢复输入框、模型下拉和侧栏等
 * 全部状态，而不是再堆一条空的「未命名」。输入过之后再清空，或者已经
 * 发送过消息，临时状态结束，下一次新建才是普通的新对话。
 *
 * — English: an unsent new thread is a temporary draft container. Re-clicking
 *   New with a non-empty draft returns to it instead of creating another empty
 *   untitled thread; an untouched empty one is discarded.
 */

export type ComposerDraftContentShape = {
  text: string;
  imageCount: number;
  fileReferenceCount: number;
  textFileCount: number;
};

export type TemporaryConversationAction = 'create' | 'reload-draft' | 'discard-empty' | 'finish-and-create';

export function hasComposerDraftContent(content: ComposerDraftContentShape): boolean {
  return content.text.trim().length > 0
    || content.imageCount > 0
    || content.fileReferenceCount > 0
    || content.textFileCount > 0;
}

export function decideTemporaryConversationAction(input: {
  hasTemporaryThread: boolean;
  hasDraftContent: boolean;
  hadDraftContent: boolean;
}): TemporaryConversationAction {
  if (!input.hasTemporaryThread) return 'create';
  if (input.hasDraftContent) return 'reload-draft';
  // 输入过又清空：当前线程已经转成普通「未命名」，不要再删它。
  if (input.hadDraftContent) return 'finish-and-create';
  return 'discard-empty';
}
