/**
 * 文件用途：锁定 `GET /api/threads/:id` 的 items 分页契约。
 *
 * 背景：这条接口原本每次全量读 rollout 文件并逐行 JSON.parse，长对话打开慢。
 * 改造后：
 *   - 不带 tail/before：仍然全量读，行为与改造前完全一致（不得静默截断历史）；
 *   - tail=N：首屏尾读快路径，附带分页元信息；
 *   - before=<firstSequence>&limit=N：向前翻页，供前端「加载更早消息」。
 * 本文件用真实 LocalThreadStore 跑通路由，重点守住「分页拼回来 == 全量读」，
 * 以及非法/越界参数不会把请求变成错误或返回错页。
 * — English: guard the thread-detail items paging contract against a real
 * store: full read stays unchanged, `tail` is the first-screen fast path,
 * `before` pages backwards, and every page concatenation equals the full read.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { ThreadItem, ThreadMeta } from '@suanlizi/protocol';
import { createStore, type ThreadStore } from '@suanlizi/storage';
import { handleThreadRoutes, type ThreadRouteContext } from './threadRoutes.js';
import { MAX_ITEMS_PAGE_LIMIT } from './threadItemsWindow.js';

const NEWLINE = String.fromCharCode(10);
const THREAD_ID = 'thread-page';

interface ThreadDetailBody {
  thread: ThreadMeta;
  turns: unknown[];
  items: ThreadItem[];
  itemsMode: 'full' | 'tail' | 'before';
  firstSequence: number;
  lastSequence: number | null;
  hasEarlier: boolean;
  itemsLimit: number | null;
  itemsQueryWarning?: string;
  config: unknown;
  usage: unknown;
}

function threadMeta(turnCount: number): ThreadMeta {
  return {
    threadId: THREAD_ID,
    title: '分页线程',
    workspaceRoot: process.cwd(),
    status: 'active',
    turnCount,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    archivedAt: null,
    ephemeral: false,
    tags: {},
  };
}

function item(sequence: number, turnId = 'turn-1'): ThreadItem {
  return {
    id: `item-${sequence}`,
    threadId: THREAD_ID,
    turnId,
    type: 'agent_message',
    text: `message-${sequence}`,
  } as unknown as ThreadItem;
}

function writeRollout(dataDir: string, count: number, turnId = 'turn-1'): void {
  const dir = join(dataDir, 'tenants', 'default', 'rollouts');
  mkdirSync(dir, { recursive: true });
  const lines: string[] = [];
  for (let index = 0; index < count; index += 1) lines.push(JSON.stringify(item(index, turnId)));
  writeFileSync(join(dir, `${THREAD_ID}.jsonl`), lines.join(NEWLINE) + NEWLINE, 'utf-8');
}

function request(url: string): IncomingMessage {
  return Object.assign(Readable.from([]), {
    method: 'GET',
    url,
    headers: {},
  }) as IncomingMessage;
}

function response(): ServerResponse & { status?: number; body?: ThreadDetailBody } {
  const output = {
    writeHead(status: number) { output.status = status; return output; },
    end(raw: string) { output.body = raw ? JSON.parse(raw) as ThreadDetailBody : undefined; },
  } as unknown as ServerResponse & { status?: number; body?: ThreadDetailBody };
  return output;
}

function makeContext(store: ThreadStore): ThreadRouteContext {
  return {
    store,
    tenantContext: { tenantId: 'default' },
    createTenantAgent: vi.fn() as never,
    getTenantDefaultAgent: vi.fn() as never,
    publishTenantEvent: vi.fn(),
    getThreadRunConfig: vi.fn(async () => ({})) as never,
    saveThreadRunConfig: vi.fn() as never,
    getThreadConfigOverrides: vi.fn() as never,
    updateThreadConfigOverrides: vi.fn() as never,
    getThreadAccessPolicy: vi.fn() as never,
    saveThreadAccessPolicy: vi.fn() as never,
    publicThreadRunConfig: ((config: unknown) => config) as never,
    closeThreadEventClients: vi.fn(),
    dataDir: process.cwd(),
  };
}

async function getThreadDetail(ctx: ThreadRouteContext, query = ''): Promise<ThreadDetailBody> {
  const res = response();
  const url = new URL(`http://localhost/api/threads/${THREAD_ID}${query}`);
  const handled = await handleThreadRoutes(
    request(url.pathname + url.search),
    res,
    url,
    ['api', 'threads', THREAD_ID],
    ctx,
  );
  expect(handled).toBe(true);
  expect(res.status ?? 200).toBe(200);
  return res.body as ThreadDetailBody;
}

/** 建一个带 120 条 active item 的真实 store。 */
async function seedStore(count = 120): Promise<{ store: ThreadStore; dataDir: string; db: unknown }> {
  const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-route-page-'));
  const { store, db } = createStore(dataDir);
  const now = '2026-10-01T00:00:00.000Z';
  await store.createThread(threadMeta(1));
  await store.saveTurn({
    turnId: 'turn-1',
    threadId: THREAD_ID,
    index: 0,
    userInput: { type: 'text', text: 'hi' },
    status: 'completed',
    startedAt: now,
    completedAt: now,
  });
  writeRollout(dataDir, count);
  return { store, dataDir, db };
}

