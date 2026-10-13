/**
 * Skill 草稿 / 安装 / 保存 / 删除相关动作（从 App 迁出）。
 */
import type { LoadThreadHooks } from '../chat/session.js';
import type { EventDraft } from '../chat/threadView.js';
import type { RunConfig } from '../../config/config.js';
import type { SkillDraft, ThreadItem, ThreadMeta } from '../../shared/types.js';
import type { SlashCommandOption } from '../slash/slashCommands.js';
import { completeLocalSkillDraftItem, createLocalSkillDraftItems, mergeIncomingItems, removeLocalThreadItems } from '../chat/threadItems.js';
import { formatSuanliziErrorMessage } from '@suanlizi/protocol';
import { t } from '../../shared/i18n.js';
import { threadIdRef } from '../chat/sessionRefs.js';

type SetState<T> = (next: T | ((current: T) => T)) => void;

export type UseSkillActionsInput = {
  locale: RunConfig['locale'];
  threadId: string | undefined;
  threadApiConfig: Partial<RunConfig>;
  loadThreadHooks: LoadThreadHooks;
  setInput: SetState<string>;
  setItems: SetState<ThreadItem[]>;
  setBusy: SetState<boolean>;
  setStatus: SetState<string>;
  setActiveSlashOption: SetState<SlashCommandOption | null>;
  setSkillDraft: SetState<SkillDraft | null>;
  addEvent: (event: EventDraft) => void;
  refreshThreads: () => Promise<void>;
  loadThread: (threadId: string, hooks: LoadThreadHooks) => Promise<void>;
  clearComposerDraftNow: (threadId: string | undefined) => void;
  refreshSkills: (options?: { forceReload?: boolean }) => Promise<void>;
};

