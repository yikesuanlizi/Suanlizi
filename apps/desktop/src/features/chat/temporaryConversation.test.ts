import { describe, expect, it } from 'vitest';
import {
  captureConversationDraft,
  hasComposerDraftContent,
  type ComposerDraftContentShape,
} from './temporaryConversation.js';

import { defaultConfig } from '../../config/defaults.js';
import { useComposerStore } from '../composer/composerStore.js';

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

  it('空白和清空后都不保留草稿，未发送的内容及选项可以恢复', () => {
    const base = useComposerStore.getState();
    const config = { ...defaultConfig, workspaceRoot: 'D:/demo', hasWorkspace: true };
    expect(captureConversationDraft(config, base)).toBeNull();
    const draft = captureConversationDraft(config, { ...base, input: '整理文件', executionMode: 'plan' });
    expect(draft?.composer).toMatchObject({ input: '整理文件', executionMode: 'plan' });
    expect(draft?.config.workspaceRoot).toBe('D:/demo');
    expect(captureConversationDraft(config, { ...base, ...draft?.composer, input: ' ' })).toBeNull();
    expect(captureConversationDraft(config, { ...base, composerFileReferences: ['file.txt'] })).not.toBeNull();
  });
});
