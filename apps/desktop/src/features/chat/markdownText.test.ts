import { describe, expect, it } from 'vitest';
import { FILE_REFERENCE_SCHEME, linkifyFileReferences, normalizeMarkdownForDisplay, parseFileReference } from './markdownText.js';

describe('normalizeMarkdownForDisplay', () => {
  it('adds block spacing around markdown tables emitted next to paragraphs', () => {
    const normalized = normalizeMarkdownForDisplay([
      '文档缺失:',
      '| 知识类型 | 时效特征 | 当前文档缺失 |',
      '|---|---|---|',
      '| **MEL/CDL** | 经常更新 | 未说明版本 |',
      '**建议配置:** 增加版本字段。',
    ].join('\n'));

    expect(normalized).toContain('文档缺失:\n\n| 知识类型 | 时效特征 | 当前文档缺失 |');
    expect(normalized).toContain('| **MEL/CDL** | 经常更新 | 未说明版本 |\n\n**建议配置:** 增加版本字段。');
  });

  it('keeps fenced code blocks byte-for-byte unchanged', () => {
    const code = [
      '说明:',
      '```md',
      '| not | a rendered table |',
      '|---|---|',
      '```',
      '结论',
    ].join('\n');

    expect(normalizeMarkdownForDisplay(code)).toBe(code);
  });

  it('hides provider think tags in normal message text but preserves code blocks', () => {
    expect(normalizeMarkdownForDisplay('<think>内部思考</think>最终答案')).toBe('最终答案');
    const code = '```xml\n<think>keep this example</think>\n```';
    expect(normalizeMarkdownForDisplay(code)).toBe(code);
  });
});

describe('file reference linkification', () => {
  it('turns inline-code workspace paths into file-reference links', () => {
    const linked = linkifyFileReferences('改好了 `packages/runtime/src/agent.ts:42`，别处没动。');
    expect(linked).toContain(`[packages/runtime/src/agent.ts:42](${FILE_REFERENCE_SCHEME}${encodeURIComponent('packages/runtime/src/agent.ts')})`);
  });

  it('keeps fenced code, URLs and bare filenames untouched', () => {
    const fenced = ['说明', '```ts', "const p = 'packages/runtime/src/agent.ts';", '```'].join('\n');
    expect(linkifyFileReferences(fenced)).toBe(fenced);
    expect(linkifyFileReferences('`https://example.com/a.ts`')).toBe('`https://example.com/a.ts`');
    expect(linkifyFileReferences('`App.tsx`')).toBe('`App.tsx`');
    expect(linkifyFileReferences('`npm run build`')).toBe('`npm run build`');
  });

  it('parses line numbers and Windows paths', () => {
    expect(parseFileReference('D:\\nexus\\apps\\desktop\\src\\App.tsx:120')).toEqual({
      path: 'D:\\nexus\\apps\\desktop\\src\\App.tsx',
      line: 120,
    });
    expect(parseFileReference('apps/desktop/src/App.tsx')).toEqual({ path: 'apps/desktop/src/App.tsx' });
  });
});
