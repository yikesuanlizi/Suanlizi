/**
 * 文件用途：锁定 Suanlizi 桌面端的统一 token 层，断言 new-ui.html 原型的
 * --sl-* 变量在浅色/深色两套主题下都存在，并禁止在壳层与 token 层文件里
 * 重新引入渐变、光晕、毛玻璃（原型明文：面 纯色三级灰阶，禁渐变、禁光晕、禁毛玻璃）。
 * 另外守字号 token 阶段 3A：6 档 --nx-text-* 的取值必须精确，且已迁移的
 * 高频三区（文件树 / 输入框工具条 / 对话气泡）里不允许再出现同档位的字面 px。
 * — English: also guards the stage-3A font-size tiers: exact token values, and
 * no literal ladder px left inside the three migrated regions.
 * 业务归属：桌面客户端视觉系统的基础层守卫。
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const srcRoot = join(here, '..');

function read(...segments: string[]): string {
  return readFileSync(join(srcRoot, ...segments), 'utf-8').replace(/\r\n/g, '\n');
}

/** 与主题无关的量（圆角/阴影/动效/缓动）——原型 :root 块的全部值。 */
const SCOPELESS_TOKENS = [
  '--sl-radius-sm', '--sl-radius-md', '--sl-radius-lg',
  '--sl-shadow-pop', '--sl-shadow-float',
  '--sl-motion-fast', '--sl-motion-base', '--sl-motion-slow',
  '--sl-ease', '--sl-ease-spring',
];

/** 与主题绑定的颜色 —— 原型 light/dark 两块的全部值。 */
const COLOUR_TOKENS = [
  '--sl-canvas', '--sl-panel', '--sl-card',
  '--sl-border', '--sl-border-strong',
  '--sl-ink', '--sl-ink-muted', '--sl-ink-faint',
  '--sl-plum', '--sl-plum-soft',
  '--sl-azure', '--sl-azure-strong', '--sl-azure-soft', '--sl-azure-focus',
  '--sl-ok', '--sl-warn', '--sl-danger',
];

/** 原型里出现的具体取值，防止"变量在但值被换掉"。 */
const EXPECTED_LIGHT: Record<string, string> = {
  '--sl-canvas': '#ffffff', '--sl-panel': '#ffffff', '--sl-card': '#ffffff',
  '--sl-border': '#e4e7ec', '--sl-border-strong': '#cfd4dc',
  // 墨色三档比原型再深一档（#16181c/#5c6672/#8d97a3 → 下面这组）：
  // 用户反馈"字小、发灰、找不到重点"。字号已抬到 13/14px，墨色同步压深，
  // 正文对比度从 12.6:1 提到 15.1:1，辅助文字从 4.6:1 提到 6.6:1。
  // — English: one notch darker than the prototype's ink triple, paired with
  //   the larger font tiers; body contrast 12.6→15.1, muted 4.6→6.6.
  '--sl-ink': '#14161a', '--sl-ink-muted': '#4d5663', '--sl-ink-faint': '#78828f',
  '--sl-plum': '#6b3f86', '--sl-plum-soft': '#f3ecf8',
  '--sl-azure': '#5b8dd6', '--sl-azure-strong': '#3f6fb5', '--sl-azure-soft': '#e8f0fb',
  '--sl-ok': '#4b9b73', '--sl-warn': '#c89034', '--sl-danger': '#c25c62',
};

const EXPECTED_DARK: Record<string, string> = {
  '--sl-canvas': '#16181b', '--sl-panel': '#1b1d20', '--sl-card': '#232528',
  '--sl-border': '#33363b', '--sl-border-strong': '#454950',
  // 深色同理：辅助两档提亮，避免深底上的灰字糊成一片。
  '--sl-ink': '#edeef0', '--sl-ink-muted': '#b2b8c1', '--sl-ink-faint': '#8b929b',
  '--sl-plum': '#a882c4', '--sl-plum-soft': '#2a2431',
  '--sl-azure': '#8fb4e0', '--sl-azure-strong': '#a8c6e8', '--sl-azure-soft': '#1f2a38',
  '--sl-ok': '#6cbb92', '--sl-warn': '#d9a441', '--sl-danger': '#dd7a80',
};

