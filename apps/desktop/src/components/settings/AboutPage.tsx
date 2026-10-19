// 设置面板：关于。对齐原型 new-ui.html:4410-4420 —— 两张 .setGroup
// （关于 Suanlizi / 链接），键值对是「标签左 · 右对齐灰字」。
import React from 'react';
import { SettingsPageHeader } from './SettingsPageHeader.js';
import type { Locale } from '../../config/config.js';
import { SetGhostButton, SetGroup, SetRow } from './SetPrimitives.js';

function text(locale: Locale, zh: string, en: string): string {
  return locale === 'zh' ? zh : en;
}

export interface AboutPageProps {
  locale: Locale;
  /** 版本号；缺省显示 '—'，与原型 setRowNote 的降级一致。 */
  version?: string;
  /** 构建时间；缺省显示 '—'。 */
  buildTime?: string;
  /** 工作区路径。 */
  workspacePath?: string;
  /** 数据目录。 */
  dataDir?: string;
}

export function AboutPage({ locale, version, buildTime, workspacePath, dataDir }: AboutPageProps) {
  return (
    <section className="setMain" id="settings-about">
      <SettingsPageHeader
        title={text(locale, '关于', '关于')}
        hint={text(locale, '版本 · 构建 · 目录', '版本 · 构建 · 目录')}
      />
      <div className="setMainScroll">
        <SetGroup
          title={text(locale, '关于 Suanlizi', 'About Suanlizi')}
          iconPath="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 0ZM12 11v5M12 8h.01"
        >
          <SetRow label={text(locale, '版本', 'Version')} sub={text(locale, '本地个人工作台', 'Local personal workbench')}>
            <span className="setRowNote">{version ?? '—'}</span>
          </SetRow>
          <SetRow label={text(locale, '构建', 'Build')} sub={buildTime ?? '—'}>
            <span className="setRowNote">{text(locale, '开发版', 'Development build')}</span>
          </SetRow>
          <SetRow label={text(locale, '工作区', 'Workspace')}>
            <span className="setRowNote">{workspacePath ?? '—'}</span>
          </SetRow>
          <SetRow label={text(locale, '数据目录', 'Data directory')}>
            <span className="setRowNote">{dataDir ?? '—'}</span>
          </SetRow>
        </SetGroup>

        <SetGroup
          title={text(locale, '链接', 'Links')}
          iconPath="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"
        >
          <SetRow label={text(locale, '文档', 'Documentation')}>
            <SetGhostButton label={text(locale, '打开文档', 'Open docs')} />
          </SetRow>
          <SetRow label={text(locale, '检查更新', 'Check for updates')}>
            <SetGhostButton label={text(locale, '检查更新', 'Check for updates')} />
          </SetRow>
          <SetRow label={text(locale, '反馈问题', 'Report an issue')}>
            <SetGhostButton label={text(locale, '反馈问题', 'Report an issue')} />
          </SetRow>
        </SetGroup>
      </div>
    </section>
  );
}
