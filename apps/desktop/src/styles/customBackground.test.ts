import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const cssPath = path.join(here, 'customBackground.css');
const source = readFileSync(cssPath, 'utf8');

/**
 * 自定义背景样式文件的结构守卫。
 *
 * 这里锁的都是**实测踩过、且只看代码不会发现**的事：
 *
 * 1. 必须整段位于 `@layer components` 内。本仓库界面底色那批规则（
 *    `.appShell.theme-dark :is(.workspace,.transcript,…)`）写在 components 层里
 *    且带 `!important`；而 `!important` 的层叠顺序与普通声明**相反** ——
 *    已入层的 `!important` 会压过未入层的 `!important`。本文件起初没入层，
 *    毛玻璃规则选择器命中（`el.matches(...)` 为 true）、也带 `!important`，
 *    计算值却仍是 `none`，图片上传后完全没有玻璃效果。把文件挪出层就会
 *    静默退回这个缺陷，所以要锁住。
 *    — English: these rules must stay inside `@layer components`. For !important
 *    the layer order reverses, so an unlayered !important LOSES to an in-layer
 *    one — measured: the frost rule matched and carried !important yet computed
 *    to `none`. Moving the file out of the layer silently breaks it.
 *
 * 2. 背景图必须铺在 `html` 上，而不是 `.appShell`。Electron 壳给 `.appShell`
 *    留了 16px 边距 + 圆角，那圈透出的是原生窗口底色，铺在壳上会缺一圈边。
 */
