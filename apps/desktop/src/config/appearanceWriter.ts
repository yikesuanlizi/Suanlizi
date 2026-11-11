/**
 * 文件用途：串行化外观记录 PATCH，避免快速切换开关时旧请求后到、把新状态盖掉。
 *
 * 为什么需要：write-through 是 fire-and-forget 的 fetch。用户先开、再关，两个
 * PATCH 并发到达服务端时顺序不可控；如果「开」后到，轮询会把界面重新点亮，
 * 用户看到的就是「当前对话关了自定义背景，切个对话又自己开了」。
 *
 * 策略：只保留**最新**待发送记录，按顺序一次发一条；轮询在队列忙时跳过，
 * 等服务端落盘后再比对。
 * — English: serialize appearance PATCHes and coalesce to the newest record.
 * Without this, an older "enabled: true" request can land after "enabled: false"
 * and the poll resurrects the stale state.
 */
import type { AppearanceSettingsRecord } from '@suanlizi/protocol';

export interface AppearanceRecordWriter {
  /** 记录最新状态；发送失败静默（localStorage 仍是本地真源）。 */
  patch(record: AppearanceSettingsRecord): void;
  /** 是否有未完成的写入（含正在发送的）。 */
  readonly busy: boolean;
  /** 等队列清空（测试与卸载时用）。 */
  idle(): Promise<void>;
}

export function createAppearanceRecordWriter(
  send: (record: AppearanceSettingsRecord) => Promise<void>,
): AppearanceRecordWriter {
  let pending: AppearanceSettingsRecord | null = null;
  let running = false;
  let waiters: Array<() => void> = [];

  async function drain(): Promise<void> {
    if (running) return;
    running = true;
    try {
      while (pending) {
        const next = pending;
        pending = null;
        try {
          await send(next);
        } catch {
          // 离线/API 不可用：本地值仍在 localStorage，下次变更会再发。
        }
      }
    } finally {
      running = false;
      if (pending) {
        void drain();
      } else {
        const done = waiters;
        waiters = [];
        for (const resolve of done) resolve();
      }
    }
  }

  return {
    patch(record) {
      pending = record;
      void drain();
    },
    get busy() {
      return running || pending !== null;
    },
    idle() {
      if (!running && pending === null) return Promise.resolve();
      return new Promise<void>((resolve) => { waiters.push(resolve); });
    },
  };
}
