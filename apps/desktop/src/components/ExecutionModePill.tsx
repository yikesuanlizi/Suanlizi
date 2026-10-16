import React, { memo } from 'react';
import type { ComposerExecutionMode } from '../features/composer/executionMode.js';
import {
  EXECUTION_MODES,
  executionModeHint,
  executionModeLabel,
  executionModeMenuKey,
  stepExecutionMode,
} from '../features/composer/executionMode.js';
import { Icon } from './Icon.js';

/**
 * 执行模式的唯一入口。
 * 四个模式（chat / plan / goal / ops）不再是平铺的四个按钮，
 * 收成一枚胶囊：圆点用颜色区分当前模式，点开才展开选择。
 * 状态与之前完全一致 —— 这里只是把「怎么选」换了一种画法。
 */
export const ExecutionModePill = memo(function ExecutionModePill({
  locale,
  mode,
  onChange,
  disabled,
}: {
  locale: 'zh' | 'en';
  mode: ComposerExecutionMode;
  onChange(mode: ComposerExecutionMode): void;
  disabled?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const pillRef = React.useRef<HTMLButtonElement>(null);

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

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>): void {
    const { action, delta } = executionModeMenuKey(event.key, open);
    if (action === 'none') return;
    event.preventDefault();
    if (action === 'close') {
      setOpen(false);
      return;
    }
    if (action === 'open') {
      setOpen(true);
      return;
    }
    if (action === 'move' && delta !== undefined) {
      onChange(stepExecutionMode(mode, delta));
      return;
    }
    if (action === 'commit') {
      setOpen(false);
      pillRef.current?.focus();
    }
  }

  return (
    <div className="modePillWrap" ref={rootRef}>
      <button
        type="button"
        ref={pillRef}
        className="modePill"
        data-mode={mode}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={locale === 'zh' ? '执行模式' : 'Execution mode'}
        title={executionModeHint(mode, locale)}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={handleKeyDown}
      >
        <span className="modePillDot" aria-hidden="true" />
        <span className="modePillLabel">{executionModeLabel(mode, locale)}</span>
        <Icon className="modePillChevron" name="chevronDown" />
      </button>
      {open ? (
        <div className="modeMenu" role="menu" aria-label={locale === 'zh' ? '选择执行模式' : 'Select execution mode'}>
          {EXECUTION_MODES.map((candidate) => (
            <button
              type="button"
              key={candidate}
              data-mode={candidate}
              className={candidate === mode ? 'modeMenuItem on' : 'modeMenuItem'}
              role="menuitemradio"
              aria-checked={candidate === mode}
              onClick={() => {
                onChange(candidate);
                setOpen(false);
                pillRef.current?.focus();
              }}
            >
              <span className="modeMenuDot" aria-hidden="true" />
              <span>{executionModeLabel(candidate, locale)}</span>
              <small>{executionModeHint(candidate, locale)}</small>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
});