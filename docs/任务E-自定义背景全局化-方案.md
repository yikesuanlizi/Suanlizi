# 任务 E 收尾方案：自定义背景全局化

> 分支 `electron-main`，基于 2026-10-23 的实测审计。
> 目标口径由需求方确认：**背景要全局，不是局部**。橙色只是测试用的高饱和样例色，不是设计色。

---

## 一、"全局"的确切含义（先对齐，避免返工）

整个窗口从外到内分三层，全局化的边界是：

| 层 | 元素 | 是否跟随用户背景 | 理由 |
|---|---|---|---|
| 画布层 | `html` / `body` / `.appShell` 自身 / Electron 16px 留边 | ✅ 必须跟随 | 这就是"全局背景"的本体 |
| 结构层 | `.conversationPane` `.topbar` `.threadListPanel` `.eventPane` `.workbenchPane` `.workspace` `.transcript` `.composer` | ✅ 必须跟随 | 大面积，不跟随就是"局部"观感 |
| 内容层 | 卡片、消息气泡、按钮、菜单、输入框内部 | ❌ 保持中性派生色 | 跟着背景走会崩对比度（已实测 1.07:1） |

---

## 二、现状判定（已实测，不是推测）

### 2.1 Web（`5178`，无 `electron-shell`）下已生效的部分

带 `!important` 的覆盖带有效，实测 `.workspace` / `.transcript` / `.composer` / `.threadListPanel` 都跟着派生色变了。

**但 token 重映射那条路是失效的**：`customBackground.css` 里 `html[data-custom-background='on'] .appShell { --nx-chat-canvas: var(--sl-canvas); … }` 是**普通声明且整段在 `@layer components` 内**，压不过无层的 `.appShell.theme-light { --nx-surface-canvas: #f5f7fa }`。只有带 `!important` 的规则真的生效了 —— 这解释了为什么"看起来写全了，实际只变了一半"。

### 2.2 Electron 下（静态确定，S0 需实机复测）

```
components.css:23828  .electron-shell .appShell.theme-light        { background: #ffffff !important; }
components.css:23842  .electron-shell .appShell.theme-light :is(
                        .conversationPane, .threadListPanel, .topbar,
                        .eventPane, .workbenchPane)                { background: #ffffff !important; }
```

- `electron-shell` 挂在 `<body>`（`App.tsx:103`），`appShell` 是 `<main>` —— 两级祖先，必须写后代选择器。
- 侧栏和顶栏**已被接住**：`sidebarVisual.css:1082` / `topbarVisual.css:195` 用 `body.electron-shell .appShell.theme-light … { background: var(--sl-panel) !important; }`（特异性 (0,5,0)）压过去了。
- **`.appShell` 自身没有任何人接管** —— 这是"局部"的根因，也是背景图完全不可见的根因。
- `components.css` 里还有 **150 处** `background: #xxx !important` 硬编码（其中 14 处是 `#ffffff`），这是"全局化"要面对的真实规模。

### 2.3 已确认的四个缺陷（附证据）

| # | 缺陷 | 证据 |
|---|---|---|
| 1 | 背景图完全不可见 | `.appShell` 实测 `rgb(245,247,250)` 不透明 1280×820 满屏遮住 html 的图；强制中间层透明后条纹图立刻显形 |
| 2 | 面板切换动画开关无效 | 关掉开关实测仍算出 `workbenchPanelIn 0.18s`（既有 `.appShell .workbenchPanel.active`，无层，压过 `@layer components` 内的新规则） |
| 3 | 主题切换动画被掐断 | 声明 120ms，App 双 rAF（约 30ms）摘属性；受控实验 40ms 摘除时进度 13.9%，摘后 `getAnimations()` 归零 |
| 4 | 空态文案对比度崩 | `#ff8c42` 下 tagline **1.07:1**、hint/action **1.66:1**；hint/action 是硬编码 `rgb(129,130,132)`，不随调色板 |

---

## 三、需要你拍板的三个决策点

