import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AssistantTurnView, ItemView, TurnPreparingIndicator, collectTurnProcessRuns, resolveElapsedMs, sanitizeAgentMessageTextForDisplay, summarizeToolItem, terminalTimestampForItem } from './ItemView.js';
import { readAppStyles } from '../styles/readStyleChain.js';

const here = dirname(fileURLToPath(import.meta.url));

it('keeps transcript errors visible instead of applying the dismiss animation', () => {
  const styles = readAppStyles();
  // 错误是可追溯状态：只保留样式和折叠详情，不再挂自动淡出动画。
  // — English: errors stay visible; only the notice shell and raw-detail toggle remain.
  expect(styles).not.toMatch(/animation:\s*suanliziErrorNoticeDismiss/);
  expect(styles).toContain('.appShell :is(.message.error, .assistantTurnError, .childActivityError) {');
  expect(styles).toContain('background: var(--nx-chat-field) !important;');
});

describe('agent message avatars', () => {
  it('renders the Suanlizi robot mood avatar for assistant history and streaming turns', () => {
    const source = readFileSync(join(here, 'ItemView.tsx'), 'utf-8');

    expect(source).toContain('messageAgentAvatar');
    expect(source).toContain('<RobotMoodIcon variant={moodVariant} />');
    // 进行中不再播放 working/thinking 头像动画（流式输出旁已有 StreamingOutputIcon），
    // 避免同一气泡两个"思考"动画重复。
    // — English: in-progress avatars are static now (the StreamingOutputIcon is
    //   the single thinking indicator) — no duplicate animations in one bubble.
    expect(source).toContain("if (item.status === 'in_progress') return 'idle';");
  });

  it('renders the working icon inline on the active streaming output line', () => {
    const source = readFileSync(join(here, 'ItemView.tsx'), 'utf-8');
    const styles = readAppStyles();

    expect(source).toContain('showStreamingOutputIcon');
    expect(source).toContain('function StreamingOutputIcon()');
    expect(source).toContain('streamingOutputIcon');
    expect(source).toContain('M18 62 L8 66');
    expect(source).toContain('values="84; 115; 115"');
    expect(source).toContain('from="0 82 82" to="360 82 82"');
    expect(source).toContain("item.id === streamingAgentItemId");
    expect(styles).toContain('.streamingOutputLine');
    expect(styles).toContain('grid-template-columns: 34px minmax(0, 1fr);');
  });

  it('renders user messages with the configured user avatar on the right side', () => {
    const source = readFileSync(join(here, 'ItemView.tsx'), 'utf-8');
    const styles = readAppStyles();

    expect(source).toContain('messageUserAvatar');
    expect(source).toContain('<UserAvatar avatarId={userAvatarId} customDataUrl={customUserAvatarDataUrl} size="sm" />');
    expect(styles).toContain('.messageBlock.user > .messageUserAvatar');
    const avatarRule = styles.slice(styles.indexOf('.messageBlock.user > .messageUserAvatar'));
    expect(avatarRule).toContain('grid-column: 2;');
    expect(avatarRule).toContain('width: 38px;');
  });
});

describe('tool item summaries', () => {
  it('shows the searched content for search_content calls', () => {
    const summary = summarizeToolItem({
      id: 'tool-1',
      type: 'tool_call',
      toolName: 'search_content',
      arguments: { pattern: '工具调用', path: 'apps/web' },
      status: 'completed',
    }, 'zh');

    expect(summary.name).toBe('search_content');
    expect(summary.value).toBe('工具调用');
    expect(summary.meta).toBe('apps/web');
  });

  it('shows the file path for read_file calls', () => {
    const summary = summarizeToolItem({
      id: 'tool-2',
      type: 'tool_call',
      toolName: 'read_file',
      arguments: { filePath: 'apps/web/src/main.tsx', offset: 10 },
      status: 'completed',
    }, 'zh');

    expect(summary.name).toBe('read_file');
    expect(summary.value).toBe('apps/web/src/main.tsx');
    expect(summary.meta).toBe('offset 10');
  });

  it('uses the command text for command execution rows', () => {
    const summary = summarizeToolItem({
      id: 'cmd-1',
      type: 'command_execution',
      command: 'npm test',
      status: 'completed',
    }, 'zh');

    expect(summary.name).toBe('shell_command');
    expect(summary.value).toBe('npm test');
  });
});

