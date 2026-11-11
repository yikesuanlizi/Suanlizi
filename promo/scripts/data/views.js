/**
 * 五个视角对应产品五个真实能力面。
 * shape 决定粒子目标形状，palette 决定配色，camera 决定机位。
 */

export const PALETTES = {
  lime: { a: 0x8fd94f, b: 0x2fd6c4, hot: 0xfff2c0, core: 0xb9e04a, edge: 0x1f2a22, ring: 0x2a3a2e },
  ice: { a: 0x6fe3ff, b: 0x9d7cff, hot: 0xeaf6ff, core: 0x8fd8e8, edge: 0x1c2630, ring: 0x27343f },
  ember: { a: 0xffb057, b: 0xff6b5e, hot: 0xfff0d0, core: 0xe8974a, edge: 0x33241a, ring: 0x3d2c1e },
  violet: { a: 0xc08cff, b: 0x6f7dff, hot: 0xf4e9ff, core: 0xa87ae0, edge: 0x241c33, ring: 0x2e2440 },
  moss: { a: 0x7ee787, b: 0x4fd1c5, hot: 0xf0ffe8, core: 0x86c96a, edge: 0x1c2a1e, ring: 0x26331f },
};

export const VIEWS = [
  {
    id: 'runtime',
    index: '01',
    label: '运行时',
    en: 'Runtime',
    shape: 'torus',
    palette: 'lime',
    camera: { position: [0.4, 0.9, 8.6], target: [0, 0, 0] },
    title: 'Agent 循环，\n每一步都可中断',
    body: '主循环把模型响应、工具调用与观察串成一条可恢复的链。每轮结束都写入 checkpoint，停止、断线、冷启动之后都能从原处续跑。',
    points: [
      { k: '状态机', v: 'idle / running / interrupted / completed / failed 全量终态' },
      { k: '上下文压缩', v: '轻记忆 + episode + 结构化 summary 三级触发' },
      { k: '子 Agent', v: '继承父级权限，且只能收紧不能放宽' },
    ],
    metric: { value: '3', unit: '级', label: '上下文压缩层级' },
  },
  {
    id: 'tools',
    index: '02',
    label: '工具层',
    en: 'Tooling',
    shape: 'lattice',
    palette: 'ice',
    camera: { position: [2.6, 1.6, 8.2], target: [0, 0, 0] },
    title: '所有工具，\n先过权限这关',
    body: 'Shell、文件读写、patch、搜索、git 在进入模型之前先落到白名单与工作区边界上。写入与命令类操作在 UI 内逐条审批，不放行就没有副作用。',
    points: [
      { k: '权限预设', v: 'read_only / workspace / danger_full_access 三档' },
      { k: '执行策略', v: '按白名单、确认、禁止规则分发，超时写入终态' },
      { k: 'MCP 治理', v: '运行时懒加载，连接状态在配置界面可见' },
    ],
    metric: { value: '3', unit: '档', label: '权限预设强度' },
  },
  {
    id: 'memory',
    index: '03',
    label: '记忆',
    en: 'Memory',
    shape: 'spiral',
    palette: 'violet',
    camera: { position: [-1.2, 2.4, 8.9], target: [0, 0, 0] },
    title: '记忆会沉淀，\n而不是无限堆积',
    body: '对话记忆、经验模式与知识库快照各走各的通道。成功的做法被记下来重试，失败的处理被标为经验，冷记忆在合适的时机被唤回。',
    points: [
      { k: '经验记录', v: '可复用的成功与失败模式分开入库' },
      { k: '知识库', v: '快照 + 索引 + FTS 检索，引用可回溯' },
      { k: '分支回滚', v: '对话可分支、可回滚，不破坏原线程' },
    ],
    metric: { value: '∞', unit: '', label: '回合记忆容量' },
  },
  {
    id: 'browser',
    index: '04',
    label: '浏览器',
    en: 'Browser',
    shape: 'panels',
    palette: 'ember',
    camera: { position: [0.2, 0.6, 9.2], target: [0, 0, 0] },
    title: '你看到的页面，\n就是 Agent 在操作的页面',
    body: 'Agent 与你共享同一个可见的 WebContentsView。导航、点击、输入实时发生在你眼前，你可以随时接管，被驱动的 DOM、Cookie 与会话始终一致。',
    points: [
      { k: '单一会话', v: '同一 DOM / Cookie，不存在影子浏览器' },
      { k: '策略前置', v: 'CDP 动作强制经过 orchestrator 与预算账本' },
      { k: '人工接管', v: '用户随时插队，无需重放或重连' },
    ],
    metric: { value: '1', unit: '个', label: '共享可见会话' },
  },
  {
    id: 'skills',
    index: '05',
    label: '技能',
    en: 'Skills',
    shape: 'knot',
    palette: 'moss',
    camera: { position: [0, -1.4, 8.4], target: [0, 0, 0] },
    title: '技能像函数，\n有前置也有后校验',
    body: '每个技能走 prepare → execute → verify 三段。执行前做前置检查与备份，执行后按能力回滚，失败原因写进可追溯的记录，而不是留一句报错。',
    points: [
      { k: '本地技能库', v: '按任务自动匹配，GitHub URL 一键安装' },
      { k: '失败回滚', v: '按技能能力回滚到执行前状态' },
      { k: '扩展协议', v: 'Skills / Hooks / MCP / A2A 四条接入通道' },
    ],
    metric: { value: '4', unit: '条', label: '扩展接入通道' },
  },
];