1. **`isDark` 怎么定**（影响观感最大的一项）
   - 现状：按背景色亮度 `< 0.5` 判定 → 选亮橙（亮度 0.404）会**整界面翻成深色面板**。
   - **建议改为跟随主题模式**（`themeMode` 解析后的 light/dark）。理由：行为可预测——浅色主题下选任何背景色，面层都保持浅色面层；不会出现"选个亮色结果 UI 变黑"的意外。
2. **内容层是否跟随**：建议不跟随（见 §一）。若要求内容层也带背景色调，对比度风险需单独立项做遮罩/亮度钳制。
3. **图模式下 Electron 16px 留边**：原生窗口只能同步**纯色**（`appearance.setTheme({ canvasColor })`），留边处不可能是图，只能是纯色。接受这个限制 / 还是改为"图只铺在客户区、留边用画布纯色"（当前实现其实已经是后者）。

---

## 四、执行步骤

### S0　环境与基线（先做，否则后面全是在 Web 上自欺）

1. 起真实桌面端 `npm run desktop:dev`（Electron 能起，见旧文档 §12）。若本机起不了，退而用 Web + 给 `<body>` 注入 `electron-shell` 类来模拟（这正是旧文档 §12 里踩过的坑：浏览器里没有这个类，桌面端独有的问题测不出来）。
2. 写一份**结构层审计脚本**：用 CDP `getMatchedStylesForNode` 对 §一表格里的每个元素取「最终胜出的背景规则」，输出 `元素 → 胜出选择器 → 值 → 是否跟随 --sl-*`。先跑一遍存档当基线。
3. 验收脚本固定四组：浅色/深色 × 纯色/背景图。

### S1　壳层接入（核心，解锁"全局"）

- 文件：`apps/desktop/src/styles/customBackground.css`
- 新增覆盖带，把 `.appShell` 自身接进派生调色板，且必须同时覆盖 Electron 与 Web 两条祖先链（照抄 `sidebarVisual.css` 的写法）：

```
html[data-custom-background='on'] .appShell,
body.electron-shell .appShell.theme-light,
body.electron-shell .appShell.theme-dark                → background: var(--sl-canvas) !important
```
- 特异性要 ≥ (0,5,0)，且**规则必须在 `@layer components` 内**（本仓库无层 `!important` 会输给已入层的 `!important`，已在旧注释里实测过）。
- 验收：浅色主题 + 自定义背景下，`.appShell` 计算底色 == 用户选色。

### S2　背景图透出

- S1 之后壳层跟随纯色；图模式下再把壳层改为**透明**（复用已有 `data-background-glass` 开关，不新增开关），让 html 上的图透上来。
- 同时确认 `.conversationPane` / `.eventPane` / `.workbenchPane` 在 Electron 下是否已被接住（S0 审计会给出确切名单），没接住的按 S1 同法补。
- 验收：有图/无图两张截图**像素不同**，且肉眼能看见图（不是只差在毛玻璃）。

### S3　把 token 重映射改成真生效

- 文件：`customBackground.css`
- 现有 `--nx-chat-*` / `--nx-surface-*` 重映射全部改成 **`!important` 变量声明**（CSS 自定义属性支持 `!important`）：

```
html[data-custom-background='on'] .appShell { --nx-surface-canvas: var(--sl-canvas) !important; … }
```
- 这样所有引用旧 token 的地方一次性跟着变，避免对着 150 处硬编码打地鼠。
- 验收：S0 审计脚本重跑，"是否跟随 --sl-*" 一列的结构层全部为是。

### S4　面板切换动画（开关要双向生效）

- 两条路二选一，建议 **a**：
  - **a.** 给既有的 `.appShell .workbenchPanel.active`（`components.css:22993`）加开关门控，或直接让新规则**移出 `@layer components`** 并提到更高特异性 —— 让 `data-anim-panel='off'` 时真的没有动画。
  - b. 删掉新规则，把既有 180ms 动画接到开关上（改动更小，但丢掉"新动画 120ms"的设计）。
- 验收：`off` 时 `getComputedStyle(panel).animationName === 'none'`；`on` 时是 `panelSwitchIn`。

### S5　主题切换动画（别再被摘掉）

