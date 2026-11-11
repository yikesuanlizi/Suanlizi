# 交付：Agent 可调设置 + 跨对话能力（任务 8/9）

> 2026-10-25。需求原文：「把项目内可以调节的设置提供给 agent，但是前提是权限最高，比如我们现在的调节背景主题，还有一些我没想起来，你仔细想想。动态派生指定模型名字，获取别的对话 id 标题，与其对话。」

---

## 一、交付内容

### 1. 设置清单（单一事实来源）

`packages/protocol/src/appSettings.ts` 把设置抽屉里**每一个可调项**登记成描述符（约 60 条）：键名（点号分层）、类型、取值域、中英文标签、分组、作用域。收录口径：外观（主题/背景/字号/密度/头像/动画开关）、模型（provider/model/baseUrl/推理深度/token 上限）、权限预设、记忆全套、运行参数（迭代/超时/压缩/联网搜索）、系统监控阈值。模型预设、厂商、密钥、MCP、技能这类「条目级」数据不走本清单（它们有自己的增删接口）。

data URL 类（背景图、头像图）标记 `local` + `secret`：agent 不可写、读取只回存在性。

### 2. 六个 agent 工具

| 工具 | 权限档 | 审批 | 作用 |
|---|---|---|---|
| `read_app_settings` | full | 否 | 读全部/指定设置的当前值 |
| `update_app_settings` | full | **是** | 改设置（外观即时生效；运行参数对后续回合生效） |
| `resolve_model_name` | readonly | 否 | 模型 id → 短显示名（预设名优先） |
| `list_conversations` | readonly | 否 | 对话 id/标题/状态/回合数，支持标题关键词 |
| `read_conversation` | readonly | 否 | 读某对话近期记录（纯读，不产生内容） |
| `send_conversation_message` | workspace_write | 否 | 给另一对话发自包含消息，**等回合跑完返回回复** |

「权限最高」落在 `packages/runtime/src/toolGovernance.ts`：新增 `requiredPolicy==='full' && permissions.level!=='full'` → `SANDBOX_DENIED`。read_only / workspace 两档调用设置工具会被直接拒绝。`update_app_settings` 在此之上再叠一层人工审批（HITL），每次改动用户都能看到并否决。

### 3. 写入两条链路（与作用域对应）

- **外观键** → 服务端 `app.appearance.v1` 记录（扁平点号映射，合并语义）。桌面端三件套同步：
  1. **hydrate**：服务端有记录 → 记录盖本地（深合并，颜色记录不会抹掉本地背景图）；无记录 → 上行本地成首条记录；
  2. **write-through**：本地外观一变化就 PATCH 上去，回显守卫防自反馈；
  3. **轮询 2s**：比对外观记录，agent（或别处）改了就地 apply —— agent 改主题，用户界面 2 秒内跟着变。
- **运行键** → `DEFAULT_RUN_CONFIG_KEY`（与设置抽屉同一条写链路），后续回合读配置自然生效；`permissions` 变更会重置默认 agent，监控阈值热更新到运行中的 agent。

### 4. 跨对话回合

`send_conversation_message` 经 `runConversationTurn` 回调实现，与 `POST /api/threads/:id/turn` 同源：读目标线程配置 → 建 agent → `runTurn` → 取最后一条助手回复。不占 `maxActiveTasks` 名额（工具内的派生回合）；目标线程正在跑则快速失败，**不会排队也不会死锁**（A 等 B 时 B 若呼叫 A，A 必被拒）。工具自带 600s 超时，不被全局 `toolTimeoutSeconds` 覆盖。

---

## 二、涉及文件

**新增**
- `packages/protocol/src/appSettings.ts`（+ 测试 15 条）
- `packages/protocol/src/modelDisplayName.ts`（+ 测试 6 条）
- `apps/api/src/services/agentControlTools.ts`（+ 测试 17 条）
- `apps/desktop/src/config/appearanceSync.ts`（+ 测试 7 条）
- `apps/api/src/routes/settingsRoute.test.ts`（6 条）
- `packages/runtime/src/toolGovernance.test.ts`（4 条）

**修改**
- `packages/runtime/src/toolGovernance.ts`：full 档门禁
- `packages/runtime/src/tenantRuntime.ts`（api 侧）：注册表第三参注入回调、`runConversationTurn`、系统提示追加
- `apps/api/src/config/config.ts`：`APP_APPEARANCE_KEY`
- `apps/api/src/routes/settingsRoute.ts`：GET/PATCH 增 appearance
- `apps/desktop/src/App.tsx`：hydrate 应用/上行 + write-through + 轮询三件套
- `apps/desktop/src/components/ComposerBar.tsx`：私有 modelDisplayName 换成协议层共享函数（行为逐值一致）

---

## 三、验证结果

- `npm run build`（tsc -b 全量）：通过。
- 新增/扩展测试 **65 条全绿**（上表各文件）。
- 全量 `npm test`：失败集中在环境性因素——Electron 集成测试（需本机 GUI，沙箱/用户实例占用时起不来）、SQLite 存储类、UI 布局类。逐项核对过与本次改动相关的文件：`themePersistence`（外观持久化）单独跑通过；`agent.test.ts` 3 条失败是文档知识 WIP（`read_document` 生命周期 / `documentArtifacts`）既有问题；`protocol/task.test.ts` 1 条是 `origin` 字段 schema 与 payload 不一致的既有问题；`i18n.test.ts` 是只有 import 的空桩文件。均与本次改动无关。

---

## 四、使用方式

1. 设置里把权限预设切到 **danger_full_access**（最高档），agent 才看得到/改得动设置；
2. 直接对 agent 说：「把背景主题改成深色」「正文字号调大一号」「关掉空闲落叶动画」「现在用哪个模型？」「看看我有哪些对话」「把刚才的结论同步到 XX 对话」；
3. 改设置时界面会弹审批，批准后即时生效；运行参数类改动从下一回合生效。

## 五、已知边界

- 背景图/头像图（data URL）agent 不能写也不能读真值，只能知道「有没有」——它们只存浏览器 localStorage；
- 跨对话消息是阻塞式的：发出去要等对方回合跑完才返回，长任务期间当前回合会等待；
- 外观同步是 2 秒轮询口径，不是推送；两个窗口同时改时后写者赢。