describe('message markdown rendering', () => {
  it('renders markdown tables and emphasis in assistant messages', () => {
    const html = renderToStaticMarkup(
      React.createElement(ItemView, {
        item: {
          id: 'agent-1',
          type: 'agent_message',
          text: [
            '文档缺失:',
            '| 知识类型 | 时效特征 | 当前文档缺失 |',
            '|---|---|---|',
            '| **MEL/CDL** | 经常更新 | 未说明版本 |',
          ].join('\n'),
          status: 'completed',
        },
        locale: 'zh',
      }),
    );

    expect(html).toContain('<table>');
    expect(html).toContain('<strong>MEL/CDL</strong>');
    expect(html).not.toContain('|---|---|---|');
  });

  it('keeps assistant markdown emphasis on the base text color', () => {
    const styles = readAppStyles();
    const paleMessageStrongRule = styles.indexOf('.message summary,\n  .message strong,');
    const readableMarkdownStrongRule = styles.indexOf('.message.agent .markdownMessageText :where(strong, b)');

    expect(paleMessageStrongRule).toBeGreaterThan(-1);
    expect(readableMarkdownStrongRule).toBeGreaterThan(paleMessageStrongRule);
    expect(styles).toMatch(/\.message\.agent \.markdownMessageText :where\(strong, b\)\s*\{\s*color: var\(--sl-ink\);\s*\}/);
  });
});

