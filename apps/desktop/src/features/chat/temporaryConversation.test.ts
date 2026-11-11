import { describe, expect, it } from 'vitest';
import {
  decideTemporaryConversationAction,
  hasComposerDraftContent,
  type ComposerDraftContentShape,
} from './temporaryConversation.js';

const empty: ComposerDraftContentShape = { text: '', imageCount: 0, fileReferenceCount: 0, textFileCount: 0 };

describe('临时新建对话', () => {
  it('识别文字、图片、引用和文本附件都算草稿内容', () => {
    expect(hasComposerDraftContent(empty)).toBe(false);
    expect(hasComposerDraftContent({ ...empty, text: '   ' })).toBe(false);
    expect(hasComposerDraftContent({ ...empty, text: '继续' })).toBe(true);
    expect(hasComposerDraftContent({ ...empty, imageCount: 1 })).toBe(true);
    expect(hasComposerDraftContent({ ...empty, fileReferenceCount: 1 })).toBe(true);
    expect(hasComposerDraftContent({ ...empty, textFileCount: 1 })).toBe(true);
  });

  it('临时对话有草稿时再次新建只回到该对话', () => {
    expect(decideTemporaryConversationAction({ hasTemporaryThread: true, hasDraftContent: true, hadDraftContent: true }))
      .toBe('reload-draft');
    expect(decideTemporaryConversationAction({ hasTemporaryThread: true, hasDraftContent: true, hadDraftContent: false }))
      .toBe('reload-draft');
  });

  it('从未输入内容的空临时对话再次新建时作废', () => {
    expect(decideTemporaryConversationAction({ hasTemporaryThread: true, hasDraftContent: false, hadDraftContent: false }))
      .toBe('discard-empty');
  });

  it('输入过又清空的临时对话转为普通未命名对话，再次新建另开一个', () => {
    expect(decideTemporaryConversationAction({ hasTemporaryThread: true, hasDraftContent: false, hadDraftContent: true }))
      .toBe('finish-and-create');
  });

  it('没有临时对话时直接新建', () => {
    expect(decideTemporaryConversationAction({ hasTemporaryThread: false, hasDraftContent: false, hadDraftContent: false }))
      .toBe('create');
  });
});
