import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  buildEpisodePromptBlock,
  buildOrReuseWorkingSet,
  computeEpisodeIdentity,
  exportMemoryArtifacts,
  getEpisodeMemorySettings,
  getMemorySettings,
  getOpenEpisodeForThread,
  getThreadWorkingSetSnapshot,
  listEpisodeRecords,
  mergeEpisodeRecords,
  promoteEpisodeToWarm,
  saveEpisodeRecord,
  saveThreadWorkingSetSnapshot,
  setEpisodeMemorySettings,
  setMemorySettings,
} from '@suanlizi/memory';
import type { EpisodeMemoryMode, EpisodeRecord, MemoryRecord, ThreadId, UserInput } from '@suanlizi/protocol';
import type { ThreadStore } from '@suanlizi/storage';
import { readJson, sendError, sendJson } from '../shared/http.js';
import type { AgentRunConfig } from '../config/config.js';
import type { IncomingMessage, ServerResponse } from 'node:http';

// 记忆路由选项 — Chinese: memory route options
export interface MemoryRouteOptions {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  pathname: string;
  store: ThreadStore;
  getDefaultRunConfig(): Promise<AgentRunConfig>;
  saveDefaultRunConfig(configPatch: Partial<AgentRunConfig>): Promise<AgentRunConfig>;
}

const EPISODE_MEMORY_MODES: EpisodeMemoryMode[] = ['enabled', 'disabled', 'polluted'];

