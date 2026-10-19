// Agent pixel badge library for the right-hand agents panel (18px card badge,
// 15px card-header icon). Inlined verbatim from the prototype new-ui.html:2374-2410
// (PX_AGENT_LIB / PX_MAIN); selection uses the prototype FNV-1a hash
// (new-ui.html:2413-2418) so one agent name always maps to one badge.
// Chinese: the prototype pixel agent icon library, inlined verbatim;
//   selection uses the prototype FNV-1a hash so one name always gets one badge.
// Chinese: 智能体像素徽记库，从原型原样内联；按 FNV-1a 哈希取图，同名恒定。

// The primary agent is drawn separately, not taken from the library.
// Chinese: 主控单独绘制，不从库里取。
const PX_MAIN = '<path d="M17 30h14v6h4v6H17Z" fill="var(--sl-plum)"/>'
  + '<path d="M19 24h10v6H19Z" fill="var(--sl-plum)"/>'
  + '<path d="M21 18h6v6h-6Z" fill="var(--sl-plum)"/>'
  + '<rect x="23" y="10" width="4" height="8" fill="var(--sl-plum)"/>'
  + '<rect x="24" y="20" width="3" height="3" fill="#fff" opacity=".3"/>'
  + '<rect x="19" y="33" width="3" height="3" fill="#fff" opacity=".22"/>';