- 文件：`apps/desktop/src/App.tsx`（`restore()` 所在的双 rAF）
- 参照对话切换动画已修好的做法（`setTimeout` 240ms 保护 200ms 动画），把主题属性的摘除改为**按时长 + 余量定时**，而不是双 rAF。
- 注意别破坏它原本的作用：双 rAF 是为了"抑制过渡、让新配色单帧落地"。改成定时摘除要保持这个语义。
- 验收：属性存活 ≥ 120ms，`getAnimations()` 在动画结束前不为 0。

### S6　空态文案对比度

- 文件：定位 `.conversationIdleTagline` / `.conversationIdleHint` / `.conversationIdleAction` 的色值声明。
- tagline 现在是 `--sl-ink-muted` + `opacity .72`（叠在画布上等于把颜色拉向画布）→ 去掉 opacity，改用 `--sl-ink-faint` 之类的实色档位。
- hint/action 是硬编码 `rgb(129,130,132)` → 换成 `--sl-ink-muted` / `--sl-ink-faint`。
- 验收：§一结构层之上所有可见文字，`--sl-ink*` 系 ≥ 4.5:1（大字 3:1）。旧文档 §3A 已有对比度测量脚本可复用。

### S7　验收

1. `npx tsc -b` + `npm test`（门禁：**失败集合不新增**，基线 105 failed / 2930 passed @ 带污染环境，99 failed @ 干净终端）。
2. 四组场景（浅/深 × 纯色/图）各截图，与改造前像素比对，确认无意外回归。
3. Electron 原生窗口里手工过一遍：拖分隔线、切对话、切主题、开设置抽屉。
4. 收口：所有起过的进程按 `taskkill /F /T` 杀进程树，确认 5178/4127 无监听。

---

---

## 四之二、执行结果（已按 S0→S7 走完，改动留在工作区未提交）

验收环境：本机 Vite `5178` + Playwright Chromium；Electron 路径用**给 `<body>` 注入 `electron-shell` 类**模拟（本机沙箱禁用了 `reg.exe`，Electron 起不来，见文末「未验证项」）。

### 实测数据

**结构层跟随（Electron 模拟，背景 `#3b5bdb`）**

| 元素 | 改前 | 改后 |
|---|---|---|
| `.appShell`（浅色） | `#ffffff` | `#3b5bdb` ✓ |
| `.appShell`（深色） | `#5f3dc4`（已跟随） | 不变 ✓ |
| `.topbar`（深色） | `#17191c` | `#1a1a25` = `--sl-panel` ✓ |
| 其余 8 个结构层 | 已跟随 | 不变 ✓ |

**背景图**：改前 html→body/`#root`→`.appShell`→`.workspace`→`.transcript` 五层里有 3 层不透明 + 2 层 72% 叠加。逐层让位后只剩 `transcript` 一层 72% 毛玻璃，条纹图肉眼清晰可见（截图 `S2b-img-dark` / `S7-final-image`）。

**切换动画**
- 面板：开 → `panelSwitchIn 0.12s`；关 → `animationName: none`（此前关掉仍播 180ms 既有动画）✓
- 主题：`data-theme-fading` 存活 **164ms** > 声明 120ms ✓（此前被双 rAF 在 ~30ms 摘除）

**空态文案对比度**（改前 → 改后）

| 背景 | tagline | hint / action |
|---|---|---|
| `#ff8c42` | 1.07 → **8.11** | 1.66 → **4.83** |
| `#1b2430` | — → **15.65** | — → **4.68** |
| `#f5f7fa` | — → **17.47** | — → **4.76** |

### 改动文件

| 文件 | 改动 |
|---|---|
| `apps/desktop/src/styles/customBackground.css` | 壳层接入画布；图模式逐层让位；token 重映射加 `!important`；画布文字色；动画区块移出 `@layer` |
| `apps/desktop/src/App.tsx` | 新增 `observedThemeModeRef` 与 `data-theme-fading`（160ms 定时摘除），只在明暗主题真变时播 |
| `apps/desktop/src/shared/surfacePalette.ts` | 新增 `canvasInk` / `canvasInkMuted`（按画布算，非按内容层）+ 写/清 `--sl-canvas-ink*` |
| `apps/desktop/src/shared/surfacePalette.test.ts` | +2 用例锁画布文字色不变量 |

