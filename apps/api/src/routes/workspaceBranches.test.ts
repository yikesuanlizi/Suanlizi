import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterAll, describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { handleWorkspaceBranchesRoute } from './workspaceBranches.js';

const execFileAsync = promisify(execFile);

function req(method: string, url: string, body?: unknown): IncomingMessage {
  return Object.assign(Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]), {
    method,
    url,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
  }) as IncomingMessage;
}

function res(): ServerResponse & { status?: number; body?: any } {
  const output = {
    writeHead(status: number) {
      output.status = status;
      return output;
    },
    end(raw: string) {
      output.body = raw ? JSON.parse(raw) : undefined;
    },
  } as unknown as ServerResponse & { status?: number; body?: any };
  return output;
}

async function call(method: string, pathname: string, body?: unknown) {
  const response = res();
  const url = new URL(pathname, 'http://localhost');
  const handled = await handleWorkspaceBranchesRoute({ req: req(method, pathname, body), res: response, url });
  return { handled, response };
}

const roots: string[] = [];
async function makeRepo(): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), 'suanlizi-branch-route-'));
  roots.push(root);
  await execFileAsync('git', ['init', '-q'], { cwd: root });
  await execFileAsync('git', ['config', 'user.email', 'test@example.test'], { cwd: root });
  await execFileAsync('git', ['config', 'user.name', 'test'], { cwd: root });
  await writeFile(path.join(root, 'README.md'), '# test\n');
  await execFileAsync('git', ['add', '.'], { cwd: root });
  await execFileAsync('git', ['commit', '-q', '-m', 'init'], { cwd: root });
  await execFileAsync('git', ['branch', 'feature/agent-console'], { cwd: root });
  return root;
}

afterAll(async () => {
  while (roots.length > 0) {
    const root = roots.pop();
    if (root) await rm(root, { recursive: true, force: true });
  }
});

describe('workspace branches route', () => {
  it('ignores unrelated paths', async () => {
    const { handled } = await call('GET', '/api/workspaces/files?root=x');
    expect(handled).toBe(false);
  });

  it('lists local branches for a repository', async () => {
    const root = await makeRepo();
    const { handled, response } = await call('GET', `/api/workspaces/branches?root=${encodeURIComponent(root)}`);
    expect(handled).toBe(true);
    expect(response.status).toBe(200);
    expect(response.body.repository).toBe(true);
    expect(response.body.branches.map((b: { name: string }) => b.name)).toContain('feature/agent-console');
  });

  it('reports a non-repository workspace without failing', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'suanlizi-branch-plain-'));
    roots.push(root);
    const { response } = await call('GET', `/api/workspaces/branches?root=${encodeURIComponent(root)}`);
    expect(response.status).toBe(200);
    expect(response.body.repository).toBe(false);
  });

  it('rejects activates for unknown branches', async () => {
    const root = await makeRepo();
    const { response } = await call('POST', '/api/workspaces/branches/activate', { root, branch: 'nope' });
    expect(response.status).toBe(409);
    expect(String(response.body.error)).toMatch(/分支不存在|Unknown branch/);
  });

  it('activates a known branch', async () => {
    const root = await makeRepo();
    const { response } = await call('POST', '/api/workspaces/branches/activate', { root, branch: 'feature/agent-console' });
    expect(response.status).toBe(200);
    expect(response.body.current).toBe('feature/agent-console');
  });
});