export const CAPABILITIES = [
  {
    title: '本地优先',
    body: '数据只落在本机 app-data/。不依赖 ChatGPT 登录，不强制 OpenAI API，不绑定云端任务服务。',
    tag: 'local-first',
  },
  {
    title: '可恢复运行',
    body: '每轮对话与每次工具调用后写入 checkpoint，断点续跑与冷启动恢复是同一条路径。',
    tag: 'runtime',
  },
  {
    title: '三档权限',
    body: '只读、工作区内可写需审批、完全访问。客户端状态不是安全边界，服务端会再校验一次。',
    tag: 'security',
  },
  {
    title: '模型无关',
    body: 'Ollama、LM Studio、vLLM、OpenAI-compatible 端点统一在 model-gateway 适配。',
    tag: 'gateway',
  },
  {
    title: '上下文预算',
    body: '环境、任务与项目上下文按回合编译，token 逼近阈值自动触发压缩，变更后缓存失效。',
    tag: 'context',
  },
  {
    title: '多端接入',
    body: 'Web 控制台、Electron 桌面端、CLI，以及钉钉、微信等 IM 桥接共用同一套运行时。',
    tag: 'surfaces',
  },
];

export const ARCHITECTURE = {
  protocol: ['事件协议', 'Thread / Turn / Item', '审批协议', '错误码', '任务类型'],
  core: [
    { name: 'runtime', desc: 'Agent 主循环、状态机、checkpoint' },
    { name: 'model-gateway', desc: '多 provider 统一调用与流式适配' },
    { name: 'tools', desc: 'Shell / 文件 / patch / 搜索 / git' },
    { name: 'sandbox', desc: '路径边界、命令白名单、进程收口' },
    { name: 'storage', desc: 'SQLite + JSONL 持久化与恢复' },
    { name: 'context', desc: '上下文编译与预算控制' },
    { name: 'memory', desc: '对话记忆与经验缓存' },
    { name: 'extensions', desc: 'Skills / Hooks / MCP 注册表' },
    { name: 'wiki-core', desc: '知识库索引、快照与引用' },
    { name: 'browser-runtime', desc: 'sidecar 生命周期与页面枚举' },
  ],
  apps: ['api 编排层', 'web 控制台', 'desktop 外壳', 'cli', 'bot 桥接'],
};

export const BOOT_LOG = [
  { t: '00.00', text: 'suanlizi runtime 1.9.0 — 本地单用户模式' },
  { t: '00.14', text: 'storage 挂载 app-data/ (sqlite + jsonl)' },
  { t: '00.29', text: 'model-gateway 就绪 — ollama, lmstudio, vllm, openai-compatible' },
  { t: '00.41', text: 'tools 注册 12 项 — shell, fs, patch, search, git' },
  { t: '00.58', text: 'sandbox 策略载入 — read_only / workspace / danger_full_access' },
  { t: '00.72', text: 'extensions 扫描 skills — 3 个可用' },
  { t: '00.86', text: 'browser-runtime sidecar 握手成功 (cdp)' },
  { t: '00.97', text: 'API 监听 http://127.0.0.1:4127 — 就绪' },
];