### 内置主题零回归（已验证）

关闭自定义背景时 `data-custom-background` 与 `--sl-canvas-ink` 均不存在，浅/深两套的内置底色、空态色值与 `opacity` 逐项不变。所有新增规则都挂在 `html[data-custom-background='on']` 之下。

## 五、风险

- **S1/S3 是全站底色改动**，与已提交 `3bd9339`（画布底色统一）同源，回退会冲突；建议单独一个提交。
- 150 处硬编码不可能一轮清完。S3 用 `!important` 变量接管旧 token 是"绕过去"，不是"清干净"；彻底清理建议作为后续独立任务（与任务 D 阶段 3B 的死 CSS 清理合并做）。
- ~~背景图在 Electron 留边处只能是纯色~~ —— **实测推翻**：留边在 html 之内，图会照常铺过去，只有原生窗口底色（`appearance.setTheme` 同步的那个色）在极端情况下才可能露出。副作用是底部留边会露出一条未磨砂的原图，观感偏亮，若需要可在留边处单独压一层画布色遮罩。

---

## 六、建议的提交拆分

1. `fix(desktop): 自定义背景接管壳层，背景图不再被遮`（S1 + S2）
2. `fix(desktop): token 重映射改为 !important，结构层真正跟随派生色`（S3）
3. `fix(desktop): 面板/主题切换动画开关恢复双向生效`（S4 + S5）
4. `fix(desktop): 空态文案接入派生 ink，对比度回到 AA`（S6）

---

## 七、未验证项与遗留决策

1. **没在真机 Electron 窗口里看过**。本机沙箱把 `reg.exe` 列入黑名单，Electron 起不来（`Process failed to launch!`），所以只做了「注入 `electron-shell` 类」的等价模拟。类的落点、祖先链、选择器都按 `App.tsx:103` 与 `sidebarVisual.css` 的既有写法对齐，但**手感**（留边那条原图、毛玻璃性能）需要你亲自看一眼。
2. **`isDark` 仍按背景亮度判定**（`luminance < 0.5`），所以选亮橙（L=0.404）会得到「深色面板 + 亮橙画布」。这是本次**没有动**的设计语义——改它就会改变所有已有自定义背景用户的观感，需要你单独拍板。若决定改成跟随主题模式，改动点是 `surfacePalette.ts` 的 `isDark` 一行 + 空态文字色跟着重算。
3. **全量 `npm test` 在本沙箱不可比**：Electron 起不来导致 electron-phase 用例大面积失败（164 failed / 2885 passed / 81 errors），与改动无关。可比的口径是 `apps/desktop/src`：41 failed / 605 passed，13 个失败文件全部是「源码字符串断言已过时」型历史漂移（抽查失败信息均为 `expected '…' to contain 'const activeTurnThreadIdRef = useRef'` 这类），且 `appStructure.test.ts` 4 条、`RightPane.test.ts` 7 条与旧文档记录的基线逐条一致。改动涉及的 7 个测试文件 45 条全绿。

---

## 八、第二轮：真正做到「所有组件」（回应用户截图反馈）

用户截图显示：主区是自选蓝，但侧栏、顶栏、输入框是**黑的**，反馈"懂什么是全局吗？所有的组件！！"

### 根因（两个，都不是颜色算错）

1. **调色板写在了错误的元素上**。整套主题 token（`--nx-surface-*` / `--nx-chat-*` / `--nx-bg|panel|card|text…` 三套，共 20+ 个）都**声明在 `.appShell` 自己身上**（components.css:22477 / 24973 / 8689，各有 theme-light/theme-dark 变体）。而 `applySurfacePalette` 只把行内变量写在 `html` 上 —— `.appShell` 自己声明了 `--nx-panel`，html 上的行内值对它来说只是"被继承的祖先值"，直接输。
   → 于是只能在 CSS 里给 workspace / transcript / threadListPanel / composer… 逐个容器打 `!important` 补丁，漏一个就黑一块。**这就是"局部"的成因。**
