import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const RIGHT_PANE = readFileSync(new URL('../rightPaneVisual.css', import.meta.url), 'utf8');
const TRANSCRIPT = readFileSync(new URL('../transcriptVisual.css', import.meta.url), 'utf8');
const ANIMATIONS = readFileSync(new URL('../../styles/animations.css', import.meta.url), 'utf8');

describe('活动栏卡片', () => {
  it('keeps the prototype inner padding on the run card body', () => {
    // 原型 .cardBody（new-ui.html:957）：`padding:9px 10px`。
    // 实测算出 padding 0px —— Tailwind 基础层的 `*{padding:0}` 压过了
    // 未标注 !important 的声明，于是「状态/阶段」贴死左边缘、
    // 进度条贴死卡片底边与左右两侧。必须带 !important。
    expect(RIGHT_PANE).toMatch(/\.liveActivityRunBody\s*\{[^}]*padding: 9px 10px !important;/s);
    expect(RIGHT_PANE).toMatch(/\.liveActivityKv\s*\{[^}]*grid-template-columns: 64px minmax\(0, 1fr\) !important;/s);
    // 进度条保持原型的 5px，不跟着改薄。
    expect(RIGHT_PANE).toMatch(/\.liveActivityBar\s*\{[^}]*height: 5px !important;/s);
  });
});

describe('助手正文', () => {
  it('staggers an entrance across body blocks without touching spacing', () => {
    // 用户反馈正文枯燥；先前那版加在思维链（.reasoningDetailsBody）上，
    // 位置搞错了，且用户明确否定「加上下间距」的做法。
    expect(TRANSCRIPT).not.toContain('reasoningParaIn');
    expect(ANIMATIONS).toContain('@keyframes assistantTextBlockIn');
    // 流式代码块不重播入场动画，正文块才错开淡入。

    expect(TRANSCRIPT).toMatch(/\.assistantTurnText > \.markdownMessageText > p,[\s\S]*?animation: assistantTextBlockIn/);
    // 段落、列表、引用、代码块、表格都参与错开入场。
    expect(TRANSCRIPT).toMatch(/\.assistantTurnText > p,\s*\n[\s\S]*?\.assistantTurnText > table\s*\{[^}]*animation: assistantTextBlockIn/s);
    expect(TRANSCRIPT).toMatch(/nth-child\(2\)\s*\{ animation-delay: 105ms; \}/);
    expect(TRANSCRIPT).toMatch(/nth-child\(n \+ 9\)\s*\{ animation-delay: 420ms; \}/);
    // 代码块走独立曲线，与正文段落区分。
    expect(TRANSCRIPT).toMatch(/\.assistantTurnText > pre\s*\{\s*animation: none;/);
    // 排版不受动画影响：不得写 margin / padding / line-height。
    const block = TRANSCRIPT.match(/\.assistantTurnText > table\s*\{[^}]*animation: assistantTextBlockIn[^}]*\}/)?.[0] ?? '';
    expect(block).not.toBe('');
    expect(TRANSCRIPT).toContain('.assistantTurnText > .markdownMessageText > *');
    expect(block).not.toMatch(/margin|padding|line-height/);

    expect(TRANSCRIPT).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.assistantTurnText,[\s\S]*?animation: none;/);
  });
});