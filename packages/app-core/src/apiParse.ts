import { formatSuanliziErrorMessage } from '@suanlizi/protocol';

export function parseProviderEnvVarSaveFailure(detail: string): string {
  const trimmed = detail.trim();
  if (!trimmed) return '';
  try {
    const parsed = JSON.parse(trimmed) as { error?: unknown };
    if (typeof parsed.error === 'string' && parsed.error.trim()) return parsed.error.trim();
  } catch {
    // API may return plain text from a proxy or dev server; fall through to raw detail.
  }
  return trimmed;
}

export function parseApiErrorMessage(payload: unknown, fallback: string, locale: 'zh' | 'en' = 'zh'): string {
  if (typeof payload === 'string' && payload.trim()) return formatSuanliziErrorMessage(undefined, payload.trim(), locale);
  if (!payload || typeof payload !== 'object') return fallback;
  const record = payload as { error?: unknown; message?: unknown };
  let info: Parameters<typeof formatSuanliziErrorMessage>[0];
  let code = '';
  let message = '';
  if (typeof record.error === 'string' && record.error.trim()) message = record.error.trim();
  if (record.error && typeof record.error === 'object') {
    const error = record.error as { code?: unknown; message?: unknown; info?: Parameters<typeof formatSuanliziErrorMessage>[0] };
    if (typeof error.code === 'string' && error.code.trim()) code = error.code.trim();
    if (error.info && typeof error.info === 'object') info = error.info;
    if (!message && typeof error.message === 'string') message = error.message.trim();
  }
  if (!message && typeof record.message === 'string') message = record.message.trim();
  return message ? formatSuanliziErrorMessage(info, code ? `${code}: ${message}` : message, locale) : fallback;
}

export function eventItemId(event: Record<string, unknown>): string | undefined {
  const item = event.item;
  if (!item || typeof item !== 'object') return undefined;
  const id = (item as { id?: unknown }).id;
  return typeof id === 'string' && id.trim() ? id : undefined;
}

/**
 * 从运行配置中剥离仅用于本地 UI 的字段（主题/头像），得到可下发的 payload。
 * 直接对泛型 T 解构并 Omit，保留其余字段的精确类型；T 只需结构上含这三个可选字段。
 */
export function runtimeConfigPayload<T extends { themeMode?: unknown; userAvatarId?: unknown; customUserAvatarDataUrl?: unknown }>(
  source: T,
): Omit<T, 'themeMode' | 'userAvatarId' | 'customUserAvatarDataUrl'> {
  const { themeMode, userAvatarId, customUserAvatarDataUrl, ...payload } = source;
  void themeMode;
  void userAvatarId;
  void customUserAvatarDataUrl;
  return payload;
}