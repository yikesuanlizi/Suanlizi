import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const stylesDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'styles');

/**
 * components.css 有两万七千多行、四个多千个花括号，靠肉眼发现多出来的一个
 * 括号几乎不可能——它只会让 Tailwind 报一句语焉不详的 "Missing opening"。
 * 之前删 idleModeChip 规则时就留下过一个多余的 }，直到某次冷启动才暴露。
 * 这里对每个样式文件做括号配平检查，让这类错误在测试阶段就失败。
 * — English: brace-balance guard. A stray brace in a 27k-line stylesheet only
 * surfaces as an opaque Tailwind build error, so check it directly.
 */
describe('样式文件括号配平', () => {
  /* customBackground.css 整段包在 @layer components 里，层块的闭合括号最容易
     漏写或多写（本仓库出过一次删规则留下多余 } 的事故），纳入同一守卫。
     — English: this file is wrapped in a layer block, so its braces are exactly
     the kind of slip this guard exists for. */
  const files = ['variables.css', 'base.css', 'components.css', 'animations.css', 'customBackground.css'];

  for (const file of files) {
    it(`${file} 花括号配平`, () => {
      const source = readFileSync(path.join(stylesDir, file), 'utf8');
      let depth = 0;
      let line = 1;
      let strayAt: number | null = null;
      for (const char of source) {
        if (char === '\n') line += 1;
        else if (char === '{') depth += 1;
        else if (char === '}') {
          depth -= 1;
          if (depth < 0 && strayAt === null) strayAt = line;
        }
      }
      expect({ file, strayAt }).toEqual({ file, strayAt: null });
      expect({ file, depth }).toEqual({ file, depth: 0 });
    });
  }
});