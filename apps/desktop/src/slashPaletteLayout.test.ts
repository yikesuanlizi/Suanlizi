import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = import.meta.dirname;
const entry = readFileSync(join(root, 'styles.css'), 'utf-8');
const styles = readFileSync(join(root, 'styles/components.css'), 'utf-8');
const composerSkin = readFileSync(join(root, 'components/composerBar.css'), 'utf-8');

describe('slash command palette layout', () => {
  it('keeps the transcript, divider and right pane in a single shrinkable grid', () => {
    expect(entry).toContain('@import "./styles/components.css"');
    expect(styles).toContain('grid-template-columns: minmax(0, 1fr) 7px var(--rp, 300px)');
    expect(styles).toContain('grid-template-rows: minmax(0, 1fr) auto');
    expect(styles).toContain('grid-template-columns: minmax(0, 1fr) 0 0');
    expect(styles).not.toContain('width: calc(100% - 320px)');
  });

  it('allows the palette to escape the composer and stay above the transcript', () => {
    const composer = styles.match(/\.composer\s*\{\s*@apply([^;]*);/)?.[1] ?? '';
    const palette = styles.match(/\.slashPalette\s*\{\s*@apply([^;]*);/)?.[1] ?? '';
    expect(composer).toContain('overflow-visible');
    expect(composer).toContain('z-20');
    expect(palette).toContain('z-30');
  });

  it('keeps the palette scrollable with compact, shrinkable single-line options', () => {
    const palette = styles.match(/\.slashPalette\s*\{\s*@apply([^;]*);/)?.[1] ?? '';
    expect(palette).toContain('w-[560px]');
    expect(palette).toContain('max-w-[calc(100vw-32px)]');
    expect(palette).toContain('max-h-[320px]');
    expect(palette).toContain('overflow-y-auto');
    expect(composerSkin).toMatch(/\.slashPalette \.slashOption\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\) !important;/s);
    expect(composerSkin).toMatch(/\.slashPalette \.slashOptionText\s*\{[^}]*display: flex !important;/s);
    expect(composerSkin).toMatch(/\.slashPalette \.slashOption small\s*\{[^}]*min-width: 0;[^}]*font-size: 11\.5px !important;/s);
    expect(composerSkin).toMatch(/\.slashPalette \.slashOption strong\s*\{[^}]*max-width: 46%;/s);
  });
});