describe('message action visibility', () => {
  it('renders a compact preparing marker before the first streamed event', () => {
    const html = renderToStaticMarkup(React.createElement(TurnPreparingIndicator, { locale: 'zh' }));
    expect(html).toContain('role="status"');
    expect(html).toContain('正在准备回复');
    expect(html).toContain('turnPreparingDots');
  });

  it('keeps the live tool batch open while collapsing each running tool row', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-running',
          status: 'running',
          items: [
            { id: 'reasoning-running', type: 'reasoning', turnId: 'turn-running', text: '正在思考', status: 'completed' },
            { id: 'tool-previous', type: 'tool_call', turnId: 'turn-running', toolName: 'list_files', arguments: {}, status: 'in_progress' },
            { id: 'tool-running', type: 'tool_call', turnId: 'turn-running', toolName: 'read_file', arguments: {}, status: 'in_progress' },
          ],
        },
        locale: 'zh',
      }),
    );
    expect(html).toMatch(/<details class="toolBatchDetails"[^>]*open=""/);
    expect(html.match(/<details class="message tool inlineTool"[^>]*open=""/g) ?? []).toHaveLength(0);
    expect(html).toContain('正在执行');
  });


  it('keeps a streaming reasoning block collapsed while showing its status', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-reasoning-running',
          status: 'running',
          items: [
            { id: 'reasoning-streaming', type: 'reasoning', turnId: 'turn-reasoning-running', text: '正在思考', timestamp: '2026-08-23T00:00:00.000Z' },
          ],
        },
        locale: 'zh',
      }),
    );

    expect(html).toContain('data-running="true"');
    expect(html).toMatch(/<details class="reasoningDetails"[^>]*data-running="true"[^>]*>/);
    expect(html).not.toMatch(/<details class="reasoningDetails"[^>]*open=""/);
    expect(html).toContain('<span class="reasoningTitle">思考中</span>');
    expect(html).not.toContain('正在思考');
  });

  it('keeps a live tool batch open while any child is still running', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-tool-running',
          status: 'running',
          items: [
            { id: 'tool-active', type: 'tool_call', turnId: 'turn-tool-running', toolName: 'web_search', arguments: {}, status: 'in_progress' },
          ],
        },
        locale: 'zh',
      }),
    );

    expect(html).toMatch(/<details class="toolBatchDetails"[^>]*open=""/);
  });

  it('keeps reasoning output collapsed instead of rendering its raw item payload', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-reasoning',
          completedAt: '2026-08-23T00:00:03.000Z',
          items: [
            { id: 'reasoning-1', type: 'reasoning', turnId: 'turn-reasoning', text: '内部推理文本', status: 'completed', timestamp: '2026-08-23T00:00:00.000Z' },
          ],
        },
        locale: 'zh',
      }),
    );

    expect(html).toContain('<details class="reasoningDetails">');
    // 折叠标题由 CSS/组件显示为思考语义；summary 内容为思考时长（思考 Ns）。
    // 原始推理只在用户手动展开后才渲染，默认 HTML 不携带正文。
    // — English: the fold carries the thinking-time span; raw reasoning is
    //   rendered only after a manual expand.
    expect(html).toContain('reasoningElapsed');
    expect(html).toContain('思考 ');
    expect(html).not.toContain('内部推理文本');
    expect(html).not.toContain('&quot;type&quot;:&quot;reasoning&quot;');
  });

  // ── 过程组：连续的思考 / 工具在没有正文时隔开时合成一行 ──
  const doneReasoning = (id: string, offsetMs = 0) => ({
    id, type: 'reasoning', turnId: 'turn-process', text: `推理 ${id}`, status: 'completed',
    timestamp: new Date(Date.parse('2026-08-23T00:00:00.000Z') + offsetMs).toISOString(),
  });
  const doneTool = (id: string, toolName: string) => ({
    id, type: 'tool_call', turnId: 'turn-process', toolName, arguments: {}, status: 'completed',
  });

  it('folds a run of reasoning and tool blocks without body text into one process group', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-process',
          completedAt: '2026-08-23T00:00:40.000Z',
          items: [
            doneReasoning('r1'),
            doneTool('t1', 'read_file'),
            doneReasoning('r2', 12000),
            doneReasoning('r3', 20000),
          ],
        },
        locale: 'zh',
      }),
    );

    expect(html.match(/<details class="turnProcessGroup"/g) ?? []).toHaveLength(1);
    // 组内的 <details> 原样保留：3 段思考 + 1 个工具批，顺序不变。
    expect(html.match(/<details class="reasoningDetails"/g) ?? []).toHaveLength(3);
    expect(html.match(/<details class="toolBatchDetails"/g) ?? []).toHaveLength(1);
    const reasoningIndexes = [...html.matchAll(/<details class="reasoningDetails"/g)].map((match) => match.index ?? -1);
    const batchIndex = html.indexOf('<details class="toolBatchDetails"');
    expect(reasoningIndexes[0]).toBeLessThan(batchIndex);
    expect(batchIndex).toBeLessThan(reasoningIndexes[1]);
    expect(reasoningIndexes[1]).toBeLessThan(reasoningIndexes[2]);
    // 摘要行：一行汇总，不再逐块出现「思考过程」标题。
    expect(html).toContain('<strong class="pgTitle">过程</strong>');
    expect(html).toContain('思考 3 段');
    expect(html).toContain('工具 1 次');
    // 回合结束：整组收起。
    expect(html).not.toMatch(/<details class="turnProcessGroup"[^>]*open=""/);
  });

  it('ends a process group where body text starts and starts a new one after it', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-process-split',
          items: [
            doneReasoning('r1'),
            doneTool('t1', 'read_file'),
            { id: 'a1', type: 'agent_message', turnId: 'turn-process-split', text: '正文', status: 'completed', timestamp: '2026-08-23T00:00:10.000Z' },
            doneReasoning('r2', 11000),
            doneReasoning('r3', 15000),
          ],
        },
        locale: 'zh',
      }),
    );

    expect(html.match(/<details class="turnProcessGroup"/g) ?? []).toHaveLength(2);
    const firstGroup = html.indexOf('<details class="turnProcessGroup"');
    const bodyText = html.indexOf('正文');
    const secondGroup = html.indexOf('<details class="turnProcessGroup"', firstGroup + 1);
    expect(firstGroup).toBeLessThan(bodyText);
    expect(bodyText).toBeLessThan(secondGroup);
    // 第一段的耗时止于正文开始（10s），不借用回合末尾时间。
    expect(html).toContain('<span class="pgElapsed">10s</span>');
  });

  it('keeps a live process group open and shows that it is in progress', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-process-live',
          status: 'running',
          items: [
            { ...doneReasoning('r1'), status: 'in_progress' },
            { ...doneTool('t1', 'read_file'), status: 'in_progress' },
          ],
        },
        locale: 'zh',
      }),
    );

    expect(html).toMatch(/<details class="turnProcessGroup"[^>]*data-live="true"[^>]*open=""/);
    expect(html).toContain('<strong class="pgTitle">正在进行</strong>');
    expect(html).toContain('思考 1 段');
    expect(html).toContain('工具 1 次');
  });

  it('leaves a lone tool batch ungrouped because it is already a single box', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-process-tools-only',
          items: [doneTool('t1', 'read_file'), doneTool('t2', 'list_files')],
        },
        locale: 'zh',
      }),
    );

    expect(html).not.toContain('turnProcessGroup');
    expect(html.match(/<details class="toolBatchDetails"/g) ?? []).toHaveLength(1);
  });

  it('only groups process runs that render as two or more blocks', () => {
    const tool = (id: string) => ({ id, type: 'tool_call', turnId: 't', toolName: 'read_file', arguments: {}, status: 'completed' });
    const reasoning = (id: string) => ({ id, type: 'reasoning', turnId: 't', text: '推理', status: 'completed' });
    const message = { id: 'a', type: 'agent_message', turnId: 't', text: '正文', status: 'completed' };

    // 只有一个工具批：不成组。
    expect(collectTurnProcessRuns([tool('t1'), tool('t2')])).toEqual([]);
    expect(collectTurnProcessRuns([tool('t1')])).toEqual([]);
    // 思考 + 工具批：两个块，成组。
    expect(collectTurnProcessRuns([reasoning('r1'), tool('t1')])).toEqual([{ start: 0, end: 2 }]);
    expect(collectTurnProcessRuns([tool('t1'), reasoning('r1')])).toEqual([{ start: 0, end: 2 }]);
    // 正文是边界：两侧各成一段。
    expect(collectTurnProcessRuns([reasoning('r1'), tool('t1'), message, reasoning('r2'), reasoning('r3')]))
      .toEqual([{ start: 0, end: 2 }, { start: 3, end: 5 }]);
    expect(collectTurnProcessRuns([message])).toEqual([]);
    expect(collectTurnProcessRuns([])).toEqual([]);

    // 真实数据回归：模型在思考之后、调工具之前会先吐一个 text 为空的 agent_message。
    // 它渲染为 null，不是正文的边界 —— 否则一轮会被切成 6 段、后面又跟一列方框。
    const silentMessage = { id: 'silent', type: 'agent_message', turnId: 't', text: '', status: 'completed' };
    expect(collectTurnProcessRuns([reasoning('r1'), silentMessage, tool('t1'), reasoning('r2'), silentMessage, tool('t2'), reasoning('r3')]))
      .toEqual([{ start: 0, end: 7 }]);
    // 只有空白字符的正文同样不算边界。
    expect(collectTurnProcessRuns([reasoning('r1'), { ...silentMessage, text: '  \n' }, tool('t1')])).toEqual([{ start: 0, end: 3 }]);
    // 有内容的正文仍然是边界。
    expect(collectTurnProcessRuns([reasoning('r1'), message, tool('t1'), reasoning('r2')])).toEqual([{ start: 2, end: 4 }]);
  });

  it('renders one process group for a real turn with empty agent messages between reasoning and tools', () => {
    const silent = (id: string) => ({ id, type: 'agent_message', turnId: 'turn-real', text: '', status: 'completed' });
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-real',
          completedAt: '2026-08-23T00:01:00.000Z',
          items: [
            doneReasoning('r1'),
            silent('s1'),
            doneTool('t1', 'shell_command'),
            doneReasoning('r2', 12000),
            silent('s2'),
            doneTool('t2', 'shell_command'),
            doneReasoning('r3', 24000),
          ],
        },
        locale: 'zh',
      }),
    );

    expect(html.match(/<details class="turnProcessGroup"/g) ?? []).toHaveLength(1);
    expect(html.match(/<details class="reasoningDetails"/g) ?? []).toHaveLength(3);
    // 组外不能再有落单的思考方框：全部思考节点都在组内。
    const groupHtml = html.slice(html.indexOf('<details class="turnProcessGroup"'), html.lastIndexOf('</details>') + 10);
    expect(groupHtml.match(/<details class="reasoningDetails"/g) ?? []).toHaveLength(3);
    expect(html).toContain('思考 3 段');
    expect(html).toContain('工具 2 次');
  });

  it('lets the whole reasoning summary row toggle, not only the THINK label', () => {
    const styles = readAppStyles();
    const marker = '/* Chromium 在 flex summary 上只把点击算在 summary 自身（::before 的 THINK）。';
    const start = styles.lastIndexOf(marker);
    const rule = styles.slice(start, styles.indexOf('/* Keep the chat name', start));

    expect(start).toBeGreaterThan(-1);
    expect(rule).toContain('justify-content: flex-start');
    expect(rule).toContain('width: auto');
    expect(rule).not.toContain('width: 100%');
    expect(rule).toContain('pointer-events: none');
    expect(rule).toContain('padding-right: 12px');
  });

  it('shows timestamp and copy actions for error-only assistant turns', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-error',
          items: [
            { id: 'err-1', type: 'error', turnId: 'turn-error', message: 'OpenAI gateway error (401)', status: 'failed' },
          ],
        },
        locale: 'zh',
      }),
    );

    expect(html).toContain('模型服务未授权');
    expect(html).not.toContain('OpenAI gateway error (401)');
    expect(html).toContain('messageActions');
    expect(html).toContain('messageTimestamp');
    expect(html).toContain('aria-label="复制"');
  });

  it('only renders rollback on a user message when explicitly allowed', () => {
    const baseItem = { id: 'u1', type: 'user_message', turnId: 'turn-1', text: '你好', status: 'completed' };
    const hidden = renderToStaticMarkup(
      React.createElement(ItemView, { item: baseItem, locale: 'zh', canRollback: false }),
    );
    const visible = renderToStaticMarkup(
      React.createElement(ItemView, { item: baseItem, locale: 'zh', canRollback: true }),
    );

    expect(hidden).not.toContain('回退到这里');
    expect(visible).toContain('回退到这里');
  });

  it('renders regenerate only for the latest assistant turn when allowed', () => {
    const group = {
      turnId: 'turn-1',
      items: [{ id: 'a1', type: 'agent_message', turnId: 'turn-1', text: '回答', status: 'completed' }],
    };
    const hidden = renderToStaticMarkup(
      React.createElement(AssistantTurnView, { group, locale: 'zh', canRegenerate: false }),
    );
    const visible = renderToStaticMarkup(
      React.createElement(AssistantTurnView, { group, locale: 'zh', canRegenerate: true }),
    );

    expect(hidden).not.toContain('重新回答');
    expect(visible).toContain('重新回答');
  });

  it('freezes terminal reasoning duration at a known same-turn endpoint', () => {
    const reasoning = { id: 'r1', type: 'reasoning', turnId: 't1', text: '思考', status: 'completed', timestamp: '2026-08-23T00:00:00.000Z' } as const;
    const nextItem = { id: 'a1', type: 'agent_message', turnId: 't1', text: '完成', status: 'completed', timestamp: '2026-08-23T00:00:04.000Z' } as const;
    expect(terminalTimestampForItem(reasoning as never, [reasoning as never, nextItem as never], null, nextItem.timestamp)).toBe(nextItem.timestamp);
    expect(resolveElapsedMs(reasoning.timestamp, nextItem.timestamp)).toBe(4000);
  });

  it('does not invent a terminal duration when the endpoint is missing', () => {
    expect(resolveElapsedMs('2020-01-01T00:00:00.000Z')).toBeNull();
    const html = renderToStaticMarkup(
      React.createElement(ItemView, {
        item: { id: 'r-missing-end', type: 'reasoning', turnId: 't1', text: '历史思考', status: 'completed', timestamp: '2020-01-01T00:00:00.000Z' },
        locale: 'zh',
      }),
    );
    expect(html).not.toContain('reasoningElapsed');
  });
});