// 处理记忆相关路由（列表、设置更新、删除条目、导出、episode 管理）
// — Chinese: handle memory routes (list, settings, delete, export, episode management)
export async function handleMemoryRoute(options: MemoryRouteOptions): Promise<boolean> {
  const { req, res, url, pathname, store } = options;
  if (!pathname.startsWith('/api/memories')) return false;

  // GET /api/memories — 返回设置、冷记忆记录列表、episode 列表与当前 workingSet 快照
  // — Chinese: GET /api/memories — return settings + cold records + episodes + workingSet
  if (req.method === 'GET' && pathname === '/api/memories') {
    const config = await options.getDefaultRunConfig();
    /* 右栏「知识」页可以跨对话查看记忆，也可以按工作区筛选：
       - workspaceRoot=... 只看该工作区（含全局记录）
       - allWorkspaces=1 读取全部工作区，供对话导航跨工作区回溯
       - 都不传时维持旧行为：只读当前配置工作区。 */
    const workspaceRootParam = url.searchParams.get('workspaceRoot')?.trim() ?? '';
    const allWorkspaces = url.searchParams.get('allWorkspaces') === '1';
    const workspaceFilter = workspaceRootParam || (allWorkspaces ? undefined : config.workspaceRoot);
    const records = await store.listMemoryRecords?.({
      workspaceRoot: workspaceFilter,
    }) ?? [];
    const episodes = await listEpisodeRecords(store, { workspaceRoot: workspaceFilter });
    const settings = {
      ...(await getMemorySettings(store)),
      ...(await getEpisodeMemorySettings(store)),
      memoryEnabled: config.memoryEnabled,
      autoExtractMemories: config.autoExtractMemories,
      useColdMemories: config.useColdMemories,
      memoryInjectLimit: config.memoryInjectLimit,
      memoryTokenBudget: config.memoryTokenBudget,
      episodeMemoryEnabled: config.episodeMemoryEnabled,
      episodeInjectLimit: config.episodeInjectLimit,
      episodeTokenBudget: config.episodeTokenBudget,
      episodeSwitchCooldownTurns: config.episodeSwitchCooldownTurns,
      episodeSealIdleMinutes: config.episodeSealIdleMinutes,
      episodeColdAfterDays: config.episodeColdAfterDays,
      episodeFtsCandidateLimit: config.episodeFtsCandidateLimit,
      episodeRerankEnabled: config.episodeRerankEnabled,
    };
    const threadId = url.searchParams.get('threadId') as ThreadId | null;
    const workingSet = threadId ? await getThreadWorkingSetSnapshot(store, threadId) : null;
    sendJson(res, 200, {
      settings,
      records,
      episodes,
      workingSet,
    });
    return true;
  }

  // POST /api/memories — 手动登记一条记忆（右栏「知识」页的入库入口）
  // — Chinese: POST /api/memories — register one memory by hand from the knowledge pane
  if (req.method === 'POST' && pathname === '/api/memories') {
    const body = await readJson<{
      text?: unknown;
      type?: unknown;
      scope?: unknown;
      threadId?: unknown;
      workspaceRoot?: unknown;
    }>(req);
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) {
      sendError(res, 400, 'Memory text is required');
      return true;
    }
    if (text.length > 4000) {
      sendError(res, 400, 'Memory text is too long (max 4000 characters)');
      return true;
    }
    const allowedTypes: MemoryRecord['type'][] = [
      'preference',
      'project_fact',
      'workflow_pattern',
      'failure_lesson',
      'environment_note',
    ];
    const allowedScopes: MemoryRecord['scope'][] = ['global', 'workspace', 'thread'];
    const type = allowedTypes.includes(body.type as MemoryRecord['type'])
      ? body.type as MemoryRecord['type']
      : 'project_fact';
    const scope = allowedScopes.includes(body.scope as MemoryRecord['scope'])
      ? body.scope as MemoryRecord['scope']
      : 'workspace';
    const config = await options.getDefaultRunConfig();
    const threadId = typeof body.threadId === 'string' && body.threadId.trim()
      ? body.threadId.trim() as ThreadId
      : undefined;
    const requestedWorkspace = typeof body.workspaceRoot === 'string' && body.workspaceRoot.trim()
      ? body.workspaceRoot.trim()
      : config.workspaceRoot;
    const now = new Date().toISOString();
    const record: MemoryRecord = {
      id: `mem_${randomUUID()}`,
      type,
      text,
      status: 'active',
      scope,
      sourceThreadId: scope === 'thread' ? threadId : undefined,
      sourceTurnIds: [],
      workspaceRoot: scope === 'global' ? undefined : requestedWorkspace,
      tags: ['manual'],
      confidence: 1,
      usageCount: 0,
      lastUsedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await store.upsertMemoryRecord?.(record);
    sendJson(res, 200, { ok: true, record });
    return true;
  }

  // PATCH /api/memories/settings — 更新冷记忆与 episode 记忆设置
  // — Chinese: PATCH /api/memories/settings — update cold + episode memory settings
  if (req.method === 'PATCH' && pathname === '/api/memories/settings') {
    const body = await readJson<{ settings?: Partial<AgentRunConfig> }>(req);
    const settings = body.settings ?? {};
    const nextMemorySettings = await setMemorySettings(store, {
      memoryEnabled: settings.memoryEnabled,
      autoExtractMemories: settings.autoExtractMemories,
      useColdMemories: settings.useColdMemories,
      memoryInjectLimit: settings.memoryInjectLimit,
      memoryTokenBudget: settings.memoryTokenBudget,
    });
    const nextEpisodeSettings = await setEpisodeMemorySettings(store, {
      episodeMemoryEnabled: settings.episodeMemoryEnabled,
      episodeInjectLimit: settings.episodeInjectLimit,
      episodeTokenBudget: settings.episodeTokenBudget,
      episodeSwitchCooldownTurns: settings.episodeSwitchCooldownTurns,
      episodeSealIdleMinutes: settings.episodeSealIdleMinutes,
      episodeColdAfterDays: settings.episodeColdAfterDays,
      episodeFtsCandidateLimit: settings.episodeFtsCandidateLimit,
      episodeRerankEnabled: settings.episodeRerankEnabled,
    });
    const mergedSettings = { ...nextMemorySettings, ...nextEpisodeSettings };
    const config = await options.saveDefaultRunConfig(mergedSettings);
    sendJson(res, 200, { ok: true, settings: mergedSettings, config });
    return true;
  }

  // DELETE /api/memories/:id — 删除特定记忆条目
  // — Chinese: DELETE /api/memories/:id — delete a specific memory record
  if (req.method === 'DELETE' && pathname.startsWith('/api/memories/')) {
    const id = decodeURIComponent(pathname.slice('/api/memories/'.length));
    if (!id) {
      sendError(res, 400, 'Memory id is required');
      return true;
    }
    await store.deleteMemoryRecord?.(id);
    sendJson(res, 200, { ok: true });
    return true;
  }

  // POST /api/memories/export — 将记忆条目导出到本地目录
  // — Chinese: POST /api/memories/export — export memory records to local directory
  if (req.method === 'POST' && pathname === '/api/memories/export') {
    const config = await options.getDefaultRunConfig();
    const outputDir = path.join(config.dataDir, 'memories');
    const result = await exportMemoryArtifacts(store, outputDir);
    sendJson(res, 200, { ok: true, outputDir, ...result });
    return true;
  }

  // POST /api/memories/activate-episode — 将指定 episode 升温并激活为当前工作集
  // — Chinese: POST /api/memories/activate-episode — promote episode and activate it as the current working set
  if (req.method === 'POST' && pathname === '/api/memories/activate-episode') {
    const body = await readJson<{ episodeId?: string; threadId?: ThreadId }>(req);
    if (!body.episodeId) {
      sendError(res, 400, 'episodeId is required');
      return true;
    }
    await promoteEpisodeToWarm(store, body.episodeId);
    const episode = await store.getEpisodeRecord?.(body.episodeId);
    if (!episode) {
      sendError(res, 404, `Episode ${body.episodeId} not found`);
      return true;
    }
    const threadId = body.threadId ?? episode.sourceThreadId;
    const thread = await store.getThread(threadId);
    if (!thread) {
      sendError(res, 404, `Thread ${threadId} not found`);
      return true;
    }
    const existing = await getThreadWorkingSetSnapshot(store, threadId);
    const selectedArtifacts = thread.tags?.selectedArtifacts
      ? thread.tags.selectedArtifacts.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    const now = new Date().toISOString();
    const snapshot = {
      threadId,
      generation: (existing?.generation ?? 0) + 1,
      activeEpisodeIds: [episode.id],
      injectedEpisodeIds: [episode.id],
      frozenPromptBlock: buildEpisodePromptBlock([episode]),
      builtFromTurnId: existing?.builtFromTurnId ?? '',
      builtFromTurnIndex: existing?.builtFromTurnIndex ?? -1,
      taskFingerprint: existing?.taskFingerprint ?? '',
      episodeIdentity: computeEpisodeIdentity(episode, thread.tags?.activeGoal, selectedArtifacts),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await saveThreadWorkingSetSnapshot(store, snapshot);
    sendJson(res, 200, { ok: true, episodeId: body.episodeId, threadId, snapshot });
    return true;
  }

  // POST /api/memories/rebuild-working-set — 为指定线程构建或复用 workingSet
  // — Chinese: POST /api/memories/rebuild-working-set — build or reuse thread working set
  if (req.method === 'POST' && pathname === '/api/memories/rebuild-working-set') {
    const body = await readJson<{
      threadId?: ThreadId;
      force?: boolean;
      userInput?: UserInput;
    }>(req);
    if (!body.threadId) {
      sendError(res, 400, 'threadId is required');
      return true;
    }
    const thread = await store.getThread(body.threadId);
    if (!thread) {
      sendError(res, 404, `Thread ${body.threadId} not found`);
      return true;
    }
    if (thread.tags?.episodeMemoryMode === 'polluted' && !body.force) {
      sendError(res, 400, "Thread memory is polluted; use force: true to rebuild");
      return true;
    }
    const turns = await store.getTurns(body.threadId);
    if (turns.length === 0) {
      sendError(res, 400, `Thread ${body.threadId} has no turns`);
      return true;
    }
    const latestTurn = turns[turns.length - 1];
    const userInput: UserInput = body.userInput ?? {
      type: 'text',
      text: thread.title || 'rebuild',
    };
    const currentSnapshot = await getThreadWorkingSetSnapshot(store, body.threadId);
    let snapshot = currentSnapshot;
    if (body.force || !currentSnapshot) {
      const settings = await getEpisodeMemorySettings(store);
      const openEpisode = await getOpenEpisodeForThread(store, body.threadId);
      const activeGoal = thread.tags?.activeGoal;
      const selectedArtifacts = thread.tags?.selectedArtifacts
        ? thread.tags.selectedArtifacts.split(',').map((s) => s.trim()).filter(Boolean)
        : undefined;
      const result = await buildOrReuseWorkingSet(
        store,
        thread,
        userInput,
        latestTurn.turnId,
        latestTurn.index,
        openEpisode,
        settings,
        activeGoal,
        selectedArtifacts,
      );
      snapshot = result.snapshot;
    }
    sendJson(res, 200, { ok: true, snapshot });
    return true;
  }

  // POST /api/memories/mode — 设置线程的 episodeMemoryMode 标签
  // — Chinese: POST /api/memories/mode — set episodeMemoryMode tag on thread
  if (req.method === 'POST' && pathname === '/api/memories/mode') {
    const body = await readJson<{
      threadId?: ThreadId;
      mode?: EpisodeMemoryMode;
    }>(req);
    if (!body.threadId) {
      sendError(res, 400, 'threadId is required');
      return true;
    }
    if (!body.mode || !EPISODE_MEMORY_MODES.includes(body.mode)) {
      sendError(res, 400, "mode must be 'enabled', 'disabled' or 'polluted'");
      return true;
    }
    const thread = await store.getThread(body.threadId);
    if (!thread) {
      sendError(res, 404, `Thread ${body.threadId} not found`);
      return true;
    }
    await store.updateThreadMetadata(body.threadId, {
      tags: { ...thread.tags, episodeMemoryMode: body.mode },
    });
    sendJson(res, 200, { ok: true });
    return true;
  }

  // POST /api/memories/merge-episodes — 手动合并同 topic 的情景记忆
  // — Chinese: POST /api/memories/merge-episodes — merge episodes of one topic
  if (req.method === 'POST' && pathname === '/api/memories/merge-episodes') {
    const body = await readJson<{ episodeIds?: unknown; topicKey?: unknown }>(req);
    const requestedIds = Array.isArray(body.episodeIds)
      ? [...new Set(body.episodeIds.filter((item): item is string => typeof item === 'string' && item.trim().length > 0))]
      : [];
    const topicKey = typeof body.topicKey === 'string' && body.topicKey.trim() ? body.topicKey.trim() : undefined;
    if (requestedIds.length === 0 && !topicKey) {
      sendError(res, 400, 'episodeIds or topicKey is required');
      return true;
    }
    let records: EpisodeRecord[] = [];
    if (requestedIds.length > 0) {
      const loaded = await Promise.all(requestedIds.map((id) => store.getEpisodeRecord?.(id) ?? null));
      if (loaded.some((record) => record === null)) {
        sendError(res, 404, 'One or more episodes are unavailable');
        return true;
      }
      records = loaded.filter((record): record is EpisodeRecord => record !== null);
    } else {
      records = await listEpisodeRecords(store, { lifecycle: ['open', 'sealed'] });
    }
    const result = mergeEpisodeRecords(records, { topicKey });
    if (!result) {
      sendError(res, 422, 'Episodes cannot be merged: need at least two records from the same topic');
      return true;
    }
    await saveEpisodeRecord(store, result.merged);
    for (const source of result.sources) {
      await saveEpisodeRecord(store, source);
    }
    sendJson(res, 200, { ok: true, merged: result.merged, sources: result.sources });
    return true;
  }

  return false;
}