const PX_AGENT_LIB: readonly string[] = [
  '<rect x="10" y="10" width="28" height="28" fill="var(--sl-plum)"/>',
  '<rect x="10" y="10" width="28" height="28" fill="none" stroke="var(--sl-danger)" stroke-width="6"/>',
  '<rect x="14" y="6" width="20" height="14" fill="var(--sl-azure)"/><rect x="14" y="28" width="20" height="14" fill="var(--sl-azure)"/>',
  '<rect x="8" y="16" width="32" height="6" fill="var(--sl-ink-muted)"/><rect x="16" y="6" width="6" height="36" fill="var(--sl-ink-muted)"/>',
  '<rect x="10" y="18" width="12" height="12" fill="var(--sl-ok)"/><rect x="26" y="18" width="12" height="12" fill="var(--sl-ok)"/>',
  '<circle cx="24" cy="24" r="15" fill="var(--sl-plum)"/>',
  '<circle cx="24" cy="24" r="15" fill="none" stroke="var(--sl-danger)" stroke-width="6"/>',
  '<circle cx="24" cy="24" r="7" fill="var(--sl-azure)"/>',
  '<circle cx="24" cy="24" r="15" fill="none" stroke="var(--sl-ink-muted)" stroke-width="4" stroke-dasharray="6 5"/><rect x="34" y="34" width="10" height="10" fill="var(--sl-panel)"/><rect x="36" y="36" width="6" height="6" fill="var(--sl-ink)"/>',
  '<circle cx="16" cy="18" r="6" fill="var(--sl-ok)"/><circle cx="32" cy="30" r="6" fill="var(--sl-ok)"/><rect x="34" y="34" width="10" height="10" fill="var(--sl-panel)"/><rect x="36" y="36" width="6" height="6" fill="var(--sl-ink)"/>',
  '<path d="M24 7 42 38H6Z" fill="var(--sl-plum)"/><rect x="34" y="34" width="10" height="10" fill="var(--sl-panel)"/><rect x="36" y="36" width="6" height="6" fill="var(--sl-ink)"/>',
  '<path d="M24 7 42 38H6Z" fill="none" stroke="var(--sl-danger)" stroke-width="6" stroke-linejoin="miter"/><rect x="34" y="34" width="10" height="10" fill="var(--sl-panel)"/><rect x="36" y="36" width="6" height="6" fill="var(--sl-ink)"/>',
  '<path d="M24 6 42 24 24 42 6 24Z" fill="var(--sl-azure)"/><rect x="34" y="34" width="10" height="10" fill="var(--sl-panel)"/><rect x="36" y="36" width="6" height="6" fill="var(--sl-ink)"/>',
  '<path d="M24 10 38 24 24 38 10 24Z" fill="none" stroke="var(--sl-ink-muted)" stroke-width="5"/><rect x="34" y="34" width="10" height="10" fill="var(--sl-panel)"/><rect x="36" y="36" width="6" height="6" fill="var(--sl-ink)"/>',
  '<path d="M18 6h12v12h12v12H30v12H18V30H6V18h12Z" fill="var(--sl-ok)"/><rect x="34" y="34" width="10" height="10" fill="var(--sl-panel)"/><rect x="36" y="36" width="6" height="6" fill="var(--sl-ink)"/>',
  '<path d="M24 4l5.6 11.4L42 16l-8.8 8.6L35.2 36 24 30.4 12.8 36l2-11.4L6 16l12.4-.6Z" fill="var(--sl-plum)"/><rect x="34" y="34" width="10" height="10" fill="var(--sl-panel)"/><rect x="36" y="36" width="6" height="6" fill="var(--sl-ink)"/>',
  '<path d="M16 8h16l6 32H10Z" fill="var(--sl-danger)"/><rect x="36" y="8" width="8" height="8" fill="var(--sl-panel)"/><rect x="38" y="10" width="4" height="4" fill="var(--sl-ink)"/>',
  '<path d="M12 38h24M16 26h16M20 14h8" stroke="var(--sl-azure)" stroke-width="6" stroke-linecap="square"/><rect x="36" y="8" width="8" height="8" fill="var(--sl-panel)"/><rect x="38" y="10" width="4" height="4" fill="var(--sl-ink)"/>',
  '<rect x="12" y="30" width="6" height="12" fill="var(--sl-ink-muted)"/><rect x="21" y="20" width="6" height="22" fill="var(--sl-ink-muted)"/><rect x="30" y="10" width="6" height="32" fill="var(--sl-ink-muted)"/><rect x="36" y="8" width="8" height="8" fill="var(--sl-panel)"/><rect x="38" y="10" width="4" height="4" fill="var(--sl-ink)"/>',
  '<path d="M10 18h18V8l12 16-12 16V30H10Z" fill="var(--sl-ok)"/><rect x="36" y="8" width="8" height="8" fill="var(--sl-panel)"/><rect x="38" y="10" width="4" height="4" fill="var(--sl-ink)"/>',
  '<path d="M38 18H20V8L8 24l12 16V30h18Z" fill="var(--sl-plum)"/><rect x="36" y="8" width="8" height="8" fill="var(--sl-panel)"/><rect x="38" y="10" width="4" height="4" fill="var(--sl-ink)"/>',
  '<path d="M18 8 6 24l12 16M30 8l12 16-12 16" fill="none" stroke="var(--sl-danger)" stroke-width="7" stroke-linecap="square"/><rect x="36" y="8" width="8" height="8" fill="var(--sl-panel)"/><rect x="38" y="10" width="4" height="4" fill="var(--sl-ink)"/>',
  '<rect x="10" y="10" width="8" height="8" fill="var(--sl-azure)"/><rect x="22" y="10" width="8" height="8" fill="var(--sl-azure)"/><rect x="34" y="10" width="4" height="8" fill="var(--sl-azure)"/><rect x="10" y="24" width="8" height="8" fill="var(--sl-azure)"/><rect x="22" y="24" width="8" height="8" fill="var(--sl-azure)"/><rect x="36" y="8" width="8" height="8" fill="var(--sl-panel)"/><rect x="38" y="10" width="4" height="4" fill="var(--sl-ink)"/>',
  '<rect x="18" y="6" width="12" height="36" fill="var(--sl-ink-muted)"/><rect x="6" y="18" width="36" height="12" fill="var(--sl-ink-muted)"/><rect x="18" y="18" width="12" height="12" fill="var(--sl-panel)"/><rect x="36" y="8" width="8" height="8" fill="var(--sl-panel)"/><rect x="38" y="10" width="4" height="4" fill="var(--sl-ink)"/>',
  '<rect x="10" y="10" width="28" height="28" fill="var(--sl-danger)"/>',
  '<rect x="10" y="10" width="28" height="28" fill="none" stroke="var(--sl-azure)" stroke-width="6"/>',
  '<rect x="14" y="6" width="20" height="14" fill="var(--sl-ink-muted)"/><rect x="14" y="28" width="20" height="14" fill="var(--sl-ink-muted)"/>',
  '<rect x="8" y="16" width="32" height="6" fill="var(--sl-ok)"/><rect x="16" y="6" width="6" height="36" fill="var(--sl-ok)"/>',
  '<rect x="10" y="18" width="12" height="12" fill="var(--sl-plum)"/><rect x="26" y="18" width="12" height="12" fill="var(--sl-plum)"/>',
  '<circle cx="24" cy="24" r="15" fill="var(--sl-danger)"/>',
  '<circle cx="24" cy="24" r="15" fill="none" stroke="var(--sl-azure)" stroke-width="6"/>',
  '<circle cx="24" cy="24" r="7" fill="var(--sl-ink-muted)"/>',
  '<circle cx="24" cy="24" r="15" fill="none" stroke="var(--sl-ok)" stroke-width="4" stroke-dasharray="6 5"/><rect x="34" y="34" width="10" height="10" fill="var(--sl-panel)"/><rect x="36" y="36" width="6" height="6" fill="var(--sl-ink)"/>',
  '<circle cx="16" cy="18" r="6" fill="var(--sl-plum)"/><circle cx="32" cy="30" r="6" fill="var(--sl-plum)"/><rect x="34" y="34" width="10" height="10" fill="var(--sl-panel)"/><rect x="36" y="36" width="6" height="6" fill="var(--sl-ink)"/>',
  '<path d="M24 7 42 38H6Z" fill="var(--sl-danger)"/><rect x="34" y="34" width="10" height="10" fill="var(--sl-panel)"/><rect x="36" y="36" width="6" height="6" fill="var(--sl-ink)"/>',
  '<path d="M24 7 42 38H6Z" fill="none" stroke="var(--sl-azure)" stroke-width="6" stroke-linejoin="miter"/><rect x="34" y="34" width="10" height="10" fill="var(--sl-panel)"/><rect x="36" y="36" width="6" height="6" fill="var(--sl-ink)"/>',
  '<path d="M24 6 42 24 24 42 6 24Z" fill="var(--sl-ink-muted)"/><rect x="34" y="34" width="10" height="10" fill="var(--sl-panel)"/><rect x="36" y="36" width="6" height="6" fill="var(--sl-ink)"/>',
  '<path d="M24 10 38 24 24 38 10 24Z" fill="none" stroke="var(--sl-ok)" stroke-width="5"/><rect x="34" y="34" width="10" height="10" fill="var(--sl-panel)"/><rect x="36" y="36" width="6" height="6" fill="var(--sl-ink)"/>',
  '<path d="M18 6h12v12h12v12H30v12H18V30H6V18h12Z" fill="var(--sl-plum)"/><rect x="34" y="34" width="10" height="10" fill="var(--sl-panel)"/><rect x="36" y="36" width="6" height="6" fill="var(--sl-ink)"/>',
  '<path d="M24 4l5.6 11.4L42 16l-8.8 8.6L35.2 36 24 30.4 12.8 36l2-11.4L6 16l12.4-.6Z" fill="var(--sl-danger)"/><rect x="34" y="34" width="10" height="10" fill="var(--sl-panel)"/><rect x="36" y="36" width="6" height="6" fill="var(--sl-ink)"/>',
];

const PX_AGENT_COUNT = PX_AGENT_LIB.length;

/** FNV-1a: name -> stable index, so a given name always renders the same badge. */
// Chinese: FNV-1a 哈希，保证同一名字永远拿到同一枚图标。
function hashStr(str: string): number {
  let x = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    x ^= str.charCodeAt(i);
    x = Math.imul(x, 16777619);
  }
  return x | 0;
}

/**
 * Agent badge. `kind` may be "main", a name such as "run"/"doc", or an index 0..39.
 * Chinese: agent 徽记；kind 可以是 "main"、名字别名，或 0..39 的索引。
 */
export function PxAgentIcon({ kind, size = 18 }: { kind: string | number; size?: number }) {
  const paths = kind === "main"
    ? PX_MAIN
    : typeof kind === "number" || /^\d+$/.test(String(kind))
      ? PX_AGENT_LIB[Number(kind) % PX_AGENT_COUNT]
      : PX_AGENT_LIB[Math.abs(hashStr(String(kind))) % PX_AGENT_COUNT];
  return (
    <svg
      className="pxAgent"
      width={size}
      height={size}
      viewBox="0 0 48 48"
      shapeRendering="crispEdges"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: paths }}
    />
  );
}
