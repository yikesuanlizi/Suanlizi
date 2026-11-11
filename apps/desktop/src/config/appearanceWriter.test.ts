import { describe, expect, it } from 'vitest';
import { createAppearanceRecordWriter } from './appearanceWriter.js';

describe('createAppearanceRecordWriter', () => {
  it('serializes writes and coalesces to the newest record', async () => {
    const sent: number[] = [];
    /* TS narrows a null-initialised variable assigned only inside the Promise
       executor to never; use a no-op initialiser. */
    let release: () => void = () => {};
    const writer = createAppearanceRecordWriter(async (record) => {
      sent.push(Number(record.themeMode === 'dark'));
      if (sent.length === 1) {
        await new Promise<void>((resolve) => { release = resolve; });
      }
    });

    writer.patch({ themeMode: 'dark' });
    writer.patch({ themeMode: 'light' });
    writer.patch({ themeMode: 'dark' });
    expect(writer.busy).toBe(true);
    release();
    await writer.idle();

    /* 第一条已在发送，后两条合并成最新的 dark；不会出现 light 后到的乱序。 */
    expect(sent).toEqual([1, 1]);
    expect(writer.busy).toBe(false);
  });

  it('keeps draining after a failed write', async () => {
    let calls = 0;
    const writer = createAppearanceRecordWriter(async () => {
      calls += 1;
      if (calls === 1) throw new Error('offline');
    });
    writer.patch({ themeMode: 'light' });
    await writer.idle();
    writer.patch({ themeMode: 'dark' });
    await writer.idle();
    expect(calls).toBe(2);
  });
});
