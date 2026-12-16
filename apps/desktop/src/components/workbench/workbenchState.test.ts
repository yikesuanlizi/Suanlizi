import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  readStoredFilesPreview,
  readStoredWorkbenchState,
  readStoredWorkbenchVisibility,
  writeStoredFilesPreview,
  writeStoredWorkbenchState,
  writeStoredWorkbenchVisibility,
} from './workbenchState.js';

describe('workbenchState thread isolation', () => {
  const values = new Map<string, string>();

  beforeEach(() => {
    values.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('does not restore child details without a fresh selection', () => {
    writeStoredWorkbenchState({ activeTab: 'agents', openUtilityTabs: ['agents', 'terminal:1'] }, 'thread-a');
    expect(readStoredWorkbenchState('thread-a')).toEqual({ activeTab: 'activity', openUtilityTabs: ['terminal:1'] });
    const key = [...values.keys()][0];
    values.set(key, JSON.stringify({ activeTab: 'agents', openUtilityTabs: ['agents'] }));
    expect(readStoredWorkbenchState('thread-a')).toEqual({ activeTab: 'activity', openUtilityTabs: [] });
  });

  it('restores dynamic tabs only for the thread that opened them', () => {
    writeStoredWorkbenchState({
      activeTab: 'browser',
      openUtilityTabs: ['files', 'browser', 'terminal:1'],
    }, 'thread-a');

    expect(readStoredWorkbenchState('thread-a')).toEqual({
      activeTab: 'browser',
      openUtilityTabs: ['files', 'browser', 'terminal:1'],
    });
    expect(readStoredWorkbenchState('thread-b')).toEqual({
      activeTab: 'activity',
      openUtilityTabs: [],
    });
  });

  it('ignores unsupported global dynamic tabs', () => {
    values.set('suanlizi.workbench.state.v1', JSON.stringify({
      activeTab: 'browser',
      openUtilityTabs: ['browser'],
    }));
    values.set('suanlizi.rightPane.tab', 'files');

    expect(readStoredWorkbenchState('new-thread')).toEqual({
      activeTab: 'activity',
      openUtilityTabs: [],
    });
    expect(readStoredWorkbenchState()).toEqual({
      activeTab: 'activity',
      openUtilityTabs: [],
    });
  });

  it('persists sidebar visibility only for the selected thread', () => {
    writeStoredWorkbenchVisibility(false, 'thread-a');
    writeStoredWorkbenchVisibility(true, 'thread-b');

    expect(readStoredWorkbenchVisibility('thread-a')).toBe(false);
    expect(readStoredWorkbenchVisibility('thread-b')).toBe(true);
    expect(readStoredWorkbenchVisibility()).toBe(false);
  });
});

describe('workbenchState resident file preview', () => {
  const values = new Map<string, string>();

  beforeEach(() => {
    values.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /* 用户原话：「打开的文件预览没有记忆啊，是我只打开了一个的问题吗，
     两个的话有记忆。」—— 只开一个文件时路径停在常驻「文件」标签的
     临时 state 里，刷新就丢；第二个文件双击成了独立标签才落盘。
     — English: a single opened file stays in the resident tab's transient
       state, so it must be persisted separately. */
  it('restores a single previewed file for its own conversation', () => {
    writeStoredFilesPreview({ scope: 'thread-a', workspaceRoot: 'D:/proj', path: 'src/a.ts' });

    expect(readStoredFilesPreview('thread-a', 'D:/proj')).toBe('src/a.ts');
    // 别的会话不该看到这个文件
    expect(readStoredFilesPreview('thread-b', 'D:/proj')).toBeNull();
    expect(readStoredFilesPreview('thread-a')).toBeNull();
  });

  it('drops the remembered file when the workspace root changed', () => {
    writeStoredFilesPreview({ scope: 'thread-a', workspaceRoot: 'D:/proj', path: 'src/a.ts' });

    // 同一个会话换了工作区，旧路径在新根下没有意义
    expect(readStoredFilesPreview('thread-a', 'D:/other')).toBeNull();
  });

  it('clears the remembered file when the preview is emptied', () => {
    writeStoredFilesPreview({ scope: 'thread-a', workspaceRoot: 'D:/proj', path: 'src/a.ts' });
    writeStoredFilesPreview({ scope: 'thread-a', workspaceRoot: 'D:/proj', path: null });

    expect(readStoredFilesPreview('thread-a', 'D:/proj')).toBeNull();
  });

  it('survives malformed payloads', () => {
    values.set('suanlizi.workbench.filesPreview.v1:thread-a', '{not json');
    expect(readStoredFilesPreview('thread-a', 'D:/proj')).toBeNull();
  });

  it('does not disturb the tab list when the preview is stored', () => {
    writeStoredWorkbenchState({ activeTab: 'files', openUtilityTabs: ['files', 'files:src/b.ts'] }, 'thread-a');
    writeStoredFilesPreview({ scope: 'thread-a', workspaceRoot: 'D:/proj', path: 'src/a.ts' });

    expect(readStoredWorkbenchState('thread-a')).toEqual({
      activeTab: 'files',
      openUtilityTabs: ['files', 'files:src/b.ts'],
    });
    expect(readStoredFilesPreview('thread-a', 'D:/proj')).toBe('src/a.ts');
  });
});