2. **一批主题规则不吃 token**。components.css 里有整块硬编码：
   - `25272` `.appShell.theme-dark :is(.conversationPane, .threadListPanel, .topbar, .rail, .eventPane, .workbenchPane, .workbenchContent, .workbenchPanel, .browserWorkbench, .terminalPanel, .workspaceFiles, .workspaceFileTreePane, .workspacePreviewPane, .workspacePreview) { background: #17191c !important }`
   - `23828/23842/23847` `.electron-shell .appShell.theme-*` 写死 `#ffffff` / `#1e1f22`
   - `25277` `.appShell.theme-dark :is(.composer, .workbenchActivityCard, .agentStagePanel, .agentInspector)`

### 改法（顺着已有的主题机制，不新开一套）

- `surfacePalette.ts`：`applySurfacePalette` 改为接收**元素数组**，必须包含 `.appShell`；新增 `NX_SURFACE_TOKENS` 映射表，把 20+ 个旧 token 逐个重指到派生值。行内样式高于同元素的样式表声明，一次接管全站。
- `components.css`：把上述硬编码**在源码处**改成读 token（`#17191c` → `var(--nx-surface-raised, #17191c)`、`#ffffff` → `var(--nx-surface-panel, #ffffff)`、`#1e1f22` → `var(--nx-surface-raised, #1e1f22)`、`#30353b` → `var(--nx-control-border, #30353b)`）。取值与原先字面值逐字相同，**内置主题零视觉变化**（已实测复量，逐值一致）。
- `deriveSurfacePalette` 改为**按主题模式定深浅**，不再按背景亮度。按亮度判会让一个中明度蓝（L=0.13）把整套浅色界面翻成黑面板 —— 那正是截图里的样子。
- `customBackground.css` 因此**删掉了 27 行旧 token 重映射 + 18 行逐容器覆盖**，从 ~300 行降到 ~250 行，只剩"硬编码不吃 token"和背景图/动画相关规则。

### 全组件扫查（`#2f5fd0`，Electron 模拟）

| | 有不透明底色的元素 | 不在调色板内 |
|---|---|---|
| 浅色 | 21 | 2（品牌紫按钮 ×2，刻意不染色） |
| 深色 | 22 | 4（品牌紫 ×2 + API 提示/拖拽手柄，测试环境产物） |

**除品牌强调色外，全部组件跟随。**

### 内置主题零回归（实测复量，逐值一致）

| 元素 | 内置浅色 | 内置深色 |
|---|---|---|
| conversationPane | `rgb(255,255,255)` | `rgb(23,25,28)` |
| threadListPanel | `rgb(241,243,246)` | `rgb(23,25,28)` |
| topbar | `rgb(241,243,246)` | `rgb(23,25,28)` |
| transcript | `rgb(247,248,250)` | `rgb(24,25,27)` |
| composer | `rgb(247,248,250)` | `rgb(23,25,28)` |

改前改后完全一致。

### 测试

`apps/desktop/src`：41 failed / 648 total，13 个失败文件与改前**逐文件相同**（全是源码字符串断言过时的历史漂移）。`tsc -b` exit 0。样式守卫 + 皮肤 + surfacePalette 46 条全绿。

---

## 九、第三轮：把「全局」做成看得见的全局（回应用户第二次截图）

用户第二次截图：主区是自选蓝 `#5f89c8`，但侧栏 `#f9fbfd`、输入框 `#fcfdfe` 基本还是白的 —— 反馈"什么玩意"。

### 诊断

机制已经全通了（36 个不透明底色元素里 34 个跟随），**问题是染色比例太小**：`tint` 只有 0.035/0.06，算出来的面板/卡片与纯白只差 2~6/255，肉眼几乎分辨不出。等于"最底层变了色、上面还盖着一层白板"——那当然看起来是局部。

### 改法（只改一个参数 + 补两个保底）

