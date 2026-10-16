import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, appendFileSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore, LocalThreadStore } from './index.js';
import type { ThreadItem, ThreadMeta } from '@suanlizi/protocol';
import type { ThreadStore } from './store.js';

const NEWLINE = String.fromCharCode(10);

function rolloutDir(dataDir: string): string {
  return join(dataDir, 'tenants', 'default', 'rollouts');
}

function rolloutPath(dataDir: string, threadId: string): string {
  return join(rolloutDir(dataDir), `${threadId}.jsonl`);
}

/** Write the rollout file directly, creating the tenant rollout directory. */
function writeRollout(dataDir: string, threadId: string, lines: string[]): string {
  const filePath = rolloutPath(dataDir, threadId);
  mkdirSync(rolloutDir(dataDir), { recursive: true });
  writeFileSync(filePath, lines.join(NEWLINE) + NEWLINE, 'utf-8');
  return filePath;
}

function newThread(threadId: string, turnCount = 0): ThreadMeta {
  const now = new Date().toISOString();
  return {
    threadId,
    title: threadId,
    workspaceRoot: process.cwd(),
    status: 'active',
    turnCount,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
    ephemeral: false,
    tags: {},
  };
}

/** Create a thread whose turn `activeTurnId` is the only active turn. */
async function seedActiveTurn(
  store: ThreadStore,
  threadId: string,
  activeTurnId: string,
): Promise<void> {
  const now = new Date().toISOString();
  await store.createThread(newThread(threadId, 1));
  await store.saveTurn({
    turnId: activeTurnId,
    threadId,
    index: 0,
    userInput: { type: 'text', text: 'hi' },
    status: 'completed',
    startedAt: now,
    completedAt: now,
  });
}

function item(index: number, turnId: string): ThreadItem {
  return {
    id: `item-${index}`,
    threadId: 'thread-tail',
    turnId,
    type: 'agent_message',
    text: `message-${index}-${'x'.repeat(200)}`,
  } as unknown as ThreadItem;
}

function linesFor(count: number, turnId: string, start = 0): string[] {
  const lines: string[] = [];
  for (let i = 0; i < count; i++) lines.push(JSON.stringify(item(start + i, turnId)));
  return lines;
}

describe('LocalThreadStore getRecentItems tail read', () => {
  it('matches the full read for a 200-line rollout with maxItems=50', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-tail-'));
    const { store } = createStore(dataDir);
    const threadId = 'thread-tail';
    await seedActiveTurn(store, threadId, 'turn-1');

    writeRollout(dataDir, threadId, linesFor(200, 'turn-1'));

    const tail = await store.getRecentItems(threadId, 50);
    const full = (await store.getItems(threadId)).slice(-50);

    expect(tail).toHaveLength(50);
    expect(tail.map((i) => i.id)).toEqual(full.map((i) => i.id));
    expect(tail[0].id).toBe('item-150');
  });

  it('drops a truncated final line from a killed mid-append write', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-tail-partial-'));
    const { store } = createStore(dataDir);
    const threadId = 'thread-partial';
    await seedActiveTurn(store, threadId, 'turn-1');

    const filePath = writeRollout(dataDir, threadId, linesFor(30, 'turn-1'));
    appendFileSync(filePath, '{"id":"item-partial","type":"agen', 'utf-8');

    const tail = await store.getRecentItems(threadId, 100);
    expect(tail).toHaveLength(30);
    expect(tail.some((i) => i.id === 'item-partial')).toBe(false);
  });

  it('handles a file smaller than the read buffer', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-tail-small-'));
    const { store } = createStore(dataDir);
    const threadId = 'thread-small';
    await seedActiveTurn(store, threadId, 'turn-1');

    writeRollout(dataDir, threadId, linesFor(5, 'turn-1'));

    await expect(store.getRecentItems(threadId, 50)).resolves.toHaveLength(5);
  });

  it('grows the read window past 64KB to reach maxItems', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-tail-large-'));
    const { store } = createStore(dataDir);
    const threadId = 'thread-large';
    await seedActiveTurn(store, threadId, 'turn-1');

    // 400 lines x ~700 bytes — well past the 64KB initial window.
    const filePath = writeRollout(dataDir, threadId, linesFor(400, 'turn-1'));
    expect(readFileSync(filePath, 'utf-8').length).toBeGreaterThan(64 * 1024);

    const tail = await store.getRecentItems(threadId, 50);
    const full = (await store.getItems(threadId)).slice(-50);
    expect(tail.map((i) => i.id)).toEqual(full.map((i) => i.id));
    expect(tail[0].id).toBe('item-350');
  });

  it('filters inactive-turn items BEFORE slicing so maxItems is still filled', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-tail-order-'));
    const { store } = createStore(dataDir);
    const threadId = 'thread-order';
    const activeTurnId = 'turn-active';
    await seedActiveTurn(store, threadId, activeTurnId);

    // 30 active-turn items followed by 30 inactive-turn items. Slicing first
    // and filtering after would return 0 items instead of 20.
    const lines = [...linesFor(30, activeTurnId), ...linesFor(30, 'turn-inactive', 100)];
    writeRollout(dataDir, threadId, lines);

    const tail = await store.getRecentItems(threadId, 20);
    expect(tail).toHaveLength(20);
    expect(tail.every((i) => i.turnId === activeTurnId)).toBe(true);
    expect(tail[0].id).toBe('item-10');
  });

  it('returns an empty list when the rollout does not exist', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-tail-missing-'));
    const { store } = createStore(dataDir);
    await expect(store.getRecentItems('thread-missing', 10)).resolves.toEqual([]);
  });
});

describe('LocalThreadStore SQLite pragmas', () => {
  it('applies WAL and synchronous=NORMAL on a real SQLite store', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-pragma-'));
    const { db } = createStore(dataDir);
    const handle = db as { pragma?: (sql: string) => unknown };
    expect(typeof handle.pragma).toBe('function');
    // better-sqlite3 returns pragma results as row objects.
    const journalMode = (handle.pragma!('journal_mode') as { journal_mode: string }[])[0].journal_mode;
    const synchronous = (handle.pragma!('synchronous') as { synchronous: number }[])[0].synchronous;
    expect(journalMode.toLowerCase()).toBe('wal');
    expect(synchronous).toBe(1);
  });

  it('keeps constructing when a pragma throws (locked or read-only database)', () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-pragma-fail-'));
    const { db } = createStore(dataDir);
    const real = db as { exec: (sql: string) => void; prepare: (sql: string) => unknown };
    const throwing = {
      exec: real.exec.bind(real),
      prepare: real.prepare.bind(real),
      pragma() {
        throw new Error('database is locked');
      },
    };
    expect(() => new LocalThreadStore(throwing as never, dataDir, 'default')).not.toThrow();
  });
});