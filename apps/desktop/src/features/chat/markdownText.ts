export function normalizeMarkdownForDisplay(text: string): string {
  if (!text) return text;
  return splitByFencedCode(text)
    .map((part) => part.kind === 'code' ? part.text : normalizeMarkdownChunk(part.text))
    .join('');
}

function splitByFencedCode(text: string): Array<{ kind: 'text' | 'code'; text: string }> {
  const parts: Array<{ kind: 'text' | 'code'; text: string }> = [];
  const pattern = /```[^\n`]*(?:\n[\s\S]*?)?```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) parts.push({ kind: 'text', text: text.slice(lastIndex, match.index) });
    parts.push({ kind: 'code', text: match[0] });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) parts.push({ kind: 'text', text: text.slice(lastIndex) });
  return parts.length > 0 ? parts : [{ kind: 'text', text }];
}

function normalizeMarkdownChunk(text: string): string {
  const lines = stripTaggedReasoning(text).split('\n');
  const output: string[] = [];
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? '';
    if (isTableStart(lines, index)) {
      addBlankBefore(output);
      output.push(line);
      index++;
      output.push(lines[index] ?? '');
      while (index + 1 < lines.length && isTableRow(lines[index + 1] ?? '')) {
        index++;
        output.push(lines[index] ?? '');
      }
      addBlankAfter(output, lines[index + 1]);
      continue;
    }
    if (isStandaloneBlockMarker(line)) {
      addBlankBefore(output);
      output.push(line);
      addBlankAfter(output, lines[index + 1]);
      continue;
    }
    output.push(line);
  }
  return output.join('\n');
}

/** Hide provider reasoning tags that may exist in older persisted messages. */
function stripTaggedReasoning(text: string): string {
  return text.replace(/<think\s*>[\s\S]*?<\/think\s*>/gi, '');
}

function isTableStart(lines: string[], index: number): boolean {
  return isTableRow(lines[index] ?? '') && isTableSeparator(lines[index + 1] ?? '');
}

function isTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.includes('|') && trimmed.split('|').length >= 3 && !isTableSeparator(trimmed);
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = trimmed.replace(/^\|/, '').replace(/\|$/, '').split('|');
  return cells.length >= 2 && cells.every((cell) => /^:?-{3,}:?$/.test(cell.trim()));
}

function isStandaloneBlockMarker(line: string): boolean {
  const trimmed = line.trim();
  return /^#{1,6}\s+\S/.test(trimmed)
    || /^-{3,}$/.test(trimmed)
    || /^\*{3,}$/.test(trimmed)
    || /^_{3,}$/.test(trimmed);
}

function addBlankBefore(output: string[]): void {
  if (output.length > 0 && output[output.length - 1]?.trim()) output.push('');
}

function addBlankAfter(output: string[], nextLine: string | undefined): void {
  if (nextLine !== undefined && nextLine.trim()) output.push('');
}

/** 文件引用链接的伪协议：渲染层据此把链接换成可点击的文件卡片。 */
export const FILE_REFERENCE_SCHEME = 'suanlizi-file:';

/** 解析后的文件引用：`path` 去掉行号，`line` 单独保留用于展示。 */
export interface FileReference {
  path: string;
  line?: number;
}

/**
 * 判断一段内联代码是不是文件引用。
 *
 * 只接受「带目录 + 带扩展名」的路径：裸文件名无法确定相对位置，点了只会打开
 * 猜测出来的文件；URL 和普通标识符也不能变成卡片。
 * — English: only paths with a directory and an extension qualify; bare
 * filenames would resolve to a guessed file and URLs must stay links.
 */
export function parseFileReference(raw: string): FileReference | null {
  const value = raw.trim().replace(/^`+|`+$/g, '');
  if (!value || value.length > 300) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value) || value.startsWith('#')) return null;
  const match = /^(.*?)(?::(\d+))?$/.exec(value);
  const filePath = (match?.[1] ?? value).trim();
  const line = match?.[2] ? Number(match[2]) : undefined;
  if (!filePath || /\s/.test(filePath)) return null;
  const normalized = filePath.replace(/\\/g, '/');
  const segments = normalized.split('/').filter(Boolean);
  if (segments.length < 2) return null;
  const last = segments[segments.length - 1] ?? '';
  if (!/^[^/]+\.[A-Za-z0-9]{1,12}$/.test(last)) return null;
  return { path: filePath, ...(line ? { line } : {}) };
}

/**
 * 把正文里的内联代码文件路径改写成文件引用链接。
 *
 * 必须在 fenced code 之外操作：代码块里的路径是示例内容，点击它既没有意义，
 * 也会破坏「代码块按原样展示」的承诺。
 * — English: rewrite inline-code paths outside fenced blocks into file-reference
 * links; fenced code stays byte-for-byte intact.
 */
export function linkifyFileReferences(markdown: string): string {
  if (!markdown) return markdown;
  return splitByFencedCode(markdown)
    .map((part) => part.kind === 'code' ? part.text : linkifyInlineCode(part.text))
    .join('');
}

function linkifyInlineCode(text: string): string {
  return text.replace(/`([^`\n]+)`/g, (whole, content: string) => {
    const reference = parseFileReference(content);
    if (!reference) return whole;
    return `[${content}](${FILE_REFERENCE_SCHEME}${encodeURIComponent(reference.path)})`;
  });
}
