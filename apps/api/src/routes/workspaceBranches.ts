import type { IncomingMessage, ServerResponse } from 'node:http';
import { readJson, sendError, sendJson } from '../shared/http.js';
import { activateGitBranch, listGitBranches } from '../services/gitBranches.js';

/**
 * 工作区分支接口。
 *
 * GET  /api/workspaces/branches?root=<workspaceRoot>  列出本地分支
 * POST /api/workspaces/branches/activate               切换到用户选中的分支
 *
 * 分支切换是用户明确触发的动作，但服务端仍要重新校验：客户端传来的分支名
 * 必须命中服务端列出的本地分支，不能直接拼进 git 命令。
 */
export async function handleWorkspaceBranchesRoute(options: {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
}): Promise<boolean> {
  const { req, res, url } = options;
  if (!url.pathname.startsWith('/api/workspaces/branches')) return false;

  if (req.method === 'GET' && url.pathname === '/api/workspaces/branches') {
    const root = url.searchParams.get('root') ?? '';
    try {
      const listing = await listGitBranches(root);
      sendJson(res, 200, listing);
    } catch (error) {
      sendError(res, 500, error instanceof Error ? error.message : String(error));
    }
    return true;
  }

  if (req.method === 'POST' && url.pathname === '/api/workspaces/branches/activate') {
    let body: { root?: string; branch?: string };
    try {
      body = await readJson<{ root?: string; branch?: string }>(req);
    } catch (error) {
      sendError(res, 400, error instanceof Error ? error.message : String(error));
      return true;
    }
    const root = (body.root ?? '').trim();
    const branch = (body.branch ?? '').trim();
    if (!root) {
      sendError(res, 400, '工作区路径不能为空 / Workspace root is required');
      return true;
    }
    if (!branch) {
      sendError(res, 400, '请选择分支 / Branch is required');
      return true;
    }
    try {
      const listing = await activateGitBranch(root, branch);
      sendJson(res, 200, listing);
    } catch (error) {
      sendError(res, 409, error instanceof Error ? error.message : String(error));
    }
    return true;
  }

  return false;
}
