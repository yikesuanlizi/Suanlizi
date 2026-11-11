/**
 * 文件用途：桌面端外壳与页面之间的颜色桥接工具。入口文件（App.tsx）只做接线，
 * 这类具体实现按用户要求必须外移到模块里。
 * 业务归属：桌面客户端主题系统。
 */

/**
 * 解析页面最终的画布底色，交给主进程设置原生窗口底色。
 *
 * Electron 的窗口原生底色必须与页面底色同源：`.electron-shell .appShell`
 * 现已全幅铺满窗口（16px 留边已取消），原生底色只在 React 挂载前的一瞬
 * 可见 —— 深色模式下两者只要不等就是一次白闪。此前深色并存着 7 个底值，
 * 原生那个跟谁都不相等。
 *
 * 读的是 `--nx-window-bg` 这个唯一真源，而不是去猜页面画了什么。
 * — English: resolve the single canvas token and hand it to the main
 *   process so the native window background matches the page.
 */
export function resolveCanvasColor(root: HTMLElement): string | undefined {
  const value = getComputedStyle(root).getPropertyValue('--nx-window-bg').trim();
  return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : undefined;
}