describe('suanlizi token layer', () => {
  const variables = read('styles', 'variables.css');

  it('defines every scopeless token from the prototype :root block', () => {
    for (const token of SCOPELESS_TOKENS) {
      expect(variables).toContain(`${token}:`);
    }
  });

  it('keeps the prototype motion and radius values verbatim', () => {
    expect(variables).toContain('--sl-radius-sm: 6px;');
    expect(variables).toContain('--sl-radius-md: 8px;');
    expect(variables).toContain('--sl-radius-lg: 12px;');
    expect(variables).toContain('--sl-motion-fast: 120ms;');
    expect(variables).toContain('--sl-motion-base: 200ms;');
    expect(variables).toContain('--sl-motion-slow: 280ms;');
    expect(variables).toContain('--sl-ease: cubic-bezier(.2, .8, .2, 1);');
    expect(variables).toContain('--sl-ease-spring: cubic-bezier(.16, 1, .3, 1);');
    expect(variables).toContain('--sl-shadow-pop: 0 12px 32px rgb(15 23 42 / .10);');
    expect(variables).toContain('--sl-shadow-float: 0 20px 56px rgb(15 23 42 / .14);');
  });

  for (const theme of ['light', 'dark'] as const) {
    it(`binds the full colour set to data-suanlizi-theme="${theme}"`, () => {
      for (const token of COLOUR_TOKENS) {
        expect(variables).toContain(`${token}:`);
      }
      // 载体必须仍是 data-suanlizi-theme —— 不要改名成 data-theme。
      expect(variables).toContain(`html[data-suanlizi-theme='${theme}']`);
    });
  }

  it('keeps the prototype light palette values', () => {
    for (const [token, value] of Object.entries(EXPECTED_LIGHT)) {
      expect(variables).toContain(`${token}: ${value};`);
    }
  });

  it('keeps the prototype dark palette values on a neutral grey-black base', () => {
    for (const [token, value] of Object.entries(EXPECTED_DARK)) {
      expect(variables).toContain(`${token}: ${value};`);
    }
    // 深色底绝不能用蓝黑（原型：深色：中性灰黑底，绝不用蓝黑）。
    expect(EXPECTED_DARK['--sl-canvas']).toMatch(/^#1[0-9a-f]{5}$/);
  });

  it('does not introduce gradients, glows or glassmorphism in the token and base layers', () => {
    for (const file of [['styles', 'variables.css'], ['styles', 'base.css']] as const) {
      const css = read(...file);
      expect(css).not.toMatch(/linear-gradient|radial-gradient|conic-gradient/);
      expect(css).not.toContain('backdrop-filter');
      // 光晕：彩色扩散的 box-shadow 不能作为 halo 使用。
      expect(css).not.toMatch(/box-shadow:[^;]*\b\d+(px|rem)\s+0\s/);
    }
  });

  it('defines the six font-size tiers with the exact prototype values', () => {
    // 2026-12 重定标：10/11/12/13/15/17 → 11/12/13/14/16/18（整体上移一档）。
    // 起因：根字号是 13px，Tailwind 的 text-sm=0.875rem 实际渲染成 11.375px，
    // 正文比设计值小了一整档；只在旧阶梯上微调救不回来。
    // 值必须精确 —— 档位少 1px 就会让整块界面缩水，而且 token 被"看起来差不多"
    // 的值悄悄改写时，下游全部 font-size 都会跟着变、却没有任何测试报错。
    // — English: exact values; a silent 1px drift here changes every consumer.
    const TIERS: Record<string, string> = {
      '--nx-text-xs': '11px',
      '--nx-text-sm': '12px',
      '--nx-text-base': '13px',
      '--nx-text-md': '14px',
      '--nx-text-lg': '16px',
      '--nx-text-xl': '18px',
    };
    for (const [token, value] of Object.entries(TIERS)) {
      expect(variables).toContain(`${token}: ${value};`);
    }
  });

  it('keeps the migrated font-size tiers on tokens instead of literal px', () => {
    // 阶段 3A 迁移过的选择器清单：这些块的 font-size 必须继续读 token。
    // 有人图省事把 var() 改回字面 px 时，视觉结果一样、代码评审也很难看出来，
    // 但下一阶段统一调档位就会漏掉它们 —— 所以在这里逐块锁定。
    // — English: every block migrated in stage 3A must keep reading a token; a
    //   silent revert to literal px looks identical on screen and would be
    //   missed when stage 3B retunes the scale.
    const tokens = ['--nx-text-xs', '--nx-text-sm', '--nx-text-base', '--nx-text-md', '--nx-text-lg', '--nx-text-xl'];
    const literal = ['8px', '9px', '9.5px', '10px', '10.5px', '11px', '11.5px', '12px', '12.5px', '13px', '14px', '15px', '16px', '17px', '18px', '20px', '22px', '26px'];

    /** 找出文本里所有「选择器完全等于 sel」的块体。 */
    function bodiesFor(css: string, sel: string): string[] {
      const masked = css.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '));
      const bodies: string[] = [];
      const stack: { sel: string; start: number }[] = [];
      let segStart = 0;
      let paren = 0;
      for (let i = 0; i < masked.length; i += 1) {
        const ch = masked[i];
        if (ch === '(') paren += 1;
        else if (ch === ')') paren = Math.max(0, paren - 1);
        else if (ch === '{' && paren === 0) {
          stack.push({ sel: masked.slice(segStart, i).trim().replace(/\s+/g, ' '), start: i + 1 });
          segStart = i + 1;
        } else if (ch === '}' && paren === 0) {
          const top = stack.pop();
          if (top && top.sel === sel) bodies.push(masked.slice(top.start, i));
          segStart = i + 1;
        } else if (ch === ';' && paren === 0) segStart = i + 1;
      }
      return bodies;
    }

    const MIGRATED: Record<string, string[]> = {
      'styles/components.css': [
        '.appShell .agentNameButton',
        '.appShell .agentNameText',
        '.appShell .childActivityReasoning > summary::before',
        '.appShell .childActivityReasoningText',
        '.appShell .codeBlock figcaption span',
        '.appShell .codeBlock pre',
        '.appShell .commandExecBlock .toolSummaryError',
        '.appShell .commandExecCmd',
        '.appShell .commandExecExit',
        '.appShell .commandExecOutput > pre, .appShell .commandExecOutputShort',
        '.appShell .commandExecOutput > summary',
        '.appShell .commandExecPending',
        '.appShell .commandExecPreviewBtn',
        '.appShell .commandFileToken',
        '.appShell .composer .usage-strip',
        '.appShell .composer .usage-strip .usage-item b',
        '.appShell .composer .usageClose',
        '.appShell .composer textarea, .appShell .commandInputRow textarea',
        '.appShell .composerActions .dropdownOption',
        '.appShell .composerTextFileButton small',
        '.appShell .composerTextFileChip',
        '.appShell .composerTextPreview pre',
        '.appShell .composerTextPreviewHeader strong',
        '.appShell .fileMentionPalette > [role="option"]',
        '.appShell .fileMentionPalette > [role="option"] small',
        '.appShell .fileMentionPalette > [role="option"] strong',
        '.appShell .fileMentionPaletteHeader',
        '.appShell .internalItemDetails > summary',
        '.appShell .internalItemDetails pre',
        '.appShell .message.tool > pre',
        '.appShell .modelPresetSelect .dropdownButton, .appShell .modeSelect .dropdownButton, .appShell .composerActions .fileButton, .appShell .weixinBindingButton',
        '.appShell .reasoningDetails .reasoningElapsed',
        '.appShell .reasoningDetails > summary::before',
        '.appShell .reasoningDetailsBody',
        '.appShell .reasoningPreview',
        '.appShell .toolBatchDetails > summary',
        '.appShell .toolBatchPeek',
        '.appShell .toolBatchStats',
        '.appShell .toolElapsed',
        '.appShell .toolPayloadKey',
        '.appShell .toolPayloadValue',
        '.appShell .toolSummaryStatus',
        '.appShell .turnAgentAction',
        '.appShell .turnAgentFailedBadge',
        '.appShell .turnAgentRemoteTrail',
        '.appShell .turnPreparingIndicator',
        '.appShell .turnRailTooltipLabel',
        '.appShell .turnRailTooltipText',
        '.appShell .usage-item b',
        '.appShell :is(.message.error, .assistantTurnError, .childActivityError)',
        '.appShell :is(.message.error, .assistantTurnError, .childActivityError) .errorNoticeRaw',
        '.appShell :is(.message.tool, .message.inlineTool) > summary',
        '.childActivityReasoning > summary',
        '.childActivityReasoningText',
        '.toolItemActionButton',
        '.toolItemFilePathLabel',
        '.workspaceFileTabButton',
        '.workspacePreview .workspaceMarkdownPreview, .appShell.theme-light .workspaceMarkdownPreview',
        '.workspacePreviewFileName',
        '.message',
        '.messageBlock.agent > .message.agent',
        '.persistedAttachmentStrip span',
        '.workspaceFileSearch',
      ],
      'components/composerBar.css': [
        '.appShell .composerBottom .fileButton.chip, .appShell .composerBottom .remoteAssistantPicker button, .appShell .composerBottom .commandChip, .appShell .composerBottom .memoryChip, .appShell .composerBottom .remoteAssistantPicker button',
        '.appShell .composerBottom .modelThinkingCapsule',
        '.appShell .composerBottom .modelThinkingCapsule .dropdownButton, .appShell .composerBottom .modelThinkingCapsule .dropdownButton:hover',
        '.appShell .composerBottom .modelThinkingSelect .dropdownButton',
        '.appShell .composerBottom .permissionSelect .dropdownButton',
        '.appShell .composerBottom .permissionSelect.chip--perm > .dropdownButton',
        '.appShell .composerInner textarea',
      ],
      'components/transcriptVisual.css': [
        '.appShell .agentTurnRail .agentMeta',
        '.appShell .agentTurnRail .agentName',
        '.appShell .assistantTurnText, .appShell .message.agent .markdownMessageText',
        '.appShell .message.agent, .appShell .assistantTurnBubble',
        '.appShell .message.user',
        '.appShell .messageActions',
        '.appShell .messageTimestamp',
        '.appShell .reasoningDetails .reasoningElapsed',
        '.appShell .reasoningDetails > summary',
        '.appShell .reasoningDetails > summary > .reasoningTitle',
        '.appShell .toolSummaryError',
        '.appShell .toolSummaryMeta, .appShell .toolElapsed',
        '.appShell .toolSummaryStatus',
        '.appShell .toolSummaryValue',
        '.appShell .turnPreparingBlock',
        '.appShell :is(.message.error, .assistantTurnError, .childActivityError) .errorNoticeToggle',
      ],
      'components/settings/trackCVisual.css': [
        '.appShell .message.agent',
        '.appShell .message.agent .markdownMessageText',
        '.appShell .message.error',
        '.appShell .message.tool .toolSummaryValue, .appShell .message.tool .toolSummaryMeta, .appShell .message.tool .toolSummaryStatus, .appShell .message.tool .toolElapsed',
        '.appShell .message.user',
        '.appShell .reasoningDetailsBody, .appShell .toolBatchItems',
      ],
    };

    for (const [file, selectors] of Object.entries(MIGRATED)) {
      const css = read(file);
      for (const selector of selectors) {
        const bodies = bodiesFor(css, selector);
        expect(bodies.length, `${file} 里找不到选择器块：${selector}`).toBeGreaterThan(0);
        const usesToken = bodies.some((body) => tokens.some((token) => body.includes(`font-size: var(${token})`)));
        expect(usesToken, `${file} :: ${selector} 的 font-size 没有读 token`).toBe(true);
        const backToLiteral = bodies.find((body) => literal.some((px) => body.includes(`font-size: ${px};`)));
        expect(backToLiteral, `${file} :: ${selector} 又出现了字面 px 字号`).toBeUndefined();
      }
    }
  });
});

describe('suanlizi app shell', () => {
  const base = read('styles', 'base.css');
  const variables = read('styles', 'variables.css');

  it('pins the shell grid to the prototype geometry', () => {
    expect(base).toContain('main.appShell {');
    expect(base).toContain('grid-template-columns: 236px minmax(0, 1fr);');
    // 缺了 grid-template-rows 行高会隐式 auto 并撑破视口，这是真实回归点。
    expect(base).toContain('grid-template-rows: minmax(0, 1fr);');
    expect(base).toContain('main.appShell.sidebarCollapsed {');
    expect(base).toContain('grid-template-columns: 58px minmax(0, 1fr);');
  });

  it('keeps the prototype body typography on the root element', () => {
    expect(base).toContain('font-size: 13px;');
    // 字体族已收敛到 token 层（variables.css 的 --nx-font-ui），base.css 只引用变量。
    // 此前这里断言的是被内联在 base.css 里的字体栈字面量 —— 字体族 token 化之后
    // 断言就再也没通过过（HEAD 上即如此），修成断言真正的实现链路：根元素读变量、
    // 变量里是原型那套字体栈。字体栈本身仍逐字锁定，不许被换成别的字面。
    // — English: the stack now lives in a token; assert the real chain (root reads
    //   the variable, the variable holds the prototype stack) instead of the old
    //   inline literal, which had not passed since the token layer landed.
    expect(base).toContain('font-family: var(--nx-font-ui);');
    expect(variables).toContain('"Microsoft YaHei UI", "Segoe UI", ui-sans-serif, system-ui, -apple-system');
  });

  it('paints <html> from the token layer instead of a hard-coded grey', () => {
    expect(base).toContain('background: var(--sl-canvas);');
    expect(base).toContain('color: var(--sl-ink);');
  });

  it('uses the prototype scrollbar geometry', () => {
    expect(base).toContain('*::-webkit-scrollbar {');
    expect(base).toContain('width: 8px;');
    expect(base).toContain('border: 2px solid transparent;');
    expect(base).toContain('border-radius: 999px;');
    expect(base).toContain('background: var(--sl-border-strong);');
    expect(base).toContain('background-clip: padding-box;');
  });
});
