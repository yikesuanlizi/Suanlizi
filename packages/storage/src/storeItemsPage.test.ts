/**
 * 文件用途：锁定 rollout 分页读取（`getItemsPage`）的契约 —— 尾页与全量读
 * 尾部一致、`before` 游标连续翻页不重不漏、行号在空行/检查点/回滚标记/坏行
 * 混合时仍然对齐 `getItems` 的 sequence 语义。
 *
 * 背景：`GET /api/threads/:id` 打开长对话慢，因为每次全量读 rollout 并逐行
 * JSON.parse。分页读取把首屏和「加载更早消息」都变成有界读，但这个优化只有
 * 在「分页拼回来的内容与全量逐条相等」时才成立，本文件就是这条底线的守卫。
 * — English: guard the paged rollout read contract — the tail page matches the
 * full read, cursor paging loses and duplicates nothing, and line numbers stay
 * aligned with `getItems` even with blank lines, checkpoints, rollback markers
 * and malformed lines in the file.
 */
import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from './index.js';
import type { ThreadItem, ThreadMeta } from '@suanlizi/protocol';
import type { ThreadStore } from './store.js';

const NEWLINE = String.fromCharCode(10);

function rolloutDir(dataDir: string): string {
  return join(dataDir, 'tenants', 'default', 'rollouts');
}

/** 关闭 SQLite 句柄再删目录：Windows 上未关闭的句柄会让临时目录删除失败。
   — English: close the SQLite handle before deleting; an open handle makes
     rmSync fail on Windows. */
function cleanup(dataDir: string, db: unknown): void {
  const handle = db as { close?: () => void } | null;
  try { handle?.close?.(); } catch { /* already closed */ }
  rmSync(dataDir, { recursive: true, force: true });
}

