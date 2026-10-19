import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));

describe('appearance persistence', () => {
  it('keeps theme and user avatar outside thread config without auto-saving thread config', () => {
    const source = readFileSync(join(here, 'App.tsx'), 'utf-8');

    // density / fontScale 与 theme/avatar 一样只存在浏览器 localStorage，
    // 必须一起从线程配置里剔除，否则会被当成线程字段发到服务端。
    expect(source).toContain('const { themeMode, density, fontScale, userAvatarId, customUserAvatarDataUrl, ...threadConfig } = apiConfig;');
    expect(source).toContain('threadApiConfig');
    // hydrate 时本地外观值要覆盖 defaultConfig，否则刷新后档位被重置
    expect(source).toContain('{ ...defaultConfig, ...data.config, ...localAppearance }');
    expect(source).not.toContain('void saveGlobalDefaults(config);');
    expect(source).not.toContain('body: JSON.stringify({ config: apiConfig }),\n      });\n    }');
    expect(source).not.toContain('config: apiConfig');
  });
});
