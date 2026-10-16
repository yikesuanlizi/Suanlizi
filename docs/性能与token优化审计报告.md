# 内核与速度优化审计报告（Suanlizi Agent OS）

审计范围：`packages/runtime`、`packages/context`、`packages/model-gateway`、`packages/memory`、`packages/storage`、`packages/tools`、`apps/web`。
方法：源码通读 + 两路并行专项审计 + 对每个关键结论回到源码逐一复核（下方每条均标注 `file:line` 并已亲自验证）。

---

## 一句话结论

项目已经有**诊断能力**（`cacheShape.ts` 会报告 prompt 前缀不稳定、`cache.diagnostics` 事件会推给前端），但**只诊断不修复**：system prompt 每轮必然变化导致 Anthropic 缓存命中率恒为 0；同时存储层把「取最近 50 条」实现成「解析整个线程文件」。

按下面 P0 五项改，**不损失任何效果**，多轮会话的输入 token 有望降到当前的 1/3 ~ 1/5，长线程每轮延迟下降一个数量级。

---

## P0 —— 缓存与计数（收益最大，改动可控）

### P0-1 Anthropic prompt cache 命中率恒为 0（system 前缀每轮必变）

三个独立原因叠加：

1. `packages/runtime/src/middleware.ts:464` — `当前日期时间：${new Date().toISOString()}` 被写进 system prompt。`buildDynamicContext` 的结果由 `createDynamicContextMiddleware` 追加进 `messages[0]`（`middleware.ts:341-355`）。毫秒级时间戳意味着 **system 前缀第一个字节就变了**。
2. `packages/runtime/src/agent.ts:5271-5310` — cold memory 是**按本轮 userInput 检索**的，结果拼进 system（`agent.ts:5245-5248`）。行内还带浮点 `score=0.87`（`agent.ts:5303`），检索排序抖动直接改写 system。
3. `packages/model-gateway/src/gateway.ts:1451-1454` — `cache_control` 打在**整块** system 文本上。前缀一变，整块重写缓存。

而 `gateway.ts:1535-1613` 全请求只有 2 个 breakpoint：system 块 + 最后一条 user 的最后一个 text 块。**tools schema 完全没有 `cache_control`**，而 tools 在 Anthropic 里同样属于可缓存前缀 —— 12 个工具序列化后约 8k–15k token，这是最大的一块，却在每轮全价重写。

> 注：`cacheShape.ts` 已经能算出 `systemHash`/`toolsHash` 并在 `agent.ts:3214-3224` 发出 `stable: false`。也就是说系统早就知道前缀不稳定，但没有用这个信号去修。

**改法**：
- 把 system 拆成**两个 Anthropic text block**：稳定块（base prompt + AGENTS.md + skills）单独打 `cache_control`；易变块（时间、checkpoint、fileChanges、memory 检索结果）放在其后**不打** `cache_control`。`gateway.ts:1451` 现在是拼接成单 block，需要支持多 block 透传。
- `当前日期时间` 改为 turn 粒度注入，或表达为「今天是哪天」（日粒度天然稳定）。
- cold memory 的 `score` 从 prompt 里去掉，或量化到 1 位小数。
- tools 单独打一个 `cache_control` breakpoint（Anthropic 最多支持 4 个）。

### P0-2 全仓存在 5 套互不一致的 token 估算，中文场景低估 60%+

| 实现 | 位置 | 公式 |
|---|---|---|
| runtime | `agent.ts:7293` | `ceil(chars/4) + msgs*3 + img*85` |
| context | `contextEngine.ts:14` | `ceil(chars/3.5)` |
| gateway | `gateway.ts:742-755` | `/3`，且**把输出预算 `max_tokens` 加进了输入估算** |
| memory | `memory.ts:91` | `tokensPerChar: 0.25` |
| harness | `harnessContext.ts:35` | `ceil(chars/4)` |

`AGENTS.md` 是纯中文（本仓 12,072 字符），中文实际约 1.5 字符/token，用 `/4` 会**系统性低估 60% 以上**。后果：`fitMessagesToBudget(…, 40_000)` 实际放行了 6 万+ token 的请求，会撞 provider 上下文上限或被服务端静默截断。

更严重的是 `agent.ts:7269-7298` 的 `estimateRuntimeChatTokens` **完全不统计 `tool_calls` 与 `reasoning_content`**，而 gateway 侧（`gateway.ts:746-754`）是统计的 —— 同一份请求两处算法给出不同结论。

**改法**：在 `packages/protocol` 里放一个共享 `countTokens()`（ASCII 0.25 / CJK 0.7 加权，或直接引 tiktoken），全仓统一；修掉 `gateway.ts:753` 把 `max_tokens` 计入输入的错误。

### P0-3 `fitMessagesToBudget` 同时是 O(n²) 和正确性 bug

`packages/runtime/src/agent.ts:7252-7267`：

```js
for (let index = middle.length - 1; index >= 0; index -= 1) {
  const candidate = [first, middle[index], ...retained, last];
  if (estimateRuntimeChatTokens(candidate).inputTokens <= maxTokens) { retained.unshift(middle[index]); }
}
```

