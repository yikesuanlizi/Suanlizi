import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { TranscriptRegion, resolveTranscriptView } from './TranscriptRegion.js';
import type { TranscriptGroup } from '../features/chat/threadView.js';
import type { ThreadItem } from '../shared/types.js';

const here = dirname(fileURLToPath(import.meta.url));

const noop = (): void => {};

function baseProps(overrides: Partial<Parameters<typeof TranscriptRegion>[0]> = {}): Parameters<typeof TranscriptRegion>[0] {
  return {
    hasActiveThread: true,
    loading: false,
    itemCount: 0,
    preparing: false,
    workflowView: false,
    emptyMessage: '创建一个新对话，或者直接发送消息开始。',
    locale: 'zh',
    idleAnimationLeaf: false,
    idleAnimationPetal: false,
    idleTheme: 'dark',
    turnEntries: [],
    groups: [],
    runningTurnIds: new Set<string>(),
    transcriptRef: { current: null },
    scrollerRef: { current: null },
    endRef: { current: null },
    onSelectTurn: noop,
    onScroll: noop,
    opsAnchor: null,
    opsAnchorBusy: false,
    onOpsAction: noop,
    showResumeBanner: false,
    onResumeInterruption: noop,
    onDismissResumeBanner: noop,
    rollbackTurnId: undefined,
    busy: false,
    actionBusy: false,
    childActivityByThread: {},
    subagentDirectory: {},
    workspaceRoot: '',
    userAvatarId: 'asteroid',
    customUserAvatarDataUrl: '',
    onBranch: noop,
    onCopy: noop,
    onRollback: noop,
    onRegenerate: noop,
    onPreviewFile: noop,
    onOpenFile: noop,
    onOpenAgent: noop,
    onPreviewCommand: noop,
    ...overrides,
  };
}

function render(overrides: Partial<Parameters<typeof TranscriptRegion>[0]> = {}): string {
  return renderToStaticMarkup(React.createElement(TranscriptRegion, baseProps(overrides)));
}

describe('TranscriptRegion 分支收敛', () => {
  /* 回归：改动前 App.tsx 是四段嵌套三元，第一分支
     `!hasActiveThread || (!loading && items.length === 0 && preparingTurn?.threadId !== threadId)`
     与第三分支条件完全重叠，第三分支永远不可达（死分支）。
     收敛后四个状态必须互斥且覆盖全部输入组合。
     — English: the old nested ternaries had a structurally unreachable third
       branch; the four collapsed states must be mutually exclusive and cover
       every input combination. */
  it('四态互斥且覆盖所有输入组合，不再有不可达分支', () => {
    const seen = new Set<string>();
    for (const hasActiveThread of [true, false]) {
      for (const loading of [true, false]) {
        for (const itemCount of [0, 1, 5]) {
          for (const preparing of [true, false]) {
            for (const workflowView of [true, false]) {
              const view = resolveTranscriptView({ hasActiveThread, loading, itemCount, preparing, workflowView });
              expect(['idle', 'loading', 'empty', 'content']).toContain(view);
              seen.add(view);
            }
          }
        }
      }
    }
    // 四个状态都必须可达，否则说明还有死状态。
    expect([...seen].sort()).toEqual(['content', 'empty', 'idle', 'loading']);
  });

  it('未选中线程 → 空闲；选中线程但快照在路上且无条目 → 骨架', () => {
    expect(resolveTranscriptView({ hasActiveThread: false, loading: false, itemCount: 0, preparing: false, workflowView: false })).toBe('idle');
    expect(resolveTranscriptView({ hasActiveThread: true, loading: true, itemCount: 0, preparing: false, workflowView: false })).toBe('loading');
    // 有旧内容时刷新不能被骨架顶掉（否则已有对话会整块闪烁）。
    expect(resolveTranscriptView({ hasActiveThread: true, loading: true, itemCount: 3, preparing: false, workflowView: false })).toBe('content');
  });

  it('空线程：聊天走原型唯一的空闲动画，工作流走自己的引导文案', () => {
    expect(resolveTranscriptView({ hasActiveThread: true, loading: false, itemCount: 0, preparing: false, workflowView: false })).toBe('idle');
    expect(resolveTranscriptView({ hasActiveThread: true, loading: false, itemCount: 0, preparing: false, workflowView: true })).toBe('empty');
  });

  it('已发出、等首条可见事件时保持内容区（否则会闪回空屏）', () => {
    expect(resolveTranscriptView({ hasActiveThread: true, loading: false, itemCount: 0, preparing: true, workflowView: false })).toBe('content');
  });

  it('有条目时永远走内容区', () => {
    for (const loading of [true, false]) {
      for (const preparing of [true, false]) {
        expect(resolveTranscriptView({ hasActiveThread: true, loading, itemCount: 2, preparing, workflowView: false })).toBe('content');
      }
    }
  });
});