describe('reasoning live summary and active detection', () => {
  it('keeps multi-paragraph reasoning out of the collapsed streaming header', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-live',
          status: 'running',
          items: [
            {
              id: 'r-live',
              type: 'reasoning',
              turnId: 'turn-live',
              status: 'in_progress',
              timestamp: '2026-08-23T00:00:00.000Z',
              text: '第一段已完成\n\n**第二段结论** [ref](http://x) => y[0]\n正在写',
            },
          ],
        },
        locale: 'zh',
      }),
    );

    expect(html).toContain('data-running="true"');
    expect(html).toContain('<span class="reasoningTitle">思考中</span>');
    expect(html).not.toContain('reasoningPreview');
    expect(html).not.toContain('第二段结论');
  });

  it('hides the live summary once reasoning stops', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-done',
          completedAt: '2026-08-23T00:00:06.000Z',
          items: [
            {
              id: 'r-done',
              type: 'reasoning',
              turnId: 'turn-done',
              status: 'completed',
              timestamp: '2026-08-23T00:00:00.000Z',
              text: '结论先行\n\n细节',
            },
          ],
        },
        locale: 'zh',
      }),
    );

    expect(html).toContain('<details class="reasoningDetails">');
    expect(html).not.toContain('reasoningPreview');
    expect(html).toContain('reasoningElapsed');
  });

  it('stops treating an old status-less reasoning block as the active one', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-stale',
          status: 'running',
          items: [
            { id: 'r-stale', type: 'reasoning', turnId: 'turn-stale', timestamp: '2026-08-23T00:00:00.000Z', text: '旧思考\n\n旧摘要' },
            { id: 'a1', type: 'agent_message', turnId: 'turn-stale', text: '已回答', status: 'completed' },
          ],
        },
        locale: 'zh',
      }),
    );

    expect(html).not.toContain('data-running="true"');
    expect(html).not.toContain('reasoningPreview');
  });

  it('falls back to the turn completion time for a terminal duration', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-fallback',
          completedAt: '2026-08-23T00:00:05.000Z',
          items: [
            { id: 'r1', type: 'reasoning', turnId: 'turn-fallback', status: 'completed', timestamp: '2026-08-23T00:00:00.000Z', text: '思考' },
          ],
        },
        locale: 'zh',
      }),
    );

    expect(html).toContain('思考 5s');
  });
});

