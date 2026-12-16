import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon.js';
import { MenuSurface, type MenuSurfaceItem } from './MenuSurface.js';

export interface DropdownOption<T extends string = string> {
  action?: {
    ariaLabel: string;
    className?: string;
    disabled?: boolean;
    label: string;
    onClick: () => Promise<void> | void;
  };
  badge?: string;
  current?: boolean;
  detail?: string;
  group?: string;
  icon?: React.ReactNode;
  label: string;
  title?: string;
  tone?: 'warning' | 'success' | 'plum';
  value: T;
}

export function DropdownSelect<T extends string>({
  ariaLabel,
  className = '',
  leadingIcon,
  options,
  portal = false,
  title,
  value,
  onChange,
  disabled = false,
}: {
  ariaLabel?: string;
  className?: string;
  leadingIcon?: React.ReactNode;
  options: Array<DropdownOption<T>>;
  portal?: boolean;
  title?: string;
  tone?: 'warning' | 'success' | 'plum';
  value: T;
  onChange(value: T): void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPosition, setMenuPosition] = useState<{ left: number; top?: number; bottom?: number; width: number } | null>(null);
  const selected = options.find((option) => option.value === value) ?? options[0];

  useLayoutEffect(() => {
    if (!open || !portal) {
      setMenuPosition(null);
      return;
    }
    const updatePosition = () => {
      const button = buttonRef.current;
      if (!button) return;
      const rect = button.getBoundingClientRect();
      const menuHeight = Math.min(320, Math.max(180, window.innerHeight - 220));
      const menuWidth = Math.min(360, Math.max(220, rect.width), window.innerWidth - 16);
      const left = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - menuWidth - 8));
      const spaceBelow = window.innerHeight - rect.bottom;
      if (spaceBelow >= menuHeight + 8 || spaceBelow >= rect.top) {
        setMenuPosition({ left, top: rect.bottom + 6, width: menuWidth });
      } else {
        setMenuPosition({ left, bottom: window.innerHeight - rect.top + 6, width: menuWidth });
      }
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, portal]);

  function selectOption(option: DropdownOption<T>) {
    onChange(option.value);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    function close(event: PointerEvent) {
      const target = event.target as Node;
      if (!ref.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    }
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);

  return (
    <div className={['dropdownSelect', className].filter(Boolean).join(' ')} ref={ref}>
      <button
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        className={['dropdownButton', selected?.tone ? `tone-${selected.tone}` : ''].filter(Boolean).join(' ')}
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
        ref={buttonRef}
        title={title ?? selected?.title}
        type="button"
      >
        <span className="dropdownSelectedValue">
          {selected?.icon ?? leadingIcon ? <span className="dropdownIcon">{selected?.icon ?? leadingIcon}</span> : null}
          <span>{selected?.label ?? value}</span>
        </span>
        <Icon name="chevronDown" />
      </button>
      {open ? (() => {
        /* 把扁平的 options 按 group 折叠成 MenuSurface 的分组结构。
           — Chinese: fold the flat options into MenuSurface groups. */
        const groups = options.reduce<Array<{ label?: string; items: MenuSurfaceItem[] }>>((acc, option) => {
          const previous = acc[acc.length - 1];
          if (option.group && option.group !== previous?.label) {
            acc.push({ label: option.group, items: [] });
          } else if (!previous) {
            acc.push({ label: undefined, items: [] });
          }
          acc[acc.length - 1]!.items.push({
            key: `${option.group ?? 'group'}-${option.value}`,
            label: option.label,
            title: option.title,
            icon: option.icon,
            badge: option.badge,
            detail: option.detail,
            selected: option.value === value,
            tone: option.tone,
            onSelect: () => selectOption(option),
            action: option.action ? (
              <button
                aria-label={option.action.ariaLabel}
                className={['dropdownOptionAction', option.action.className ?? ''].filter(Boolean).join(' ')}
                disabled={option.action.disabled}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  setOpen(false);
                  void option.action?.onClick();
                }}
                type="button"
              >
                {option.action.label}
              </button>
            ) : undefined,
          });
          return acc;
        }, []);

        const menu = (
        <MenuSurface
          role="listbox"
          id={id}
          menuRef={menuRef}
          /* 菜单**不**带触发器的 className：className 是给触发器用的
             （如 `modeSelect permissionSelect chip--perm`），而
             `.chip--perm` 是 `display:inline-flex; padding:0` —— 贴在菜单上
             会把菜单的 grid 布局整个盖掉：实测菜单变透明、padding 归零、
             选项宽度参差（86 vs 98）。
             保留 dropdownMenu 这个类名是必要的：设置页有一批针对它的
             专属覆盖（宽度、内距、模型预设的徽章与行尾动作）。
             — Chinese: the menu must not inherit the trigger's class — the
               chip rules collapsed the menu's grid layout. */
          className={portal ? 'dropdownMenu dropdownMenuPortal' : 'dropdownMenu'}
          groups={groups}
          itemProps={{ role: 'option' }}
          style={portal ? {
            bottom: menuPosition?.bottom ?? 'auto',
            left: menuPosition?.left ?? 0,
            position: 'fixed',
            top: menuPosition?.top ?? 'auto',
            visibility: menuPosition ? 'visible' : 'hidden',
            width: menuPosition?.width ?? 320,
            zIndex: 2200,
          } : undefined}
        />
        );
        return portal && typeof document !== 'undefined'
          ? createPortal(menu, document.querySelector('.appShell') ?? document.body)
          : menu;
      })() : null}
    </div>
  );
}
