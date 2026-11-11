import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { activateGitBranch, listGitBranches } from './gitBranches.js';

const execFileAsync = promisify(execFile);
const created: string[] = [];

async function makeRepo(): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), 'suanlizi-git-'));
  created.push(root);
  await execFileAsync('git', ['init', '-q'], { cwd: root });
  await execFileAsync('git', ['config', 'user.email', 'test@example.test'], { cwd: root });
  await execFileAsync('git', ['config', 'user.name', 'test'], { cwd: root });
  await writeFile(path.join(root, 'README.md'), '# test\n');
  await execFileAsync('git', ['add', '.'], { cwd: root });
  await execFileAsync('git', ['commit', '-q', '-m', 'init'], { cwd: root });
  return root;
}

afterEach(async () => {
  while (created.length > 0) {
    const root = created.pop();
    if (!root) continue;
    await rm(root, { recursive: true, force: true });
  }
});

describe('git branch service', () => {
  it('reports a non-repository directory instead of throwing', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'suanlizi-plain-'));
    created.push(root);
    const listing = await listGitBranches(root);
    expect(listing.repository).toBe(false);
    expect(listing.branches).toEqual([]);
  });

  it('lists local branches and marks the current one', async () => {
    const root = await makeRepo();
    await execFileAsync('git', ['branch', 'feature/agent-console'], { cwd: root });
    const listing = await listGitBranches(root);
    expect(listing.repository).toBe(true);
    expect(listing.current).not.toBe('');
    expect(listing.branches.map((entry) => entry.name)).toContain('feature/agent-console');
    expect(listing.branches.filter((entry) => entry.isCurrent)).toHaveLength(1);
  });

  it('switches to a branch that exists on the server side', async () => {
    const root = await makeRepo();
    await execFileAsync('git', ['branch', 'feature/agent-console'], { cwd: root });
    const before = await listGitBranches(root);
    const target = before.branches.find((entry) => entry.name === 'feature/agent-console');
    const after = await activateGitBranch(root, target?.name ?? '');
    expect(after.current).toBe('feature/agent-console');
  });

  it('refuses a branch that is not in the server-side list', async () => {
    const root = await makeRepo();
    await expect(activateGitBranch(root, 'not-a-real-branch')).rejects.toThrow(/分支不存在|Unknown branch/);
  });
});
