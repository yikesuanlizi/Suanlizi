// 设置页内容原语的 React 侧：与 new-ui.html 的 setGroup / setRow / setField / setSeg
// 一一对应（类名保持一致，视觉规则集中在 components/settingsShellVisual.css）。
// 各页面只拼这几个件，避免再写出自成一套的 settingsCard / settingsFieldLabel。
import React from 'react';

export interface SetGroupProps {
  /** 分组标题（原型 setGroupTitle）。 */
  title: React.ReactNode;
  /** 标题右侧的计数 / 说明（原型 <em>）。 */
  meta?: React.ReactNode;
  /** 标题前的 13px 图标 path data。 */
  iconPath?: string;
  className?: string;
  children: React.ReactNode;
}

export function SetGroup({ title, meta, iconPath, className, children }: SetGroupProps) {
  return (
    <section className={['setGroup', className].filter(Boolean).join(' ')}>
      <h3 className="setGroupTitle">
        {iconPath ? (
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={iconPath} /></svg>
        ) : null}
        {title}
        {meta ? <em>{meta}</em> : null}
      </h3>
      {children}
    </section>
  );
}

export interface SetRowProps {
  label: React.ReactNode;
  /** 标签下的灰字说明（原型 setRowSub）。 */
  sub?: React.ReactNode;
  /** 窄屏 / 长文案时改为上下堆叠（原型 setRowStack）。 */
  stack?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function SetRow({ label, sub, stack, className, children }: SetRowProps) {
  return (
    <div className={['setRow', stack ? 'setRowStack' : '', className].filter(Boolean).join(' ')}>
      <span className="setRowLabel">
        <span>{label}</span>
        {sub ? <span className="setRowSub">{sub}</span> : null}
      </span>
      <span className="setRowCtl">{children}</span>
    </div>
  );
}

/** 文本框行（原型 txt）。 */
export function SetTextRow(props: {
  label: React.ReactNode;
  value: string;
  onChange: (value: string) => void;
  sub?: React.ReactNode;
  placeholder?: string;
  secret?: boolean;
  width?: 'normal' | 'wide';
  disabled?: boolean;
  onBlur?: () => void;
}) {
  const { label, value, onChange, sub, placeholder, secret, width, disabled, onBlur } = props;
  const cls = ['setField', secret ? 'setField--secret' : '', width === 'wide' ? 'setField--w' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <SetRow label={label} sub={sub}>
      <input
        className={cls}
        type={secret ? 'password' : 'text'}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onBlur={onBlur}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    </SetRow>
  );
}

/** 数字框行（原型 numField）：右对齐、等宽字体，后缀单位跟在其后。 */
export function SetNumberRow(props: {
  label: React.ReactNode;
  value: number | string;
  onChange: (value: string) => void;
  unit?: React.ReactNode;
  sub?: React.ReactNode;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}) {
  const { label, value, onChange, unit, sub, min, max, step, disabled } = props;
  return (
    <SetRow label={label} sub={sub}>
      <input
        className="setField setField--n"
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
      {unit ? <span className="setUnit">{unit}</span> : null}
    </SetRow>
  );
}

/** 下拉行（原型 select）。 */
export function SetSelectRow(props: {
  label: React.ReactNode;
  value: string;
  options: { value: string; label: string; tone?: 'warning' | 'success' | 'plum' }[];
  onChange: (value: string) => void;
  sub?: React.ReactNode;
}) {
  const { label, value, options, onChange, sub } = props;
  return (
    <SetRow label={label} sub={sub}>
      <select className="setField setField--sel" value={value} onChange={(event) => onChange(event.currentTarget.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </SetRow>
  );
}

/** 分段控件行（原型 seg / sw）。sw 就是 2 档的 seg。 */
export function SetSegmentRow(props: {
  label: React.ReactNode;
  value: string;
  options: { value: string; label: string; tone?: 'warning' | 'success' | 'plum' }[];
  onChange: (value: string) => void;
  sub?: React.ReactNode;
  ariaLabel?: string;
  disabled?: boolean;
}) {
  const { label, value, options, onChange, sub, ariaLabel, disabled } = props;
  return (
    <SetRow label={label} sub={sub}>
      <SetSegment value={value} options={options} onChange={onChange} ariaLabel={ariaLabel} disabled={disabled} />
    </SetRow>
  );
}

export function SetSegment(props: {
  value: string;
  options: { value: string; label: string; tone?: 'warning' | 'success' | 'plum' }[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  disabled?: boolean;
}) {
  const { value, options, onChange, ariaLabel, disabled } = props;
  return (
    <span className={['setSeg', options.length === 2 ? 'setSeg--2' : options.length === 3 ? 'setSeg--3' : ''].filter(Boolean).join(' ')} role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={option.tone ? `tone-${option.tone}` : undefined}
          aria-pressed={option.value === value}
          disabled={disabled}
          onClick={() => onChange(option.value)}
        >{option.label}</button>
      ))}
    </span>
  );
}

/** 开关行（原型 sw）：开 / 关 两档段控件。 */
export function SetSwitchRow(props: {
  label: React.ReactNode;
  on: boolean;
  onChange: (next: boolean) => void;
  sub?: React.ReactNode;
  disabled?: boolean;
}) {
  const { label, on, onChange, sub, disabled } = props;
  return (
    <SetRow label={label} sub={sub}>
      <SetSegment
        value={on ? 'on' : 'off'}
        options={[{ value: 'on', label: '开' }, { value: 'off', label: '关' }]}
        onChange={(next) => onChange(next === 'on')}
        ariaLabel={typeof label === 'string' ? label : undefined}
        disabled={disabled}
      />
    </SetRow>
  );
}

/** 次要按钮（原型 setGhost）。 */
export function SetGhostButton(props: {
  label: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
  className?: string;
}) {
  const { label, onClick, disabled, title, className } = props;
  return (
    <button className={['setGhost', className].filter(Boolean).join(' ')} type="button" title={title} disabled={disabled} onClick={onClick}>
      {label}
    </button>
  );
}

/** 26x26 图标按钮（原型 setIcon）。 */
export function SetIconButton(props: {
  label: string;
  path: string;
  onClick?: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  const { label, path, onClick, primary, disabled } = props;
  return (
    <button className={['setIcon', primary ? 'setIcon--pri' : ''].filter(Boolean).join(' ')} type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>
    </button>
  );
}

/** 卡片底部的按钮行（原型 setActions）。 */
export function SetActions(props: { children: React.ReactNode }) {
  return <div className="setActions">{props.children}</div>;
}

/** 行内的补充说明（原型 setNote）。 */
export function SetNote(props: { children: React.ReactNode }) {
  return <p className="setNote">{props.children}</p>;
}

/** 小节标题（原型 setSubHead：厂商名 / 模型名这类二级标题）。 */
export function SetSubHead(props: { children: React.ReactNode; meta?: React.ReactNode }) {
  return (
    <div className="setSubHead">
      <span>{props.children}</span>
      {props.meta ? <em>{props.meta}</em> : null}
    </div>
  );
}

/**
 * 取色行：原生色板 + 十六进制文本框，双向同步。
 *
 * 文本框只在拿到合法 `#rrggbb` 时才回写配置：派生调色板要求严格格式，
 * 用户边打字边写会一路产生 `#f`、`#fo` 这类非法值，界面会闪。
 * — English: the hex field only commits valid #rrggbb; typing an intermediate
 * value would hand the derived palette junk and flash the UI.
 */
export function SetColorRow(props: {
  label: React.ReactNode;
  value: string;
  onChange: (value: string) => void;
  sub?: React.ReactNode;
  disabled?: boolean;
}) {
  const { label, value, onChange, sub, disabled } = props;
  const valid = /^#[0-9a-fA-F]{6}$/.test(value);
  const ariaLabel = typeof label === 'string' ? label : undefined;
  return (
    <SetRow label={label} sub={sub}>
      <span className="setColorCtl">
        <input
          className="setColorInput"
          type="color"
          value={valid ? value : '#000000'}
          disabled={disabled}
          aria-label={ariaLabel}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
        <input
          className="setField setColorHex"
          type="text"
          spellCheck={false}
          autoComplete="off"
          maxLength={7}
          value={value}
          disabled={disabled}
          aria-label={ariaLabel}
          onChange={(event) => {
            const next = event.currentTarget.value;
            if (/^#[0-9a-fA-F]{6}$/.test(next)) onChange(next.toLowerCase());
          }}
        />
      </span>
    </SetRow>
  );
}

/**
 * 滑杆行：连续值（背景图不透明度这类）。用原生 range —— 它自带 role=slider
 * 与方向键操作，自己实现只会少支持一种输入方式。
 * — English: a native range row; it already ships slider semantics and arrow-key
 * support, so a custom track would only remove an input path.
 */
export function SetRangeRow(props: {
  label: React.ReactNode;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  sub?: React.ReactNode;
  disabled?: boolean;
  /** 右侧回显格式，默认按百分比。 */
  format?: (value: number) => string;
}) {
  const { label, value, min, max, step, onChange, sub, disabled, format } = props;
  return (
    <SetRow label={label} sub={sub}>
      <span className="setRangeCtl">
        <input
          className="setRangeInput"
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-label={typeof label === 'string' ? label : undefined}
          onChange={(event) => onChange(Number(event.currentTarget.value))}
        />
        <span className="setRangeValue">
          {(format ?? ((n: number) => `${Math.round(n * 100)}%`))(value)}
        </span>
      </span>
    </SetRow>
  );
}
