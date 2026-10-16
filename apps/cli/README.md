# @suanlizi/cli — 无界面命令行入口

以 headless 方式调用 Suanlizi 内核：不启动 Electron、不启动浏览器、不打开 Web UI。
内核本身（`packages/runtime` 的 AgentLoop、`packages/storage`、`packages/model-gateway`、
`packages/protocol`）没有任何 UI 依赖，因此 CLI 可以直接复用它们；
依赖方向保持单向（apps 依赖 packages，反向不成立）。

## 命令

### `suanlizi run <文本>`

执行一轮对话，打印助手输出与 token 用量摘要（输入 / 输出 / 缓存读 / 缓存写）。

```bash
suanlizi run "总结这个仓库的结构"
suanlizi run --thread <threadId> "继续上一轮"
```

**需要先配置模型凭据。** 未配置时命令会打印可操作的提示并以退出码 3 结束，
不会伪造成功结果。配置方式二选一：

1. 启动一次桌面版或 Web 版，在「设置 → 模型」里选好 provider 并保存 API key；
   模型选择（provider/model/baseUrl）存在 `<数据目录>/threads.db` 的
   `runConfig.default` 设置里，API key 写入 `<数据目录>/provider-config.json`，
   CLI 会从这两处读取；
2. 直接给环境变量：`OPENAI_API_KEY=sk-... suanlizi run "你好"`，
   也支持 `SUANLIZI_PROVIDER` / `SUANLIZI_MODEL` / `SUANLIZI_BASE_URL` / `SUANLIZI_API_KEY`。

CLI 使用只读沙箱预设（`read_only`）、空工具注册表和全拒绝审批处理器，
因此不会改动工作区文件或执行本地命令。

### `suanlizi bench`

内核热路径基准，**完全离线**，不调用任何模型 provider，也不需要 API key。

```bash
suanlizi bench                        # 默认规模
suanlizi bench --turns 2000           # 历史最大档位（默认 500）
suanlizi bench --history 1200         # 每条消息的目标字符数（默认 600）
suanlizi bench --lines 50000          # rollout 行数（默认 20000）
```

测量三条路径：

| 场景 | 说明 |
| --- | --- |
| 消息预算裁剪 | 对递增规模的合成历史跑 `fitMessagesToBudget` 等价路径，报告 token/s，并判定是否接近 O(n²) |
| rollout 尾部读取 | 在临时目录造 N 行合成 rollout，测 `LocalThreadStore.getRecentItems` 的行/s |
| 工具 schema 序列化 | 测把工具定义 `JSON.stringify` 成请求体的耗时与字节数 |

复杂度判定用首末档的「每条消息耗时」比值，而不是逐档比值——
小规模下逐档比值会被计时噪声主导，得不出可靠结论。

临时数据目录在基准结束后自动清理，不留残留。

### `suanlizi threads list`

列出数据目录中的线程、标题、状态与条目数，证明持久化和恢复在无界面下可用。

```bash
suanlizi threads list
```

空目录会给出提示而不是报错。

## 数据目录

按以下优先级解析，且**只在该目录内写数据**：

1. `SUANLIZI_DATA_DIR`
2. `SUANLIZI_PORTABLE_DATA_DIR`
3. `<仓库根>/app-data`（从当前目录向上查找 `package.json` 定位）

CLI 不会在仓库内创建 `.nexus/` 或 `.suanlizi/`。

## 构建

```bash
npm --workspace @suanlizi/cli run build   # 等价于 npx tsc -b apps/cli
node apps/cli/dist/index.js help
```

产物入口为 `dist/index.js`，`package.json` 里以 `suanlizi` 作为 bin 名。

## 与 kernel 的同步约定

`src/benchTrim.ts` 逐行镜像了 `packages/runtime/src/agent.ts` 里的 `fitMessagesToBudget`
与 `estimateRuntimeChatTokens`——这两个函数目前是 `agent.ts` 的模块内私有实现，
没有从 `@suanlizi/runtime` 包入口导出，CLI 无法直接引用。

如果生产实现发生变更，**必须同步修改 `src/benchTrim.ts`**，否则基准测的就不是真实热路径了。
更好的做法是把这两个函数导出到包入口，之后删掉 CLI 侧的镜像。