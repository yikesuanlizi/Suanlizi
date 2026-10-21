import { describe, expect, it } from 'vitest';
import {
  EFFORT_TRACK_HEIGHT,
  effortAcceleration,
  effortFade,
  effortParticleAlpha,
  effortParticleCount,
  effortParticleY,
  effortTrailLength,
  indexFromRatio,
  thinkingRatio,
} from './ThinkingEffortSlider.js';

describe('思考档位粒子加速滑轨', () => {
  it('档位与比例一一对应，两端不出界', () => {
    expect(thinkingRatio(0)).toBe(0);
    expect(thinkingRatio(5)).toBe(1);
    expect(indexFromRatio(-1)).toBe(0);
    expect(indexFromRatio(2)).toBe(5);
    expect(indexFromRatio(0)).toBe(0);
    expect(indexFromRatio(1)).toBe(5);
  });

  it('轨道高度是原型的两倍', () => {
    // 原型 new-ui.html 的 .effTrack 是 8px，用户要求「高度得加倍」。
    expect(EFFORT_TRACK_HEIGHT).toBe(16);
  });

  it('粒子数量随档位单调增长', () => {
    expect(effortParticleCount(5)).toBeGreaterThan(effortParticleCount(0));
  });

  it('越靠近手柄加速越猛 —— 二次方加速', () => {
    // 旧版 ThinkingEffortSelect（3bec59e）的加速公式：进度平方项。
    const near = effortAcceleration(0.9, 1);
    const middle = effortAcceleration(0.5, 1);
    const far = effortAcceleration(0.1, 1);
    expect(near).toBeGreaterThan(middle);
    expect(middle).toBeGreaterThan(far);
  });

  it('拖尾长度随速度变长 —— 密度从左到右升高的主因', () => {
    const slow = effortTrailLength(1, 0.5);
    const fast = effortTrailLength(6, 0.5);
    expect(fast).toBeGreaterThan(slow);
    // 上限 48px。
    expect(effortTrailLength(100, 1)).toBeLessThanOrEqual(48);
  });

  it('粒子散在不同的高度上，不排成一条直线', () => {
    const lanes = [0, 0.25, 0.5, 0.75, 1].map((lane) => effortParticleY(lane, EFFORT_TRACK_HEIGHT));
    expect(new Set(lanes).size).toBe(5);
    for (const y of lanes) {
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(EFFORT_TRACK_HEIGHT);
    }
  });

  it('越靠近手柄越亮、越白热', () => {
    const far = effortParticleAlpha(0.1, 0.5, 1, false);
    const near = effortParticleAlpha(0.95, 0.5, 1, false);
    expect(near).toBeGreaterThan(far);
  });

  it('靠近手柄时淡出，避免在手柄上糊成一块', () => {
    expect(effortFade(10, 60)).toBe(1);
    expect(effortFade(58, 60)).toBeLessThan(1);
    expect(effortFade(62, 60)).toBe(0);
  });
});
