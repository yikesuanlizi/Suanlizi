import { useState } from 'react';
import { normalizeErrorFingerprint, presentSuanliziError } from '@suanlizi/protocol';
import type { SuanliziErrorInfo } from '@suanlizi/protocol';
import type { Locale } from '../../config/config.js';
import { Icon } from '../../components/Icon.js';

interface ErrorNoticeProps {
  info?: SuanliziErrorInfo;
  message?: string | null;
  detail?: string | null;
  locale: Locale;
  className: string;
}

/** 一级给用户可操作说明，二级保留模型或工具返回的原始响应。 */
export function ErrorNotice({ info, message, detail: explicitDetail, locale, className }: ErrorNoticeProps) {
  const [open, setOpen] = useState(false);
  const presented = presentSuanliziError(info, message ?? undefined, locale);
  /* 详情必须保留真正的原始响应，而不是被一个泛化副产物覆盖（例如模型
     超时的 errorItem 同时带 message="Model request timed out after 120000ms"
     和 detail="The operation was aborted due to timeout"）。把三者按优先级
     合并、去重，并剔除与摘要相同的文本，点击「详情」才一定看得到有用信息。 */
  // — English: merge every raw candidate (message, explicit detail, presented
  //   detail), dedupe them and drop the summary so "Detail" always reveals the
  //   actual provider/tool response.
  const summaryFingerprint = normalizeErrorFingerprint(presented.summary);
  const detailCandidates = [presented.detail, explicitDetail, message ?? undefined]
    .map((value) => (typeof value === 'string' ? value.trim() : ''))
    .filter(Boolean)
    .filter((value) => normalizeErrorFingerprint(value) !== summaryFingerprint);
  const rawDetail = detailCandidates
    .filter((value, index, list) => list.findIndex((other) =>
      normalizeErrorFingerprint(other) === normalizeErrorFingerprint(value)) === index)
    .join('\n\n');

  return (
    <div className={className} role="alert">
      <Icon name="alert" />
      <span>{presented.summary}</span>
      {rawDetail ? (
        <button className="errorNoticeToggle" type="button" onClick={() => setOpen(value => !value)} aria-expanded={open}>
          {locale === 'zh' ? (open ? '收起详情' : '详情') : (open ? 'Hide detail' : 'Detail')}
        </button>
      ) : null}
      {open && rawDetail ? <pre className="errorNoticeRaw">{rawDetail}</pre> : null}
    </div>
  );
}
