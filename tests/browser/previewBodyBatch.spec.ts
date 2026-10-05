import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { createFixture, paths } from '../fixtures/book';
import { bodyBatchEdited, bodyBatchSource, createBodyBatchFixture } from '../fixtures/previewBodyBatch';

const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const failures = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = []; failures.set(page, errors);
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  page.on('console', message => { if (/update listener:|Cannot update a component.*while rendering/.test(message.text())) errors.push(message.text()); });
});
test.afterEach(({ page }) => { expect(failures.get(page)).toEqual([]); });
async function ready(page: Page, path = paths.one) {
  await expect(page.locator('.breadcrumbs strong')).toHaveText(path);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
}
async function open(page: Page, info: TestInfo) {
  const bytes = await createBodyBatchFixture(); await writeFile(info.outputPath('body-batch-input.epub'), bytes);
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'body-batch.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await expect(page.locator(`.book-files button.active[title="${paths.one}"]`)).toBeVisible(); await ready(page); return bytes;
}
async function backup(page: Page) {
  const [item] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  return readFile((await item.path())!, 'utf8');
}
async function bodyAttributes(page: Page) {
  const body = reading(page).locator('body'); await expect(body).toHaveAttribute('id', 'batch-body');
  await expect(body).toHaveAttribute('class', 'batch-book'); await expect(body).toHaveAttribute('lang', 'zh-CN'); await expect(body).toHaveAttribute('dir', 'rtl');
  await expect(body).toHaveCSS('font-size', '20px'); await expect(body).toHaveCSS('padding-left', '41px'); await expect(body).toHaveCSS('color', 'rgb(12, 23, 34)');
  await expect(reading(page).locator('#batch-edit')).toHaveCSS('color', 'rgb(45, 110, 70)');
  await expect(reading(page).locator('table caption')).toHaveText('保留表格');
  await expect(reading(page).locator('template')).toHaveCount(0); await expect(reading(page).locator('script')).toHaveCount(1);
  await expect(reading(page).locator('script')).toHaveAttribute('data-preview-bridge', 'true');
  await expect(reading(page).locator('#batch-edit')).not.toHaveAttribute('data-preview-content');
  await expect.poll(() => reading(page).getByAltText('测试图片').evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(1);
  expect(await reading(page).locator('body').evaluate(() => window.origin)).toBe('null');
  await expect(page.locator('.reading-frame')).toHaveAttribute('sandbox', 'allow-scripts');
  expect(await page.locator('.reading-frame').evaluate((element: HTMLIFrameElement) => {
    const document = new DOMParser().parseFromString(element.srcdoc, 'text/html');
    const content = document.querySelector<HTMLTemplateElement>('body > template[data-preview-content]');
    return { children: document.body.children.length, deferredParagraphs: content?.content.querySelectorAll('p').length,
      originalMarker: content?.content.querySelector('#batch-edit')?.getAttribute('data-preview-content') };
  })).toEqual({ children: 2, deferredParagraphs: 3, originalMarker: null });
}
async function exported(page: Page, info: TestInfo, bytes: Uint8Array, name: string, source: string) {
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  await expect(page.locator('.check-title')).toContainText('基础检查通过（不代替 EPUBCheck）');
  await page.getByRole('button', { name: '关闭检查', exact: true }).click();
  const [item] = await Promise.all([page.waitForEvent('download'), page.locator('.header-actions').getByRole('button', { name: '导出 EPUB', exact: true }).click()]);
  const output = info.outputPath(name); await item.saveAs(output);
  const before = await JSZip.loadAsync(bytes, { checkCRC32: true }), after = await JSZip.loadAsync(await readFile(output), { checkCRC32: true });
  expect(Object.keys(after.files).sort()).toEqual(Object.keys(before.files).sort()); expect(Object.keys(after.files)).toHaveLength(9);
  for (const [path, entry] of Object.entries(before.files)) {
    const expected = path === paths.one ? Buffer.from(source) : Buffer.from(await entry.async('uint8array'));
    const actual = Buffer.from(await after.file(path)!.async('uint8array'));
    expect(actual.length).toBe(expected.length); expect(Buffer.compare(actual, expected), path).toBe(0);
  }
}

test('the full inert body becomes actual paragraphs, tables, PNGs and original styled body attributes before authenticated readiness and an unchanged export', async ({ page }, info) => {
  const bytes = await open(page, info); await bodyAttributes(page); expect(await backup(page)).toBe(bodyBatchSource);
  await reading(page).locator('#batch-mixed').click();
  // Mixed content uses the existing source-only action, not a disabled text-edit action.
  await expect(page.getByRole('button', { name: '编辑文字', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '在代码中编辑', exact: true })).toBeEnabled();
  await expect(page.getByText('包含内联标签、实体或特殊结构，请在代码中编辑。', { exact: true })).toBeVisible();
  await expect(page.getByLabel('编辑段落文字')).toHaveCount(0);
  await expect(reading(page).locator('#batch-mixed')).toHaveAttribute('data-selected', 'true'); expect(await backup(page)).toBe(bodyBatchSource);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await exported(page, info, bytes, 'body-batch-unchanged.epub', bodyBatchSource);
});

test('mapped native edits, raw-path chapter links and restored drafts keep all body metadata and export only the unique CRLF source patch', async ({ page }, info) => {
  const bytes = await open(page, info); await reading(page).locator('#batch-edit').click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click(); await expect(page.getByLabel('编辑段落文字')).toHaveValue('批量原文😀');
  await page.getByLabel('编辑段落文字').fill('批量新文😀'); await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await expect(reading(page).locator('#batch-edit')).toHaveText('批量新文😀'); await ready(page); await bodyAttributes(page); expect(await backup(page)).toBe(bodyBatchEdited);
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
  await page.getByRole('button', { name: '保存草稿', exact: true }).click(); await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  await page.reload(); const panel = page.getByRole('dialog', { name: '本地草稿', exact: true }); await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: '恢复草稿', exact: true }).click(); await expect(panel).not.toBeVisible(); await ready(page);
  await bodyAttributes(page); expect(await backup(page)).toBe(bodyBatchEdited); await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await reading(page).locator('#batch-link').click(); await ready(page, paths.two); await expect(reading(page).getByText('第二章的原始文字。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '上一章', exact: true }).click(); await ready(page); await bodyAttributes(page); expect(await backup(page)).toBe(bodyBatchEdited);
  await exported(page, info, bytes, 'body-batch-edited.epub', bodyBatchEdited);
});

test('book templates retain the existing mapping rejection, while raw transport lookalikes cannot replace a trusted display', async ({ page }) => {
  const source = bodyBatchSource.replace('<h1 id="start">', '<template data-preview-content="true"><p id="forged-content">伪造的正文不可发布</p>' +
    '<script>parent.document.title="ATTACK"</script></template><h1 id="start" data-preview-bridge="true">');
  const bytes = await createFixture({ [paths.one]: source });
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'template-spoof.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  // Browser XHTML template children are inert and are not in querySelectorAll's
  // mapped tree. Keep the existing fail-closed mismatch instead of accepting it.
  await expect(page.getByText('预览节点与源码映射不一致。', { exact: true })).toBeVisible();
  await expect(page.locator('.sync-badge')).toHaveText('预览未同步');
  await expect(page.locator('.reading-frame')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '编辑文字', exact: true })).toBeDisabled();
  await expect(page.locator('.header-actions').getByRole('button', { name: '导出 EPUB', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  expect(await backup(page)).toBe(source); await expect(page).toHaveTitle('页间 · EPUB 编辑器原型');

  const lookalikes = bodyBatchSource.replace('<h1 id="start">', '<h1 id="start" data-preview-content="true" data-preview-bridge="true" nonce="book-spoof">');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'transport-lookalikes.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.one]: lookalikes })) });
  await ready(page); await bodyAttributes(page);
  await expect(reading(page).locator('#forged-content')).toHaveCount(0);
  await expect(reading(page).locator('#start')).not.toHaveAttribute('data-preview-bridge');
  await expect(reading(page).locator('#start')).not.toHaveAttribute('data-preview-content');
  await expect(reading(page).locator('#start')).not.toHaveAttribute('nonce');
  await expect(page).toHaveTitle('页间 · EPUB 编辑器原型');
  await reading(page).locator('#batch-edit').click();
  await expect(reading(page).locator('#batch-edit')).toHaveAttribute('data-selected', 'true');
  await expect(page.getByRole('button', { name: '编辑文字', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  expect(await backup(page)).toBe(lookalikes);
});
