import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { EpisodeRecord, MemoryRecord } from '@suanlizi/protocol';
import type { Locale, RunConfig } from '../../config/config.js';
import type { ThreadMeta } from '../../shared/types.js';
import { KnowledgeBasesPage } from '../settings/KnowledgeBasesPage.js';
import { Icon } from '../Icon.js';
import './knowledgeWorkbench.css';

type KnowledgeSection = 'memory' | 'knowledge';
type MemoryScopeKind = 'thread' | 'global' | 'other-thread';

export interface KnowledgeWorkbenchProps {
  locale: Locale;
  config: RunConfig;
  activeThread?: ThreadMeta | null;
  threads: ThreadMeta[];
  onSaveMemorySettings: (patch: Partial<RunConfig>) => Promise<void>;
  onToggleThreadMemoryEnabled: (enabled: boolean) => void;
}

interface MemoryFeed {
  records: MemoryRecord[];
  episodes: EpisodeRecord[];
  settings?: Partial<RunConfig>;
}

const MEMORY_TYPE_LABEL: Record<MemoryRecord['type'], { zh: string; en: string }> = {
  preference: { zh: '偏好', en: 'Preference' },
  project_fact: { zh: '项目事实', en: 'Project fact' },
  workflow_pattern: { zh: '工作流习惯', en: 'Workflow' },
  failure_lesson: { zh: '失败教训', en: 'Lesson' },
  environment_note: { zh: '环境记录', en: 'Environment' },
};

function t(locale: Locale, zh: string, en: string): string {
  return locale === 'zh' ? zh : en;
}

