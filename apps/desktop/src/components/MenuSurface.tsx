import React from 'react';
import { Icon } from './Icon.js';
import './menuSurface.css';

/**
 * 菜单的唯一原语。
 *
 * 此前项目里并存三套互不相干的菜单：
 *   - `.dropdownMenu` / `.dropdownOption`（DropdownSelect，设置页与工具条）
 *   - `.modeMenu` / `.modeMenuItem`（ExecutionModePill，模式选择）
 *   - `.remoteAssistantMenu`（远程助手）
 * 三套各有各的容器、选项、圆角与配色，圆角从 6px 到 16px 不等；而且
 * `.modeMenu` 的背景写成 `var(--sl-card, #fff)` —— 白色的回退值一旦没
 * 解析到就是白底菜单。实测深色下菜单容器是深色的（#232528），但每个
 * 选项却是纯白 rgb(255,255,255)：Tailwind preflight 的
 * `button{background:var(--color-white)}` 压过了选项自己的 transparent。
 *
 * 这里把它们收敛成一套：容器与选项只有这一处定义，选项一律整行、自身
 * 不画圆角（悬停/选中才给背景），视觉上是一个菜单而不是一叠药丸。
 *
 * 样式全部落在未分层区域并显式写死颜色，不依赖 `--sl-*` 的解析，也不
 * 写 `var(--x, #fff)` 这类白色回退 —— 本仓库未分层的
 * `*{border:0;padding:0}` 与 preflight 会压过 `@layer components` 里的
 * 同名声明（composerBar.css 末尾已有此自述）。
 *
 * — English: the single menu primitive. Three parallel menu stylesheets
 *   existed; options were rendered as separate rounded pills (and the
 *   preflight's white button background won over their transparent).
 *   Options are now full-width rows with no radius of their own.
 */

export interface MenuSurfaceItem {
  /** 稳定 key */
  key: string;
  label: React.ReactNode;
  /** 完整内容的悬浮提示，长名称截断后仍可查看。 */
  title?: string;
  /** 左侧图标（已由调用方决定尺寸与配色） */
  icon?: React.ReactNode;
  /** 右侧的次要说明文字 */
  detail?: React.ReactNode;
  /** 右侧徽标 */
  badge?: React.ReactNode;
  /** 行尾动作按钮（如「删除」） */
  action?: React.ReactNode;
  /** 当前选中 */
  selected?: boolean;
  /** 色调：warning 危险 / success 工作区写入 / plum 只读审阅 */
  tone?: 'warning' | 'success' | 'plum';
  disabled?: boolean;
  /** 该条的无障碍角色（如 menuitemradio 单选语义） */
  role?: string;
  /** 该条的 aria-checked（配合 role=menuitemradio） */
  ariaChecked?: boolean;
  /** 透传给按钮的 data-*（如 data-mode） */
  data?: Record<string, string>;
  onSelect?: () => void;
}

export interface MenuSurfaceGroup {
  /** 组标题 */
  label?: string;
  items: MenuSurfaceItem[];
}

export interface MenuSurfaceProps {
  groups: MenuSurfaceGroup[];
  /** 菜单项的语义角色：menu / listbox */
  role?: 'menu' | 'listbox';
  ariaLabel?: string;
  /** 向上弹出（输入框在屏幕底部时必须朝上，否则会落到视口外） */
  placement?: 'top' | 'bottom';
  className?: string;
  /** 传给每枚选项按钮的额外类名 */
  itemClassName?: string;
  /** 选项按钮的额外属性（如 role="option"） */
  itemProps?: React.ButtonHTMLAttributes<HTMLButtonElement>;
  /** 容器 id（用于 aria-controls 之类的关联） */
  id?: string;
  /** 容器引用（点击外部关闭时要用） */
  menuRef?: React.Ref<HTMLDivElement>;
  /** 容器内联样式（portal 模式下的 fixed 定位由调用方算好） */
  style?: React.CSSProperties;
}

export function MenuSurface({
  groups,
  role = 'menu',
  ariaLabel,
  placement = 'bottom',
  className,
  itemClassName,
  itemProps,
  id,
  menuRef,
  style,
}: MenuSurfaceProps) {
  const classes = [
    'menuSurface',
    placement === 'top' ? 'menuSurfaceTop' : 'menuSurfaceBottom',
    className,
  ].filter(Boolean).join(' ');

  return (
    <div className={classes} id={id} ref={menuRef} role={role} aria-label={ariaLabel} style={style}>
      {groups.map((group, groupIndex) => (
        <React.Fragment key={group.label ?? `group-${groupIndex}`}>
          {group.label ? <div className="menuSurfaceGroup">{group.label}</div> : null}
          {group.items.map((item) => {
            /* 行尾动作按钮必须是选项按钮的**兄弟** —— 按钮里再套按钮是
               无效 HTML。带动作的行因此多一层 .menuSurfaceRow 包裹。
               — English: the trailing action must be a sibling of the option
                 button — a button inside a button is invalid HTML. */
            const body = (
              <>
                {item.icon ? <span className="menuSurfaceIcon">{item.icon}</span> : null}
                <span className="menuSurfaceLabel">{item.label}</span>
                {item.badge ? <span className="menuSurfaceBadge">{item.badge}</span> : null}
                {item.detail ? <span className="menuSurfaceDetail">{item.detail}</span> : null}
              </>
            );
            if (!item.action) {
              return (
                <button
                  type="button"
                  key={item.key}
                  className={[
                    'menuSurfaceItem',
                    item.selected ? 'menuSurfaceItemSelected' : '',
                    item.tone ? `menuSurfaceItem-${item.tone}` : '',
                    /* 旧的 tone-* 类名一并保留：工具条与设置页有一批针对
                       `.tone-warning` 的专属规则（如权限的危险选项染红）。
                       — Chinese: keep the old tone-* names so the existing
                         warning-tint rules still match. */
                    item.tone ? `tone-${item.tone}` : '',
                    itemClassName,
                  ].filter(Boolean).join(' ')}
                  title={item.title}
                  disabled={item.disabled}
                  onClick={item.onSelect}
                  role={item.role ?? itemProps?.role}
                  aria-checked={item.ariaChecked}
                  {...(item.data ?? {})}
                  {...itemProps}
                >
                  {body}
                </button>
              );
            }
            return (
              <div className="menuSurfaceRow" key={item.key}>
                <button
                  type="button"
                  className={[
                    'menuSurfaceItem',
                    item.selected ? 'menuSurfaceItemSelected' : '',
                    item.tone ? `menuSurfaceItem-${item.tone}` : '',
                    itemClassName,
                  ].filter(Boolean).join(' ')}
                  title={item.title}
                  disabled={item.disabled}
                  onClick={item.onSelect}
                  role={item.role ?? itemProps?.role}
                  aria-checked={item.ariaChecked}
                  {...(item.data ?? {})}
                  {...itemProps}
                >
                  {body}
                </button>
                <span className="menuSurfaceAction">{item.action}</span>
              </div>
            );
          })}
        </React.Fragment>
      ))}
    </div>
  );
}

/** 菜单容器右上角常见的「关闭」标记，语义上等同于一条分隔线。 */
export function MenuSurfaceSeparator() {
  return <span className="menuSurfaceSeparator" role="separator" aria-hidden="true" />;
}

/** 供各触发器复用的箭头图标（统一尺寸与颜色）。 */
export function MenuSurfaceChevron() {
  return <Icon name="chevronDown" />;
}
