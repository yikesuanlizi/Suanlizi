// threads 子命令：直接读数据目录里的持久化线程，证明存储与恢复在无界面下可用。
import { createStore } from '@suanlizi/storage';
import { printTable } from './table.js';

const HEADERS = ['线程 ID', '标题', '状态', '条目', '更新时间'];

/** 列出线程及其条目数。 */
export async function runThreadsList(dataDir: string): Promise<number> {
  const { store } = createStore(dataDir);
  const threads = await store.listThreads();
  if (threads.length === 0) {
    console.log(`数据目录 ${dataDir} 中没有线程。`);
    console.log('先执行 `suanlizi run "你好"` 创建一条，或用 SUANLIZI_DATA_DIR 指向已有数据目录。');
    return 0;
  }

  const rows: string[][] = [];
  let totalItems = 0;
  for (const meta of threads) {
    const items = (await store.getItems(meta.threadId)).length;
    totalItems += items;
    rows.push([
      meta.threadId,
      (meta.title ?? '').slice(0, 30),
      meta.status ?? 'active',
      String(items),
      meta.updatedAt ?? '',
    ]);
  }

  console.log(`数据目录：${dataDir}`);
  console.log('');
  printTable(HEADERS, rows);
  console.log('');
  console.log(`共 ${rows.length} 个线程，合计 ${totalItems} 条目。`);
  return 0;
}