/**
 * 分支保护：识别会改动 Git 分支的命令。
 *
 * 选定开发分支之后，Agent 只能在那条分支上工作，但 Git 命令在沙箱里默认放行
 * （见 apps/api/src/runtime/tenantRuntime.ts 的 execPolicyRules）。只靠提示词
 * 不够 —— 模型可能顺手执行 `git switch` 或 `git checkout` 换到别的分支。
 * 所以这里做一层硬拦截：命中即拒绝执行，并把原因回给模型。
 * — English: the prompt alone is not a boundary. Git commands are allowed by
 *   the sandbox policy, so branch-mutating commands are blocked here.
 */

/** 会直接切换/新建/删除分支的子命令。 */
const BLOCKED_SUBCOMMANDS = new Set(['switch', 'checkout', 'worktree', 'store']);

/** `git branch` 的只读用法：允许 Agent 核对当前分支。 */
const BRANCH_READ_ONLY_FLAGS = new Set([
  '-v', '-vv', '-a', '-r', '-l', '--list', '--show-current', '--contains',
  '--merged', '--no-merged', '--points-at', '--format', '--sort', '--color',
]);

/** `git branch` 的改动用法。 */
const BRANCH_MUTATING_FLAGS = new Set([
  '-d', '-D', '-m', '-M', '-c', '-C', '--delete', '--move', '--copy',
  '--edit-description', '--set-upstream-to', '--unset-upstream', '--create-reflog',
]);

/** `git reset --hard` 会丢弃工作区改动。 */
const RESET_HARD_FLAGS = new Set(['--hard']);

/** `git clean -f` 会删掉未跟踪文件。 */
const CLEAN_FORCE_FLAGS = new Set(['-f', '-fd', '-ff', '-x', '-X', '--force']);

/** `git stash` 会把用户改动挪走。 */
const STASH_SUBCOMMANDS = new Set(['stash']);

/** 把命令按 shell 分隔符切成若干「简单命令」。 */
function splitSegments(command: string): string[] {
  return command
    .split(/(?:;|&&|\|\||\||&|\n)/)
    .map((segment) => segment.trim())
    .filter(Boolean);
}

/** 极简切词：保留引号内内容，去掉引号本身。 */
function tokenize(segment: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (const ch of segment) {
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === ' ' || ch === '\t') {
      if (current) {
        tokens.push(current);
        current = '';
      }
      continue;
    }
    current += ch;
  }
  if (current) tokens.push(current);
  return tokens;
}

/** 判断这条命令是否试图改动分支，返回可读的拒绝原因。 */
export function findBranchMutation(command: string): string | null {
  if (typeof command !== 'string' || !command.trim()) return null;
  for (const segment of splitSegments(command)) {
    const tokens = tokenize(segment);
    for (let index = 0; index < tokens.length; index += 1) {
      const token = tokens[index]!;
      const base = token.replace(/\\/g, '/').split('/').at(-1) ?? token;
      if (base !== 'git') continue;
      const sub = tokens[index + 1];
      if (!sub) continue;
      if (BLOCKED_SUBCOMMANDS.has(sub)) {
        return `git ${sub}`;
      }
      if (STASH_SUBCOMMANDS.has(sub)) {
        return `git ${sub}`;
      }
      if (sub === 'branch') {
        const rest = tokens.slice(index + 2);
        const mutating = rest.some((arg) => BRANCH_MUTATING_FLAGS.has(arg));
        // `git branch` 不带参数是列出分支；带一个分支名就是在创建分支。
        const creates = rest.some((arg) => !arg.startsWith('-'));
        const readOnly = rest.some((arg) => BRANCH_READ_ONLY_FLAGS.has(arg));
        if (mutating || (creates && !readOnly)) return 'git branch';
        continue;
      }
      if (sub === 'reset') {
        if (tokens.slice(index + 2).some((arg) => RESET_HARD_FLAGS.has(arg))) return 'git reset --hard';
        continue;
      }
      if (sub === 'clean') {
        if (tokens.slice(index + 2).some((arg) => CLEAN_FORCE_FLAGS.has(arg))) return 'git clean -f';
        continue;
      }
    }
  }
  return null;
}