- `surfacePalette.ts`：`tint` 0.035/0.06 → **0.14/0.10**；边框也改为掺背景色调（原来是往黑/白推，在蓝调面板上会发灰）。
- 染色加强后 `inkMuted` 在卡片上掉到 4.3:1，把浅色主题的次级/弱文字各调深一档（0.56→0.60、0.42→0.50）补回 AA。
- **新发现并修复的缺陷**：`pushAwayFrom` 只保证「内容层 ≠ 画布」，不管内容层彼此之间。背景为纯白/纯黑/极暗时，panel 和 card 会塌成同一个值（实测 `#ffffff` → panel=card=`#f5f5f5`，边框还是 `#ffffff` 完全看不见）。新增 `ensureDeltaFrom`，保证 面板↔卡片、边框↔面板 至少差 9/255。

### 效果（用户同色 `#5f89c8`）

| 层 | 改前 | 改后 |
|---|---|---|
| 画布 | `#5f89c8` | `#5f89c8` |
| 面板（侧栏/顶栏/工作台） | `#f9fbfd` | `#e9eef7` |
| 卡片（输入框/浮层） | `#fcfdfe` | `#f4f7fb` |
| 边框 | `#e6e6e6`（发灰） | 掺蓝调 |

三层蓝调层级一望可知，不再是"蓝底上盖白板"。

### 多色抽样（确认层级不塌）

| 背景 | 主题 | panel | card |
|---|---|---|---|
| `#ffe066` | light | `#fffbea` | `#fffdf4` |
| `#1e2230` | light | `#e0e0e2` | `#eff0f1` |
| `#0b3d2e` | dark | `#1e2526` | `#151a1c` |
| `#ffffff` | light | `#ebebeb` | `#f5f5f5` |
| `#000000` | dark | `#26282a` | `#15171a` |

### 测试

`tsc -b` exit 0；`apps/desktop/src` 41 failed / 648，13 个失败文件与改前逐文件相同；样式守卫 + 皮肤 + surfacePalette + themePersistence 47 条全绿；内置主题复量与基线逐值一致。

### 测试方法上的一次修正（值得记住）

无 API 环境下，应用水合会把 `localStorage` 写回默认值，**一次性 `setItem` 只在第一次导航前有效**，后续迭代会被覆盖 —— 表现为"后面几个颜色的配置莫名其妙没生效"。改用 `ctx.addInitScript`（每次导航前注入）才拿到可靠数据。另外浏览器上下文复用也会让主题串味，每个用例都要新开 context。

---

## 十、第四轮：换掉派生算法，把「所有组件」真正铺满

用户第四次反馈（截图）：主区蓝、侧栏/顶栏白、右侧栏白、设置面板白、图模式下顶部与底部仍是实色带。
原话："主题颜色怎么覆盖的，你的覆盖范围才到哪里？"

### 根因：不是漏了几个组件，是算法方向错了

前几版都是「**在白底上掺一点背景色**」：`mix(白, 背景, 0.14)` → 面板 `#e9eef7`、卡片 `#f4f7fb`。
与纯白只差 6~14/255，肉眼就是白板。所以无论怎么扩大"覆盖范围"，看到的效果都是
「主区一块蓝 + 其它全是白卡」——**覆盖范围再大也是白的**。

### 改法：从背景色出发，掺到刚好能写字

`surfacePalette.ts` 重写派生核心：

1. **面板** = 以画布色为底，朝主题基色（浅色→白 / 深色→近黑）二分掺色，掺到
   `ink` 压上去达到 **8:1** 为止。要 8:1 而不是 4.5，是因为 4.5 时面板会被掺到几乎
   等于画布、侧栏与主区糊成一片。
2. **卡片** = 从（已兜底的）面板色再朝基色走 45%（深色主题朝白走 7%）。
3. **边框** = 从面板色朝文字色掺 18%/16%，不再往黑白推（蓝调面板上会渗灰）。
4. **画布**：转录区就是画布层，消息正文直接排在它上面，所以画布本身也必须能承载
   正文 —— 只有「浅色主题 + 很深的色」「深色主题 + 很亮的色」这类组合才把画布掺到
   4.6:1（常规颜色一个像素不动）。
5. 新增 `blendToContrast()`（二分求掺色比例）与 `fitInk()`（次级/弱文字按目标对比度
   掺色，而不是写死 0.56/0.42）。

