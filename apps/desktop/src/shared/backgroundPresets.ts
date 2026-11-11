/**
 * 文件用途：内置的背景图预设。
 *
 * 为什么要预设而不是只留「选择图片」：用户想要一张好看的背景时，往往要自己去
 * 找图、裁剪、再拖进来 —— 而 localStorage 只能存 data URL，手机拍的原图几乎
 * 必然超配额（见 shared/backgroundImage.ts 的说明）。内置预设把图打进产物，
 * 选一下就生效，不占用户任何存储配额。
 *
 * 图放在 public/ 下而不是 src/assets/：预设要存进配置的 `image` 字段（一个
 * 字符串），而 `src/assets/` 的导入路径带内容 hash —— 重新生成一次图，hash 就变，
 * 已经存进用户配置的旧 URL 会直接 404。public/ 下的路径是固定的，跨版本稳定。
 * Vite 会原样把 public/ 拷进产物根目录。
 *
 * ⚠️ 打包态走 app:// 协议加载（见 electron/main/index.ts），所以协议的 MIME
 * 表里必须有 image/jpeg —— 否则浏览器会拒绝把这张图当图片渲染。
 *
 * 图本身由 scripts/gen-seascape-background.mjs 生成 —— 那是水彩海景的 SVG
 * 源码（分层渐变 + turbulence 位移模拟水彩晕染），改参数即可重新出图。
 * — English: built-in background presets, so a user can pick a good-looking
 *   background without hunting for and cropping an image (and without spending
 *   their localStorage quota on a data URL).
 */

/**
 * 预设清单。
 *
 * `tint` 与图里实际的平均色一致（生成脚本会打印与参考图的对照），所以界面带
 * 染出来的颜色和背景图是同一族色，不会出现「深绿界面 + 蓝色背景」这种割裂。
 * — English: each preset's tint matches the image's actual average colour so
 *   the tinted surfaces stay in the same family as the image.
 */
export interface BackgroundPreset {
  /** 稳定的内部 id。 */
  id: string;
  /** 固定路径（public/ 下，跨版本稳定）。 */
  url: string;
  /** 从图里采出的主色调，界面表面用它染色。 */
  tint: string;
  /** 设置页上的中文名。 */
  labelZh: string;
  /** 设置页上的英文名。 */
  labelEn: string;
}

/**
 * 预设图的固定路径（public/ 根目录，Vite 原样拷贝到产物根）。
 *
 * ⚠️ 必须以 `/` 开头（根相对），不能写 `background-seascape.jpg`：
 * 这个字符串会进 `url(...)`，而 `url()` 的相对基准是**声明它的样式表**——
 * 打包后 CSS 在 `assets/index-*.css`，相对路径会解析成
 * `app://bundle/assets/background-seascape.jpg`，而图在 `dist/` 根 → 404。
 * 根相对则解析到协议根：`app://bundle/background-seascape.jpg`，
 * 开发态是 `http://127.0.0.1:5178/background-seascape.jpg`，两处都命中。
 * — English: must be root-relative — a `url()` resolves against the declaring
 *   stylesheet, so a bare relative path would 404 in the packaged build.
 */
export const SEASCAPE_BACKGROUND_URL = '/background-seascape.jpg';

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: 'seascape',
    url: SEASCAPE_BACKGROUND_URL,
    tint: '#aecbd4',
    labelZh: '水彩海景',
    labelEn: 'Watercolour seascape',
  },
];