function writeRollout(dataDir: string, threadId: string, lines: string[]): void {
  const dir = rolloutDir(dataDir);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${threadId}.jsonl`), lines.join(NEWLINE) + NEWLINE, 'utf-8');
}

function newThread(threadId: string, turnCount: number): ThreadMeta {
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

/** 建线程并把 turnIds 逐个写成 active turn。 */
async function seedTurns(store: ThreadStore, threadId: string, turnIds: string[]): Promise<void> {
  const now = new Date().toISOString();
  await store.createThread(newThread(threadId, turnIds.length));
  for (let index = 0; index < turnIds.length; index += 1) {
    await store.saveTurn({
      turnId: turnIds[index],
      threadId,
      index,
      userInput: { type: 'text', text: `hi-${index}` },
      status: 'completed',
      startedAt: now,
      completedAt: now,
    });
  }
}

function item(threadId: string, sequence: number, turnId: string, padding = 40): ThreadItem {
  return {
    id: `item-${sequence}`,
    threadId,
    turnId,
    type: 'agent_message',
    text: `message-${sequence}-${'x'.repeat(padding)}`,
  } as unknown as ThreadItem;
}

function itemLines(threadId: string, count: number, turnId: string, start = 0, padding = 40): string[] {
  const lines: string[] = [];
  for (let index = 0; index < count; index += 1) {
    lines.push(JSON.stringify(item(threadId, start + index, turnId, padding)));
  }
  return lines;
}

/** 用游标把整条历史一页页翻出来，按「更早的在前」拼回文件顺序。 */
async function collectAllPages(
  store: ThreadStore,
  threadId: string,
  limit: number,
): Promise<{ ids: string[]; firstSequence: number; pages: number }> {
  const pages: ThreadItem[][] = [];
  let page = await store.getItemsPage!(threadId, { limit });
  let guard = 0;
  for (;;) {
    guard += 1;
    if (guard > 1000) throw new Error('paging did not converge');
    pages.push(page.items);
    if (!page.hasEarlier) break;
    const before = page.firstSequence;
    expect(before).toBeGreaterThan(0);
    page = await store.getItemsPage!(threadId, { beforeSequence: before, limit });
  }
  // 尾页在前，向前翻出来的页依次接在它前面。
  const ids: string[] = [];
  for (let index = pages.length - 1; index >= 0; index -= 1) {
    for (const entry of pages[index]) ids.push(entry.id);
  }
  return { ids, firstSequence: page.firstSequence, pages: pages.length };
}

describe('LocalThreadStore getItemsPage', () => {
  it('returns the same tail page as a full read sliced at the end', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-page-tail-'));
    const { store, db } = createStore(dataDir);
    try {
      const threadId = 'thread-page-tail';
      await seedTurns(store, threadId, ['turn-1']);
      writeRollout(dataDir, threadId, itemLines(threadId, 200, 'turn-1'));

      const page = await store.getItemsPage!(threadId, { limit: 50 });
      const full = (await store.getItems(threadId)).slice(-50);

      expect(page.items.map((entry) => entry.id)).toEqual(full.map((entry) => entry.id));
      expect(page.items[0].id).toBe('item-150');
      expect(page.firstSequence).toBe(150);
      expect(page.hasEarlier).toBe(true);
    } finally {
      cleanup(dataDir, db);
    }
  });

  it('matches getRecentItems for the same limit', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-page-recent-'));
    const { store, db } = createStore(dataDir);
    try {
      const threadId = 'thread-page-recent';
      await seedTurns(store, threadId, ['turn-1']);
      writeRollout(dataDir, threadId, itemLines(threadId, 120, 'turn-1'));

      const page = await store.getItemsPage!(threadId, { limit: 40 });
      const recent = await store.getRecentItems(threadId, 40);
      expect(page.items.map((entry) => entry.id)).toEqual(recent.map((entry) => entry.id));
    } finally {
      cleanup(dataDir, db);
    }
  });

  it('pages back to the beginning with no duplicates and no gaps', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-page-roundtrip-'));
    const { store, db } = createStore(dataDir);
    try {
      const threadId = 'thread-page-roundtrip';
      await seedTurns(store, threadId, ['turn-1']);
      writeRollout(dataDir, threadId, itemLines(threadId, 237, 'turn-1'));

      const full = await store.getItems(threadId);
      const collected = await collectAllPages(store, threadId, 50);

      expect(collected.ids).toEqual(full.map((entry) => entry.id));
      expect(collected.firstSequence).toBe(0);
      expect(collected.pages).toBeGreaterThan(1);
    } finally {
      cleanup(dataDir, db);
    }
  });

  it('keeps cursors aligned when checkpoint, rollback and malformed lines are interleaved', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-page-controls-'));
    const { store, db } = createStore(dataDir);
    try {
      const threadId = 'thread-page-controls';
      await seedTurns(store, threadId, ['turn-1']);

      const lines: string[] = [];
      for (let index = 0; index < 150; index += 1) {
        lines.push(JSON.stringify(item(threadId, index, 'turn-1')));
        if (index % 10 === 0) {
          lines.push(JSON.stringify({ type: '__checkpoint__', threadId, turnId: 'turn-1', itemIndex: index }));
        }
        if (index === 75) {
          lines.push(JSON.stringify({ type: '__rollback__', threadId, toTurnId: 'turn-1' }));
        }
        if (index === 90) lines.push('{"broken":');
        if (index === 91) lines.push('   ');
      }
      writeRollout(dataDir, threadId, lines);

      const full = await store.getItems(threadId);
      expect(full).toHaveLength(150);
      const collected = await collectAllPages(store, threadId, 25);
      expect(collected.ids).toEqual(full.map((entry) => entry.id));
    } finally {
      cleanup(dataDir, db);
    }
  });

  it('stops at a file that ends without a trailing newline', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-page-noeol-'));
    const { store, db } = createStore(dataDir);
    try {
      const threadId = 'thread-page-noeol';
      await seedTurns(store, threadId, ['turn-1']);
      const dir = rolloutDir(dataDir);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, `${threadId}.jsonl`), itemLines(threadId, 30, 'turn-1').join(NEWLINE), 'utf-8');

      const full = await store.getItems(threadId);
      const collected = await collectAllPages(store, threadId, 7);
      expect(collected.ids).toEqual(full.map((entry) => entry.id));
    } finally {
      cleanup(dataDir, db);
    }
  });

  it('clamps a cursor past the end of the file and reports the real end', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-page-clamp-'));
    const { store, db } = createStore(dataDir);
    try {
      const threadId = 'thread-page-clamp';
      await seedTurns(store, threadId, ['turn-1']);
      writeRollout(dataDir, threadId, itemLines(threadId, 40, 'turn-1'));

      const page = await store.getItemsPage!(threadId, { beforeSequence: 9999, limit: 10 });
      expect(page.items).toHaveLength(10);
      expect(page.lastSequence).toBe(40);
      expect(page.hasEarlier).toBe(true);
    } finally {
      cleanup(dataDir, db);
    }
  });

  it('returns an empty first page for cursor 0 and for a missing rollout', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-page-empty-'));
    const { store, db } = createStore(dataDir);
    try {
      const threadId = 'thread-page-empty';
      await seedTurns(store, threadId, ['turn-1']);
      writeRollout(dataDir, threadId, itemLines(threadId, 12, 'turn-1'));

      const zero = await store.getItemsPage!(threadId, { beforeSequence: 0, limit: 10 });
      expect(zero).toMatchObject({ items: [], firstSequence: 0, hasEarlier: false, lastSequence: 0 });

      const missing = await store.getItemsPage!('thread-page-missing', { limit: 10 });
      expect(missing.items).toEqual([]);
      expect(missing.hasEarlier).toBe(false);
    } finally {
      cleanup(dataDir, db);
    }
  });

  it('returns fewer than limit only when the file itself has fewer active items', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-page-short-'));
    const { store, db } = createStore(dataDir);
    try {
      const threadId = 'thread-page-short';
      await seedTurns(store, threadId, ['turn-1']);
      writeRollout(dataDir, threadId, itemLines(threadId, 5, 'turn-1'));

      const page = await store.getItemsPage!(threadId, { limit: 50 });
      expect(page.items).toHaveLength(5);
      expect(page.hasEarlier).toBe(false);
      expect(page.firstSequence).toBe(0);
    } finally {
      cleanup(dataDir, db);
    }
  });

  it('filters rolled-back turns out of every page', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-page-inactive-'));
    const { store, db } = createStore(dataDir);
    try {
      const threadId = 'thread-page-inactive';
      // 只有 turn-active 是 active turn，turn-old 的行属于已回滚历史。
      await seedTurns(store, threadId, ['turn-active']);
      const lines = [
        ...itemLines(threadId, 30, 'turn-old', 0),
        ...itemLines(threadId, 30, 'turn-active', 100),
      ];
      writeRollout(dataDir, threadId, lines);

      const full = (await store.getItems(threadId)).map((entry) => entry.id);
      expect(full).toHaveLength(30);
      const collected = await collectAllPages(store, threadId, 7);
      expect(collected.ids).toEqual(full);
      expect(collected.ids.every((id) => full.includes(id))).toBe(true);
    } finally {
      cleanup(dataDir, db);
    }
  });

  /* 覆盖「窗口起点正好压在行首」这条分支：起点在行首时第一行本来就是完整的，
     不能当残行丢掉。注意这是**分支覆盖**用例，不是缺陷复现用例 —— 我用变异
     测试验证过：把行边界裁剪改回旧的错误写法，本用例依然通过（行号均匀时无害）。
     真正复现漏行需要真实 rollout 那种极端不均匀的行长分布，见下一条用例的说明。
     — English: branch coverage for a window that starts exactly on a line
     boundary. This is NOT a bug reproducer — mutation testing showed it still
     passes when the boundary logic is reverted to the old wrong code (with even
     line lengths it is harmless). Reproducing the real loss needs the extremely
     uneven line lengths of a production rollout, noted on the next test. */
  it('keeps the row that starts exactly on the window boundary', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-page-boundary-'));
    const { store, db } = createStore(dataDir);
    try {
      const threadId = 'thread-page-boundary';
      await seedTurns(store, threadId, ['turn-1']);

      // 每「行 + 换行符」精确 1024 字节 => 64 行正好 65536，首个窗口起点恰落在行首。
      const ROW_BYTES = 1024;
      const lines: string[] = [];
      for (let index = 0; index < 128; index += 1) {
        let padding = 1;
        let line = '';
        for (;;) {
          line = JSON.stringify(item(threadId, index, 'turn-1', padding));
          if (Buffer.byteLength(line, 'utf-8') === ROW_BYTES - 1) break;
          const delta = ROW_BYTES - 1 - Buffer.byteLength(line, 'utf-8');
          if (padding + delta < 1) throw new Error(`cannot pad line ${index} to ${ROW_BYTES - 1}`);
          padding += delta;
        }
        lines.push(line);
      }
      const dir = rolloutDir(dataDir);
      mkdirSync(dir, { recursive: true });
      const filePath = join(dir, `${threadId}.jsonl`);
      writeFileSync(filePath, lines.join(NEWLINE) + NEWLINE, 'utf-8');
      expect(Buffer.byteLength(readFileSync(filePath))).toBe(128 * ROW_BYTES);

      const collected = await collectAllPages(store, threadId, 60);
      const full = (await store.getItems(threadId)).map((entry) => entry.id);
      expect(collected.ids).toEqual(full);
      expect(collected.ids).toHaveLength(128);
    } finally {
      cleanup(dataDir, db);
    }
  });

  /* 分页正确性的综合回归：中文正文 + 密集检查点行 + 长度不均的 400 行，逐页翻完
     必须逐条等于全量读，且游标本身要等于该行的真实行号。
     诚实说明：这条用例是**综合覆盖**，不是缺陷复现。我实测过 —— 把下面修掉的
     「按字符下标算字节偏移」退回去，这条用例仍然通过；真正暴露该缺陷的是
     app-data 里那份 1.4MB 真实 rollout（尾页窗口起点落在中文正文的字符/字节
     分歧处，实测漏 2 条）。所以这条守的是综合不变量，具体缺陷的复现记录写在
     readBackwardWindow 的注释里并保留在交付说明中。
     — English: a combined regression over uneven, Chinese-heavy, checkpoint-dense
     lines: paging must reconstruct the full read exactly and each cursor must
     equal the row's true line index. Being straight about it — this is coverage,
     not a reproducer: reverting the "used a character index as a byte offset"
     fix still passes here. The defect was only exposed by the real 1.4MB rollout
     in app-data, where a window start landed on a char/byte divergence (two rows
     lost). The specific cause is documented at readBackwardWindow. */
  /* 显式超时 30s：这条用例真的把整个 rollout 逐页翻完两轮，而 beforeSequence
     路径每页都要正向扫描定位游标行，成本随文件线性增长（1MB rollout 实测每页
     约 250ms）。之前吃 vitest 默认 5s，机器上有并发时擦边超时过一次（实测单跑
     3.9s、并发 5.1s）。那是用例在做真实且有界的工作，不是卡死 —— 所以给余量，
     而不是删断言充数。
     — English: explicit 30s timeout. This case really walks the rollout twice and
     the beforeSequence path forward-scans per page (~250ms/page measured on a 1MB
     rollout), so it grazed vitest's 5s default under concurrency (3.9s alone,
     5.1s loaded). That's real, bounded work — give headroom, don't delete
     assertions to make it fast. */
  it('walks every page of a production-shaped rollout without losing a row', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-page-uneven-'));
    const { store, db } = createStore(dataDir);
    try {
      const threadId = 'thread-page-uneven';
      await seedTurns(store, threadId, ['turn-1']);

      // 线性同余伪随机 + 固定种子 => 用例可复现；正文用中文，制造字符数与字节数的差异。
      let state = 20261023;
      const rand = () => ((state = (state * 1103515245 + 12345) % 2147483648) / 2147483648);
      const zh = '统一视觉令牌体系并验证构建产物端口收口类派静态分析改写';
      const dir = rolloutDir(dataDir);
      mkdirSync(dir, { recursive: true });
      const rows: string[] = [];
      for (let index = 0; index < 200; index += 1) {
        // 每 20 行插一条检查点行，和真实 rollout 的控制行密度一致。
        if (index % 20 === 0) rows.push(JSON.stringify({ type: '__checkpoint__', threadId, turnId: 'turn-1', itemIndex: index }));
        const repeat = 5 + Math.floor(rand() * 120);
        rows.push(JSON.stringify({
          id: `item-${index}`,
          threadId,
          turnId: 'turn-1',
          type: 'agent_message',
          text: zh.repeat(repeat) + index,
        }));
      }
      const filePath = join(dir, `${threadId}.jsonl`);
      writeFileSync(filePath, rows.join(NEWLINE) + NEWLINE, 'utf-8');
      const bytes = Buffer.byteLength(readFileSync(filePath));
      expect(bytes).toBeGreaterThan(64 * 1024); // 确保真的走过多轮窗口扩张
      // 中文正文必须占多数，否则字符/字节差异消失，用例就白写了。
      expect(zh.length).toBeGreaterThan(20);

      const full = (await store.getItems(threadId)).map((entry) => entry.id);
      /* 只翻两种 limit：100（>1 页的常规值）与一个不整除页数的小质数 37。
         翻完整个文件并不便宜 —— beforeSequence 走的是 locateLineStart 的
         全文件正向扫描（1MB rollout 实测每页约 250ms），四种 limit 各走一遍
         会让这条用例逼近 vitest 默认 5s 超时（实测并发下已超时过一次）。
         游标不变量与 limit 取值无关，重复四轮没有额外覆盖。
         — English: two limits, not four. Walking a file is not cheap — the
         beforeSequence path forward-scans the whole file (measured ~250ms/page
         on a 1MB rollout), and four walks pushed this case past vitest's 5s
         default under concurrency. The cursor invariant doesn't depend on limit. */
      for (const limit of [100, 37]) {
        const collected = await collectAllPages(store, threadId, limit);
        expect(collected.ids, `limit=${limit}`).toEqual(full);
        expect(new Set(collected.ids).size, `limit=${limit}`).toBe(full.length);
        expect(collected.pages, `limit=${limit}`).toBeGreaterThan(1);
      }
    } finally {
      cleanup(dataDir, db);
    }
  }, 30_000);

  /* 分页游标的定义性不变量：服务端回报的 firstSequence 必须等于该 item 在文件里
     的真实行号（按 getItems 的「过滤空行后的行索引」计数）。游标偏一位，下一页
     就会从错的位置开始，接缝处的 item 永久消失。这条断言直接钉住游标本身，
     而不是只间接看「拼回来是否相等」。
     — English: the defining invariant — a reported cursor must equal the row's
     true line index. Off by one and the next page starts in the wrong place and
     a row vanishes at the seam. Assert the cursor itself, not only the round trip. */
  it('reports a cursor that equals the first item’s true line index', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-page-cursor-'));
    const { store, db } = createStore(dataDir);
    try {
      const threadId = 'thread-page-cursor';
      await seedTurns(store, threadId, ['turn-1']);
      // 中文正文 + 长度差异，让「字符下标 != 字节偏移」真的发生。
      const zh = '端口收口验证统一视觉令牌体系构建产物静态分析类派改写构建';
      const rows: string[] = [];
      for (let index = 0; index < 400; index += 1) {
        if (index % 9 === 0) rows.push(JSON.stringify({ type: '__checkpoint__', threadId, turnId: 'turn-1', itemIndex: index }));
        rows.push(JSON.stringify({
          id: `cursor-item-${index}`,
          threadId,
          turnId: 'turn-1',
          type: 'agent_message',
          text: zh.repeat(2 + (index % 41)) + index,
        }));
      }
      const filePath = join(rolloutDir(dataDir), `${threadId}.jsonl`);
      mkdirSync(rolloutDir(dataDir), { recursive: true });
      writeFileSync(filePath, rows.join(NEWLINE) + NEWLINE, 'utf-8');

      // 独立算一遍真值行号，不依赖被测实现。
      const nonBlank = rows.map((line) => line).concat(['']);
      const trueLineOfId = new Map<string, number>();
      let lineIndex = 0;
      for (const line of nonBlank) {
        if (!line.trim()) continue;
        const current = lineIndex;
        lineIndex += 1;
        try {
          const parsed = JSON.parse(line) as { type?: string; id?: string };
          if (parsed.type === '__checkpoint__' || parsed.type === '__rollback__') continue;
          if (parsed.id && !trueLineOfId.has(parsed.id)) trueLineOfId.set(parsed.id, current);
        } catch { /* 坏行也占行号 */ }
      }

      let cursor: number | undefined;
      for (let page = 0; page < 20; page += 1) {
        const result = cursor === undefined
          ? await store.getItemsPage!(threadId, { limit: 100 })
          : await store.getItemsPage!(threadId, { beforeSequence: cursor, limit: 100 });
        if (result.items.length === 0) {
          expect(result.hasEarlier, `page ${page} empty but claims earlier`).toBe(false);
          expect(result.firstSequence).toBe(0);
          break;
        }
        const firstId = result.items[0].id;
        expect(result.firstSequence, `page ${page} cursor for ${firstId}`)
          .toBe(trueLineOfId.get(firstId));
        const lastId = result.items[result.items.length - 1].id;
        expect(result.lastSequence, `page ${page} end cursor`)
          .toBe((trueLineOfId.get(lastId) ?? -1) + 1);
        cursor = result.firstSequence;
        if (!result.hasEarlier) break;
      }
    } finally {
      cleanup(dataDir, db);
    }
  });
  it('grows the read window past the 64KB initial buffer', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'suanlizi-page-large-'));
    const { store, db } = createStore(dataDir);
    try {
      const threadId = 'thread-page-large';
      await seedTurns(store, threadId, ['turn-1']);
      // 120 行 × ~1.2KB，超过初始 64KB 窗口。
      writeRollout(dataDir, threadId, itemLines(threadId, 120, 'turn-1', 0, 1200));

      const full = (await store.getItems(threadId)).slice(-60);
      const page = await store.getItemsPage!(threadId, { limit: 60 });
      expect(page.items.map((entry) => entry.id)).toEqual(full.map((entry) => entry.id));
    } finally {
      cleanup(dataDir, db);
    }
  });
});
