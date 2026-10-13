import type React from 'react';

// ⚠️ 自定义窗口控制按钮（最小化/最大化/关闭）——Electron frame:false 无边框窗口必需。
// 禁止擅自删除，否则用户无法操作窗口。按钮占 32px 高度，位于顶栏右侧不与内容重叠。
// — English: window controls for frameless Electron window. Do not remove.
export function WindowControls() {
  const desktop = (window as unknown as { suanliziDesktop?: {
    windowControls?: {
      minimize?: () => void;
      toggleMaximize?: () => void;
      close?: () => void;
    };
  } }).suanliziDesktop;
  const wc = desktop?.windowControls;
  if (!wc?.minimize || !wc?.close) return null;
  const btn: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    width: 40, height: 32, border: 'none', background: 'transparent',
    color: 'inherit', cursor: 'pointer', fontSize: 12, padding: 0,
  };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 0, flexShrink: 0, marginLeft: 8 }}>
      <button type="button" style={btn} title="最小化" aria-label="最小化" onClick={() => wc.minimize?.()}>─</button>
      <button type="button" style={btn} title="最大化" aria-label="最大化" onClick={() => wc.toggleMaximize?.()}>□</button>
      <button type="button" style={{ ...btn, width: 44 }} title="关闭" aria-label="关闭"
        onMouseEnter={(e) => { (e.target as HTMLElement).style.background = '#e81123'; (e.target as HTMLElement).style.color = '#fff'; }}
        onMouseLeave={(e) => { (e.target as HTMLElement).style.background = 'transparent'; (e.target as HTMLElement).style.color = 'inherit'; }}
        onClick={() => wc.close?.()}>✕</button>
    </div>
  );
}
