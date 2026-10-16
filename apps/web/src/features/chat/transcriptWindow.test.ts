import { describe, expect, it } from 'vitest';
import { computeTranscriptWindow, ESTIMATED_ROW_HEIGHT, OVERSCAN_ROWS } from './transcriptWindow.js';

function uniformHeights(count: number, height: number): Map<number, number> {
  return new Map(Array.from({ length: count }, (_, index) => [index, height]));
}

describe('computeTranscriptWindow', () => {
  it('returns an empty window for an empty transcript', () => {
    expect(computeTranscriptWindow({ rowCount: 0, scrollTop: 0, viewportHeight: 800, heights: new Map() }))
      .toEqual({ start: 0, end: -1, startSpacerHeight: 0, endSpacerHeight: 0 });
  });

  it('keeps everything visible when the content is shorter than the viewport', () => {
    const heights = uniformHeights(10, 50);
    const window = computeTranscriptWindow({ rowCount: 10, scrollTop: 0, viewportHeight: 800, heights });
    expect(window.start).toBe(0);
    expect(window.end).toBe(9);
    expect(window.startSpacerHeight).toBe(0);
    expect(window.endSpacerHeight).toBe(0);
  });

  it('only mounts a slice of a long transcript', () => {
    const rowCount = 500;
    const heights = uniformHeights(rowCount, 100);
    const window = computeTranscriptWindow({ rowCount, scrollTop: 20000, viewportHeight: 800, heights });
    expect(window.end - window.start).toBeLessThan(40);
    expect(window.startSpacerHeight).toBeGreaterThan(0);
  });

  it('preserves total height so the scrollbar keeps its meaning', () => {
    const rowCount = 300;
    const heights = uniformHeights(rowCount, 120);
    const viewportHeight = 700;
    for (const scrollTop of [0, 3000, 17000, 30000]) {
      const window = computeTranscriptWindow({ rowCount, scrollTop, viewportHeight, heights });
      const total = rowCount * 120;
      const rendered = window.end - window.start + 1;
      expect(window.startSpacerHeight + rendered * 120 + window.endSpacerHeight).toBe(total);
    }
  });

  it('never renders a spacer for content outside the slice', () => {
    const rowCount = 200;
    const heights = uniformHeights(rowCount, 90);
    const window = computeTranscriptWindow({ rowCount, scrollTop: 9000, viewportHeight: 600, heights });
    expect(window.startSpacerHeight).toBe(window.start * 90);
  });

  it('pins to the tail when scrolled to the bottom', () => {
    const rowCount = 400;
    const heights = uniformHeights(rowCount, 100);
    const total = rowCount * 100;
    const window = computeTranscriptWindow({ rowCount, scrollTop: total - 600, viewportHeight: 600, heights });
    expect(window.end).toBe(rowCount - 1);
    expect(window.endSpacerHeight).toBe(0);
    expect(window.start).toBe(rowCount - (600 / 100) - OVERSCAN_ROWS);
  });

  it('includes overscan above the viewport so fast scrolling does not flash blank rows', () => {
    const rowCount = 400;
    const heights = uniformHeights(rowCount, 100);
    const scrollTop = 10000;
    const firstVisible = Math.floor(scrollTop / 100);
    const window = computeTranscriptWindow({ rowCount, scrollTop, viewportHeight: 500, heights });
    expect(window.start).toBeLessThanOrEqual(firstVisible - OVERSCAN_ROWS);
    expect(window.end).toBeGreaterThan(firstVisible);
  });

  it('uses the estimated height for rows that have not been measured yet', () => {
    const rowCount = 200;
    const heights = uniformHeights(rowCount, 100);
    // Rows 150..199 are unmeasured; the estimated height stands in for them.
    for (let index = 150; index < rowCount; index += 1) heights.delete(index);
    const estimatedTail = 50 * ESTIMATED_ROW_HEIGHT;
    const window = computeTranscriptWindow({
      rowCount, scrollTop: 150 * 100 + estimatedTail - 400, viewportHeight: 400, heights,
    });
    expect(window.end).toBe(rowCount - 1);
    expect(window.endSpacerHeight).toBe(0);
    // The spacer must equal the measured rows above `start` plus the estimate
    // standing in for the unmeasured ones.
    const offset = Array.from({ length: window.start }, (_, index) => heights.get(index) ?? ESTIMATED_ROW_HEIGHT)
      .reduce((sum, height) => sum + height, 0);
    expect(window.startSpacerHeight).toBe(offset);
  });

  it('never returns an inverted window for any scroll position', () => {
    const rowCount = 60;
    for (let scrollTop = 0; scrollTop <= 12000; scrollTop += 137) {
      const window = computeTranscriptWindow({ rowCount, scrollTop, viewportHeight: 800, heights: new Map() });
      expect(window.end).toBeGreaterThanOrEqual(window.start);
    }
  });

  it('keeps the default estimated height above a single screenful of a typical turn', () => {
    expect(ESTIMATED_ROW_HEIGHT).toBeGreaterThan(80);
  });
});