import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { chapterOne, createFixture, paths } from '../fixtures/book';

const prefix = '  <p id="target">';
const original = ['<html xmlns="http://www.w3.org/1999/xhtml">', '<head><title>解析定位</title></head>', '<body>',
  `${prefix}甲😀乙</p>`, '</body>', '</html>'].join('\r\n');
const invalid = original.replace('甲😀乙', '甲😀&unknown;乙');
const errorColumn = prefix.length + '甲😀&unknown;'.length + 1;
const locate = (page: Page) => page.getByRole('button', { name: '定位解析错误', exact: true });
const cursor = (page: Page) => page.getByRole('button', { name: '源码光标位置' });
async function importSource(page: Page, text = invalid) {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'diagnostic.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(text) });
}
async function setSource(page: Page, text: string) {
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(text);
}
async function backup(page: Page) {
  const pending = page.waitForEvent('download'); await page.getByRole('button', { name: '源码备份', exact: true }).click();
  return readFile((await (await pending).path())!, 'utf8');
}
async function jump(page: Page, position: string) {
  await page.getByRole('button', { name: '跳转行', exact: true }).click();
  await page.getByLabel('行号或行号:列号').fill(position); await page.getByRole('button', { name: '跳转', exact: true }).click();
}
async function save(page: Page) {
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
}

test('XML diagnostic locates exact UTF-16 position without changing CRLF, source or undo/redo', async ({ page }) => {
  await importSource(page); await expect(locate(page)).toBeEnabled();
  await expect(page.locator('.source-error-location')).toContainText(`源码位置：第 4 行 · 第 ${errorColumn} 列（UTF-16）`);
  await locate(page).click(); await expect(page.locator('.cm-content')).toBeFocused();
  await expect(cursor(page)).toHaveText(`第 4 行 · 第 ${errorColumn} 列`);
  await expect(page.locator('.cm-activeLine')).toContainText('&unknown;');
  await expect(page.locator('.pane-footer')).toContainText('v0'); await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  expect(await backup(page)).toBe(invalid);
  await locate(page).click(); await page.keyboard.insertText('<!--定位验证-->');
  expect(await backup(page)).toBe(invalid.replace('&unknown;', '&unknown;<!--定位验证-->'));
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(locate(page)).toBeEnabled(); await locate(page).click();
  await expect(page.getByRole('button', { name: '重做', exact: true }).locator('.history-count')).toHaveText('1');
  await page.getByRole('button', { name: '重做', exact: true }).click();
  expect(await backup(page)).toBe(invalid.replace('&unknown;', '&unknown;<!--定位验证-->'));
});

test('parser EOF in a long chapter scrolls source into view while old preview stays read-only', async ({ page }) => {
  const rows = Array.from({ length: 350 }, (_, index) => `<p>长文档段落 ${index + 1}</p>`);
  const long = [original.split('\r\n')[0], '<head><title>长文档</title></head>', '<body>', ...rows, '</body>', '</html>'].join('\n');
  await importSource(page, long); await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  // File input loading is asynchronous: the status can still describe the pre-import preview.
  // Establish the exact last-valid document and initialized bridge before making it invalid.
  await expect(page.frameLocator('iframe').locator('p')).toHaveCount(350);
  await expect(page.frameLocator('iframe').locator('html')).toHaveAttribute('data-preview-ready', 'true');
  const broken = long.slice(0, -'</html>'.length); await setSource(page, broken);
  await expect(locate(page)).toBeEnabled(); await locate(page).click();
  await expect(cursor(page)).toHaveText('第 355 行 · 第 1 列');
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect.poll(() => page.locator('.cm-scroller').evaluate(el => el.scrollTop)).toBeGreaterThan(3000);
  await expect(page.frameLocator('iframe').locator('p')).toHaveCount(350);
  await expect(page.getByRole('button', { name: '编辑文字', exact: true })).toBeDisabled();
  expect(await backup(page)).toBe(broken);
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible(); await expect(locate(page)).toHaveCount(0);
  expect(await backup(page)).toBe(long);
});

test('a changed source disables the previous diagnostic until a new version is parsed', async ({ page }) => {
  await importSource(page); await expect(locate(page)).toBeEnabled(); await jump(page, '1:1');
  await page.clock.install(); await page.clock.pauseAt(new Date(Date.now() + 1000));
  await page.keyboard.insertText('<!--前移-->\n'); await page.clock.runFor(50);
  await expect(locate(page)).toBeDisabled(); await expect(page.locator('.source-error-location')).toContainText('诊断已过期');
  const before = await cursor(page).textContent(); await locate(page).dispatchEvent('click'); await expect(cursor(page)).toHaveText(before!);
  await page.clock.runFor(300); await expect(locate(page)).toBeEnabled();
  await expect(page.locator('.source-error-location')).toContainText(`第 5 行 · 第 ${errorColumn} 列`);
  await locate(page).click(); await expect(cursor(page)).toHaveText(`第 5 行 · 第 ${errorColumn} 列`);
  expect(await backup(page)).toBe('<!--前移-->\n' + invalid);
  await setSource(page, original); await page.clock.runFor(300);
  await expect(locate(page)).toHaveCount(0); await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
});

