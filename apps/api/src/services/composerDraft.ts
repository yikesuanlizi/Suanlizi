import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { ThreadStore } from '@suanlizi/storage';

// 未发送输入框内容的服务端草稿；所有实体只保存在应用数据目录。
// — Chinese: server-owned unsent composer drafts; all binaries stay under app data.
export const COMPOSER_DRAFT_SETTINGS_KEY_PREFIX = 'composer-draft:';
const MAX_DRAFT_IMAGES = 4;
const MAX_DRAFT_IMAGE_BYTES = 20 * 1024 * 1024;

export interface ComposerDraftImage {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  url: string;
}

export interface ComposerDraft {
  text: string;
  textFiles: ComposerDraftTextFile[];
  fileReferences: string[];
  images: ComposerDraftImage[];
}

export interface ComposerDraftStoreOptions {
  store: ThreadStore;
  dataDir: string;
}

export interface ComposerDraftTextFile {
  id: string;
  name: string;
  path: string;
  size: number;
}

interface StoredComposerDraft {
  text?: unknown;
  textFiles?: unknown;
  fileReferences?: unknown;
  images?: Array<{
    id?: unknown;
    name?: unknown;
    mimeType?: unknown;
    size?: unknown;
    url?: unknown;
  }>;
}

function draftKey(threadId: string): string {
  return `${COMPOSER_DRAFT_SETTINGS_KEY_PREFIX}${threadId}`;
}

function draftRoot(dataDir: string, threadId: string): string {
  return path.join(path.resolve(dataDir), 'draft-attachments', threadId);
}

function normalizeDraft(value: StoredComposerDraft | null | undefined): ComposerDraft {
  const fileReferences = Array.isArray(value?.fileReferences)
    ? [...new Set(value!.fileReferences.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map((item) => item.trim()))]
    : [];
  const images: ComposerDraftImage[] = [];
  for (const image of Array.isArray(value?.images) ? value!.images : []) {
    const id = typeof image?.id === 'string' ? image.id.trim() : '';
    const name = typeof image?.name === 'string' ? image.name.trim() : '';
    const mimeType = typeof image?.mimeType === 'string' ? image.mimeType.trim() : '';
    const size = typeof image?.size === 'number' && Number.isSafeInteger(image.size) && image.size >= 0 ? image.size : 0;
    const url = typeof image?.url === 'string' ? image.url.trim() : '';
    if (!id || !name || !mimeType.startsWith('image/') || !url) continue;
    images.push({ id, name, mimeType, size, url });
  }
  const textFiles: ComposerDraftTextFile[] = [];
  for (const file of Array.isArray(value?.textFiles) ? value!.textFiles : []) {
    const id = typeof file?.id === 'string' ? file.id.trim() : '';
    const name = typeof file?.name === 'string' ? file.name.trim() : '';
    const filePath = typeof file?.path === 'string' ? file.path.trim() : '';
    const size = typeof file?.size === 'number' && Number.isSafeInteger(file.size) && file.size >= 0 ? file.size : 0;
    if (!id || !name || !filePath) continue;
    textFiles.push({ id, name, path: filePath, size });
  }
  return {
    text: typeof value?.text === 'string' ? value.text.slice(0, 1_000_000) : '',
    textFiles,
    fileReferences,
    images,
  };
}

function decodeImage(image: { name?: unknown; dataUrl?: unknown }, index: number): {
  content: Buffer;
  mimeType: string;
  originalName: string;
} {
  if (typeof image?.dataUrl !== 'string') throw new Error('Invalid draft image attachment');
  if (/^\//.test(image.dataUrl)) throw new Error('Invalid draft image attachment');
  const match = /^data:([^;,]+);base64,([\s\S]+)$/.exec(image.dataUrl);
  if (!match) throw new Error('Invalid draft image attachment');
  const mimeType = match[1].toLowerCase();
  if (!mimeType.startsWith('image/')) throw new Error('Unsupported draft attachment type');
  const encoded = match[2].replace(/\s/g, '');
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) {
    throw new Error('Invalid draft image attachment encoding');
  }
  const content = Buffer.from(encoded, 'base64');
  if (content.byteLength === 0 || content.byteLength > MAX_DRAFT_IMAGE_BYTES) {
    throw new Error('Draft image attachment must be between 1 byte and 20 MB');
  }
  const originalName = path.basename(typeof image.name === 'string' && image.name.trim() ? image.name.trim() : `image-${index + 1}`);
  return { content, mimeType, originalName };
}

function extensionForImage(mimeType: string, originalName: string): string {
  const ext = path.extname(originalName);
  if (ext) return ext.toLowerCase();
  return {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/gif': '.gif',
    'image/webp': '.webp',
    'image/svg+xml': '.svg',
  }[mimeType as 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' | 'image/svg+xml'] ?? '.img';
}

function draftTextFileName(dataDir: string, threadId: string, textFileId: string): string {
  const safeId = textFileId.replace(/[^a-zA-Z0-9-]/g, '');
  if (!safeId || safeId !== textFileId) throw new Error('Invalid draft text file id');
  return path.join(path.resolve(dataDir), 'draft-attachments', threadId, 'text', `${safeId}.txt`);
}

export async function saveComposerDraftTextFile(
  options: ComposerDraftStoreOptions,
  threadId: string,
  input: { name: string; content: string },
): Promise<ComposerDraft> {
  const thread = await options.store.getThread(threadId as never);
  if (!thread) throw new Error('Thread not found');
  const content = typeof input.content === 'string' ? input.content : '';
  if (!content.trim()) throw new Error('Draft text content is empty');
  if (content.length > 1_000_000) throw new Error('Draft text must not exceed 1,000,000 characters');
  const current = await getComposerDraft(options, threadId);
  const id = randomUUID();
  const safeName = path.basename((input.name || 'draft.txt').trim() || 'draft.txt').slice(0, 120) || 'draft.txt';
  const targetPath = draftTextFileName(options.dataDir, threadId, id);
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, content, 'utf-8');
  const textFiles = [...current.textFiles, {
    id,
    name: safeName,
    path: targetPath,
    size: Buffer.byteLength(content, 'utf-8'),
  }];
  const next: ComposerDraft = { ...current, text: '', textFiles };
  await options.store.setSetting(draftKey(threadId), next);
  return next;
}