describe('assistant turn file summary', () => {
  it('renders read and changed files after assistant turn content', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-1',
          items: [
            { id: 'a1', type: 'agent_message', turnId: 'turn-1', text: '完成', status: 'completed' },
            { id: 'r1', type: 'tool_call', turnId: 'turn-1', toolName: 'read_file', arguments: { filePath: 'apps/web/src/main.tsx' }, result: { path: 'E:\\langchain\\Suanlizi\\apps\\web\\src\\main.tsx' }, status: 'completed' },
            { id: 'c1', type: 'file_change', turnId: 'turn-1', changes: [{ path: 'apps/web/src/components/ItemView.tsx', kind: 'update', addedLines: 4, removedLines: 1 }], status: 'completed' },
          ],
        },
        locale: 'zh',
        workspaceRoot: 'E:\\langchain\\Suanlizi',
      }),
    );

    expect(html).toContain('阅读文件');
    expect(html).toContain('修改文件');
    expect(html).toContain('E:\\langchain\\Suanlizi\\apps\\web\\src\\main.tsx');
    expect(html).toContain('+4');
    expect(html).toContain('-1');
  });

  it('hides involved files while the turn is still streaming and shows them after completion', () => {
    const live = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-live',
          status: 'running',
          items: [
            { id: 'a1', type: 'agent_message', turnId: 'turn-live', text: '正在修改', status: 'in_progress' },
            { id: 'c1', type: 'file_change', turnId: 'turn-live', changes: [{ path: 'apps/web/src/components/ItemView.tsx', kind: 'update', addedLines: 4, removedLines: 1 }], status: 'completed' },
          ],
        },
        locale: 'zh',
      }),
    );
    expect(live).not.toContain('turnFileSummary');

    const done = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-live',
          status: 'completed',
          items: [
            { id: 'a1', type: 'agent_message', turnId: 'turn-live', text: '修改完成', status: 'completed' },
            { id: 'c1', type: 'file_change', turnId: 'turn-live', changes: [{ path: 'apps/web/src/components/ItemView.tsx', kind: 'update', addedLines: 4, removedLines: 1 }], status: 'completed' },
          ],
        },
        locale: 'zh',
      }),
    );
    expect(done).toContain('涉及文件');
  });

  it('renders involved files as preview buttons when preview is available', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-1',
          items: [
            { id: 'a1', type: 'agent_message', turnId: 'turn-1', text: '完成', status: 'completed' },
            { id: 'r1', type: 'tool_call', turnId: 'turn-1', toolName: 'read_file', arguments: { filePath: 'apps/web/src/main.tsx' }, result: { path: 'E:\\langchain\\Suanlizi\\apps\\web\\src\\main.tsx' }, status: 'completed' },
          ],
        },
        locale: 'zh',
        onPreviewFile: () => undefined,
        workspaceRoot: 'E:\\langchain\\Suanlizi',
      }),
    );

    expect(html).toContain('class="turnFileSummaryPath"');
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-label="预览文件 E:\\langchain\\Suanlizi\\apps\\web\\src\\main.tsx"');
  });

  it('keeps involved file summary text on neutral readable colors', () => {
    const styles = readAppStyles();
    const paleMessageStrongRule = styles.indexOf('.message summary,\n  .message strong,');
    const readableHeaderRule = styles.indexOf('.message.agent .turnFileSummaryHeader :where(strong, span)');

    expect(paleMessageStrongRule).toBeGreaterThan(-1);
    expect(readableHeaderRule).toBeGreaterThan(paleMessageStrongRule);
    expect(styles).toMatch(/\.message\.agent \.turnFileSummaryHeader :where\(strong, span\)\s*\{\s*color: var\(--sl-ink\);\s*\}/);
    expect(styles).toMatch(/\.message\.agent \.turnFileSummaryPath\s*\{[\s\S]*?color: var\(--sl-ink\);/);
  });
});