describe('TranscriptRegion 渲染', () => {
  it('空闲态渲染原型空态组件，不渲染空态灰字', () => {
    const html = render({ hasActiveThread: true, itemCount: 0 });
    expect(html).toContain('conversationIdleAnimation');
    expect(html).not.toContain('class="empty"');
  });

  it('工作流空态显示引导文案', () => {
    const html = render({ workflowView: true, emptyMessage: '从下方输入工作流目标，或描述节点修改要求。' });
    expect(html).toContain('class="empty"');
    expect(html).toContain('从下方输入工作流目标，或描述节点修改要求。');
  });

  it('加载态渲染骨架屏', () => {
    const html = render({ loading: true, itemCount: 0 });
    expect(html).toContain('transcriptSkeleton');
  });

  it('没有更早消息或未接线时不渲染「加载更早消息」', () => {
    const content = { itemCount: 1, groups: [{ kind: 'assistant', id: 'a:1', items: [] } as TranscriptGroup] };
    expect(render({ ...content, itemsWindowed: false, hasEarlierItems: true, onLoadEarlier: noop })).not.toContain('加载更早消息');
    expect(render({ ...content, itemsWindowed: true, hasEarlierItems: false, onLoadEarlier: noop })).not.toContain('加载更早消息');
    // 未接线（App 尚未传 onLoadEarlier）时也不该出现一个点了没反应的按钮。
    expect(render({ ...content, itemsWindowed: true, hasEarlierItems: true })).not.toContain('加载更早消息');
  });

  it('窗口化且还有更早消息时渲染可用的加载入口', () => {
    const html = render({ itemCount: 1, groups: [{ kind: 'assistant', id: 'a:1', items: [] } as TranscriptGroup], itemsWindowed: true, hasEarlierItems: true, onLoadEarlier: noop });
    expect(html).toContain('加载更早消息');
    expect(html).not.toContain('disabled=""');
  });

  it('更早消息加载中时按钮禁用并改文案', () => {
    const html = render({ itemCount: 1, groups: [{ kind: 'assistant', id: 'a:1', items: [] } as TranscriptGroup], itemsWindowed: true, hasEarlierItems: true, loadingEarlier: true, onLoadEarlier: noop });
    expect(html).toContain('正在加载更早消息');
    expect(html).toContain('disabled=""');
  });
});

