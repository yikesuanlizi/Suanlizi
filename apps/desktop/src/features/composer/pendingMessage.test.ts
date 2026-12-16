import { describe, expect, it } from 'vitest';
import {
  appendPendingMessage,
  createPendingComposerMessage,
  markPendingSendNow,
  nextPendingMessageForThread,
  pendingMessagePreview,
  pendingMessagesForThread,
  removePendingMessage,
  shouldQueueComposerMessage,
} from './pendingMessage.js';

describe('pending composer message', () => {
  it('创建时去掉首尾空白，空消息返回 null', () => {
    const message = createPendingComposerMessage({
      threadId: 't1',
      text: '  继续执行  ',
      images: [],
      fileReferences: [],
      mode: 'chat',
    });
    expect(message?.text).toBe('继续执行');
    expect(message?.sendNow).toBe(false);
    expect(createPendingComposerMessage({
      threadId: 't1',
      text: '   ',
      images: [],
      fileReferences: [],
      mode: 'chat',
    })).toBeNull();
  });

  it('仅附件消息也允许入队', () => {
    const message = createPendingComposerMessage({
      threadId: 't1',
      text: '',
      images: [{ name: 'a.png', dataUrl: 'data:image/png;base64,AA' }],
      fileReferences: ['src/a.ts'],
      mode: 'chat',
    });
    expect(message).not.toBeNull();
    expect(message?.images).toHaveLength(1);
    expect(message?.fileReferences).toEqual(['src/a.ts']);
  });

  it('按线程筛选队首，并保留入队顺序', () => {
    const first = createPendingComposerMessage({ threadId: 't1', text: 'a', images: [], fileReferences: [], mode: 'chat' }, 1)!;
    const second = createPendingComposerMessage({ threadId: 't2', text: 'b', images: [], fileReferences: [], mode: 'chat' }, 2)!;
    const third = createPendingComposerMessage({ threadId: 't1', text: 'c', images: [], fileReferences: [], mode: 'chat' }, 3)!;
    const queue = appendPendingMessage(appendPendingMessage(appendPendingMessage([], first), second), third);
    expect(pendingMessagesForThread(queue, 't1').map((item) => item.text)).toEqual(['a', 'c']);
    expect(nextPendingMessageForThread(queue, 't1')?.text).toBe('a');
    expect(nextPendingMessageForThread(queue, 'missing')).toBeNull();
  });

  it('立即发送只标记目标消息，删除按线程+id 精确移除', () => {
    const first = createPendingComposerMessage({ threadId: 't1', text: 'a', images: [], fileReferences: [], mode: 'chat' }, 1)!;
    const second = createPendingComposerMessage({ threadId: 't1', text: 'b', images: [], fileReferences: [], mode: 'chat' }, 2)!;
    const queue = markPendingSendNow([first, second], 't1', second.id);
    expect(queue[0].sendNow).toBe(false);
    expect(queue[1].sendNow).toBe(true);
    expect(nextPendingMessageForThread(queue, 't1')?.id).toBe(second.id);
    expect(removePendingMessage(queue, 'other', second.id)).toEqual(queue);
    expect(removePendingMessage(queue, 't1', second.id).map((item) => item.text)).toEqual(['a']);
  });

  it('忙且存在内容时才入队，空闲时不入队', () => {
    expect(shouldQueueComposerMessage({ busy: true, text: '继续', imageCount: 0, fileReferenceCount: 0 })).toBe(true);
    expect(shouldQueueComposerMessage({ busy: true, text: '  ', imageCount: 1, fileReferenceCount: 0 })).toBe(true);
    expect(shouldQueueComposerMessage({ busy: false, text: '继续', imageCount: 0, fileReferenceCount: 0 })).toBe(false);
    expect(shouldQueueComposerMessage({ busy: true, text: '  ', imageCount: 0, fileReferenceCount: 0 })).toBe(false);
  });

  it('卡片预览压缩空白并截断长文本', () => {
    expect(pendingMessagePreview('  a\n\n b  ')).toBe('a b');
    expect(pendingMessagePreview('x'.repeat(200), 20)).toHaveLength(20);
    expect(pendingMessagePreview('x'.repeat(200), 20).endsWith('…')).toBe(true);
  });
});
