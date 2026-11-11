// 设置面板：个人知识库。用 set 原语（分组 / 行 / 列表条目）呈现，
// 与原型 new-ui.html 的细腻主题一致；数据仍走 api/knowledgeClient。
import React, { useEffect, useMemo, useState } from 'react';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import { ConfirmPanel } from './ConfirmPanel.js';
import { KnowledgeBaseGraph } from '../workbench/KnowledgeBaseGraph.js';
import {
  SetActions,
  SetGhostButton,
  SetGroup,
  SetIconButton,
  SetNote,
  SetRow,
  SetSwitchRow,
  SetTextRow,
} from './SetPrimitives.js';
import {
  actOnKnowledgeJob,
  authorizeKnowledgeDirectory,
  createKnowledgeBase,
  deleteKnowledgeBase,
  getKnowledgeBase,
  getKnowledgePage,
  listKnowledgeBases,
  listKnowledgePages,
  queryKnowledgeBases,
  renameKnowledgeBase,
  syncKnowledgeBase,
  updateKnowledgeBaseBindings,
  type KnowledgeBaseDetail,
  type KnowledgeDirectoryGrant,
  type KnowledgePageSummary,
} from '../../api/knowledgeClient.js';
import type { Locale } from '../../config/config.js';

function label(locale: Locale, zh: string, en: string): string {
  return locale === 'zh' ? zh : en;
}

function compileStageLabel(locale: Locale, stage: string): string {
  const stages: Record<string, [string, string]> = {
    queued: ['排队中', 'Queued'],
    scanning: ['扫描中', 'Scanning'],
    extracting: ['提取中', 'Extracting'],
    indexing: ['索引中', 'Indexing'],
    finalizing: ['收尾中', 'Finalizing'],
    paused: ['已暂停', 'Paused'],
    completed: ['已完成', 'Completed'],
    cancelled: ['已取消', 'Cancelled'],
    failed: ['失败', 'Failed'],
  };
  const value = stages[stage] ?? [stage, stage];
  return label(locale, value[0], value[1]);
}

