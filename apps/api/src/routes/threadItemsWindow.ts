/**
 * 文件用途：把 `GET /api/threads/:id` 的 items 窗口参数翻译成一次分页读取。
 *
 * 背景：这条接口原先每次都 `store.getItems(threadId)` 全量读 rollout 文件并
 * 逐行 JSON.parse —— 对话越长越慢，是「打开长对话要等」的主因之一。仓库里
 * 已经有尾读快路径（`packages/storage/src/store.ts` 的 `getItemsPage`），这里
 * 只做协议适配：解析查询参数、兜住非法输入、把存储层结果落成响应字段。
 *
 * 兼容性约定（重要）：
 * - 不带 `tail` / `before` 时行为与改造前完全一致 —— 全量读，不截断。
 * - `tail=N` 是首屏快路径，只多返回分页元信息，不改变已有字段。
 * - `before=<firstSequence>&limit=N` 供前端「加载更早消息」逐页向前取。
 * 默认不截断是刻意的：前端目前没有分页 UI 时也不会静默丢历史消息。
 * — English: protocol adaptation for the thread-detail items window. No
 * `tail`/`before` keeps the previous full-read behaviour; `tail=N` is the
 * first-screen fast path and `before=&limit=` pages backwards. Defaulting to a
 * truncated read would silently drop history, so it stays opt-in.
 */
import type { ThreadStore } from '@suanlizi/storage';
import type { ThreadItem, ThreadId, ThreadItemsMode, ThreadItemsWindowMeta } from '@suanlizi/protocol';

/** 不传 limit 时每页的默认条数。 */
export const DEFAULT_ITEMS_PAGE_LIMIT = 100;
/** 单次请求允许的最大条数：避免「快路径」被一个超大值变成全量读。 */
export const MAX_ITEMS_PAGE_LIMIT = 1000;

/** 一次 items 窗口读取的结果，直接展开进线程详情响应。 */
export interface ThreadItemsWindow extends ThreadItemsWindowMeta {
  items: ThreadItem[];
}

/** 解析结果：命中分页就带上游标，否则回退全量。 */
interface ParsedWindowQuery {
  mode: ThreadItemsMode;
  limit: number | null;
  beforeSequence?: number;
  warning?: string;
}

/**
 * 纯数字校验：只接受十进制非负整数，拒绝 `1.5`、`1e3`、`+1`、` 1` 这类
 * 会被 `Number()` 宽松接受但语义可疑的写法。
 * — English: accept plain decimal digits only, so `1.5`/`1e3`/`+1` cannot slip
 * through `Number()` coercion and silently change the window size.
 */
function parseIntegerParam(raw: string | null): number | null {
  if (raw === null) return null;
  if (!/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}

/** 把查询参数翻译成窗口模式；非法输入一律回退全量并给出可读说明。 */
export function parseThreadItemsWindowQuery(url: URL): ParsedWindowQuery {
  const rawTail = url.searchParams.get('tail');
  const rawBefore = url.searchParams.get('before');
  const rawLimit = url.searchParams.get('limit');
  const warnings: string[] = [];

  // `before` 优先：它表达的是「从某个游标继续翻页」，比 `tail` 更具体。
  if (rawBefore !== null) {
    const before = parseIntegerParam(rawBefore);
    if (before === null) {
      return { mode: 'full', limit: null, warning: `before=${rawBefore} 不是非负整数，已回退全量读取。` };
    }
    if (rawTail !== null) warnings.push('同时给出 tail 与 before，已按 before 分页读取。');
    let limit = DEFAULT_ITEMS_PAGE_LIMIT;
    if (rawLimit !== null) {
      const parsedLimit = parseIntegerParam(rawLimit);
      if (parsedLimit === null || parsedLimit < 1) {
        warnings.push(`limit=${rawLimit} 不是正整数，已使用默认 ${DEFAULT_ITEMS_PAGE_LIMIT}。`);
      } else if (parsedLimit > MAX_ITEMS_PAGE_LIMIT) {
        limit = MAX_ITEMS_PAGE_LIMIT;
        warnings.push(`limit=${rawLimit} 超过上限，已夹到 ${MAX_ITEMS_PAGE_LIMIT}。`);
      } else {
        limit = parsedLimit;
      }
    }
    return {
      mode: 'before',
      limit,
      beforeSequence: before,
      ...(warnings.length > 0 ? { warning: warnings.join(' ') } : {}),
    };
  }

  if (rawTail !== null) {
    const tail = parseIntegerParam(rawTail);
    if (tail === null || tail < 1) {
      return { mode: 'full', limit: null, warning: `tail=${rawTail} 不是正整数，已回退全量读取。` };
    }
    if (tail > MAX_ITEMS_PAGE_LIMIT) {
      return {
        mode: 'tail',
        limit: MAX_ITEMS_PAGE_LIMIT,
        warning: `tail=${rawTail} 超过上限，已夹到 ${MAX_ITEMS_PAGE_LIMIT}。`,
      };
    }
    return { mode: 'tail', limit: tail };
  }

  // 只给 limit 不构成分页请求：没有游标的 limit 无法确定窗口位置。
  if (rawLimit !== null) {
    const parsedLimit = parseIntegerParam(rawLimit);
    if (parsedLimit === null || parsedLimit < 1) {
      warnings.push(`limit=${rawLimit} 无效；未给 tail/before 时忽略 limit。`);
    } else {
      warnings.push('未给 tail/before 时 limit 不生效，已回退全量读取。');
    }
  }
  return {
    mode: 'full',
    limit: null,
    ...(warnings.length > 0 ? { warning: warnings.join(' ') } : {}),
  };
}

/**
 * 读取一屏 items。全量模式保持旧行为；分页模式走存储层快路径，并为没有
 * `getItemsPage` 实现的 store 回退到全量读（路由测试里的假 store 属于此类）。
 * — English: read one items window. Full mode keeps the previous behaviour;
 * paged modes use the storage fast path and fall back to a full read for
 * stores without `getItemsPage`.
 */
export async function readThreadItemsWindow(
  store: ThreadStore,
  threadId: ThreadId,
  url: URL,
): Promise<ThreadItemsWindow> {
  const query = parseThreadItemsWindowQuery(url);
  const warningSuffix = query.warning;

  if (query.mode === 'full' || query.limit === null) {
    const items = await store.getItems(threadId);
    return {
      items,
      itemsMode: 'full',
      firstSequence: 0,
      lastSequence: null,
      hasEarlier: false,
      itemsLimit: null,
      ...(warningSuffix ? { itemsQueryWarning: warningSuffix } : {}),
    };
  }

  // 尾读快路径不可用时退回全量读，行为与改造前一致，只是少了加速。
  const page = store.getItemsPage
    ? await store.getItemsPage(threadId, {
      ...(query.beforeSequence !== undefined ? { beforeSequence: query.beforeSequence } : {}),
      limit: query.limit,
    })
    : null;
  if (!page) {
    const items = await store.getItems(threadId);
    return {
      items,
      itemsMode: 'full',
      firstSequence: 0,
      lastSequence: null,
      hasEarlier: false,
      itemsLimit: null,
      itemsQueryWarning: warningSuffix ?? '当前存储不支持分页读取，已回退全量。',
    };
  }
  return {
    items: page.items,
    itemsMode: query.mode,
    firstSequence: page.firstSequence,
    lastSequence: page.lastSequence,
    hasEarlier: page.hasEarlier,
    itemsLimit: query.limit,
    ...(warningSuffix ? { itemsQueryWarning: warningSuffix } : {}),
  };
}