function cleanup(dataDir: string, db: unknown): void {
  const handle = db as { close?: () => void } | null;
  try { handle?.close?.(); } catch { /* 已关闭 */ }
  rmSync(dataDir, { recursive: true, force: true });
}

describe('GET /api/threads/:id items 分页', () => {
  it('keeps the full read when no paging parameter is given', async () => {
    const { store, dataDir, db } = await seedStore();
    try {
      const body = await getThreadDetail(makeContext(store));
      expect(body.items).toHaveLength(120);
      expect(body.items[0].id).toBe('item-0');
      expect(body.itemsMode).toBe('full');
      expect(body.firstSequence).toBe(0);
      expect(body.lastSequence).toBeNull();
      expect(body.hasEarlier).toBe(false);
      expect(body.itemsLimit).toBeNull();
      expect(body.itemsQueryWarning).toBeUndefined();
    } finally {
      cleanup(dataDir, db);
    }
  });

  it('returns the tail page with cursors for ?tail=N', async () => {
    const { store, dataDir, db } = await seedStore();
    try {
      const ctx = makeContext(store);
      const body = await getThreadDetail(ctx, '?tail=40');
      const full = (await store.getItems(THREAD_ID)).slice(-40);
      expect(body.items.map((entry) => entry.id)).toEqual(full.map((entry) => entry.id));
      expect(body.itemsMode).toBe('tail');
      expect(body.itemsLimit).toBe(40);
      expect(body.firstSequence).toBe(80);
      expect(body.hasEarlier).toBe(true);
      expect(body.lastSequence).toBe(120);
    } finally {
      cleanup(dataDir, db);
    }
  });

  it('pages back through the whole history without duplicates or gaps', async () => {
    const { store, dataDir, db } = await seedStore();
    try {
      const ctx = makeContext(store);
      const full = (await store.getItems(THREAD_ID)).map((entry) => entry.id);
      const pages: string[][] = [];
      let body = await getThreadDetail(ctx, '?tail=25');
      let guard = 0;
      for (;;) {
        guard += 1;
        if (guard > 100) throw new Error('paging did not converge');
        pages.push(body.items.map((entry) => entry.id));
        if (!body.hasEarlier) break;
        expect(body.firstSequence).toBeGreaterThan(0);
        body = await getThreadDetail(ctx, `?before=${body.firstSequence}&limit=25`);
        expect(body.itemsMode).toBe('before');
      }
      const collected: string[] = [];
      for (let index = pages.length - 1; index >= 0; index -= 1) collected.push(...pages[index]);
      expect(collected).toEqual(full);
      expect(body.firstSequence).toBe(0);
    } finally {
      cleanup(dataDir, db);
    }
  });

  it('falls back to a full read for invalid tail/before values and reports why', async () => {
    const { store, dataDir, db } = await seedStore();
    try {
      const ctx = makeContext(store);
      for (const query of ['?tail=abc', '?tail=0', '?tail=-3', '?tail=1.5', '?tail=', '?before=abc', '?before=-1', '?before=2.5']) {
        const body = await getThreadDetail(ctx, query);
        expect(body.items, query).toHaveLength(120);
        expect(body.itemsMode, query).toBe('full');
        expect(body.itemsQueryWarning, query).toBeTruthy();
      }
    } finally {
      cleanup(dataDir, db);
    }
  });

  it('clamps oversized limits instead of turning the fast path into a full read', async () => {
    const { store, dataDir, db } = await seedStore();
    try {
      const ctx = makeContext(store);
      const body = await getThreadDetail(ctx, `?tail=${MAX_ITEMS_PAGE_LIMIT + 5000}`);
      expect(body.itemsMode).toBe('tail');
      expect(body.itemsLimit).toBe(MAX_ITEMS_PAGE_LIMIT);
      expect(body.itemsQueryWarning).toContain(String(MAX_ITEMS_PAGE_LIMIT));

      const paged = await getThreadDetail(ctx, `?before=120&limit=${MAX_ITEMS_PAGE_LIMIT + 5000}`);
      expect(paged.itemsMode).toBe('before');
      expect(paged.itemsLimit).toBe(MAX_ITEMS_PAGE_LIMIT);
      expect(paged.itemsQueryWarning).toContain(String(MAX_ITEMS_PAGE_LIMIT));
    } finally {
      cleanup(dataDir, db);
    }
  });

  it('defaults the page size and warns when limit is invalid or used without a cursor', async () => {
    const { store, dataDir, db } = await seedStore();
    try {
      const ctx = makeContext(store);
      const badLimit = await getThreadDetail(ctx, '?before=120&limit=0');
      expect(badLimit.itemsMode).toBe('before');
      expect(badLimit.itemsLimit).toBe(100);
      expect(badLimit.items).toHaveLength(100);
      expect(badLimit.itemsQueryWarning).toBeTruthy();

      const limitOnly = await getThreadDetail(ctx, '?limit=10');
      expect(limitOnly.itemsMode).toBe('full');
      expect(limitOnly.items).toHaveLength(120);
    } finally {
      cleanup(dataDir, db);
    }
  });

  it('treats before as authoritative when tail is also supplied', async () => {
    const { store, dataDir, db } = await seedStore();
    try {
      const body = await getThreadDetail(makeContext(store), '?tail=10&before=120&limit=15');
      expect(body.itemsMode).toBe('before');
      expect(body.itemsLimit).toBe(15);
      expect(body.items.map((entry) => entry.id)).toEqual(
        (await store.getItems(THREAD_ID)).slice(105, 120).map((entry) => entry.id),
      );
      expect(body.itemsQueryWarning).toContain('before');
    } finally {
      cleanup(dataDir, db);
    }
  });

  it('returns an empty terminal page for before=0', async () => {
    const { store, dataDir, db } = await seedStore();
    try {
      const body = await getThreadDetail(makeContext(store), '?before=0&limit=20');
      expect(body.items).toEqual([]);
      expect(body.hasEarlier).toBe(false);
      expect(body.firstSequence).toBe(0);
    } finally {
      cleanup(dataDir, db);
    }
  });

  it('keeps includeChildren=1 about usage only, not about items', async () => {
    const { store, dataDir, db } = await seedStore();
    try {
      const ctx = makeContext(store);
      const body = await getThreadDetail(ctx, '?tail=20&includeChildren=1');
      expect(body.itemsMode).toBe('tail');
      expect(body.items).toHaveLength(20);
      expect(body.usage).toBeTruthy();
    } finally {
      cleanup(dataDir, db);
    }
  });

  it('still returns 404 for an unknown thread regardless of paging parameters', async () => {
    const { store, dataDir, db } = await seedStore();
    try {
      const ctx = makeContext(store);
      const res = response();
      const url = new URL('http://localhost/api/threads/thread-missing?tail=10');
      const handled = await handleThreadRoutes(
        request(url.pathname + url.search),
        res,
        url,
        ['api', 'threads', 'thread-missing'],
        ctx,
      );
      expect(handled).toBe(true);
      expect(res.status).toBe(404);
    } finally {
      cleanup(dataDir, db);
    }
  });
});
