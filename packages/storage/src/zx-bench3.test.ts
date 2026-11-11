import { describe, it } from 'vitest';
import { mkdtempSync, mkdirSync, cpSync, rmSync, statSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from './index.js';

describe('clean bench', () => {
  it('quiet-machine measurement', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'bench3-'));
    const dir = join(dataDir, 'tenants', 'default', 'rollouts');
    mkdirSync(dir, { recursive: true });
    const threadId = '1790762267724_dlxv5p';
    const src = join(process.env.TEMP!, 'nx-realrollout', `${threadId}.jsonl`);
    cpSync(src, join(dir, `${threadId}.jsonl`));
    const turnIds = [...new Set(readFileSync(src, 'utf-8').split('\n')
      .map((l) => { try { return JSON.parse(l).turnId as string | undefined; } catch { return undefined; } })
      .filter((t): t is string => !!t))];
    const { store, db } = createStore(dataDir);
    const now = new Date().toISOString();
    await store.createThread({
      threadId, title: threadId, workspaceRoot: process.cwd(), status: 'active',
      turnCount: turnIds.length, createdAt: now, updatedAt: now, archivedAt: null, ephemeral: false, tags: {},
    } as never);
    for (const [index, turnId] of turnIds.entries()) {
      await store.saveTurn({ turnId, threadId, index, userInput: { type: 'text', text: 'x' }, status: 'completed', startedAt: now, completedAt: now } as never);
    }
    const anyStore = store as any;
    const t = async (label: string, fn: () => Promise<unknown>) => {
      const s = performance.now(); const r = await fn();
      console.log(label.padEnd(26), (performance.now() - s).toFixed(1).padStart(7), 'ms n=', Array.isArray(r) ? r.length : (r as any)?.items?.length ?? '?');
      return r;
    };
    for (const round of [1, 2]) {
      await t(`r${round} getItems`, () => store.getItems(threadId));
      await t(`r${round} page tail 120`, () => anyStore.getItemsPage(threadId, { limit: 120 }));
      await t(`r${round} page before 120`, async () => {
        const p = await anyStore.getItemsPage(threadId, { limit: 120 });
        return anyStore.getItemsPage(threadId, { beforeSequence: p.firstSequence, limit: 120 });
      });
    }
    (db as any)?.close?.();
    rmSync(dataDir, { recursive: true, force: true });
  }, 180000);
});