test('pending reading text and composition block diagnostic navigation without discarding input', async ({ page }) => {
  await importSource(page, original); await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.frameLocator('iframe').locator('#target').click(); await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  const input = page.getByLabel('编辑段落文字'), broken = invalid.replaceAll('\r\n', '\n');
  await input.fill('尚未提交'); await setSource(page, broken);
  await expect(locate(page)).toBeDisabled(); await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  const before = await cursor(page).textContent(); await locate(page).dispatchEvent('click');
  await expect(cursor(page)).toHaveText(before!); await expect(input).toHaveValue('尚未提交');
  await input.dispatchEvent('compositionstart'); await expect(locate(page)).toBeDisabled();
  await input.dispatchEvent('compositionend'); await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(locate(page)).toBeEnabled();
  await page.locator('.cm-content').dispatchEvent('compositionstart'); await expect(locate(page)).toBeDisabled();
  await locate(page).dispatchEvent('click'); await expect(cursor(page)).toHaveText(before!);
  await page.locator('.cm-content').dispatchEvent('compositionend'); await expect(locate(page)).toBeEnabled();
  await locate(page).click(); await expect(cursor(page)).toHaveText(`第 4 行 · 第 ${errorColumn} 列`);
  expect(await backup(page)).toBe(broken);
});

test('restoring the same draft in place and after reload regenerates an instance-bound diagnostic', async ({ page }) => {
  await importSource(page); await expect(locate(page)).toBeEnabled(); await save(page);
  await page.getByRole('button', { name: '本地草稿', exact: true }).click();
  await page.getByRole('dialog', { name: '本地草稿' }).getByRole('button', { name: '恢复草稿', exact: true }).first().click();
  await expect(locate(page)).toBeEnabled(); await locate(page).click(); await expect(cursor(page)).toHaveText(`第 4 行 · 第 ${errorColumn} 列`);
  expect(await backup(page)).toBe(invalid); await save(page); await page.reload();
  await page.getByRole('dialog', { name: '本地草稿' }).getByRole('button', { name: '恢复草稿', exact: true }).first().click();
  await expect(locate(page)).toBeEnabled(); await locate(page).click(); await expect(page.locator('.cm-content')).toBeFocused();
  await expect(cursor(page)).toHaveText(`第 4 行 · 第 ${errorColumn} 列`);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled(); expect(await backup(page)).toBe(invalid);
});

test('CSS never inherits a previous XHTML diagnostic, including an invalid last reading chapter', async ({ page }) => {
  const bytes = Buffer.from(await createFixture()), zip = await JSZip.loadAsync(bytes);
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'diagnostic.epub', mimeType: 'application/epub+zip', buffer: bytes });
  await expect(page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await setSource(page, chapterOne.replace('原始文字', '原始&unknown;文字')); await expect(locate(page)).toBeEnabled();
  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible(); await expect(locate(page)).toHaveCount(0);
  expect(await backup(page)).toBe(await zip.file(paths.css)!.async('string'));
  const invalidCss = '} malformed {'; // A single bracket would invoke CodeMirror's selection-wrapping command.
  await setSource(page, invalidCss); await expect(page.locator('.error-banner')).toContainText('Selector is expected');
  await expect(locate(page)).toHaveCount(0); expect(await backup(page)).toBe(invalidCss);
  await page.locator(`.book-files button[title="${paths.one}"]`).click(); await expect(locate(page)).toBeEnabled();
  await locate(page).click(); await expect(page.locator('.cm-content')).toBeFocused();
  expect(await backup(page)).toBe(chapterOne.replace('原始文字', '原始&unknown;文字'));
  await setSource(page, chapterOne);
  // An invalid linked stylesheet is not an XML position in this otherwise valid XHTML.
  await expect(page.locator('.error-banner')).toContainText('Selector is expected'); await expect(locate(page)).toHaveCount(0);
  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  await page.getByRole('button', { name: '恢复原文', exact: true }).click();
  await page.getByRole('dialog', { name: '恢复当前文件原文', exact: true }).getByRole('button', { name: '确认恢复此文件', exact: true }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible(); await expect(locate(page)).toHaveCount(0);
  const pending = page.waitForEvent('download'); await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  const exported = await JSZip.loadAsync(await readFile((await (await pending).path())!));
  for (const [path, entry] of Object.entries(zip.files)) {
    if (!entry.dir) expect(await exported.file(path)!.async('uint8array')).toEqual(await entry.async('uint8array'));
  }
});

test('semantic XHTML failures have no guessed source position', async ({ page }) => {
  const semantic = '<html><body><p>缺少命名空间</p></body></html>';
  await importSource(page, semantic); await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  await expect(page.locator('.error-banner')).toContainText('命名空间'); await expect(locate(page)).toHaveCount(0);
  await expect(page.locator('.source-error-location')).toHaveCount(0); expect(await backup(page)).toBe(semantic);
});

test('a pending project load pauses diagnostic navigation and failure keeps the original diagnostic', async ({ page }) => {
  await importSource(page); await expect(locate(page)).toBeEnabled(); const before = await cursor(page).textContent();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/latest-test.epub', async route => { await gate; await route.fulfill({ status: 500, body: 'fixture unavailable' }); });
  page.on('dialog', dialog => dialog.accept());
  try {
    const requested = page.waitForRequest(request => request.url().endsWith('/latest-test.epub'));
    await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click(); await requested;
    await expect(locate(page)).toBeDisabled(); await locate(page).dispatchEvent('click'); await expect(cursor(page)).toHaveText(before!);
  } finally { release(); }
  await expect(locate(page)).toBeEnabled(); expect(await backup(page)).toBe(invalid);
  await locate(page).click(); await expect(cursor(page)).toHaveText(`第 4 行 · 第 ${errorColumn} 列`);
});