### 覆盖范围：按「没定义的 token」逐个补，不是靠眼睛找

扫全仓发现 **22 个 `--nx-*` token 被引用但从未定义**，全都退回各自 `var(…, #fff / #f8fafc / #f1f3f6)` 的硬编码兜底。这就是"漏"的系统性来源。补进 `NX_SURFACE_TOKENS`：

| 缺失 token | 兜底值（= 一直显示的颜色） | 现指向 |
|---|---|---|
| `--nx-settings-rail` | `#f1f3f6` | panel |
| `--nx-settings-surface` / `-shell` / `-input` | `#fff` / `#f8fafc` | card |
| `--nx-settings-text-faint` | `#8a97ab` | inkFaint |
| `--nx-settings-border-strong` | `#c6d0de` | borderStrong |
| `--nx-border-subtle` | `rgba(127,145,166,.2)` | border |
| `--nx-surface` | 无 | card |
| `--nx-text-secondary` / `-tertiary` | 无 | inkMuted / inkFaint |
| `--nx-muted-surface` | 无 | panel |
| `--nx-hover` / `-surface-hover` / `-control-hover` | 无 | ink 8% 叠层 |
| `--sl-azure-soft`（选中/激活底色） | `#e8f0fb` | 画布 45% × 卡片 |

另外两处在源码处改值（兜底值与字面值逐字相同，内置主题零变化）：
- `components.css` `.commandChip` 的 `#f8fafc` / `#1a1e24` → `var(--nx-surface, …)`
- 设置抽屉里 `--nx-settings-control` / `-overlay` 内置指向 `--sl-canvas`（浅色下是
  `#f5f7fa` 这种中性色），自定义背景下会变成浓色输入框 → 仅在自定义模式下改指 card/panel

### 图模式：横跨整窗的界面带一条不能漏

此前毛玻璃名单只有 `transcript / workbenchPane / threadListPanel / composer / eventPane / settingsDrawer`，
**顶栏、侧栏底部工具条、输入卡片都不在名单里** —— 于是"中间透图、上下两条白带"。
现在补上 `.topbar`（含 Electron 那条 (0,5,1) 的实色规则）、`.threadListFooter`、
`.composerInner`，并让设置抽屉内部的 `settingsBody / settingsContent / settingsRail /
settingsHeader` 全部透明（抽屉自己那层已是毛玻璃，内部再各画一层就把图挡回去了）。

### 实测（`#5f89c8`，Electron 模拟）

| | 画布 | 面板 | 卡片 | 边框 | 正文色 |
|---|---|---|---|---|---|
| 改前 | `#5f89c8` | `#e9eef7` | `#f4f7fb` | `#e6e6e6` | `#14181f` |
| 改后（浅色） | `#5f89c8` | `#93b0da` | `#c4d4eb` | `#7c95b8` | `#14181f` |
| 改后（深色） | `#5072a6` | `#384e6f` | `#465a79` | `#576986` | `#f7f9fc` |

对比度：ink/panel **8.0**、ink/card **11.8**、muted/card **6.9**、ink/canvas **5.0**。

**全组件扫查**（遍历 `.appShell *`，凡不透明底色与调色板最近色差 >12 即列出）：

| 场景 | 不透明底色元素 | 不在调色板内 |
|---|---|---|
| 浅色 + 对话视图 + 右侧栏 | 全部 | 2（品牌紫按钮 ×2） |
| 浅色 + 设置抽屉 | 全部 | 2（品牌紫按钮 ×2）+ 品牌紫 soft 选中态 |
| 图模式 | 全部 | 同上 |

**内置主题零回归**（逐值复量）：浅色 conversationPane `#ffffff`、threadListPanel `#f1f3f6`、
transcript `#f7f8fa`、commandChip `#f8fafc`；深色 `#17191c` / `#18191b` / `#1a1e24` —— 与改前完全一致。

### 测试

`tsc -b` 通过；样式/皮肤/调色板/主题持久化 **47 条全绿**；`apps/desktop/src`
**41 failed / 648**，13 个失败文件与改前**逐文件相同**（源码字符串断言过时的历史漂移）。

