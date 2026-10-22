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
  return (
    <div className="winCtrl">
      <button type="button" title="最小化" aria-label="最小化" onClick={() => wc.minimize?.()}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /></svg>
      </button>
      <button type="button" title="最大化" aria-label="最大化" onClick={() => wc.toggleMaximize?.()}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2" /></svg>
      </button>
      <button type="button" className="close" title="关闭" aria-label="关闭" onClick={() => wc.close?.()}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
    </div>
  );
}
