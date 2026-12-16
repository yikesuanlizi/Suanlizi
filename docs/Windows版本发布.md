# Windows 版本发布

## 目的

提交可追溯源码，使用 GitHub CLI 跟踪 GitHub Actions 构建，并在安装包和校验文件完整上传后公开 Release，避免只有标签却没有可下载安装包的空发布。

## 发布步骤

1. 统一根目录、各 workspace 的 `package.json` 及 lockfile 版本；新增 `docs/releases/v版本.md` 中文发行说明。
2. 审阅改动，排除密钥、运行数据库、个人日志、临时文件及验收截图。运行源码产物检查、TypeScript 构建和相关回归。
3. 提交并推送发布分支，创建与根版本一致的 `v版本` 标签，再推送标签。
4. 工作流尚未进入默认分支时，不要使用按文件名查询 workflow 的命令（会得到 404），改按标签查询运行记录。标签触发 `.github/workflows/release-windows.yml`。使用 `gh run list --branch v版本` 查询构建，再用 `gh run view 运行ID` 查看结果和失败日志。
5. 流水线使用 Windows runner 和 Node.js 24，依次安装锁定依赖、构建与回归、执行 `npm run desktop:build`，生成 Windows x64 NSIS 安装包和 `SHA256SUMS.txt`。
6. 产物先保存在 Actions artifact；再通过 `gh release` 创建草稿、上传附件，成功后才转为公开发行版。
7. 使用 `gh release view v版本 --json assets,isDraft,tagName,url` 核对公开状态和附件。需要时通过 `gh release download` 下载，并独立计算 SHA256 比对。

## 限制与失败处理

- 当前打包目标仅为 Windows x64，不声明支持 macOS、Linux 或 ARM 安装包。
- 现有桌面架构不随安装包托管独立 API 服务，发行说明必须明确该前提；安装版只负责将 `/api` 转发至配置地址。
- 流水线不运行开发服务或安装向导，不操作本地用户数据库；本地构建也不代表已做全新系统的安装后验收。
- 未配置发布者签名证书时，不声称安装包已签名。
- 不覆盖已发布版本的标签。失败时先查看日志、修复源码，在尚未发正式标签前验证；已发布版本应递增版本。
- 只有同一提交的临时网络/runner 故障才适合 `gh run rerun`；不能用重跑掩盖测试失败。
