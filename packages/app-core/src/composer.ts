export function mergeComposerFileReferences(text: string, references: string[]): string {
  const tokens = references.map((path) => /\s/.test(path) ? `@"${path}"` : `@${path}`);
  return [text.trim(), ...tokens].filter(Boolean).join(' ');
}