export async function readComposerDraftTextFile(
  options: ComposerDraftStoreOptions,
  threadId: string,
  textFileId: string,
): Promise<string> {
  const current = await getComposerDraft(options, threadId);
  const file = current.textFiles.find((item) => item.id === textFileId);
  if (!file) throw new Error('Draft text not found');
  const expected = path.resolve(file.path);
  const root = path.resolve(options.dataDir);
  if (!expected.startsWith(`${root}${path.sep}`)) throw new Error('Draft text not found');
  return fs.readFile(expected, 'utf-8');
}

export async function removeComposerDraftTextFile(
  options: ComposerDraftStoreOptions,
  threadId: string,
  textFileId: string,
): Promise<ComposerDraft> {
  const current = await getComposerDraft(options, threadId);
  const file = current.textFiles.find((item) => item.id === textFileId);
  if (!file) return current;
  const target = path.resolve(file.path);
  const root = path.resolve(options.dataDir);
  if (target !== path.join(root, 'draft-attachments', threadId, 'text', `${textFileId}.txt`)) {
    throw new Error('Invalid draft text file');
  }
  await fs.rm(target, { force: true });
  const textFiles = current.textFiles.filter((item) => item.id !== textFileId);
  const next: ComposerDraft = { ...current, textFiles };
  await options.store.setSetting(draftKey(threadId), next);
  return next;
}

export async function getComposerDraft(options: ComposerDraftStoreOptions, threadId: string): Promise<ComposerDraft> {
  const stored = await options.store.getSetting<StoredComposerDraft>(draftKey(threadId));
  return normalizeDraft(stored);
}

export async function saveComposerDraft(
  options: ComposerDraftStoreOptions,
  threadId: string,
  patch: {
    text?: unknown;
    fileReferences?: unknown;
    images?: Array<{ id?: unknown; name?: unknown; dataUrl?: unknown }>;
  },
): Promise<ComposerDraft> {
  const thread = await options.store.getThread(threadId as never);
  if (!thread) throw new Error('Thread not found');

  const current = await getComposerDraft(options, threadId);
  const next: ComposerDraft = {
    text: patch.text === undefined ? current.text : (typeof patch.text === 'string' ? patch.text.slice(0, 1_000_000) : ''),
    textFiles: current.textFiles,
    fileReferences: patch.fileReferences === undefined
      ? current.fileReferences
      : (Array.isArray(patch.fileReferences)
        ? [...new Set(patch.fileReferences
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim()))]
        : []),
    images: patch.images === undefined ? current.images : [],
  };

  const draftImages = patch.images;
  if (draftImages !== undefined) {
    if (draftImages.length > MAX_DRAFT_IMAGES) {
      throw new Error(`At most ${MAX_DRAFT_IMAGES} draft images are allowed`);
    }
    const existingById = new Map(current.images.map((image) => [image.id, image]));
    const persistedImages = draftImages.map((image, index) => {
      if (typeof image.id !== 'string' || !image.id.trim()) return null;
      const existing = existingById.get(image.id.trim());
      if (!existing) throw new Error('Draft image not found');
      return { index, image: existing };
    });
    const decodedImages = persistedImages.map((persisted, index) => (
      persisted?.index === index
        ? { content: Buffer.alloc(0), mimeType: persisted.image.mimeType, originalName: persisted.image.name }
        : decodeImage(draftImages[index], index)
    ));
    const totalBytes = decodedImages.reduce((total, image, index) => (
      total + (persistedImages[index]?.index === index ? persistedImages[index]!.image.size : image.content.byteLength)
    ), 0);
    if (totalBytes > MAX_DRAFT_IMAGE_BYTES) {
      throw new Error(`Total draft image attachments must not exceed ${MAX_DRAFT_IMAGE_BYTES} bytes`);
    }
    const root = draftRoot(options.dataDir, threadId);
    await fs.mkdir(root, { recursive: true });
    next.images = await Promise.all(decodedImages.map(async (image, index) => {
      const persisted = persistedImages[index];
      if (persisted?.index === index) return persisted.image;
      const id = randomUUID();
      const name = `${id}${extensionForImage(image.mimeType, image.originalName)}`;
      await fs.writeFile(path.join(root, name), image.content);
      const relativePath = path.join('draft-attachments', threadId, name);
      return {
        id,
        name: image.originalName,
        mimeType: image.mimeType,
        size: image.content.byteLength,
        url: `/api/workspaces/raw?root=${encodeURIComponent(options.dataDir)}&path=${encodeURIComponent(relativePath)}`,
      };
    }));
  }

  await options.store.setSetting(draftKey(threadId), next);
  return next;
}

export async function clearComposerDraft(options: ComposerDraftStoreOptions, threadId: string): Promise<void> {
  await options.store.setSetting(draftKey(threadId), null);
  await fs.rm(draftRoot(options.dataDir, threadId), { recursive: true, force: true });
}

export function draftImageAbsolutePath(dataDir: string, threadId: string, imageId: string): string {
  const safeId = imageId.replace(/[^a-zA-Z0-9-]/g, '');
  if (!safeId || safeId !== imageId) throw new Error('Invalid draft image id');
  return path.join(draftRoot(dataDir, threadId), safeId);
}