export function KnowledgeBasesPage({ locale }: { locale: Locale }) {
  const [entries, setEntries] = useState<KnowledgeBaseDetail[]>([]);
  const [name, setName] = useState('');
  const [sourceGrant, setSourceGrant] = useState<KnowledgeDirectoryGrant | null>(null);
  const [persistPending, setPersistPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [pendingDelete, setPendingDelete] = useState<KnowledgeBaseDetail | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pages, setPages] = useState<KnowledgePageSummary[]>([]);
  const [preview, setPreview] = useState<{ title: string; body: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Array<{ relativePath: string; text: string; heading?: string }>>([]);

  const selected = useMemo(
    () => entries.find((entry) => entry.knowledgeBase.knowledgeBaseId === selectedId) ?? null,
    [entries, selectedId],
  );
  const selectedReady = Boolean(selected?.snapshot?.status === 'ready' && selected.snapshot.immutable);

  async function refresh(): Promise<void> {
    setBusy(true);
    setError('');
    try {
      const bases = await listKnowledgeBases();
      const details = await Promise.all(bases.map((base) => getKnowledgeBase(base.knowledgeBaseId)));
      setEntries(details);
      setSelectedId((current) => (current && details.some((item) => item.knowledgeBase.knowledgeBaseId === current)
        ? current
        : (details.find((item) => item.snapshot?.status === 'ready' && item.snapshot.immutable) ?? details[0])?.knowledgeBase.knowledgeBaseId ?? null));
    } catch {
      setError(label(locale, '读取知识库失败。', 'Failed to load knowledge bases.'));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { void refresh(); }, []);

  const activeJobIds = useMemo(
    () => entries
      .map((entry) => entry.job)
      .filter((job): job is NonNullable<typeof job> => Boolean(job && !['completed', 'cancelled', 'failed'].includes(job.status)))
      .map((job) => job.jobId)
      .sort()
      .join(','),
    [entries],
  );

  useEffect(() => {
    if (!activeJobIds) return undefined;
    const timer = window.setInterval(() => {
      void Promise.all(entries.map(async (entry) => {
        if (!entry.job || !activeJobIds.includes(entry.job.jobId)) return;
        try {
          const next = await getKnowledgeBase(entry.knowledgeBase.knowledgeBaseId);
          setEntries((current) => current.map((item) => (item.knowledgeBase.knowledgeBaseId === next.knowledgeBase.knowledgeBaseId ? next : item)));
        } catch {
          // 下一次轮询或手动刷新会重试。
        }
      }));
    }, 900);
    return () => window.clearInterval(timer);
  }, [activeJobIds, entries]);

  async function chooseSourceRoot(): Promise<void> {
    try {
      const picked = await authorizeKnowledgeDirectory();
      if (picked) setSourceGrant(picked);
    } catch {
      setError(label(locale, '目录授权失败。', 'Directory authorization failed.'));
    }
  }

  async function create(): Promise<void> {
    const nextName = name.trim();
    if (!nextName || !sourceGrant) {
      setError(label(locale, '请输入知识库名称并授权源目录。', 'Enter a name and authorize a source directory.'));
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const detail = await createKnowledgeBase(nextName, sourceGrant.grantId, persistPending);
      setEntries((current) => [...current.filter((item) => item.knowledgeBase.knowledgeBaseId !== detail.knowledgeBase.knowledgeBaseId), detail]);
      setName('');
      setSourceGrant(null);
      setSelectedId(detail.knowledgeBase.knowledgeBaseId);
      setNotice(label(locale, '知识库已加入编译队列', 'Knowledge base compilation queued'));
    } catch {
      setError(label(locale, '创建知识库失败。', 'Failed to create the knowledge base.'));
    } finally {
      setBusy(false);
    }
  }

  async function sync(detail: KnowledgeBaseDetail): Promise<void> {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const next = await syncKnowledgeBase(detail.knowledgeBase.knowledgeBaseId, persistPending);
      setEntries((current) => current.map((item) => (item.knowledgeBase.knowledgeBaseId === next.knowledgeBase.knowledgeBaseId ? next : item)));
      setNotice(label(locale, '知识库已加入编译队列', 'Knowledge base compilation queued'));
    } catch {
      setError(label(locale, '同步知识库失败。', 'Failed to sync the knowledge base.'));
    } finally {
      setBusy(false);
    }
  }

  async function saveName(detail: KnowledgeBaseDetail): Promise<void> {
    const nextName = editingName.trim();
    if (!nextName) return;
    setBusy(true);
    try {
      const updated = await renameKnowledgeBase(detail.knowledgeBase.knowledgeBaseId, nextName);
      setEntries((current) => current.map((item) => (item.knowledgeBase.knowledgeBaseId === updated.knowledgeBaseId ? { ...item, knowledgeBase: updated } : item)));
      setEditingId(null);
    } catch {
      setError(label(locale, '重命名失败。', 'Failed to rename the knowledge base.'));
    } finally {
      setBusy(false);
    }
  }

  async function toggleBinding(detail: KnowledgeBaseDetail, mode: 'chat' | 'ops'): Promise<void> {
    const current: Array<'chat' | 'ops'> = detail.knowledgeBase.bindings?.length
      ? detail.knowledgeBase.bindings
      : ['chat', 'ops'];
    const next = current.includes(mode)
      ? current.filter((item) => item !== mode)
      : [...current, mode];
    if (next.length === 0) {
      setError(label(locale, '至少保留一个使用通道。', 'Keep at least one channel enabled.'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const updated = await updateKnowledgeBaseBindings(detail.knowledgeBase.knowledgeBaseId, next);
      setEntries((items) => items.map((item) => (
        item.knowledgeBase.knowledgeBaseId === updated.knowledgeBaseId
          ? { ...item, knowledgeBase: updated }
          : item
      )));
      setNotice(label(locale, '知识库绑定已更新', 'Knowledge base bindings updated'));
    } catch {
      setError(label(locale, '更新知识库绑定失败。', 'Failed to update knowledge base bindings.'));
    } finally {
      setBusy(false);
    }
  }

  async function remove(): Promise<void> {
    if (!pendingDelete) return;
    const detail = pendingDelete;
    setBusy(true);
    try {
      await deleteKnowledgeBase(detail.knowledgeBase.knowledgeBaseId);
      setEntries((current) => current.filter((item) => item.knowledgeBase.knowledgeBaseId !== detail.knowledgeBase.knowledgeBaseId));
      setPendingDelete(null);
      setNotice(label(locale, '已移除本地索引与连接元数据。', 'Local index and connection metadata removed.'));
    } catch {
      setError(label(locale, '移除知识库失败。', 'Failed to remove the knowledge base.'));
    } finally {
      setBusy(false);
    }
  }

  async function jobAction(detail: KnowledgeBaseDetail, action: 'pause' | 'resume' | 'cancel'): Promise<void> {
    const job = detail.job;
    if (!job) return;
    setBusy(true);
    try {
      await actOnKnowledgeJob(job.jobId, action);
      const next = await getKnowledgeBase(detail.knowledgeBase.knowledgeBaseId);
      setEntries((current) => current.map((item) => (item.knowledgeBase.knowledgeBaseId === next.knowledgeBase.knowledgeBaseId ? next : item)));
    } catch {
      setError(label(locale, '编译任务操作失败。', 'Failed to update the compile job.'));
    } finally {
      setBusy(false);
    }
  }

  async function openPages(detail: KnowledgeBaseDetail): Promise<void> {
    try {
      setPages(await listKnowledgePages(detail.knowledgeBase.knowledgeBaseId));
    } catch {
      setError(label(locale, '读取页面列表失败。', 'Failed to list pages.'));
    }
  }

  async function openPage(knowledgeBaseId: string, page: KnowledgePageSummary): Promise<void> {
    try {
      const detail = await getKnowledgePage(knowledgeBaseId, page.pageId);
      setPreview({ title: detail.title, body: detail.body });
    } catch {
      setError(label(locale, '读取页面失败。', 'Failed to read the page.'));
    }
  }

  async function verifySearch(): Promise<void> {
    const snapshot = selected?.snapshot;
    if (!selected || !snapshot || !searchQuery.trim()) return;
    setBusy(true);
    try {
      const result = await queryKnowledgeBases({
        knowledgeBaseIds: [selected.knowledgeBase.knowledgeBaseId],
        snapshotIds: [snapshot.snapshotId],
        query: searchQuery.trim(),
        maxHits: 6,
      });
      setSearchResults(result.hits);
    } catch {
      setError(label(locale, '检索验证失败。', 'Search verification failed.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="setMain" id="settings-knowledge">
      <SettingsPageHeader
        title={label(locale, '个人知识库', '个人知识库')}
        hint={label(locale, '目录授权 · 编译 · 快照', '目录授权 · 编译 · 快照')}
      />
      <div className="setMainScroll">
        <SetGroup title={label(locale, '新建知识库', '新建知识库')} iconPath="M12 5v14M5 12h14">
          <SetTextRow
            label={label(locale, '名称', 'Name')}
            value={name}
            onChange={setName}
            placeholder={label(locale, '例如：生产运行手册', 'e.g. Production runbook')}
          />
          <SetRow label={label(locale, '源目录', 'Source directory')}>
            <span className="setRowNote">
              {sourceGrant?.canonicalPath || label(locale, '未授权目录', 'No authorized directory')}
            </span>
            <SetGhostButton label={label(locale, '授权目录', 'Authorize directory')} onClick={() => void chooseSourceRoot()} disabled={busy} />
          </SetRow>
          <SetSwitchRow
            label={label(locale, '保留待处理缓存', 'Keep pending cache')}
            on={persistPending}
            onChange={setPersistPending}
          />
          <SetActions>
            <SetGhostButton label={label(locale, '创建并同步', 'Create and sync')} onClick={() => void create()} disabled={busy || !name.trim() || !sourceGrant} />
          </SetActions>
        </SetGroup>

        <SetGroup
          title={label(locale, '知识库', '知识库')}
          meta={String(entries.length)}
          iconPath="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2"
        >
          {entries.length === 0 ? (
            <SetNote>{label(locale, '暂无个人知识库。', 'No personal knowledge base yet.')}</SetNote>
          ) : (
            <div className="setList">
              {entries.map((entry) => {
                const id = entry.knowledgeBase.knowledgeBaseId;
                const job = entry.job;
                const jobActive = Boolean(job && !['completed', 'cancelled', 'failed'].includes(job.status));
                const root = entry.knowledgeBase.source?.canonicalPath ?? label(locale, '未授权目录', 'No authorized directory');
                const status = job
                  ? `${compileStageLabel(locale, job.stage)} ${job.processedFiles}/${job.totalFiles || '?'}`
                  : (entry.snapshot?.status === 'ready' && entry.snapshot.immutable
                    ? label(locale, '快照就绪', 'Snapshot ready')
                    : label(locale, '快照未就绪', 'Snapshot unavailable'));
                return (
                  <div className="setItem" key={id}>
                    <span className="setItemN">
                      <span>
                        {editingId === id ? (
                          <input
                            className="setField setField--n"
                            value={editingName}
                            autoFocus
                            aria-label={label(locale, '知识库名称', 'Knowledge base name')}
                            onChange={(event) => setEditingName(event.target.value)}
                            onKeyDown={(event) => { if (event.key === 'Enter') void saveName(entry); }}
                          />
                        ) : (
                          <b>{entry.knowledgeBase.name}</b>
                        )}
                        <span className="setItemMeta">{root} · {status}</span>
                        <span className="setItemMeta">
                          {label(locale, '用于：', 'Used by: ')}
                          {(['chat', 'ops'] as const).map((mode) => {
                            const active = (entry.knowledgeBase.bindings?.length
                              ? entry.knowledgeBase.bindings
                              : ['chat', 'ops'] as const).includes(mode);
                            return (
                              <button
                                key={mode}
                                className="setBindingChip"
                                type="button"
                                aria-pressed={active}
                                disabled={busy}
                                title={label(locale, active ? '点击取消绑定' : '点击绑定', active ? 'Click to unbind' : 'Click to bind')}
                                onClick={() => void toggleBinding(entry, mode)}
                              >
                                {mode === 'chat' ? label(locale, '对话', 'Chat') : label(locale, '运维', 'Ops')}
                              </button>
                            );
                          })}
                        </span>
                      </span>
                    </span>
                    <span className="setItemActs">
                      {editingId === id ? (
                        <SetIconButton
                          label={label(locale, '保存名称', 'Save name')}
                          path="M5 12l5 5L20 7"
                          onClick={() => void saveName(entry)}
                        />
                      ) : (
                        <>
                          <SetIconButton
                            label={label(locale, '同步', 'Sync')}
                            path="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"
                            onClick={() => void sync(entry)}
                          />
                          <SetIconButton
                            label={label(locale, '改名', 'Rename')}
                            path="M4 20h4l10-10-4-4L4 16v4Z"
                            onClick={() => { setEditingId(id); setEditingName(entry.knowledgeBase.name); }}
                          />
                          <SetIconButton
                            label={label(locale, '移除', 'Remove')}
                            path="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"
                            onClick={() => setPendingDelete(entry)}
                          />
                        </>
                      )}
                      {job && (jobActive || job.status === 'paused') ? (
                        <>
                          {job.status === 'paused' ? (
                            <SetIconButton
                              label={label(locale, '继续编译', 'Resume compilation')}
                              path="M8 5l11 7-11 7V5Z"
                              onClick={() => void jobAction(entry, 'resume')}
                            />
                          ) : (
                            <SetIconButton
                              label={label(locale, '暂停编译', 'Pause compilation')}
                              path="M7 5h4v14H7zM13 5h4v14h-4z"
                              onClick={() => void jobAction(entry, 'pause')}
                            />
                          )}
                          {jobActive ? (
                            <SetIconButton
                              label={label(locale, '取消编译', 'Cancel compilation')}
                              path="M7 7h10v10H7z"
                              onClick={() => void jobAction(entry, 'cancel')}
                            />
                          ) : null}
                        </>
                      ) : null}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          <SetActions>
            <SetGhostButton label={label(locale, '刷新', 'Refresh')} onClick={() => void refresh()} disabled={busy} />
          </SetActions>
        </SetGroup>

        {selected ? (
          <SetGroup
            title={label(locale, '页面关系', '页面关系')}
            meta={selectedReady ? String(selected.snapshot?.pages?.length ?? 0) : undefined}
            iconPath="M12 8v4l3 2"
          >
            {selectedReady ? (
              <KnowledgeBaseGraph
                locale={locale}
                graph={selected.snapshot?.graph ?? { nodes: [], edges: [] }}
                onNodeClick={(node) => void openPage(selected.knowledgeBase.knowledgeBaseId, {
                  pageId: node.pageId,
                  title: node.title,
                  relativePath: node.relativePath,
                })}
              />
            ) : (
              <SetNote>{label(locale, '快照未就绪，暂无页面关系。', 'Snapshot unavailable, no page relationships yet.')}</SetNote>
            )}
            <SetActions>
              <SetGhostButton label={label(locale, '查看页面', 'View pages')} onClick={() => void openPages(selected)} disabled={!selectedReady} />
            </SetActions>
            {pages.length > 0 ? (
              <div className="setList">
                {pages.map((page) => (
                  <div className="setItem" key={page.pageId}>
                    <span className="setItemN">
                      <span>
                        <b>{page.title}</b>
                        <span className="setItemMeta">{page.relativePath}</span>
                      </span>
                    </span>
                    <span className="setItemActs">
                      <SetIconButton
                        label={label(locale, '预览页面', 'Preview page')}
                        path="M4 5h16v14H4zM8 9h8M8 13h5"
                        onClick={() => void openPage(selected.knowledgeBase.knowledgeBaseId, page)}
                      />
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
            {preview ? (
              <div className="setItem">
                <span className="setItemN">
                  <span>
                    <b>{preview.title}</b>
                  </span>
                </span>
                <span className="setItemActs">
                  <SetIconButton label={label(locale, '关闭预览', 'Close preview')} path="M6 6l12 12M18 6L6 18" onClick={() => setPreview(null)} />
                </span>
                <pre className="setNote">{preview.body}</pre>
              </div>
            ) : null}
          </SetGroup>
        ) : null}

        {selected && selectedReady ? (
          <SetGroup title={label(locale, '检索验证', '检索验证')} iconPath="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM16 16l4 4">
            <SetTextRow
              label={label(locale, '查询词', 'Query')}
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder={label(locale, '输入关键词验证召回', 'Type a keyword to verify recall')}
            />
            <SetActions>
              <SetGhostButton label={label(locale, '验证检索', 'Verify search')} onClick={() => void verifySearch()} disabled={busy || !searchQuery.trim()} />
            </SetActions>
            {searchResults.length > 0 ? (
              <div className="setList">
                {searchResults.map((hit, index) => (
                  <div className="setItem" key={`${hit.relativePath}:${index}`}>
                    <span className="setItemN">
                      <span>
                        <b>{hit.heading || hit.relativePath}</b>
                        <span className="setItemMeta">{hit.text}</span>
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </SetGroup>
        ) : null}

        {error ? <SetNote>{error}</SetNote> : null}
        {notice ? <SetNote>{notice}</SetNote> : null}
      </div>

      <ConfirmPanel
        locale={locale}
        open={Boolean(pendingDelete)}
        title={label(locale, '移除这个知识库？', '移除这个知识库？')}
        description={label(locale, '只移除本地索引与连接元数据，不删除原始文件；取消不会发送网络 DELETE。', 'Only the local index and connection metadata will be removed. Original files are untouched; cancel sends no DELETE request.')}
        confirmLabel={label(locale, '移除索引', 'Remove index')}
        cancelLabel={label(locale, '取消', 'Cancel')}
        tone="danger"
        busy={busy}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void remove()}
      />
    </section>
  );
}
