import { describe, expect, it } from 'vitest';
import { highlightCode, languageForFileName, languageFromClassName } from './syntaxHighlight.js';

describe('languageForFileName', () => {
  it('maps the common extensions to highlight.js ids', () => {
    expect(languageForFileName('App.tsx')).toBe('typescript');
    expect(languageForFileName('script.mjs')).toBe('javascript');
    expect(languageForFileName('main.py')).toBe('python');
    expect(languageForFileName('run.sh')).toBe('bash');
    expect(languageForFileName('data.json')).toBe('json');
    expect(languageForFileName('index.html')).toBe('xml');
    expect(languageForFileName('styles.scss')).toBe('css');
    expect(languageForFileName('pyproject.toml')).toBe('ini');
    expect(languageForFileName('config.yml')).toBe('yaml');
    expect(languageForFileName('lib.rs')).toBe('rust');
  });

  it('recognises extensionless files', () => {
    expect(languageForFileName('Dockerfile')).toBe('dockerfile');
    expect(languageForFileName('Makefile')).toBe('makefile');
    expect(languageForFileName('.env.local')).toBe('ini');
    expect(languageForFileName('.gitignore')).toBe('bash');
  });

  it('returns null instead of guessing', () => {
    expect(languageForFileName('notes.unknownext')).toBeNull();
    expect(languageForFileName('README')).toBeNull();
    expect(languageForFileName('')).toBeNull();
  });
});

describe('highlightCode', () => {
  it('produces token spans for a known language', () => {
    const { html, language } = highlightCode('const a = 1; // hi', 'typescript');
    expect(language).toBe('typescript');
    expect(html).toContain('hljs-keyword');
    expect(html).toContain('hljs-number');
    expect(html).toContain('hljs-comment');
  });

  it('escapes source text so markup cannot become real tags', () => {
    const { html, language } = highlightCode('<script>alert(1)</script>', null);
    expect(language).toBeNull();
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('falls back to escaped plain text for unknown languages', () => {
    const { html, language } = highlightCode('a < b && c > d', 'not-a-language');
    expect(language).toBeNull();
    expect(html).toBe('a &lt; b &amp;&amp; c &gt; d');
  });
});

describe('languageFromClassName', () => {
  it('reads the language- class produced by react-markdown', () => {
    expect(languageFromClassName('language-ts')).toBe('typescript');
    expect(languageFromClassName('hljs language-python')).toBe('python');
    expect(languageFromClassName('language-unknown')).toBe('unknown');
  });

  it('returns null for inline code without a language class', () => {
    expect(languageFromClassName(undefined)).toBeNull();
    expect(languageFromClassName('')).toBeNull();
  });
});