describe('TranscriptRegion 源码约束', () => {
  it('JSX 里没有裸注释（会被 React 当文本渲染到页面上）', () => {
    /* 用真正的 TS 解析器找 JsxText 节点：只有「JSX 子节点位置的文本」会被
       React 渲染成字面量。开标签内部的注释（属性之间）是合法 JS 注释，
       不会渲染，不能误判。
       — English: parse with the real TS compiler and inspect JsxText nodes —
         only text in JSX child position is rendered literally by React.
         Comments between attributes inside an opening tag are legal JS and
         must not be flagged. */
    const source = readFileSync(join(here, 'TranscriptRegion.tsx'), 'utf-8');
    const sourceFile = ts.createSourceFile('TranscriptRegion.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const leaked: string[] = [];
    const visit = (node: ts.Node): void => {
      if (ts.isJsxText(node)) {
        const text = node.getText(sourceFile);
        if (text.includes('/*') || text.includes('*/')) leaked.push(text.trim().slice(0, 80));
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
    expect(leaked).toEqual([]);
    // 编译诊断里也不允许有 JSX 解析错误。
    const diagnostics = (sourceFile as unknown as { parseDiagnostics?: Array<{ messageText: string | { messageText: string } }> }).parseDiagnostics ?? [];
    expect(diagnostics).toEqual([]);
  });

  it('渲染出的可见文本里没有泄漏的注释标记', () => {
    /* 逐个状态实测 textContent，而不是只看 tsc —— tsc 对裸注释不报错。
       — English: check the rendered text of every state; tsc does not flag
         comments leaked into JSX text. */
    const states: Array<Partial<Parameters<typeof TranscriptRegion>[0]>> = [
      { hasActiveThread: false },
      { loading: true, itemCount: 0 },
      { workflowView: true, emptyMessage: '工作流空态' },
      { itemCount: 1, groups: [{ kind: 'assistant', id: 'a:1', items: [] } as TranscriptGroup] },
    ];
    for (const state of states) {
      const html = render(state);
      expect(html).not.toContain('/*');
      expect(html).not.toContain('*/');
      expect(html).not.toContain('— English:');
    }
  });

  it('组件内部不读 store / 不调用 hook（只接收值 props）', () => {
    const source = readFileSync(join(here, 'TranscriptRegion.tsx'), 'utf-8');
    expect(source).not.toContain('useTranscriptStore');
    expect(source).not.toContain('useWorkflowStore');
    expect(source).not.toContain('useConfigStore');
    expect(source).not.toContain('useShellStore');
  });

  /* 回归：正文右缘那条紧贴文字的滚动滑块。
     曾经用「透明 thumb + 滚动时显形」：Chromium 的 overlay 滚动条下确实
     看不见，但 Electron 是经典滚动条，槽位与滑块照样画在正文右边。现在
     直接不画滑块（scrollbar-width:none），滚动本身不受影响。
     — English: the transcript must not paint a scrollbar at all. */
  it('正文不画滚动滑块，也不再靠 data-scrolling 显形', () => {
    const css = readFileSync(join(here, 'transcriptVisual.css'), 'utf-8');
    // 注释里也出现了 `}`，不能按第一个大括号切片，直接用正则跨行匹配。
    expect(css).toMatch(/\.appShell \.transcriptViewport \{[\s\S]*?overflow-y: scroll !important;[\s\S]*?scrollbar-width: none !important;[\s\S]*?\n  \}/);
    /* 只关视口不够：消息内部 max-height 的可滚动块（工具载荷 220px、思考
       正文 30vh…）各自还会画一条原生滚动条。整棵子树一律不画。 */
    expect(css).toMatch(/\.appShell \.transcript,\s*\n  \.appShell \.transcript \* \{\s*\n    scrollbar-width: none !important;/);
    expect(css).not.toContain("[data-scrolling='true']");

    const app = readFileSync(join(here, '..', 'App.tsx'), 'utf-8');
    expect(app).not.toContain('dataset.scrolling');
  });

  it('App 不再内联转录区分支判定，只交出值 props', () => {
    const app = readFileSync(join(here, '..', 'App.tsx'), 'utf-8');
    // 旧的四段三元里那两个标志性条件必须消失。
    expect(app).not.toContain('(!transcriptLoading && items.length === 0 && preparingTurn?.threadId !== threadId)');
    expect(app).not.toContain('<TranscriptTurnRail entries=');
    expect(app).not.toContain('followOutput={(isAtBottom: boolean)');
    // 但仍由 App 负责布局接线：<section className="transcript"> 与 contentGrid。
    expect(app).toContain('<section className="transcript"');
    expect(app).toContain('<TranscriptRegion');
  });
});
