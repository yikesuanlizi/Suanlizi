export interface ComposerDraftImage {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  url: string;
}

export interface ComposerDraft {
  text: string;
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
  if (!response.ok) return { text: '', fileReferences: [], images: [] };
  const data = (await response.json()) as { draft?: ComposerDraft };
  return {
    text: data.draft?.text ?? '',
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
    fileReferences: data.draft?.fileReferences ?? [],
    images: data.draft?.images ?? [],
  };
}

export async function clearComposerDraftRemote(threadId: string): Promise<void> {
  await fetch(`/api/threads/${threadId}/composer-draft`, { method: 'DELETE' });
}