describe('assistant turn agent rows', () => {
  const spawnItem = {
    id: 'spawn-1',
    type: 'collab_tool_call',
    turnId: 'turn-agent',
    tool: 'spawn_agent',
    prompt: '帮我调研缓存策略',
    newThreadId: 'child-1',
    receiverThreadId: 'child-1',
    agentStatus: 'running',
    status: 'in_progress',
    timestamp: '2026-09-14T00:00:00.000Z',
  };

  it('keeps a running agent visible as a live row at the bottom of the bubble instead of a tool batch', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-agent',
          status: 'running',
          items: [
            { id: 'a1', type: 'agent_message', turnId: 'turn-agent', text: '让我委派一个子 Agent 处理', status: 'completed' },
            spawnItem,
          ],
        },
        locale: 'zh',
        directory: {
          'child-1': { threadId: 'child-1', label: '研究员', role: 'researcher', status: 'running', currentAction: 'search_content' },
        },
        childActivityByThread: {
          'child-1': [{ id: 'ct1', type: 'tool_call', turnId: 'ct', toolName: 'search_content', arguments: {}, status: 'in_progress' }],
        },
      } as never),
    );

    // 不再作为工具批折叠渲染
    expect(html).not.toContain('toolBatchDetails');
    // live 行常显在正文底部
    expect(html).toContain('turnAgentLiveRow');
    expect(html).toContain('研究员');
    expect(html).toContain('search_content');
  });

  it('renders a finished agent as a compact chip', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-agent-done',
          items: [
            { ...spawnItem, status: 'completed', agentStatus: 'completed' },
          ],
        },
        locale: 'zh',
        directory: {
          'child-1': { threadId: 'child-1', label: '研究员', role: 'researcher', status: 'completed', currentAction: '完成调研' },
        },
      } as never),
    );

    expect(html).not.toContain('turnAgentLiveRow');
    expect(html).toContain('turnAgentChip');
    expect(html).toContain('研究员');
  });

  it('exposes the agent name as a button that opens the right-pane detail', () => {
    const onOpenAgent = vi.fn();
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-agent-btn',
          items: [spawnItem],
        },
        locale: 'zh',
        onOpenAgent,
        directory: {
          'child-1': { threadId: 'child-1', label: '研究员', role: 'researcher', status: 'running', currentAction: '' },
        },
      } as never),
    );

    expect(html).toContain('agentNameButton');
    expect(html).toContain('aria-label="查看 研究员 详情"');
  });
});

