export interface UrlToken {
  value: string;
  label: string;
}

export function extractUrlTokens(text: string): UrlToken[] {
  const matches = text.match(/https?:\/\/[^\s"'<>]+/gi) ?? [];
  return matches
    .map((value) => stripUrlPunctuation(value))
    .filter((value, index, current) => Boolean(value) && current.indexOf(value) === index)
    .map((value) => ({
      value,
      label: summarizeUrlToken(value),
    }));
}

export function isGitHubSkillInstallUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    const hostname = parsed.hostname.replace(/^www\./, '');
    if (hostname !== 'github.com') return false;
    const parts = parsed.pathname.split('/').filter(Boolean);
    const [, repo, marker, ref, ...rest] = parts;
    if (!repo || !ref || (marker !== 'blob' && marker !== 'tree')) return false;
    const path = rest.join('/');
    if (marker === 'blob') {
      return path === 'SKILL.md' || path.endsWith('/SKILL.md');
    }
    const pathParts = path.split('/').filter(Boolean);
    return pathParts.length === 2 && pathParts[0]?.toLowerCase() === 'skills';
  } catch {
    return false;
  }
}

export function extractGitHubSkillInstallUrls(text: string): string[] {
  return extractUrlTokens(text)
    .map((token) => token.value)
    .filter(isGitHubSkillInstallUrl);
}

export function summarizeUrlToken(value: string): string {
  try {
    const parsed = new URL(value.trim());
    const hostname = parsed.hostname.replace(/^www\./, '');
    const parts = parsed.pathname.split('/').filter(Boolean);
    const tail = parts.slice(-2).join('/');
    return tail ? `${hostname}/${tail}` : hostname;
  } catch {
    return value;
  }
}

function stripUrlPunctuation(value: string): string {
  return value.replace(/[),.;:!?]+$/g, '').trim();
}

const TEXT_ATTACHMENT = /\.(txt|md|markdown|json|csv|tsv|ya?ml|log|xml|html?|css|scss|js|jsx|mjs|cjs|ts|tsx|py|rs|go|java|c|h|hpp|cpp|cs|toml|ini|cfg|sh|ps1|sql|vue|svelte)$/i;
const IMAGE_ATTACHMENT = /\.(png|jpe?g|gif|webp|bmp|avif|svg|ico)$/i;

/** 输入栏附件：图片走预览，文本可内联，其余只保留本地路径。 */
export function composerAttachmentKind(file: { name: string; type?: string }): 'image' | 'text' | 'binary' {
  const type = file.type ?? '';
  const name = file.name ?? '';
  if (type.startsWith('image/') || IMAGE_ATTACHMENT.test(name)) return 'image';
  if (
    type.startsWith('text/')
    || type === 'application/json'
    || type === 'application/xml'
    || type === 'application/javascript'
    || type === 'application/typescript'
    || TEXT_ATTACHMENT.test(name)
  ) return 'text';
  return 'binary';
}
