import { describe, expect, it } from 'vitest';
import {
  EFFORT_TRACK_HEIGHT,
  effortLaneY,
  effortParticleLook,
  effortParticles,
  effortSpeedFloor,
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

  it('粒子数量随档位单调增长', () => {
    const low = effortParticles(0);
    const high = effortParticles(5);
    expect(high.length).toBeGreaterThan(low.length);
  });

  it('轨道高度是参考实现的两倍', () => {
    // tmp/thinking-capsules/10-project-capsule.html 的 TRACK_H 是 8px，
    // 用户要求「高度得加倍，不能这么低」。
    expect(EFFORT_TRACK_HEIGHT).toBe(16);
  });

  it('速度随位置递减 —— 稳态密度 ∝ 1/v，右侧因此更密', () => {
    // 火箭尾部火焰的收紧感：越靠近手柄跑得越慢，粒子在那里堆积。
    // 恒定加速是反的：右侧跑太快、停留时间短，密度反而左高右低。
    expect(effortSpeedFloor(0)).toBeGreaterThan(effortSpeedFloor(40));
    expect(effortSpeedFloor(40)).toBeGreaterThan(effortSpeedFloor(84));
  });

  it('粒子散在不同的高度上，不再排成一条直线', () => {
    const particles = effortParticles(2);
    const lanes = new Set(particles.map((p) => p.lane));
    expect(lanes.size).toBeGreaterThan(3);
    // 纵向分层都落在轨道内。
    for (const particle of particles) {
      const y = effortLaneY(particle.lane, EFFORT_TRACK_HEIGHT);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(EFFORT_TRACK_HEIGHT);
    }
  });

  it('越靠近手柄越亮、越白热', () => {
    const inFill = effortParticleLook(20, 60, 2, 84);
    const nearHandle = effortParticleLook(58, 60, 2, 84);
    expect(nearHandle.alpha).toBeGreaterThan(inFill.alpha);
    expect(nearHandle.white).toBeGreaterThan(inFill.white);
    // 进度过半才出现白热内核。
    expect(inFill.hot).toBe(0);
    expect(nearHandle.hot).toBeGreaterThan(0);
  });

  it('越靠右越亮 —— 墨迹密度从左到右逐渐变高', () => {
    // 火箭尾部火焰的加速感：右侧粒子拖尾更长更亮，堆积出的墨迹更密。
    const left = effortParticleLook(4, 60, 2, 84);
    const middle = effortParticleLook(40, 60, 2, 84);
    const right = effortParticleLook(78, 60, 2, 84);
    expect(middle.alpha).toBeGreaterThan(left.alpha);
    expect(right.alpha).toBeGreaterThan(middle.alpha);
    expect(right.radius).toBeGreaterThan(left.radius);
  });
});
