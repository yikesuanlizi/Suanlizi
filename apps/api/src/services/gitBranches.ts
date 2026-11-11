import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/** 分支列表里的一条本地分支。 */
export interface GitBranchEntry {
  name: string;
  isCurrent: boolean;
  commit?: string;
}

/**
 * 工作区当前仓库的分支快照。
 * repository 为 false 表示这个目录不是 Git 仓库（不是错误，是正常状态）。
 */
export interface GitBranchListing {
  repository: boolean;
  current: string;
  branches: GitBranchEntry[];
  /** 非仓库时给出人可读的原因，供界面直接展示。 */
  reason?: string;
}

const MAX_BRANCHES = 500;
const GIT_TIMEOUT_MS = 10_000;

/** 执行一条 git 命令：参数数组传入，绝不拼 shell 字符串。 */
async function runGit(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd,
    timeout: GIT_TIMEOUT_MS,
    windowsHide: true,
    maxBuffer: 4 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' },
  });
  return stdout;
}

/** 判断目录是否在 Git 工作树里。 */
async function isGitRepository(root: string): Promise<boolean> {
  try {
    const stdout = await runGit(root, ['rev-parse', '--is-inside-work-tree']);
    return stdout.trim() === 'true';
  } catch {
    return false;
  }
}

/**
 * 列出工作区的本地分支。
 * 只列本地分支：远端分支被选中时要先创建本地跟踪分支，那属于用户没有
 * 明确要求的副作用，不应由一次「选择开发分支」顺带发生。
 */
export async function listGitBranches(root: string): Promise<GitBranchListing> {
  const cwd = root.trim();
  if (!cwd) {
    return { repository: false, current: '', branches: [], reason: 'workspace-root-missing' };
  }
  if (!await isGitRepository(cwd)) {
    return { repository: false, current: '', branches: [], reason: 'not-a-git-repository' };
  }
  let current = '';
  try {
    current = (await runGit(cwd, ['branch', '--show-current'])).trim();
  } catch {
    current = '';
  }
  const raw = await runGit(cwd, [
    'for-each-ref',
    '--format=%(refname:short)\t%(objectname:short)',
    'refs/heads',
  ]);
  const branches: GitBranchEntry[] = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, MAX_BRANCHES)
    .map((line) => {
      const [name, commit] = line.split('\t');
      const entry: GitBranchEntry = { name: name ?? '', isCurrent: Boolean(name) && name === current };
      if (commit) entry.commit = commit;
      return entry;
    })
    .filter((entry) => entry.name.length > 0);
  return { repository: true, current, branches };
}

/**
 * 切换到用户明确选中的本地分支。
 * 分支名必须来自服务端列出的列表：客户端传来的字符串不能直接交给 git。
 */
export async function activateGitBranch(root: string, branch: string): Promise<GitBranchListing> {
  const cwd = root.trim();
  if (!cwd) throw new Error('工作区路径不能为空 / Workspace root is required');
  const listing = await listGitBranches(cwd);
  if (!listing.repository) {
    throw new Error('当前工作区不是 Git 仓库 / Workspace is not a git repository');
  }
  const target = branch.trim();
  const known = listing.branches.find((entry) => entry.name === target);
  if (!known) {
    throw new Error(`分支不存在 / Unknown branch: ${target}`);
  }
  if (known.isCurrent) {
    return listing;
  }
  try {
    await runGit(cwd, ['switch', target]);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`切换分支失败 / Failed to switch branch: ${detail}`);
  }
  return listGitBranches(cwd);
}