- **性能**：每条消息都全量重算一次 token + 新建一个数组。50 条消息 ≈ 数十万次字符遍历。而它每次模型请求都跑（`agent.ts:3211`），加上 `buildMessages` 里两次（`agent.ts:5176`/`5198`）。
- **正确性**：assistant 带 `tool_calls` 与后续 `role:'tool'` 是**配对**的。这个循环逐条独立判断，会留下 `role:'tool'` 却丢掉对应的 assistant `tool_calls`（或反之），产生孤儿消息。`gateway.ts:1576` 的 `appendAnthropicToolResultIfValid` 会**静默丢弃**找不到配对的 tool_result —— 模型看到工具调用却没有结果，既掉效果又白花 token。

**改法**：先按 message 算一次 token，改成从后往前累加 running sum（O(n) 零分配）；丢弃粒度改为**整个 turn**，并在 turn 边界校验 tool 配对完整。

### P0-4 `getRecentItems(50)` 会解析整个线程文件

`packages/storage/src/store.ts:918-921`：

```js
async getRecentItems(threadId, maxItems = 100) {
  const all = await this.getItems(threadId);   // ← 无 limit，全量
  return all.slice(-maxItems);
}
```

`getItems`（`store.ts:872-921`）做 `fs.readFile(整个 rollout)` → `split('\n')` → 对**每一行** `JSON.parse` → 过滤 → 丢弃除最后 50 条外的一切。rollout 是无上限增长的 append-only JSONL。

更糟的是它在热路径上反复触发：`agent.ts:5165`（每次 `buildMessages`）、`middleware.ts:397`（每次 `beforeModel`）、`agent.ts:5760`（`maybeAutoCompact` 在 **while 循环内每次迭代**都调）、`harnessContext.ts:225`、`taskHarness.ts:624`。另外 `getItems` 内部还会调 `getTurns`（`store.ts:914`），又多 2 次 SQL。

50MB 的线程，这就是每轮数秒的纯 CPU 空转。

**改法**：rollout 是 append-only 的，天生适合尾部读取 —— `fs.open` → `stat` → 从文件尾回读一个有界 buffer，只解析完整的末 N 行。追加时记录行偏移量做索引更好。

### P0-5 SQLite 未启用 WAL，monitor 事件每条一个隐式事务

全仓 `grep journal_mode` **零命中**。默认 rollback journal 下每次写入都要建日志 + fsync。

而 `store.ts:1552-1581`（`appendRunEvent`）和 `store.ts:1647-1693`（`appendRunTraceEvent`，每条事件含 1 次 SELECT + 1 次 UPSERT + 1 次 INSERT）是**每事件一个隐式事务**。这些事件在一次工具调用里会触发十几次（`tool.started`、`tool.completed`、`middleware.*`、`item.*`），全部是主线程上的同步阻塞写。

**改法**：`initSchema`（`store.ts:365`）里一次性 `PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;`，并把 trace 事件缓冲后按 50ms 或 turn 结束批量落库。

---

## P1 —— 单点收益，改动小

| # | 位置 | 问题 | 建议 |
|---|---|---|---|
| 1 | `gateway.ts:2054` | `entry.args += delta.partial_json` 后 yield **累积全量**字符串，10KB 参数即 O(n²) 拷贝 | yield delta，agent 侧自行累加（两端一起改，协议不变） |
| 2 | `gateway.ts:1541` | Anthropic 工具转换丢 `additionalProperties: false`（`builtin.ts:756,764` 有设），模型无法区分可选参数，靠描述猜 | 透传完整 schema；同时可省掉工具描述里的冗长说明 token |
| 3 | `agent.ts:7302`、`mcpClient.ts:432` | `JSON.stringify(payload, null, 2)` 漂亮打印，结构化 JSON **膨胀 20–40%** | 改无缩进；在 `formatToolHistoryPayload` 统一收口 |
| 4 | `agent.ts:486` | `toolBindingMode` 默认 `'eager'`，全量注入 8–15k token 的工具 schema | 默认改 `'delayed'`。`toolSearch.ts` + `agent.ts:3117-3121` 已完整实现，只是没默认开 |
| 5 | `agent.ts:5227-5269` | `loadAgentsMd` 每次 `fs.readFile`；`recordMemoryUsage` 在 `agent.ts:5286-5298` 串行 await | 按 `(path, mtime)` memoize；改 `Promise.all`（已有逐条 try/catch，安全） |
| 6 | `tools/registry.ts:185-203` | `toOpenAITools` 每次模型请求重建（分配数组 + 2 个 Set + `localeCompare` 排序） | registry 内缓存，register/alias 时失效 |
| 7 | `store.ts:864` | `appendItems` 每次 append 都 `await fs.mkdir(..., {recursive:true})`，首次之后全是空 syscall | 构造时建一次目录，从热路径移除 |
| 8 | `tools/builtin.ts:1078-1090` | `walkAndSearch` 对每个文件串行 `stat` + `readFile`（5000 文件 = 1 万次串行 syscall），且 `readdir(withFileTypes)` 之后 `stat` 是冗余的 | 去掉冗余 stat，改有界并发池（~16） |
| 9 | `agent.ts:3704-3728` | `systemMonitorLevel` 到 `moderate` 就把并行批大小压到 1，6 个并行 `read_file` 全变串行（6× 延迟） | 只读工具在 moderate 下保持并发 2，而不是 1 |

