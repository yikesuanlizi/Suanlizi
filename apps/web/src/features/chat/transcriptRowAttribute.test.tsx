import { cloneElement, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AssistantTurnView } from '../../components/ItemView.js';
import { TRANSCRIPT_ROW_ATTRIBUTE } from './transcriptWindow.js';

/**
 * 回归守卫：窗口化靠 data-transcript-row 回读行高，但 AssistantTurnView 是 memo 组件，
 * 必须把该属性透传到自己的根 DOM 节点，否则助手行（占绝大多数）永远量不到高度。
 * — English: windowing measures row heights via data-transcript-row; if the memoised
 *   AssistantTurnView drops it, assistant rows never get measured.
 */
describe('transcript row measurement attribute', () => {
  const row = cloneElement(
    createElement(AssistantTurnView, {
      group: {
        turnId: 'turn-1',
        items: [{ id: 'item-1', type: 'agent_message', text: 'hello', timestamp: '2024-01-01T00:00:00.000Z' }],
      },
      locale: 'zh',
    } as never),
    { [TRANSCRIPT_ROW_ATTRIBUTE]: '7' } as Record<string, string>,
  );

  it('reaches the DOM root of an assistant turn row', () => {
    const html = renderToStaticMarkup(row);
    expect(html).toContain(`${TRANSCRIPT_ROW_ATTRIBUTE}="7"`);
  });

  it('stamps the value on the .messageBlock root, not a wrapper', () => {
    const html = renderToStaticMarkup(row);
    // 包裹节点会破坏 .messageBlock + .messageBlock 等兄弟选择器。
    expect(html).toMatch(new RegExp(`class="messageBlock agent"[^>]*${TRANSCRIPT_ROW_ATTRIBUTE}="7"`));
  });

  it('leaves the user-row anchor path unchanged', () => {
    // 用户行是普通 div，cloneElement 直接生效，无需额外透传。
    const html = renderToStaticMarkup(
      cloneElement(
        createElement('div', { className: 'transcriptTurnAnchor' }),
        { [TRANSCRIPT_ROW_ATTRIBUTE]: '3' } as Record<string, string>,
      ),
    );
    expect(html).toContain(`${TRANSCRIPT_ROW_ATTRIBUTE}="3"`);
  });
});