describe('command execution block', () => {
  it('keeps the command line visible outside any fold and folds only long output', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-cmd',
          items: [
            { id: 'cmd-1', type: 'command_execution', turnId: 'turn-cmd', command: 'npm run build', aggregatedOutput: 'line1\nline2\nline3', status: 'completed' },
          ],
        },
        locale: 'zh',
      } as never),
    );

    // 命令本身不在任何 <details> 折叠内
    expect(html).toContain('commandExecBlock');
    expect(html).toContain('npm run build');
    // 短输出直接展示
    expect(html).toContain('line1');
    // 不再混入工具批
    expect(html).not.toContain('toolBatchDetails');
  });

  it('folds long command output behind a peek summary', () => {
    const output = Array.from({ length: 30 }, (_, i) => `line-${i}`).join('\n');
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-cmd-long',
          items: [
            { id: 'cmd-2', type: 'command_execution', turnId: 'turn-cmd-long', command: 'npm test', aggregatedOutput: output, status: 'completed' },
          ],
        },
        locale: 'zh',
      } as never),
    );

    expect(html).toContain('commandExecOutput');
    expect(html).toContain('输出 30 行');
    expect(html).toContain('line-0');
  });

  it('shows failure summary and exit code for failed commands', () => {
    const html = renderToStaticMarkup(
      React.createElement(AssistantTurnView, {
        group: {
          turnId: 'turn-cmd-fail',
          items: [
            { id: 'cmd-3', type: 'command_execution', turnId: 'turn-cmd-fail', command: 'npm test', aggregatedOutput: '', status: 'failed', exitCode: 1, error: { message: 'unit tests failed' } },
          ],
        },
        locale: 'zh',
      } as never),
    );

    expect(html).toContain('commandExecBlock failed');
    expect(html).toContain('退出码 1');
  });
});

