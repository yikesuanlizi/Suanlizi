import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readStyleChain } from './styles/readStyleChain.js';
import { workspaceHtmlPreviewDocument, workspacePreviewBreadcrumb, workspacePreviewCopyPath } from './components/WorkspaceFilesPanel.js';

const here = dirname(fileURLToPath(import.meta.url));

describe('workspace preview types', () => {
  it('renders image, pdf, markdown, html, source, and office previews', () => {
    const component = readFileSync(join(here, 'components', 'WorkspaceFilesPanel.tsx'), 'utf-8');
    const styles = readStyleChain(join(here, 'styles.css'));

    expect(component).toContain('ReactMarkdown');
    expect(component).toContain('remarkGfm');
    expect(component).toContain("preview.previewType === 'image'");
    expect(component).toContain("preview.previewType === 'pdf'");
    expect(component).toContain("preview.previewType === 'markdown'");
    expect(component).toContain("preview.previewType === 'html'");
    expect(component).toContain('workspacePreviewModeToggle');
    expect(component).toContain('workspaceSourcePreview');
    expect(component).toContain('sandbox=""');
    expect(component).toContain('workspaceOfficePreview');
    expect(styles).toContain('.workspaceImagePreview');
    expect(styles).toContain('.workspacePdfPreview');
    expect(styles).toContain('.workspaceMarkdownPreview');
    expect(styles).toContain('.workspaceHtmlPreview');
    expect(styles).toContain('.workspaceSourcePreview');
    expect(styles).toContain('.appShell.theme-light .workspaceSourcePreview');
    expect(styles).toContain('.workspaceOfficePreview');
  });

  it('keeps rendered html constrained inside the preview viewport', () => {
    const html = workspaceHtmlPreviewDocument('<main style="width: 2000px"><img src="/hero.png"></main>');

    expect(html).toContain('data-suanlizi-preview-style');
    expect(html).toContain('max-width: 100% !important;');
    expect(html).toContain('overflow: auto !important;');
    expect(html).toContain('<main style="width: 2000px"><img src="/hero.png"></main>');
  });

  it('shows a readable copyable path in the preview meta row', () => {
    const component = readFileSync(join(here, 'components', 'WorkspaceFilesPanel.tsx'), 'utf-8');
    const styles = readStyleChain(join(here, 'styles.css'));
    const preview = {
      name: 'suanlizi111.html',
      path: 'Suanlizi/suanlizi111.html',
    };

    expect(workspacePreviewBreadcrumb(preview, 'E:\\langchain')).toBe('langchain > Suanlizi > suanlizi111.html');
    expect(workspacePreviewCopyPath(preview, 'E:\\langchain')).toBe('E:\\langchain\\Suanlizi\\suanlizi111.html');
    expect(component).toContain('workspacePreviewCopyButton');
    expect(component).not.toContain('当前工作目录：');
    expect(component).not.toContain('Current workspace: ');
    // 正文右上角那枚按钮复制的是文件内容，地址另走文件名右键菜单。
    // — Chinese: the body's copy button copies content; the path moves to the
    //   file name's right-click menu.
    expect(component).toContain('aria-label={locale === \'zh\' ? \'复制文件内容\' : \'Copy file content\'}');
    expect(component).toContain('copyPreviewContent(preview)');
    expect(component).toContain('workspacePreviewPath');
    expect(styles).toContain('.workspacePreviewCopyButton');
    expect(styles).toContain('.workspacePreviewCopyButton:hover:not(:disabled)');
    expect(styles).toContain('.workspacePreviewPath');
  });

  it('drops the inner file-tab strip in favour of one tab per file on the top strip', () => {
    const component = readFileSync(join(here, 'components', 'WorkspaceFilesPanel.tsx'), 'utf-8');
    const tabs = readFileSync(join(here, 'components', 'workbench', 'WorkbenchTabs.tsx'), 'utf-8');

    // 面板内部不再有 tab 条；多文件由顶部标签条上的 files:<路径> 标签承担。
    // — Chinese: no inner tab strip; the top strip holds one tab per file.
    expect(component).not.toContain('workspacePreviewTabs');
    expect(component).not.toContain('displayedPreviewTabs');
    expect(tabs).toContain('filesUtilityWorkbenchTab');
    expect(tabs).toContain('createFilesUtilityWorkbenchTab');
    expect(component).toContain('onOpenFileTab');
    expect(component).toContain('activeFilePath');
  });

  it('keeps a single view toggle and a file-name right-click menu', () => {
    const component = readFileSync(join(here, 'components', 'WorkspaceFilesPanel.tsx'), 'utf-8');

    // 渲染 / 源码只留一枚按钮，点了之后换成另一枚；源码那枚用 </> 字形。
    // — English: one toggle button showing the opposite action.
    expect(component).toContain('workspacePreviewModeToggle');
    expect(component).not.toContain('workspacePreviewModeSwitch');
    expect(component).toContain("previewMode === 'rendered' ? 'code' : 'eye'");
    // 文件名右键：复制地址 / 复制名字 / 关闭。
    expect(component).toContain('workspacePreviewFileName');
    expect(component).toContain('setPreviewMenu');
    expect(component).toContain('复制文件地址');
    expect(component).toContain('复制文件名');
  });
});
