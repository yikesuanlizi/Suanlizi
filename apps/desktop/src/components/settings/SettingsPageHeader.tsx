// 设置面板页面标题：对齐原型 new-ui.html:1635-1638 的 .setMainHead
// —— 只有 h2 + 右侧 hint，eyebrow / description / actions 这三样原型没有，
// 调用方传了也不渲染（keep the props so page call sites stay untouched）。
import React from 'react';

export interface SettingsPageHeaderAction {
  label: string;
  /** 图标按钮：提供后只渲染图标，label 仅用于 title/aria-label。 */
  icon?: React.ReactNode;
  title?: string;
  primary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export interface SettingsPageHeaderProps {
  eyebrow?: string;
  title: string;
  /** 原型的 .setMainHint：右对齐的一行灰字（每个分区各自的 hint 文案）。 */
  hint?: string;
  /** 兼容旧调用：原型把操作按钮放在分组卡片的 .setActions 里，不在标题行。 */
  description?: string;
  actions?: SettingsPageHeaderAction[];
}

export function SettingsPageHeader({ title, hint }: SettingsPageHeaderProps) {
  return (
    <header className="setMainHead">
      <h2>{title}</h2>
      {hint ? <span className="setMainHint">{hint}</span> : null}
    </header>
  );
}