describe('agent message display sanitizing', () => {
  it('hides DSML-style plain text tool calls from persisted assistant history', () => {
    const text = [
      '好的，我继续分析。',
      '',
      '<｜｜DSML｜｜tool_calls>',
      '<｜｜DSML｜｜invoke name="read_file">',
      '<｜｜DSML｜｜parameter name="filePath" string="true">E:\\langchain\\dify\\api\\core\\workflow\\node_runtime.py</｜｜DSML｜｜parameter>',
      '</｜｜DSML｜｜invoke>',
      '</｜｜DSML｜｜tool_calls>',
    ].join('\n');

    const sanitized = sanitizeAgentMessageTextForDisplay(text, 'zh');

    expect(sanitized).toContain('好的，我继续分析。');
    expect(sanitized).toContain('已隐藏模型误输出的文本工具调用');
    expect(sanitized).not.toContain('DSML');
    expect(sanitized).not.toContain('node_runtime.py');
  });

  it('hides Gitee flattened tool-call transcripts from persisted history', () => {
    const sanitized = sanitizeAgentMessageTextForDisplay([
      '我继续处理。',
      '',
      '[工具调用]',
      '名称: read_file',
      '参数: {"filePath":"README.md"}',
      '[工具结果]',
      '内容: ...',
    ].join('\n'), 'zh');

    expect(sanitized).toContain('我继续处理。');
    expect(sanitized).toContain('已隐藏模型误输出的文本工具调用');
    expect(sanitized).not.toContain('[工具调用]');
    expect(sanitized).not.toContain('README.md');
  });
});

describe('conversation surface contract', () => {
  it('uses semantic chat and involved-file surfaces instead of a pale card stack', () => {
    const styles = readAppStyles();
    const finalContract = styles.slice(styles.lastIndexOf('/* Suanlizi conversation surface contract */'));

    expect(finalContract).toContain('.appShell .messageBlock.agent .message.agent');
    expect(finalContract).toContain('background: var(--nx-surface-panel);');
    expect(finalContract).toContain('.appShell .turnFileSummary');
    expect(finalContract).toContain('background: var(--nx-surface-overlay);');
    expect(finalContract).toContain('.appShell .messageActionButton');
  });
});

describe('file reference cards', () => {
  const agentItem = (id: string, text: string) => ({
    id,
    type: 'agent_message',
    turnId: 'turn-1',
    text,
    timestamp: '2026-01-01T00:00:00.000Z',
  });

  it('renders inline-code paths as clickable file chips', () => {
    const onPreviewFile = vi.fn();
    const html = renderToStaticMarkup(React.createElement(ItemView, {
      item: agentItem('item-1', '改好了 `apps/desktop/src/App.tsx:12`。'),
      locale: 'zh',
      onPreviewFile,
    } as never));
    expect(html).toContain('fileReferenceChip');
    expect(html).toContain('apps/desktop/src/App.tsx:12');
    expect(html).toContain('title="apps/desktop/src/App.tsx"');
  });

  it('keeps fenced code paths as code, not chips', () => {
    const html = renderToStaticMarkup(React.createElement(ItemView, {
      item: agentItem('item-2', "示例：\n```ts\nconst p = 'apps/desktop/src/App.tsx';\n```"),
      locale: 'zh',
      onPreviewFile: () => undefined,
    } as never));
    expect(html).not.toContain('fileReferenceChip');
  });
});