describe('自定义背景样式文件', () => {
  it('整段位于 @layer components 内（!important 的层叠顺序是反的）', () => {
    const trimmed = source.trim();
    expect(trimmed.startsWith('/*')).toBe(true);
    const layerIndex = trimmed.indexOf('@layer components {');
    expect(layerIndex, '文件必须包在 @layer components 里').toBeGreaterThan(-1);
    // 层块之后的内容不能再出现层外的顶层规则：简化为「以层的闭合括号收尾」
    expect(trimmed.endsWith('}'), '文件应以 @layer 块的闭合括号收尾').toBe(true);
    const inside = trimmed.slice(layerIndex + '@layer components {'.length, trimmed.lastIndexOf('}'));
    expect(inside.includes('data-background-glass'), '毛玻璃规则应在层内').toBe(true);
    expect(inside.includes('data-custom-background'), '背景规则应在层内').toBe(true);
  });

  it('背景图铺在 html 而非 .appShell', () => {
    const imageRule = source.match(/html\[data-custom-background='on'\]\[data-background-glass='on'\]\s*\{[^}]*\}/);
    expect(imageRule, 'html 上的背景图规则缺失').not.toBeNull();
    expect(imageRule![0]).toContain('background-image');
    expect(imageRule![0]).toContain('--nx-custom-bg-veil');
    expect(imageRule![0]).toContain('--nx-custom-bg-image');
    // components.css 用 !important 钉住 html 背景，不带 !important 会整条落空
    expect(imageRule![0], 'background-image 必须带 !important').toMatch(/background-image:[^;]*!important/);
    expect(source).not.toMatch(/\.appShell\[data-custom-background[^)]*\]\s*\{[^}]*background-image/);
  });

  it('毛玻璃只在有背景图时启用', () => {
    // 纯色模式（custom on / glass off）的规则里不得出现 blur —— `backdrop-filter: none`
    // 是刻意保留的（把布局容器上残留的模糊清掉），不算启用毛玻璃。
    const solidRules = [...source.matchAll(/html\[data-custom-background='on'\](?![^\[]*\[data-background-glass)[^{]*\{([^}]*)\}/g)]
      .map((m) => m[1]);
    expect(solidRules.length, '应存在纯色模式的容器覆盖规则').toBeGreaterThan(0);
    for (const body of solidRules) {
      expect(body, '纯色模式下不应有毛玻璃').not.toMatch(/backdrop-filter:\s*blur/);
    }
    // 反过来：glass 规则里必须有 backdrop-filter
    expect(source).toMatch(/data-background-glass='on'[^{]*\{[^}]*backdrop-filter: blur/);
  });

  it('动画开关走根元素属性，且 reduced-motion 兜底在后', () => {
    for (const attr of ['anim-conversation', 'anim-panel', 'anim-theme']) {
      expect(source, `缺少 ${attr} 的动画规则`).toContain(`html[data-${attr}='on']`);
    }
    const reduceIndex = source.lastIndexOf('prefers-reduced-motion');
    const lastAnimIndex = source.lastIndexOf('animation: transcriptSwitchIn');
    expect(reduceIndex, '缺少 reduced-motion 兜底').toBeGreaterThan(-1);
    expect(reduceIndex, 'reduced-motion 兜底必须排在动画规则之后').toBeGreaterThan(lastAnimIndex);
  });

  it('不硬编码颜色，全部读 token 或变量', () => {
    /* 先把整段注释剥掉再扫描声明：注释里会引用具体色值（例如 #17191c）来解释
       踩过的坑，而这些块注释的续行并不以 * 开头，逐行过滤挡不住。
       — English: strip block comments before scanning; the rationale comments
       quote literal colours, and their continuation lines don't start with `*`,
       so a per-line filter can't exclude them. */
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '');
    const declarationLines = code
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => /(background|color|border|backdrop-filter)[\w-]*\s*:/.test(line));
    expect(declarationLines.length).toBeGreaterThan(0);
    for (const line of declarationLines) {
      expect(line, `不应硬编码十六进制色值：${line}`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(line, `不应硬编码 rgb()/hsl()：${line}`).not.toMatch(/\b(rgb|hsl)a?\(/);
    }
  });

  it('右栏文件面板的每一层容器都让位（深色规则给 .workspaceFileBody 铺实色）', () => {
    /* components.css 里那条**未入层**的深色规则
       `.appShell.theme-dark :is(.workbenchFiles, .workspaceFiles, .workspaceFileBody)`
       给文件面板的布局容器写了字面 `background: #0f172a`。它不带 !important，
       所以本文件里任何一条入层的 `background-color: transparent !important`
       都能压掉它 —— 前提是这个元素**在名单里**。
       实测缺陷就是这个：`.workspaceFiles` 与两个 pane 都在名单里，唯独中间的
       `.workspaceFileBody` 漏了，于是「文件」tab 整块停在 rgb(15,23,42)（约 200 万
       像素，从文件标签条下方铺到窗口底），背景图透不出来，而活动 / 智能体 tab 是透的。
       — English: every layer of the files panel must be listed here; the one that was
       missing painted the whole tab with a literal #0f172a. */
    /* 先剥掉块注释再匹配：选择器名单里本来就带注释，而注释正文里会引用
       `:is(...)` 这种写法 —— 不剥的话 `[^()]*` 会停在注释里的那个括号上，
       把名单截断，测试就会误报。
       — English: strip comments first; a comment inside the :is() list contains its
       own parentheses and would truncate the captured selector list. */
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '');
    const transparentLists = [...code.matchAll(
      /html\[data-custom-background='on'\][^{]*:is\(([^()]*)\)[^{]*\{([^}]*)\}/g,
    )]
      .filter((match) => /background-color:\s*transparent\s*!important/.test(match[2]))
      .map((match) => match[1]);
    expect(transparentLists.length, '应存在让位类规则（:is(...) + transparent !important）').toBeGreaterThan(0);
    const covered = transparentLists.join(',');
    for (const selector of [
      '.workspaceFiles',
      '.workspaceFileBody',
      '.workspaceFileTreePane',
      '.workspacePreviewPane',
      '.workspacePreview',
    ]) {
      expect(covered, `${selector} 未出现在任何让位名单里（会被深色规则的实色盖住）`).toContain(selector);
    }
  });

  it('已挂进样式链且排在最后（同层同权重时后写者胜）', () => {
    const styles = readFileSync(path.join(here, '..', 'styles.css'), 'utf8');
    const imports = styles.split('\n').filter((line) => line.trim().startsWith('@import'));
    expect(imports.some((line) => line.includes('customBackground.css')), '未挂进 styles.css').toBe(true);
    expect(imports.at(-1), '应排在所有 import 之后').toMatch(/customBackground\.css/);
  });
});
