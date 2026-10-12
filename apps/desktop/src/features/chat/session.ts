/**
 * 会话簇共享逻辑（从 main.tsx 迁出）。
 *
 * 这里承载对话会话相关的函数：事件记录 addEvent、对话加载 loadThread、SSE 编排、
 * 发送/停止/回合操作等。函数之间相互调用形成闭环，集中在同一模块内以避免循环 import。
 *
 * state 一律通过 zustand 各 store 的 .getState() 读写（不经过 React hook）；
 * 共享的可变引用统一使用 sessionRefs.ts 的模块级单例。
 */
import { useShellStore } from '../shell/shellStore.js';
import type { EventDraft } from './threadView.js';
import { eventCounter } from './sessionRefs.js';

/** 记录一条事件到活动流（带去重与 80 条上限）。等价于原 main.tsx 的 addEvent。 */
export function addEvent(event: EventDraft): void {
  const setEvents = useShellStore.getState().setEvents;
  eventCounter.current += 1;
  setEvents((current) => {
    const displayKey = [event.kind, event.title, event.detail, event.tone].join('\n');
    const next = {
      id: eventCounter.current,
      key: event.key ?? displayKey,
      kind: event.kind,
      title: event.title,
      detail: event.detail,
      tone: event.tone,
      timestamp: new Date().toISOString(),
    };
    const existingIndex = current.findIndex((item) => {
      if (item.key === next.key) return true;
      return [item.kind, item.title, item.detail, item.tone].join('\n') === displayKey;
    });
    if (existingIndex >= 0) {
      const updated = current.map((item, index) => (index === existingIndex ? { ...item, ...next } : item));
      return [updated[existingIndex], ...updated.filter((_, index) => index !== existingIndex)].slice(0, 80);
    }
    return [next, ...current].slice(0, 80);
  });
}