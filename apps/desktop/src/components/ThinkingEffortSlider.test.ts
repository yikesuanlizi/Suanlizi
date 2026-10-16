import { describe, expect, it } from 'vitest';
import {
  effortParticles,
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

  it('粒子数量与速度随档位单调增长', () => {
    const low = effortParticles(0);
    const high = effortParticles(5);
    expect(high.length).toBeGreaterThan(low.length);
    expect(high[0]!.duration).toBeLessThan(low[0]!.duration);
    for (const particle of high) expect(particle.delay).toBeLessThan(0);
  });
});