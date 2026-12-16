import { describe, expect, it } from 'vitest';
import { formatListTimestamp } from './i18n.js';

// 固定「现在」为 2026-11-27 19:30（周五），否则用例会随运行日期漂移。
const now = new Date(2026, 10, 27, 19, 30, 0);
const at = (y: number, m: number, d: number, h = 9, min = 5) => new Date(y, m, d, h, min, 0).toISOString();

describe('formatListTimestamp', () => {
  it('shows HH:mm for today', () => {
    expect(formatListTimestamp(at(2026, 10, 27), 'zh', now)).toBe('09:05');
    expect(formatListTimestamp(at(2026, 10, 27, 0, 3), 'en', now)).toBe('00:03');
  });

  it('shows 昨天 / Yesterday for one day back', () => {
    expect(formatListTimestamp(at(2026, 10, 26), 'zh', now)).toBe('昨天');
    expect(formatListTimestamp(at(2026, 10, 26), 'en', now)).toBe('Yesterday');
  });

  it('shows the weekday inside a week, in both locales', () => {
    // 2026-11-24 是周二
    expect(formatListTimestamp(at(2026, 10, 24), 'zh', now)).toBe('周二');
    expect(formatListTimestamp(at(2026, 10, 24), 'en', now)).toBe('Tue');
  });

  it('falls back to M/D on the 7th day and older dates in the same year', () => {
    expect(formatListTimestamp(at(2026, 10, 20), 'zh', now)).toBe('11/20');
    expect(formatListTimestamp(at(2026, 8, 21), 'zh', now)).toBe('9/21');
  });

  it('keeps the year for dates outside the current year', () => {
    expect(formatListTimestamp(at(2025, 11, 31), 'zh', now)).toBe('2025/12/31');
  });

  it('returns the raw value when it cannot be parsed', () => {
    expect(formatListTimestamp('not-a-date', 'zh', now)).toBe('not-a-date');
  });
});
