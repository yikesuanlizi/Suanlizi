import React, { useEffect, useState } from 'react';
import type { PersistentAccessScope, TemporaryAccessScope } from '@suanlizi/protocol';
import type { Locale } from '../config/config.js';
import type { ApprovalRequest } from '../shared/types.js';
import { ApprovalDiffPreview } from './ApprovalDiffPreview.js';

export interface ApprovalPanelProps {
  locale: Locale;
  approvals: ApprovalRequest[];
  onDecision: (requestId: string, approved: boolean, temporaryScope: TemporaryAccessScope, persistentScope?: PersistentAccessScope) => void | Promise<void>;
}

function text(locale: Locale, zh: string, en: string): string {
  return locale === 'zh' ? zh : en;
}

function defaultScope(approval: ApprovalRequest): TemporaryAccessScope {
  return approval.temporaryGrantOptions?.[0]?.scope ?? 'tool_call';
}

export function ApprovalPanel({ locale, approvals, onDecision }: ApprovalPanelProps) {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<Record<string, boolean>>({});

  const handleDecision = async (
    requestId: string,
    approved: boolean,
    temporaryScope: TemporaryAccessScope,
    persistentScope?: PersistentAccessScope,
  ) => {
    if (deciding[requestId]) return;
    setOpenMenu(null);
    setDeciding((current) => ({ ...current, [requestId]: true }));
    try {
      await onDecision(requestId, approved, temporaryScope, persistentScope);
    } finally {
      setDeciding((current) => ({ ...current, [requestId]: false }));
    }
  };


  useEffect(() => {
    if (!openMenu) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest('.approvalAllowSplit')?.getAttribute('data-approval-id') === openMenu) return;
      setOpenMenu(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('pointerdown', closeOnOutsidePointer, true);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer, true);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [openMenu]);

  if (approvals.length === 0) return null;

  return (
    <section className="approvalPanel approvalPanelFloating" aria-label={text(locale, '需要临时授权', 'Temporary approval required')}>
      {approvals.map((approval) => {
        const temporaryScope = defaultScope(approval);
        const isDeciding = deciding[approval.requestId] === true;
        const requestWorkspaceRoot = approval.accessRequest?.workspaceRoot?.trim() ?? '';

        return (
          <article className="approvalItem approvalItemPanel" key={approval.requestId}>
            <header className="approvalPanelHeader">
              <strong>{text(locale, '授权请求', 'Approval required')}</strong>
              <span>{approval.description}</span>
            </header>
            <div className="approvalContext" aria-label={text(locale, '请求范围', 'Request context')}>
              <span>{text(locale, '对话', 'Thread')} · {approval.threadId}</span>
              <span>{text(locale, '工作区', 'Workspace')} · {requestWorkspaceRoot || text(locale, '未绑定', 'Not bound')}</span>
            </div>
            <p className="approvalScopeHint">
              {text(
                locale,
                '权限只作用于当前对话。“允许类似所有”会把同类操作记到本对话，不影响其他对话或子智能体。',
                'Approval applies to this conversation only. “Allow similar” records the rule on this thread; other threads and subagents are unaffected.',
              )}
            </p>
            {approval.kind === 'file_write' ? (
              <div className="approvalItemDiff">
                <ApprovalDiffPreview payload={approval.payload} locale={locale} />
              </div>
            ) : null}
            <footer className="approvalPanelFooter">
              <button
                className="whiteButton"
                type="button"
                disabled={isDeciding}
                onClick={() => void handleDecision(approval.requestId, false, temporaryScope)}
              >
                {text(locale, '拒绝本次', 'Deny this time')}
              </button>
              <div className="approvalAllowSplit" data-approval-id={approval.requestId}>
                <button
                  className="solidButton"
                  type="button"
                  disabled={isDeciding}
                  onClick={() => void handleDecision(approval.requestId, true, temporaryScope)}
                >
                  {text(locale, '允许本次', 'Allow this time')}
                </button>
                <button
                  className="solidButton approvalAllowMenuBtn"
                  type="button"
                  disabled={isDeciding}
                  aria-label={text(locale, '更多允许选项', 'More allow options')}
                  aria-expanded={openMenu === approval.requestId}
                  onClick={() => setOpenMenu((current) => current === approval.requestId ? null : approval.requestId)}
                >
                  ▾
                </button>
                {openMenu === approval.requestId ? (
                  <div className="approvalAllowMenu" role="menu">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleDecision(approval.requestId, true, temporaryScope)}
                    >
                      {text(locale, '允许本次', 'Allow this time')}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => void handleDecision(approval.requestId, true, temporaryScope, 'thread')}
                    >
                      {text(locale, '允许类似所有（本对话）', 'Allow all similar (this thread)')}
                    </button>
                  </div>
                ) : null}
              </div>
            </footer>
          </article>
        );
      })}
    </section>
  );
}
