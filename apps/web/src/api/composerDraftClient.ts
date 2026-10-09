export interface ComposerDraftImage {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  url: string;
}

export interface ComposerDraftTextFile {
  id: string;
  name: string;
  path: string;
  size: number;
}

export interface ComposerDraft {
  text: string;
  textFiles: ComposerDraftTextFile[];
  fileReferences: string[];
  images: ComposerDraftImage[];
}

export interface ComposerDraftPatch {
  text?: string;
  fileReferences?: string[];
  images?: Array<{ id?: string; name: string; dataUrl: string }>;
}

export async function fetchComposerDraft(threadId: string): Promise<ComposerDraft> {
  const response = await fetch(`/api/threads/${threadId}/composer-draft`);
  if (!response.ok) return { text: '', textFiles: [], fileReferences: [], images: [] };
  const data = (await response.json()) as { draft?: ComposerDraft };
  return {
    text: data.draft?.text ?? '',
    textFiles: data.draft?.textFiles ?? [],
    fileReferences: data.draft?.fileReferences ?? [],
    images: data.draft?.images ?? [],
  };
}

export async function patchComposerDraft(threadId: string, patch: ComposerDraftPatch): Promise<ComposerDraft> {
  const response = await fetch(`/api/threads/${threadId}/composer-draft`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!response.ok) throw new Error('Failed to save composer draft');
  const data = (await response.json()) as { draft?: ComposerDraft };
  return {
    text: data.draft?.text ?? '',
    textFiles: data.draft?.textFiles ?? [],
    fileReferences: data.draft?.fileReferences ?? [],
    images: data.draft?.images ?? [],
  };
}

export async function saveComposerDraftTextFile(threadId: string, input: { name: string; content: string }): Promise<ComposerDraft> {
  const response = await fetch(`/api/threads/${threadId}/composer-draft-text`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error('Failed to save composer draft text');
  const data = (await response.json()) as { draft?: ComposerDraft };
  return {
    text: data.draft?.text ?? '',
    textFiles: data.draft?.textFiles ?? [],
    fileReferences: data.draft?.fileReferences ?? [],
    images: data.draft?.images ?? [],
  };
}

export async function fetchComposerDraftText(threadId: string, fileId: string): Promise<string> {
  const response = await fetch(`/api/threads/${threadId}/composer-draft/text/${encodeURIComponent(fileId)}`);
  if (!response.ok) throw new Error('Failed to load composer draft text');
  const data = (await response.json()) as { content?: string };
  return data.content ?? '';
}

export async function removeComposerDraftTextFile(threadId: string, fileId: string): Promise<ComposerDraft> {
  const response = await fetch(`/api/threads/${threadId}/composer-draft/text/${encodeURIComponent(fileId)}`, { method: 'DELETE' });
  if (!response.ok) throw new Error('Failed to remove composer draft text');
  const data = (await response.json()) as { draft?: ComposerDraft };
  return {
    text: data.draft?.text ?? '',
    textFiles: data.draft?.textFiles ?? [],
    fileReferences: data.draft?.fileReferences ?? [],
    images: data.draft?.images ?? [],
  };
}

export async function clearComposerDraftRemote(threadId: string): Promise<void> {
  await fetch(`/api/threads/${threadId}/composer-draft`, { method: 'DELETE' });
}
