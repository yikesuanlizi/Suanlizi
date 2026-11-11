/** 工作区分支接口的客户端。分支列表与切换都由服务端校验。 */

export interface GitBranchEntry {
  name: string;
  isCurrent: boolean;
  commit?: string;
}

export interface GitBranchListing {
  repository: boolean;
  current: string;
  branches: GitBranchEntry[];
  reason?: string;
}

async function readError(response: Response, fallback: string): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    if (typeof data.error === 'string' && data.error.trim()) return data.error;
  } catch {
    // 响应体不是 JSON：用兜底文案。
  }
  return `${fallback} (${response.status})`;
}

/** 列出工作区的本地分支；非 Git 仓库时返回 repository: false。 */
export async function fetchGitBranches(root: string): Promise<GitBranchListing> {
  const response = await fetch(`/api/workspaces/branches?root=${encodeURIComponent(root)}`);
  if (!response.ok) {
    throw new Error(await readError(response, '读取分支列表失败'));
  }
  const data = (await response.json()) as GitBranchListing;
  return {
    repository: data.repository === true,
    current: typeof data.current === 'string' ? data.current : '',
    branches: Array.isArray(data.branches) ? data.branches : [],
    reason: typeof data.reason === 'string' ? data.reason : undefined,
  };
}

/** 切换到用户选中的本地分支。 */
export async function activateGitBranch(root: string, branch: string): Promise<GitBranchListing> {
  const response = await fetch('/api/workspaces/branches/activate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ root, branch }),
  });
  if (!response.ok) {
    throw new Error(await readError(response, '切换分支失败'));
  }
  const data = (await response.json()) as GitBranchListing;
  return {
    repository: data.repository === true,
    current: typeof data.current === 'string' ? data.current : '',
    branches: Array.isArray(data.branches) ? data.branches : [],
  };
}
