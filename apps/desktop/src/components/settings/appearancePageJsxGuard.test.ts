import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = readFileSync(path.join(here, 'AppearancePage.tsx'), 'utf8');

/**
 * 外观页曾经把一行 C 风格块注释写进了 JSX 里（内容是 idleAnimationMode 的类型说明）。
 * JSX 会把它当普通文本节点渲染，于是界面上直接露出一行源码。
 * 这里锁死这个错误，防止再次发生。
 * — English: a block comment written at JSX top level renders as literal text.
 */
describe('AppearancePage JSX', () => {
  it('不应在 JSX 区域出现裸露的块注释', () => {
    const jsxStart = source.indexOf('return (');
    expect(jsxStart).toBeGreaterThan(-1);
    const jsx = source.slice(jsxStart);

    const offenders = jsx
      .split('\n')
      .map((line, index) => ({ line: line.trim(), at: index + 1 }))
      .filter(({ line }) => line.startsWith('/*') || line.startsWith('*/') || /^\*\s/.test(line))
      .map(({ line, at }) => `第 ${at} 行: ${line.slice(0, 60)}`);

    expect(offenders).toEqual([]);
  });

  it('不应在 JSX 区域出现裸露的标识符', () => {
    const jsx = source.slice(source.indexOf('return ('));
    const offenders = jsx
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => /^idleAnimation(Mode|Leaf|Petal)\b/.test(line));
    expect(offenders).toEqual([]);
  });
});