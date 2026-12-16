import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));

describe('composer model presets', () => {
  it('exposes saved model presets as a compact selector with full hover details', () => {
    const source = readFileSync(join(here, 'App.tsx'), 'utf-8');
    const composer = readFileSync(join(here, 'components', 'ComposerBar.tsx'), 'utf-8');

    expect(source).toContain('modelPresets={modelPresets}');
    expect(source).toContain('applyModelPreset={applyModelPreset}');
    expect(composer).toContain('modelPresets: ModelPreset[]');
    expect(composer).toContain('applyModelPreset: (preset: ModelPreset) => void');
    expect(composer).toContain('modelPresetOptions');
    expect(composer).toContain('currentModelPresetOptions');
    expect(composer).not.toContain("group: config.locale === 'zh' ? '当前' : 'Current'");
    expect(composer).toContain('current: matchedModelPreset?.id === preset.id');
    expect(composer).toContain('modelPresetTooltip');
    expect(composer).toContain('<ModelThinkingSelect');
    expect(composer).toContain('modelOptions={modelPresetOptions}');
    expect(composer).toContain('if (preset) applyModelPreset(preset)');
    const selector = readFileSync(join(here, 'components', 'ModelThinkingSelect.tsx'), 'utf-8');
    expect(selector).toContain('<DropdownSelect');
    expect(selector).toContain('options={modelOptions}');
    const dropdown = readFileSync(join(here, 'components', 'DropdownSelect.tsx'), 'utf-8');
    expect(dropdown).toContain('option.title');
  });
});
