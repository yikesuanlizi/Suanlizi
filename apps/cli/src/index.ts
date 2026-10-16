#!/usr/bin/env node
// Suanlizi CLI 入口：headless 调用内核，不启动 Electron 或浏览器。
//
// 重要：@suanlizi/model-gateway 在模块加载期读取 SUANLIZI_DATA_DIR 来定位
// provider-config.json，因此数据目录必须在任何内核包被 import 之前解析完成。
// 除入口的静态 import 外，子命令都使用动态 import。
import { parseArgv, readInt } from './argv.js';
import { resolveDataDir } from './dataDir.js';
import { EXIT_FAILED, EXIT_OK, EXIT_USAGE } from './types.js';

const USAGE = `suanlizi — 无界面调用 Suanlizi 内核

用法：
  suanlizi run <文本>              执行一轮对话，打印输出与 token 用量（需要模型凭据）
  suanlizi bench [--turns N]        离线基准：消息裁剪、rollout 尾部读取、工具 schema 序列化
              [--history M]
              [--lines L]
  suanlizi threads list             列出数据目录中的线程与条目数

数据目录：SUANLIZI_DATA_DIR > SUANLIZI_PORTABLE_DATA_DIR > <仓库>/app-data
`;

async function main(): Promise<number> {
  const { positionals, flags } = parseArgv(process.argv.slice(2));
  const command = positionals[0];
  const dataDir = resolveDataDir();
  // 内核包在 import 时读取该变量，必须先落定。
  process.env.SUANLIZI_DATA_DIR = dataDir;

  switch (command) {
    case 'run':
      return commandRun(positionals.slice(1).join(' ').trim(), dataDir, flags.get('thread'));
    case 'bench': {
      const { benchOptions, runBench } = await import('./bench.js');
      await runBench(
        benchOptions(
          readInt(flags, 'turns', 500),
          readInt(flags, 'history', 600),
          readInt(flags, 'lines', 20000),
        ),
      );
      return EXIT_OK;
    }
    case 'threads': {
      const sub = positionals[1] ?? 'list';
      if (sub !== 'list') {
        console.error(`未知的 threads 子命令：${sub}`);
        console.error(USAGE);
        return EXIT_USAGE;
      }
      // 开发辅助：SUANLIZI_CLI_SEED_DEMO=1 时先写入演示数据，便于空目录验证。
      if (process.env.SUANLIZI_CLI_SEED_DEMO === '1') {
        const { seedDemoThreads } = await import('./seedDemo.js');
        const created = await seedDemoThreads(dataDir);
        console.error(`已写入 ${created.length} 条演示线程用于验证。`);
      }
      const { runThreadsList } = await import('./threads.js');
      return runThreadsList(dataDir);
    }
    case 'help':
    case undefined:
      console.log(USAGE);
      return EXIT_OK;
    default:
      console.error(`未知命令：${command}`);
      console.error(USAGE);
      return EXIT_USAGE;
  }
}

async function commandRun(text: string, dataDir: string, threadId: string | true | undefined): Promise<number> {
  if (!text) {
    console.error('`run` 需要一段文本，例如：suanlizi run "总结这个仓库的结构"');
    return EXIT_USAGE;
  }
  const { resolveModelConfig } = await import('./modelConfig.js');
  const { runOnce } = await import('./run.js');
  return runOnce({
    dataDir,
    text,
    modelConfig: await resolveModelConfig(dataDir),
    threadId: typeof threadId === 'string' ? threadId : undefined,
  });
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(`执行失败：${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = EXIT_FAILED;
  });