export function useSkillActions(input: UseSkillActionsInput) {
  const {
    locale,
    threadId,
    threadApiConfig,
    loadThreadHooks,
    setInput,
    setItems,
    setBusy,
    setStatus,
    setActiveSlashOption,
    setSkillDraft,
    addEvent,
    refreshThreads,
    loadThread,
    clearComposerDraftNow,
    refreshSkills,
  } = input;

  async function createSkillDraft(description: string) {
    const text = description.trim();
    if (!text) {
      return;
    }
    setInput('');
    const localDraft = createLocalSkillDraftItems(text, locale);
    setItems((current) => mergeIncomingItems(current, localDraft.items));
    setBusy(true);
    setStatus(locale === 'zh' ? '生成 Skill 草稿' : 'Drafting skill');
    try {
      const response = await fetch('/api/skills/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: text, config: threadApiConfig }),
      });
      if (!response.ok) {
        const error = (await response.json()) as { error?: string };
        throw new Error(error.error ?? 'Skill draft failed');
      }
      const data = (await response.json()) as { draft?: SkillDraft; source?: SkillDraft['source']; error?: string };
      if (!data.draft) throw new Error('Skill draft missing');
      setSkillDraft({ ...data.draft, source: data.source, error: data.error });
      setItems((current) => completeLocalSkillDraftItem(
        current,
        localDraft.statusItemId,
        'completed',
        locale === 'zh' ? `已生成 Skill 草稿：${data.draft?.name ?? text}` : `Skill draft ready: ${data.draft?.name ?? text}`,
      ));
      setStatus(t(locale, 'idle'));
      clearComposerDraftNow(threadIdRef.current);
    } catch (error) {
      const readableError = formatSuanliziErrorMessage(undefined, error instanceof Error ? error.message : String(error), locale);
      setStatus(readableError);
      setItems((current) => completeLocalSkillDraftItem(
        current,
        localDraft.statusItemId,
        'failed',
        readableError,
      ));
      addEvent({
        kind: 'error',
        title: locale === 'zh' ? 'Skill 草稿失败' : 'Skill draft failed',
        detail: error instanceof Error ? error.message : String(error),
        tone: 'danger',
      });
    } finally {
      setBusy(false);
    }
  }

  async function installSkillsFromGitHub(skillUrls: string[], args: string) {
    const installTargets = skillUrls.map((url) => url.trim()).filter(Boolean);
    const text = args.trim();
    const inputText = `/skills add ${text}`.trim();
    if (!text) return;
    let activeThreadId = threadId;
    const localDraft = createLocalSkillDraftItems(text, locale, undefined, 'install');
    setInput('');
    setActiveSlashOption(null);
    setBusy(true);
    setStatus(locale === 'zh' ? '安装 Skill' : 'Installing skill');
    try {
      if (!activeThreadId) {
        const threadResponse = await fetch('/api/threads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: inputText.slice(0, 60), config: threadApiConfig }),
        });
        if (!threadResponse.ok) {
          const error = (await threadResponse.json()) as { error?: string };
          throw new Error(error.error ?? 'Create thread failed');
        }
        const threadData = (await threadResponse.json()) as { thread: ThreadMeta };
        activeThreadId = threadData.thread.threadId;
        await refreshThreads();
        await loadThread(activeThreadId, loadThreadHooks);
      }
      setItems((current) => mergeIncomingItems(current, localDraft.items));
      const response = await fetch(`/api/threads/${activeThreadId}/skills/install`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: inputText, urls: installTargets, config: threadApiConfig }),
      });
      if (!response.ok) {
        const error = (await response.json()) as { error?: string };
        throw new Error(error.error ?? 'Skill install failed');
      }
      const data = (await response.json()) as {
        items?: ThreadItem[];
        installed?: Array<{ name: string; path: string; sourcePath: string }>;
        skillsRoot?: string;
      };
      const installed = data.installed ?? [];
      const detail = installed.length > 0
        ? installed.map((skill) => skill.name).join(', ')
        : text;
      setItems((current) => mergeIncomingItems(removeLocalThreadItems(current, localDraft.items), data.items ?? []));
      await refreshSkills();
      await refreshThreads();
      addEvent({
        kind: 'config',
        title: locale === 'zh' ? 'Skill 已安装' : 'Skill installed',
        detail,
        tone: 'success',
      });
      setStatus(t(locale, 'idle'));
    } catch (error) {
      setStatus(formatSuanliziErrorMessage(undefined, error instanceof Error ? error.message : String(error), locale));
      if (activeThreadId) {
        await loadThread(activeThreadId, loadThreadHooks);
      }
      addEvent({
        kind: 'error',
        title: locale === 'zh' ? 'Skill 安装失败' : 'Skill install failed',
        detail: error instanceof Error ? error.message : String(error),
        tone: 'danger',
      });
    } finally {
      setBusy(false);
    }
  }

  async function saveSkillDraft(draft: SkillDraft) {
    const response = await fetch('/api/skills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(draft),
    });
    if (!response.ok) {
      const error = (await response.json()) as { error?: string };
      throw new Error(error.error ?? 'Save skill failed');
    }
    setSkillDraft(null);
    addEvent({
      kind: 'config',
      title: locale === 'zh' ? 'Skill 已保存' : 'Skill saved',
      detail: draft.name,
      tone: 'success',
    });
    await refreshSkills({ forceReload: true });
  }

  async function deleteSkill(name: string) {
    const response = await fetch(`/api/skills/${encodeURIComponent(name)}`, { method: 'DELETE' });
    if (!response.ok) {
      const error = (await response.json()) as { error?: string };
      throw new Error(error.error ?? 'Delete skill failed');
    }
    await refreshSkills({ forceReload: true });
    addEvent({
      kind: 'config',
      title: locale === 'zh' ? 'Skill 已删除' : 'Skill removed',
      detail: name,
      tone: 'success',
    });
  }

  return {
    createSkillDraft,
    installSkillsFromGitHub,
    saveSkillDraft,
    deleteSkill,
  };
}
