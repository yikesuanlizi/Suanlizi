import React, { memo, useEffect, useRef, useState } from 'react';
import { Icon } from './Icon.js';
import { MenuSurface } from './MenuSurface.js';
import type { WorkspaceNames } from '../features/workspaces/workspaces.js';
import { workspaceBaseName, workspaceDisplayName } from '../features/workspaces/workspaces.js';

/**
 * 输入框底部的工作区入口。
 *
 * 面板分两层：
 * 1. 列表：不使用工作区（对话模式）+ 已有工作区 + 「新建工作区…」。
 * 2. 新建：选择文件夹 + 工作区名称（留空则与文件夹同名）+ 创建。
 * 新建任务本身不再弹目录选择器，先进入新对话页，再由这里决定工作区。
 * — English: the composer workspace chip. Creating a task opens a new chat
 *   page first; the workspace is chosen from this panel.
 */
export const WorkspacePicker = memo(function WorkspacePicker({
  locale,
  workspaceRoot,
  options,
  workspaceNames = {},
  onSelect,
  onPickFolder,
  onCreateWorkspace,
  disabled = false,
}: {
  locale: 'zh' | 'en';
  workspaceRoot: string;
  options: string[];
  workspaceNames?: WorkspaceNames;
  onSelect: (workspaceRoot: string) => void | Promise<void>;
  onPickFolder: () => Promise<string | null>;
  onCreateWorkspace: (workspaceRoot: string, name: string) => void | Promise<void>;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'list' | 'create'>('list');
  const [folder, setFolder] = useState('');
  const [name, setName] = useState('');
  const [picking, setPicking] = useState(false);
  const [creating, setCreating] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event: PointerEvent): void {
      const target = event.target as Node | null;
      if (target && rootRef.current?.contains(target)) return;
      setOpen(false);
      setMode('list');
    }
    function onKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        if (mode === 'create') setMode('list');
        else setOpen(false);
      }
    }
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [mode, open]);

  const selected = workspaceRoot.trim();
  const selectedName = selected
    ? (workspaceNames[selected.toLowerCase().replace(/\\/g, '/').replace(/\/+$/, '')]
      || workspaceBaseName(selected))
    : (locale === 'zh' ? '选择工作区' : 'Select workspace');

  // 当前工作区即使还没进入 rememberedRoots，也必须出现在列表里。
  const uniqueOptions = Array.from(new Set([selected, ...options].map((item) => item.trim()).filter(Boolean)));
  const defaultName = folder ? workspaceBaseName(folder) : '';

  function close(): void {
    setOpen(false);
    setMode('list');
    setFolder('');
    setName('');
    buttonRef.current?.focus();
  }

  async function pickFolder(): Promise<void> {
    if (picking) return;
    setPicking(true);
    try {
      const picked = await onPickFolder();
      if (picked) setFolder(picked);
    } finally {
      setPicking(false);
    }
  }

  async function create(): Promise<void> {
    if (!folder || creating) return;
    setCreating(true);
    try {
      await onCreateWorkspace(folder, name.trim() || defaultName);
      close();
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="workspacePicker" ref={rootRef}>
      <button
        type="button"
        ref={buttonRef}
        className={selected ? 'workspacePickerButton hasWorkspace' : 'workspacePickerButton'}
        title={selected || (locale === 'zh' ? '当前为对话模式，未绑定工作区' : 'Chat mode: no workspace bound')}
        aria-label={locale === 'zh' ? '选择工作区' : 'Select workspace'}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => {
          setOpen((current) => !current);
          setMode('list');
        }}
      >
        <Icon name="folderOpen" />
        <span className="workspacePickerLabel">{selectedName}</span>
      </button>
      {open && mode === 'list' ? (
        <MenuSurface
          role="menu"
          ariaLabel={locale === 'zh' ? '选择工作区' : 'Select workspace'}
          placement="top"
          className="workspacePickerMenu"
          groups={[
            {
              label: locale === 'zh' ? '工作区' : 'Workspaces',
              items: [
                {
                  key: '__none__',
                  label: locale === 'zh' ? '不使用工作区（对话模式）' : 'No workspace (chat mode)',
                  icon: <Icon name="message" />,
                  selected: !selected,
                  detail: locale === 'zh' ? '只对话，不读写项目目录' : 'Chat only, no project access',
                  onSelect: () => {
                    setOpen(false);
                    void onSelect('');
                  },
                },
                ...uniqueOptions.map((root) => ({
                  key: root,
                  label: (
                    <span className="workspacePickerOption" title={root}>
                      {workspaceDisplayName(root, workspaceNames, locale)}
                    </span>
                  ),
                  icon: <Icon name="folderOpen" />,
                  selected: root === selected,
                  detail: root,
                  onSelect: () => {
                    setOpen(false);
                    void onSelect(root);
                  },
                })),
              ],
            },
            {
              label: locale === 'zh' ? '新建' : 'Create',
              items: [
                {
                  key: '__create__',
                  label: locale === 'zh' ? '新建工作区…' : 'New workspace…',
                  icon: <Icon name="plus" />,
                  onSelect: () => {
                    setMode('create');
                    setFolder('');
                    setName('');
                  },
                },
              ],
            },
          ]}
        />
      ) : null}
      {open && mode === 'create' ? (
        <div className="workspaceCreatePanel" role="dialog" aria-label={locale === 'zh' ? '新建工作区' : 'New workspace'}>
          <div className="workspaceCreateTitle">{locale === 'zh' ? '新建工作区' : 'New workspace'}</div>
          <button
            type="button"
            className="workspaceCreateFolder"
            onClick={() => void pickFolder()}
            disabled={picking}
            title={folder || undefined}
          >
            <Icon name="folderOpen" />
            <span>{folder ? workspaceBaseName(folder) : (locale === 'zh' ? '选择文件夹…' : 'Choose folder…')}</span>
          </button>
          <input
            className="workspaceCreateName"
            value={name}
            placeholder={folder
              ? (locale === 'zh' ? `名称（留空：${defaultName}）` : `Name (blank: ${defaultName})`)
              : (locale === 'zh' ? '工作区名称（留空用文件夹名）' : 'Workspace name (blank = folder name)')}
            aria-label={locale === 'zh' ? '工作区名称' : 'Workspace name'}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void create();
              }
            }}
          />
          <div className="workspaceCreateActions">
            <button type="button" className="workspaceCreateCancel" onClick={close}>
              {locale === 'zh' ? '取消' : 'Cancel'}
            </button>
            <button
              type="button"
              className="workspaceCreateConfirm"
              disabled={!folder || creating}
              onClick={() => void create()}
            >
              {creating
                ? (locale === 'zh' ? '创建中…' : 'Creating…')
                : (locale === 'zh' ? '创建工作区' : 'Create workspace')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
});
