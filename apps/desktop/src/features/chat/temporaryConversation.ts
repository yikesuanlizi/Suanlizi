import type { RunConfig } from '../../config/config.js';
import type { ComposerState } from '../composer/composerStore.js';

// 未发送的内容只属于本窗口，不能用服务器线程或「未命名」标题充当草稿标记。
export type LocalConversationDraft = {
  config: RunConfig;
  composer: Pick<ComposerState, 'input' | 'images' | 'composerFileReferences' | 'activeSlashOption' | 'executionMode' | 'thinkingMode'>;
};

export function captureConversationDraft(config: RunConfig, composer: ComposerState): LocalConversationDraft | null {
  const { input, images, composerFileReferences, activeSlashOption, executionMode, thinkingMode } = composer;
  if (!hasComposerDraftContent({ text: input, imageCount: images.length, fileReferenceCount: composerFileReferences.length, textFileCount: 0 })) return null;
  return { config, composer: { input, images, composerFileReferences, activeSlashOption, executionMode, thinkingMode } };
}

export type ComposerDraftContentShape = {
  text: string;
  imageCount: number;
  fileReferenceCount: number;
  textFileCount: number;
};

export function hasComposerDraftContent(content: ComposerDraftContentShape): boolean {
  return content.text.trim().length > 0
    || content.imageCount > 0
    || content.fileReferenceCount > 0
    || content.textFileCount > 0;
}
