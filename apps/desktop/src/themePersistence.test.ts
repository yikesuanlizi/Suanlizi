import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));

describe('appearance persistence', () => {
  it('keeps theme and user avatar outside thread config without auto-saving thread config', () => {
    const source = readFileSync(join(here, 'App.tsx'), 'utf-8');

    /* 断言「哪些字段被剔出 threadConfig」这个语义，而不是解构那行的字面写法：
       背景图字段加入后那行必须换行书写，锁字面量只会逼人把注释挤掉。
       — English: assert the semantics (which fields are stripped) rather than
       the literal one-line destructuring, which had to wrap when the new
       appearance fields were added. */
    /* 字段列表里不含花括号，所以用 [^{}]* 锚定：既保证命中的是这一处解构，
       也不会被非贪婪匹配拉到文件里更早的 `const {` 上。 */
    const strip = source.match(/const \{([^{}]*)\.\.\.threadConfig\s*\}\s*=\s*apiConfig;/);
    expect(strip, 'threadApiConfig 必须从 apiConfig 里解构剔除外观字段').not.toBeNull();
    const stripped = (strip?.[1] ?? '')
      /* 解构里夹着解释性注释，先整段去掉再比对字段名。 */
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '')
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    for (const field of [
      'themeMode', 'density', 'fontScale', 'userAvatarId', 'customUserAvatarDataUrl',
      /* 背景图是几 MB 的 data URL：漏掉就会被当作线程运行配置 PATCH 给服务端。 */
      'customBackground', 'transitionAnimations',
    ]) {
      expect(stripped, `${field} 必须从 threadConfig 里剔除`).toContain(field);
    }
    expect(source).toContain('threadApiConfig');
    // hydrate 时本地外观值要覆盖 defaultConfig，否则刷新后档位被重置
    expect(source).toContain('{ ...defaultConfig, ...data.config, ...localAppearance }');
    // 新增的两个外观设置同样只能在本地存活，漏进 localAppearance 会被服务器默认值冲掉
    expect(source).toContain('customBackground: current.customBackground');
    expect(source).toContain('transitionAnimations: current.transitionAnimations');
    expect(source).not.toContain('void saveGlobalDefaults(config);');
    expect(source).not.toContain('body: JSON.stringify({ config: apiConfig }),\n      });\n    }');
    expect(source).not.toContain('config: apiConfig');
  });
});

describe('appearance survives thread switches', () => {
  it('syncs the global snapshot and merges live appearance on thread load', () => {
    const app = readFileSync(join(here, 'App.tsx'), 'utf-8');
    const session = readFileSync(join(here, 'features/chat/session.ts'), 'utf-8');
    /* 线程打开期间 globalConfigRef 不整体刷新，但外观字段必须单独同步：
       漏掉就会在切换对话时回到旧快照，表现为背景开关/背景图跟着对话变。 */
    expect(app).toContain('...pickAppearanceConfig(config)');
    expect(session).toContain('pickAppearanceConfig(useConfigStore.getState().config)');
    expect(session).toContain('mergeThreadSnapshotConfig(globalConfigRef.current, live, snapshotConfig)');
  });
});
describe('custom background follows the theme until the user picks a colour', () => {
  it('reseeds an auto-seeded canvas when light/dark flips', () => {
    const app = readFileSync(join(here, 'App.tsx'), 'utf-8');
    /* 深色主题下开启背景会把画布播种成 #18191b；切浅色后必须跟着换，
       否则空态转录区（透明）会把黑色画布整块露出来。 */
    expect(app).toContain('followThemeCanvasColour(config.customBackground, visualThemeMode)');
    expect(app).toContain('customBackground: followed');
  });
});
