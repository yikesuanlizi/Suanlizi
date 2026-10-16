import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * 回归守卫：窗口化把窗口外的行换成等高空占位。上下两块都必须渲染，否则
 * scrollHeight 会塌缩、滚动条变短，滚出窗口的回合既占不了位也丢失。
 * — English: windowing swaps out-of-window rows for equal-height spacers. BOTH
 *   spacers must render, otherwise scrollHeight collapses and off-window turns
 *   are dropped without standing in for their height.
 */
describe('transcript window spacers in main.tsx', () => {
  const source = readFileSync(fileURLToPath(new URL('../../main.tsx', import.meta.url)), 'utf8');

  it('renders a start spacer before the transcript rows', () => {
    expect(source).toContain('transcriptWindow.startSpacerHeight');
    expect(source.indexOf('transcriptWindow.startSpacerHeight')).toBeLessThan(source.indexOf('transcriptGroups.map('));
  });

  it('renders an end spacer after the transcript rows', () => {
    expect(source).toContain('transcriptWindow.endSpacerHeight');
    expect(source.indexOf('transcriptWindow.endSpacerHeight')).toBeGreaterThan(source.indexOf('transcriptGroups.map('));
  });

  it('does not drop rows without standing in for their height', () => {
    // 窗口化裁掉行时必须至少有一块占位承接，否则 scrollHeight 语义被破坏。
    const windowedGuard = /windowed && \(index < start \|\| index > end\)/;
    expect(windowedGuard.test(source)).toBe(true);
    expect(source).toContain('endSpacerHeight');
  });

  it('keeps turn-rail navigation working for unmounted turns', () => {
    // 回合导轨按全部 group 构建，未挂载的回合必须靠 scrollToRow 兜底，
    // 否则可选链吞掉未挂载目标，点击无任何反应。
    expect(source).toContain('scrollToRow');
    expect(source).toContain('transcriptTurnRefs.current.get(turnId)');
  });
});