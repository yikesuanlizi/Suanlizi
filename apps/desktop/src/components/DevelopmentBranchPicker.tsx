import React, { memo } from 'react';
import { activateGitBranch, fetchGitBranches, type GitBranchEntry } from '../api/gitBranchesClient.js';
import { Icon } from './Icon.js';
import { MenuSurface } from './MenuSurface.js';

/**
 * 输入框左侧的「选择开发分支」入口。
 *
 * 按钮本体是「分支图标 + 分支名」，长分支名省略显示，悬浮看全名。
 * 输入框左侧的加号只负责选择文件，不和分支选择合并。
 * 选中的分支会随线程保存，Agent 的提示词与工具治理都据此锁定工作范围。
 * — English: the chip shows a branch icon and the branch name, truncated with
 *   a title tooltip; the plus on the composer is only for attaching files.
 */
export const DevelopmentBranchPicker = memo(function DevelopmentBranchPicker({
  locale,
  workspaceRoot,
  branch,
  onSelect,
  onError,
}: {
  locale: 'zh' | 'en';
  /** 当前线程的工作区根目录；为空表示这个对话没有工作区。 */
  workspaceRoot: string;
  /** 当前选中的开发分支；空串表示尚未选择。 */
  branch: string;
  /** 选择成功后的回调（负责持久化到线程配置）。 */
  onSelect: (branch: string) => void;
  /** 出错时的回调，用于把原因写进事件流。 */
  onError?: (message: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [branches, setBranches] = React.useState<GitBranchEntry[]>([]);
  const [repository, setRepository] = React.useState(true);
  const [reason, setReason] = React.useState('');
  const rootRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);

  const hasWorkspace = Boolean(workspaceRoot.trim());

  const loadBranches = React.useCallback(async () => {
    if (!hasWorkspace) {
      setRepository(false);
      setReason('workspace-missing');
      setBranches([]);
      return;
    }
    setLoading(true);
    try {
      const listing = await fetchGitBranches(workspaceRoot);
      setRepository(listing.repository);
      setReason(listing.reason ?? '');
      setBranches(listing.branches);
    } catch (error) {
      setRepository(false);
      setReason('load-failed');
      setBranches([]);
      onError?.(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  }, [hasWorkspace, onError, workspaceRoot]);

  React.useEffect(() => {
    if (!open) return;
    void loadBranches();
  }, [loadBranches, open]);

  React.useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event: PointerEvent): void {
      const target = event.target as Node | null;
      if (target && rootRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') setOpen(false);
    }
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function handleSelect(target: GitBranchEntry): Promise<void> {
    setOpen(false);
    if (target.name === branch) {
      buttonRef.current?.focus();
      return;
    }
    setLoading(true);
    const previous = branch;
    try {
      const listing = await activateGitBranch(workspaceRoot, target.name);
      setBranches(listing.branches);
      setRepository(listing.repository);
      try {
        await onSelect(target.name);
      } catch (error) {
        // 切换已在服务端生效，但线程配置没存住：尽量切回原分支，避免 UI 与实际状态脱节。
        // — English: the switch happened but persistence failed; best-effort switch back.
        if (previous && previous !== target.name) {
          await activateGitBranch(workspaceRoot, previous).catch(() => undefined);
        }
        const detail = error instanceof Error ? error.message : String(error);
        const prefix = locale === 'zh' ? '开发分支已切换，但未能保存到当前对话：' : 'Branch switched but not saved to this conversation: ';
        onError?.(prefix + detail);
      }
    } catch (error) {
      onError?.(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
      buttonRef.current?.focus();
    }
  }

  const missingWorkspace = !hasWorkspace;
  const notARepository = hasWorkspace && !repository && reason === 'not-a-git-repository';

  const buttonTitle = missingWorkspace
    ? (locale === 'zh' ? '当前对话没有工作区，无法选择开发分支' : 'This conversation has no workspace')
    : notARepository
      ? (locale === 'zh' ? '当前工作区不是 Git 仓库' : 'Workspace is not a git repository')
      : branch
        ? (locale === 'zh' ? `选择开发分支：${branch}` : `Select development branch: ${branch}`)
        : (locale === 'zh' ? '选择开发分支' : 'Select development branch');

  /** 菜单为空时的说明：无工作区 / 非仓库 / 读取失败 / 没有本地分支。 */
  const emptyHint = missingWorkspace
    ? (locale === 'zh' ? '当前对话没有工作区' : 'This conversation has no workspace')
    : notARepository
      ? (locale === 'zh' ? '当前工作区不是 Git 仓库' : 'Workspace is not a git repository')
      : reason === 'load-failed'
        ? (locale === 'zh' ? '分支列表读取失败' : 'Failed to read branches')
        : (locale === 'zh' ? '没有本地分支' : 'No local branches');

  return (
    <div className="developmentBranchPicker" ref={rootRef}>
      <button
        type="button"
        ref={buttonRef}
        className="developmentBranchButton"
        title={buttonTitle}
        aria-label={buttonTitle}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={loading || missingWorkspace}
        onClick={() => setOpen((current) => !current)}
      >
        <Icon name="branch" />
        <span className="developmentBranchLabel">
          {branch || (locale === 'zh' ? '选择分支' : 'Select branch')}
        </span>
      </button>
      {open ? (
        <MenuSurface
          role="menu"
          ariaLabel={locale === 'zh' ? '选择开发分支' : 'Select development branch'}
          placement="top"
          className="developmentBranchMenu"
          groups={[
            {
              label: locale === 'zh' ? '开发分支' : 'Development branch',
              items: branches.length > 0
                ? branches.map((entry) => ({
                  key: entry.name,
                  label: (
                    <span className="developmentBranchName" title={entry.name}>
                      {entry.name}
                    </span>
                  ),
                  selected: entry.name === branch,
                  detail: entry.isCurrent
                    ? (locale === 'zh' ? '当前' : 'current')
                    : entry.commit,
                  onSelect: () => void handleSelect(entry),
                }))
                : [{
                  key: '__empty__',
                  label: loading
                    ? (locale === 'zh' ? '读取分支…' : 'Loading branches…')
                    : emptyHint,
                  disabled: true,
                }],
            },
          ]}
        />
      ) : null}
    </div>
  );
});
