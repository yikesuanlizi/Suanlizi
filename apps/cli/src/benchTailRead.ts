// 线程条目尾部读取基准：在临时数据目录里造一份 2 万行 rollout，
// 反复调用 LocalThreadStore.getRecentItems 测量 items/s。
// 基准结束后删除临时目录，不留残留。
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import type { ThreadId, TurnId } from '@suanlizi/protocol';
import type { LocalThreadStore } from '@suanlizi/storage';
import { makeFillerLines } from './synthetic.js';
import type { BenchRow } from './types.js';

const BENCH_THREAD_ID = 'cli-bench-thread' as ThreadId;
const BENCH_TURN_ID = 'bench-turn-0' as TurnId;

export interface TailReadResult {
  row: BenchRow;
  lines: number;
  returned: number;
}

/**
 * 造一份合成 rollout 并测量尾部读取吞吐。
 * 计时只包含 getRecentItems，不包含造数据的写盘时间。
 */
export async function runTailReadBench(lineCount: number, repeats: number): Promise<TailReadResult> {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'suanlizi-cli-bench-'));
  let db: unknown;
  try {
    const opened = await createBenchStore(dataDir);
    db = opened.db;
    const { store } = opened;
    await seedThread(store, dataDir, lineCount);

    const start = process.hrtime.bigint();
    let lastCount = 0;
    for (let round = 0; round < repeats; round += 1) {
      lastCount = (await store.getRecentItems(BENCH_THREAD_ID, 100)).length;
    }
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    const avgMs = ms / repeats;
    return {
      row: {
        name: 'rollout 尾部读取',
        scale: `${lineCount} 行`,
        ms: avgMs,
        rate: `${Math.round(lineCount / avgMs)} 行/s`,
        note: `返回最近 ${lastCount} 条`,
      },
      lines: lineCount,
      returned: lastCount,
    };
  } finally {
    closeDatabase(db);
    await fs.rm(dataDir, { recursive: true, force: true });
  }
}

async function createBenchStore(dataDir: string): Promise<{ store: LocalThreadStore; db: unknown }> {
  const { createStore } = await import('@suanlizi/storage');
  const opened = createStore(dataDir);
  return { store: opened.store as LocalThreadStore, db: opened.db };
}

/** 关闭 SQLite 句柄；WAL 未落盘时删除临时目录会 EBUSY。 */
function closeDatabase(db: unknown): void {
  const close = (db as { close?: () => void } | null)?.close;
  if (typeof close === 'function') close.call(db);
}

async function seedThread(store: LocalThreadStore, dataDir: string, lineCount: number): Promise<void> {
  const now = new Date().toISOString();
  await store.createThread({
    threadId: BENCH_THREAD_ID,
    title: 'cli-bench',
    workspaceRoot: dataDir,
    status: 'active',
    turnCount: 1,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
    ephemeral: false,
    tags: {},
  });
  // getItems 会按活跃回合过滤条目，必须先写入对应回合，否则读回 0 条。
  await store.saveTurn({
    turnId: BENCH_TURN_ID,
    threadId: BENCH_THREAD_ID,
    index: 0,
    userInput: { type: 'text', text: 'bench' },
    status: 'completed',
    startedAt: now,
    completedAt: now,
  });
  await store.appendItems(
    BENCH_THREAD_ID,
    makeFillerLines(lineCount, 20251016).map((line) => JSON.parse(line)),
  );
}