## P2 —— 正确性 bug（顺带修）

1. **compaction 重建后动态上下文永久丢失**：`agent.ts:3135-3148` 重建 messages 换掉了 system message，但 middleware 的 `turnCache` 里 `cached.inserted` 仍是 true（`middleware.ts:331`），`beforeModel` 不会补回 —— 这一轮模型拿不到日期、权限、checkpoint、fileChanges。
2. **工具配对孤儿**：见 P0-3。
3. **`context_compaction` 摘要双份注入**：`agent.ts:5264` 注入 system，`agent.ts:5168-5171` 又把 item 放进 messages，且该 item 被显式豁免过滤（`agent.ts:5169`）—— 1000–8000 token 的摘要每次翻倍。
4. **`estimateRuntimeChatTokens` 与 gateway 算法不一致**：见 P0-2。
5. **前端 memo 失效**：`ItemView.tsx:264` 的 `childActivityByThread = {}` 是**默认参数**，每次渲染都是新对象，导致 `main.tsx:3076` 的 memo 比较恒不成立。

## P2 —— 前端渲染

- `threadView.ts:125` `applyAgentMessageDelta` 每个 SSE delta 都 `current.map()` 全量遍历并新建数组。50 token/s × 2000 items = 10 万次/秒的无用比较。改用 `Map<itemId, index>` 索引，或把 delta 合并到 50ms 缓冲再提交。
- `threadView.ts:188` `turnOrder.includes(key)` 在循环里 → O(n²)，改 `Set`。
- `apps/web/src` 全仓无任何列表虚拟化（`react-window` / `IntersectionObserver` 零命中）。transcript 单调增长且每项是带代码块和 ANSI 解析的组件树，是最该窗口化的对象。不想加依赖的话，`content-visibility: auto` + `contain-intrinsic-size` 就能拿到大部分收益。

---

## 建议执行顺序

**第一批（一个 PR 内做完，互相独立可验证）**
P0-2 统一 token 计数 → P0-3 O(n) + turn 粒度裁剪 → P0-4 尾部读取 → P0-5 WAL + 批量写。

这四项都是行为保持的直线改动，且 token 计数必须先修 —— 计数不准的话，后面所有裁剪优化都建立在沙子上。

**第二批（缓存专项，需配套测试）**
P0-1 system 分块 + tools breakpoint + 时间戳降粒度。
这块要动 `gateway.ts` 的 Anthropic 转换结构，建议先补一个「连续 N 轮 systemHash 稳定」的测试再改。

**第三批**
P1 表格逐条 + P2 正确性修复（尤其是 compaction 丢动态上下文，那个是真 bug）。

**风险点提醒**
- `fitMessagesToBudget` 改成 turn 粒度后，短线程历史保留量会变化，需要确认 `agent.test.ts` 里没有断言精确的消息条数。
- 尾部读取要处理「最后一行可能不完整」（进程崩溃留下的半行），需要向后扫描到上一个 `\n`。
- 统一 token 计数会**改变裁剪行为**（中文从低估变准确），实际送出的上下文会变小。这是修正，但上线前值得跑一轮真实长会话对比效果。

---

## 附：可参考的开源实践

- **Anthropic prompt caching 官方指南**：最多 4 个 `cache_control` breakpoint；稳定前缀必须**逐字节一致**（这就是时间戳绝对不能进 system 的原因）；tools schema 是可缓存前缀的一部分。
- **Claude Code / Aider 的上下文管理**：都不把「每轮变化的状态」放进 system prompt，而是放进 user 消息尾部 —— 本项目的 `turnCache` 机制已经接近这个思路，只是挂错了位置。
- **LangGraph / OpenAI Agents SDK 的 message trimming**：都按 **turn 而非单条 message** 裁剪，且显式维护 tool_call ↔ tool_result 配对 —— 对应 P0-3 的改法。
- **better-sqlite3 官方建议**：写密集场景开 WAL + `synchronous=NORMAL`。本项目已用 better-sqlite3（`storage/package.json:16`），但没开。
- **SQLite JSONL 尾部读取**：`cline` / `aider` 的 session log 都做增量读取而非全量重解析，对应 P0-4。

## 未验证风险

- 本次为**纯静态审计**，未运行性能基准测试。所有「收益」为代码路径推断的量级估计，实际数字需在 P0 落地后用 `cache.diagnostics` 事件和 `context.token_estimate.updated` 事件实测校准。
- 未修改任何代码，工作树保持干净。所有结论均标注了可独立复核的 `file:line`。