function formatTime(value: string, locale: Locale): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(locale === 'zh' ? 'zh-CN' : 'en-US', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * 右侧栏「知识」工作台：记忆与个人知识库合并为一个入口。
 * 记忆区默认只看本对话；全局和不同对话通过顶部导航切换。
 */
export function KnowledgeWorkbench({
  locale,
  config,
  activeThread,
  threads,
  onSaveMemorySettings,
  onToggleThreadMemoryEnabled,
}: KnowledgeWorkbenchProps) {
  const [section, setSection] = useState<KnowledgeSection>('memory');
  const [scope, setScope] = useState<{ kind: MemoryScopeKind; threadId?: string }>({ kind: 'thread' });
  const [workspaceRoot, setWorkspaceRoot] = useState('');
  const [feed, setFeed] = useState<MemoryFeed>({ records: [], episodes: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [registerText, setRegisterText] = useState('');
  const [registerType, setRegisterType] = useState<MemoryRecord['type']>('project_fact');
  const [registerScope, setRegisterScope] = useState<MemoryRecord['scope']>('workspace');
  const [registering, setRegistering] = useState(false);
  const activeThreadId = activeThread?.threadId ?? '';
  const activeWorkspaceRoot = activeThread?.workspaceRoot || config.workspaceRoot || '';

  const workspaceOptions = useMemo(() => {
    const roots = new Set<string>();
    for (const root of [config.workspaceRoot, activeWorkspaceRoot, ...threads.map((thread) => thread.workspaceRoot ?? '')]) {
      const value = root.trim();
      if (value) roots.add(value);
    }
    return [...roots];
  }, [activeWorkspaceRoot, config.workspaceRoot, threads]);

  useEffect(() => {
    setWorkspaceRoot(activeWorkspaceRoot);
  }, [activeWorkspaceRoot]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const query = new URLSearchParams({ allWorkspaces: '1' });
      if (activeThreadId) query.set('threadId', activeThreadId);
      const response = await fetch(`/api/memories?${query.toString()}`);
      if (!response.ok) throw new Error('Failed to load memories');
      const data = (await response.json()) as MemoryFeed;
      setFeed({
        records: data.records ?? [],
        episodes: data.episodes ?? [],
        settings: data.settings,
      });
    } catch {
      setError(t(locale, '读取记忆失败。', 'Failed to load memories.'));
    } finally {
      setLoading(false);
    }
  }, [activeThreadId, locale]);

  useEffect(() => {
    if (section !== 'memory') return;
    void refresh();
  }, [refresh, section, config.memoryEnabled]);

  useEffect(() => {
    setScope({ kind: 'thread' });
  }, [activeThreadId]);

  const inWorkspace = useCallback((value?: string) => (
    !workspaceRoot || !value || value === workspaceRoot
  ), [workspaceRoot]);

  const threadOptions = useMemo(() => {
    const ids = new Set<string>();
    for (const record of feed.records) {
      if (record.sourceThreadId && inWorkspace(record.workspaceRoot)) ids.add(record.sourceThreadId);
    }
    for (const episode of feed.episodes) {
      if (episode.sourceThreadId && inWorkspace(episode.workspaceRoot)) ids.add(episode.sourceThreadId);
    }
    const ordered = threads.filter((thread) => ids.has(thread.threadId) && inWorkspace(thread.workspaceRoot));
    const current = threads.find((thread) => thread.threadId === activeThreadId);
    if (current && inWorkspace(current.workspaceRoot) && !ordered.some((thread) => thread.threadId === current.threadId)) {
      ordered.unshift(current);
    }
    return ordered;
  }, [activeThreadId, feed.episodes, feed.records, inWorkspace, threads]);

  const selectedThreadId = scope.kind === 'other-thread' ? scope.threadId ?? '' : activeThreadId;

  const visibleRecords = useMemo(() => feed.records.filter((record) => {
    if (!inWorkspace(record.workspaceRoot)) return false;
    if (scope.kind === 'global') return record.scope === 'global' || !record.sourceThreadId;
    return Boolean(selectedThreadId) && record.sourceThreadId === selectedThreadId;
  }), [feed.records, inWorkspace, scope.kind, selectedThreadId]);

  /* 情景记忆天然属于某一次对话，没有「全局情景」；全局页只展示跨对话事实，
     避免把每个对话的 episode 复制到全局页造成重复。 */
  const visibleEpisodes = useMemo(() => {
    if (scope.kind === 'global') return [];
    return feed.episodes.filter((episode) => (
      Boolean(selectedThreadId)
      && episode.sourceThreadId === selectedThreadId
      && inWorkspace(episode.workspaceRoot)
    ));
  }, [feed.episodes, inWorkspace, scope.kind, selectedThreadId]);

  const cards = useMemo(() => {
    const memoryCards = visibleRecords.map((record) => ({
      key: `memory:${record.id}`,
      kindLabel: t(locale, MEMORY_TYPE_LABEL[record.type].zh, MEMORY_TYPE_LABEL[record.type].en),
      title: record.text.split(/\r?\n/)[0] ?? record.text,
      body: record.text,
      meta: `${record.sourceThreadId ? threadTitle(threads, record.sourceThreadId) : t(locale, '全局', 'Global')} · ${formatTime(record.updatedAt, locale)}`,
      tone: 'memory' as const,
      updatedAt: record.updatedAt,
      memoryId: record.id,
    }));
    const episodeCards = visibleEpisodes.map((episode) => ({
      key: `episode:${episode.id}`,
      kindLabel: t(locale, '情景', 'Episode'),
      title: episode.title || episode.objective,
      body: episode.summary || episode.objective,
      meta: `${threadTitle(threads, episode.sourceThreadId)} · ${formatTime(episode.updatedAt, locale)}`,
      tone: 'episode' as const,
      updatedAt: episode.updatedAt,
      memoryId: undefined,
    }));
    return [...memoryCards, ...episodeCards].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [locale, threads, visibleEpisodes, visibleRecords]);

  async function deleteMemory(id: string): Promise<void> {
    const response = await fetch(`/api/memories/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!response.ok) {
      setNotice(t(locale, '删除失败。', 'Delete failed.'));
      return;
    }
    setFeed((current) => ({ ...current, records: current.records.filter((record) => record.id !== id) }));
    setNotice(t(locale, '记忆已删除。', 'Memory deleted.'));
  }

  async function registerMemory(): Promise<void> {
    const text = registerText.trim();
    if (!text || registering) return;
    if (registerScope === 'thread' && !activeThreadId) {
      setNotice(t(locale, '当前没有可绑定的对话。', 'There is no conversation to bind to.'));
      return;
    }
    setRegistering(true);
    setNotice('');
    try {
      const response = await fetch('/api/memories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          type: registerType,
          scope: registerScope,
          threadId: registerScope === 'thread' ? activeThreadId : undefined,
          workspaceRoot: registerScope === 'global' ? undefined : (workspaceRoot || activeWorkspaceRoot),
        }),
      });
      const data = await response.json().catch(() => ({})) as { record?: MemoryRecord; error?: string };
      if (!response.ok || !data.record) throw new Error(data.error ?? 'register failed');
      setFeed((current) => ({ ...current, records: [data.record!, ...current.records] }));
      setRegisterText('');
      setNotice(t(locale, '已登记入库。', 'Memory registered.'));
    } catch {
      setNotice(t(locale, '登记失败。', 'Registration failed.'));
    } finally {
      setRegistering(false);
    }
  }

  async function exportMemories(): Promise<void> {
    const response = await fetch('/api/memories/export', { method: 'POST' });
    const data = response.ok ? await response.json() as { outputDir?: string } : null;
    setNotice(response.ok
      ? t(locale, `已导出到 ${data?.outputDir ?? ''}`, `Exported to ${data?.outputDir ?? ''}`)
      : t(locale, '导出失败。', 'Export failed.'));
  }

  const threadMemoryEnabled = config.memoryEnabled && activeThread?.tags?.memoryExcluded !== 'true';
  const threadScopeAvailable = Boolean(activeThreadId) && (!workspaceRoot || workspaceRoot === activeWorkspaceRoot);

  return (
    <div className="knowledgeWorkbench">
      <div className="knowledgeWorkbenchHead">
        <div className="knowledgeWorkbenchSwitch" role="tablist" aria-label={t(locale, '知识分类', 'Knowledge sections')}>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'memory'}
            className={section === 'memory' ? 'on' : ''}
            onClick={() => setSection('memory')}
          >
            <Icon name="brain" />
            <span>{t(locale, '记忆', 'Memory')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'knowledge'}
            className={section === 'knowledge' ? 'on' : ''}
            onClick={() => setSection('knowledge')}
          >
            <Icon name="knowledge" />
            <span>{t(locale, '个人知识库', 'Knowledge bases')}</span>
          </button>
        </div>
      </div>

      {section === 'knowledge' ? (
        <div className="knowledgeWorkbenchKnowledge">
          <KnowledgeBasesPage locale={locale} />
        </div>
      ) : (
        <div className="knowledgeWorkbenchMemory">
          <div className="knowledgeMemoryToggles">
            <label className="knowledgeToggleCard">
              <span className="knowledgeToggleText">
                <strong>{t(locale, '全局记忆知识汲取', 'Global memory extraction')}</strong>
                <small>{t(locale, '允许从所有对话提取并沉淀知识', 'Extract knowledge from every conversation')}</small>
              </span>
              <input
                className="knowledgeSwitch"
                type="checkbox"
                role="switch"
                aria-label={t(locale, '全局记忆知识汲取', 'Global memory extraction')}
                checked={config.memoryEnabled}
                onChange={(event) => void onSaveMemorySettings({ memoryEnabled: event.target.checked })}
              />
            </label>
            <label className={config.memoryEnabled && activeThread ? 'knowledgeToggleCard' : 'knowledgeToggleCard disabled'}>
              <span className="knowledgeToggleText">
                <strong>{t(locale, '本对话汲取', 'This conversation')}</strong>
                <small>{t(locale, '只提取当前对话中的事实与结论', 'Extract only from this conversation')}</small>
              </span>
              <input
                className="knowledgeSwitch"
                type="checkbox"
                role="switch"
                aria-label={t(locale, '本对话汲取', 'This conversation')}
                checked={threadMemoryEnabled}
                disabled={!config.memoryEnabled || !activeThread}
                onChange={(event) => onToggleThreadMemoryEnabled(event.target.checked)}
              />
            </label>
          </div>

          <div className="knowledgeMemoryFilters">
            <div className="knowledgeFilterRow">
              <span className="knowledgeFilterLabel">{t(locale, '范围', 'Scope')}</span>
              <div className="knowledgeMemoryScopes" role="tablist" aria-label={t(locale, '记忆范围', 'Memory scope')}>
              <button
                type="button"
                role="tab"
                aria-selected={scope.kind === 'thread'}
                className={scope.kind === 'thread' ? 'on' : ''}
                disabled={!threadScopeAvailable}
                title={threadScopeAvailable ? undefined : t(locale, '切换到本对话所属工作区后可用', 'Available in this conversation workspace')}
                onClick={() => setScope({ kind: 'thread' })}
              >
                {t(locale, '本对话', 'This chat')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={scope.kind === 'global'}
                className={scope.kind === 'global' ? 'on' : ''}
                onClick={() => setScope({ kind: 'global' })}
              >
                {t(locale, '全局', 'Global')}
              </button>
              {threadOptions.map((thread) => (
                <button
                  key={thread.threadId}
                  type="button"
                  role="tab"
                  aria-selected={scope.kind === 'other-thread' && scope.threadId === thread.threadId}
                  className={scope.kind === 'other-thread' && scope.threadId === thread.threadId ? 'on' : ''}
                  title={thread.title}
                  onClick={() => setScope({ kind: 'other-thread', threadId: thread.threadId })}
                >
                  {thread.title || thread.threadId.slice(0, 8)}
                </button>
              ))}
              </div>
            </div>
            <div className="knowledgeFilterRow">
              <span className="knowledgeFilterLabel">{t(locale, '工作区', 'Workspace')}</span>
              <select
                className="knowledgeWorkspaceSelect"
                aria-label={t(locale, '工作区', 'Workspace')}
                title={workspaceRoot || activeWorkspaceRoot}
                value={workspaceRoot}
                onChange={(event) => {
                  setWorkspaceRoot(event.target.value);
                  setScope({ kind: 'global' });
                }}
              >
                {workspaceOptions.map((root) => (
                  <option key={root} value={root}>{workspaceLabel(root)}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="knowledgeCardsHead">
            <span>{t(locale, '汲取到的知识', 'Extracted knowledge')}</span>
            <em>{cards.length}</em>
          </div>
          <div className="knowledgeMemoryCards">
            {loading ? <p className="knowledgeNote">{t(locale, '读取中…', 'Loading…')}</p> : null}
            {!loading && cards.length === 0 ? (
              <p className="knowledgeNote">
                {scope.kind === 'thread'
                  ? t(locale, '本对话还没有汲取到知识。', 'No knowledge extracted from this conversation yet.')
                  : scope.kind === 'global'
                    ? t(locale, '全局还没有登记或提取的记忆。', 'No global memory registered or extracted yet.')
                    : t(locale, '这里还没有汲取到知识。', 'No knowledge extracted here yet.')}
              </p>
            ) : null}
            {cards.map((card) => (
              <article className={`knowledgeCard ${card.tone}`} key={card.key}>
                <header>
                  <span className="knowledgeCardKind">{card.kindLabel}</span>
                  <time>{card.meta}</time>
                  {card.memoryId ? (
                    <button
                      type="button"
                      className="knowledgeCardDelete"
                      title={t(locale, '删除', 'Delete')}
                      aria-label={t(locale, '删除', 'Delete')}
                      onClick={() => void deleteMemory(card.memoryId!)}
                    >
                      <Icon name="x" />
                    </button>
                  ) : null}
                </header>
                <strong>{card.title}</strong>
                {card.body && card.body !== card.title ? <p>{card.body}</p> : null}
              </article>
            ))}
          </div>

          <div className="knowledgeRegister">
            <div className="knowledgeRegisterHead">
              <span>{t(locale, '登记记忆', 'Register memory')}</span>
              <select
                value={registerScope}
                aria-label={t(locale, '记忆范围', 'Memory scope')}
                onChange={(event) => setRegisterScope(event.target.value as MemoryRecord['scope'])}
              >
                <option value="workspace">{t(locale, '工作区', 'Workspace')}</option>
                <option value="thread" disabled={!activeThreadId}>{t(locale, '本对话', 'This chat')}</option>
                <option value="global">{t(locale, '全局', 'Global')}</option>
              </select>
            </div>
            <textarea
              value={registerText}
              rows={2}
              maxLength={4000}
              placeholder={t(locale, '写下要记住的事实、偏好或结论…', 'Write a fact, preference, or conclusion to remember…')}
              onChange={(event) => setRegisterText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  void registerMemory();
                }
              }}
            />
            <div className="knowledgeRegisterActions">
              <select
                value={registerType}
                aria-label={t(locale, '记忆类型', 'Memory type')}
                onChange={(event) => setRegisterType(event.target.value as MemoryRecord['type'])}
              >
                {(Object.keys(MEMORY_TYPE_LABEL) as MemoryRecord['type'][]).map((type) => (
                  <option key={type} value={type}>{t(locale, MEMORY_TYPE_LABEL[type].zh, MEMORY_TYPE_LABEL[type].en)}</option>
                ))}
              </select>
              <button type="button" onClick={() => void registerMemory()} disabled={!registerText.trim() || registering}>
                {registering ? t(locale, '入库中…', 'Saving…') : t(locale, '登记入库', 'Save memory')}
              </button>
            </div>
          </div>

          <details className="knowledgeAdvanced">
            <summary>{t(locale, '汲取设置', 'Extraction settings')}</summary>
            <div className="knowledgeSettingRow">
              <span>{t(locale, '自动提取事实', 'Auto extract facts')}</span>
              <input
                className="knowledgeSwitch knowledgeSwitchSmall"
                type="checkbox"
                role="switch"
                aria-label={t(locale, '自动提取事实', 'Auto extract facts')}
                checked={config.autoExtractMemories}
                disabled={!config.memoryEnabled}
                onChange={(event) => void onSaveMemorySettings({ autoExtractMemories: event.target.checked })}
              />
            </div>
            <div className="knowledgeSettingRow">
              <span>{t(locale, '检索相关旧记忆', 'Retrieve related memories')}</span>
              <input
                className="knowledgeSwitch knowledgeSwitchSmall"
                type="checkbox"
                role="switch"
                aria-label={t(locale, '检索相关旧记忆', 'Retrieve related memories')}
                checked={config.useColdMemories}
                disabled={!config.memoryEnabled}
                onChange={(event) => void onSaveMemorySettings({ useColdMemories: event.target.checked })}
              />
            </div>
            <div className="knowledgeSettingRow">
              <span>{t(locale, '导出与审计', 'Export and audit')}</span>
              <button type="button" className="knowledgeGhost" onClick={() => void exportMemories()}>
                {t(locale, '导出记忆镜像', 'Export memory mirror')}
              </button>
            </div>
          </details>

          {error ? <p className="knowledgeNote danger">{error}</p> : null}
          {notice ? <p className="knowledgeNote">{notice}</p> : null}
        </div>
      )}
    </div>
  );
}

function workspaceLabel(root: string): string {
  const normalized = root.replace(/[\\/]+$/, '');
  const name = normalized.split(/[\\/]/).filter(Boolean).pop();
  return name || root;
}

function threadTitle(threads: ThreadMeta[], threadId: string): string {
  return threads.find((thread) => thread.threadId === threadId)?.title || threadId.slice(0, 8);
}