### 已知取舍

极端组合（浅色主题选 `#1b2430` 这种很深的色）下，画布会被掺到 `#7d8389` 才能承载正文 ——
牺牲一部分"原色还原"换正文可读。常规颜色（中明度及更亮）不受影响，画布就是所选颜色本身。

---

## 十一、第五轮：浮层、右栏、底栏与「玻璃叠两层」

用户第五次反馈（五张截图）：

1. 图模式下**右侧栏还是纯色**
2. **运行监控**这种浮层要不要也适应背景
3. **运行观察**连新主题都没适应
4. 左侧栏**最下面那一块**没变，还是纯色
5. **设置面板看着也不太对**

### 逐条定位（都是实测，不是猜）

| 现象 | 真正原因 |
|---|---|
| 右栏纯色 | `.workbenchPanel` 是满高卡片（实测 350×610 铺满整栏），把右栏那层玻璃整个盖住 |
| 左侧栏底部一条 | `.threadListFooter` 是 `.threadListPanel` 的**子元素**，两层 55% 叠成 ≈80% —— 上面透、底下实 |
| 运行监控白 | 内部三分栏写死 `rgba(248,250,252,.76)`；事件行/筛选胶囊写死 `rgba(255,255,255,.72/.68)`；任务运行时卡片 `.5` —— 实测命中 **120 个元素** |
| 运行观察不跟随 | 面板本身跟随（`var(--nx-panel)`），但里面同样是那批硬编码白 |
| 设置面板不对 | 内容区用 `--sl-canvas` 打底（浅色主题下是 #f7f8fa 淡灰），自定义背景下变成一大片浓色；输入框 `background: var(--sl-canvas) !important` 变成一个个浓色洞 |
| 玻璃整体偏实 | 68% 的卡片色压在**浅色图**上，肉眼就是白 —— 这是"还是纯色"的观感来源 |

### 改法

- **毛玻璃分两档**：常驻界面（转录区/侧栏/右栏/顶栏/输入区）**55%**，对话类浮层（设置抽屉/运行监控/运行观察）**90%**。
  78% 试过，浮层背后的正文会"透"进对话框里发花；90% 只在边缘留一点图的痕迹。
- **禁止玻璃叠两层**：`threadListFooter`（子元素）改成透明，由父级侧栏那层玻璃承担；
  `composerInner` 从玻璃名单移出，保持实心卡片（和消息气泡一致）。
- **右栏**：`.workbenchPanel`、`.agentStagePanel` 图模式下透明，只留里面的内容卡片。
- **浮层硬编码白**：`components.css` 里那 5 处 `rgba(255,255,255,.5~.72)` 与两处
  `rgba(248,250,252,…)` 全部改由 `color-mix(in srgb, var(--sl-card) …%, transparent)` 承担
  （选中态 `--selected/--active` 用 `:not()` 排除，不压掉强调色）。
- **设置**：`.settingsContent` 透明（由外层卡片色承担）；`.setField`/`.dropdownButton`
  改成「卡片色 82% + 文字色 18%」的内凹色，不再是浓色洞。
- **面板与画布的最小可辨差 10 → 14**：浅色背景下（如 `#eef2f7`）掺出来的面板会和画布
  同值，整窗又变回一块白。实测 `#eef2f7` → 面板 `#dee1e4`，层级看得见。

### 复验（`#5f89c8`）

| | 常驻界面 | 浮层 |
|---|---|---|
| 纯色模式 | 画布 `#5f89c8` / 面板 `#93b0da` / 卡片 `#c4d4eb` | 面板色 + 卡片色，无白板 |
| 图模式 | 55% 卡片色 + blur(14px) | 90% + blur(22px) |

实测元素：`.runMonitorPanel` = card、`.runExplorer/.traceTimeline/.traceInspector` = transparent、
`.taskObserverPanel` = panel、`.threadListFooter` = transparent（父级承担）、
`.settingsRail` = panel、`.settingsBody` = card。

内置主题复量与基线逐值一致（`#ffffff` / `#f1f3f6` / `#f7f8fa` / `#17191c` / `#f8fafc`）。
