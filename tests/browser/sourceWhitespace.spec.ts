import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { createFixture, paths } from '../fixtures/book';

const source = '<html xmlns="http://www.w3.org/1999/xhtml">\r\n<head><title>空白显示</title></head>\r\n<body>\r\n\t  <p>甲 乙\t丙\u00a0丁\u3000戊😀</p>  \r\n</body>\r\n</html>';
const toggle = (page: Page) => page.getByRole('button', { name: '显示空白', exact: true });
async function backup(page: Page) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: '源码备份', exact: true }).click();
  return readFile((await (await pending).path())!, 'utf8');
}
async function markers(page: Page, enabled: boolean) {
  await expect(toggle(page)).toHaveAttribute('aria-pressed', String(enabled));
  if (enabled) {
    await expect(page.locator('.cm-highlightSpace').first()).toBeVisible();
    await expect(page.locator('.cm-highlightTab').first()).toBeVisible();
  } else await expect(page.locator('.cm-highlightSpace, .cm-highlightTab')).toHaveCount(0);
}

test('space and tab markers preserve exact source, selection and shared undo/redo', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'spaces.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await markers(page, false);
  await page.getByRole('button', { name: '跳转行', exact: true }).click();
  await page.getByLabel('行号或行号:列号').fill('4:7');
  await page.getByRole('button', { name: '跳转', exact: true }).click();
  // Visual arrow movement needs CodeMirror's post-jump layout measurement to finish.
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.keyboard.press('Shift+ArrowRight');
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 4 行 · 第 8 列');
  const cursor = await page.getByRole('button', { name: '源码光标位置' }).textContent();
  await toggle(page).click(); await markers(page, true);
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(cursor!);
  await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page.locator('.pane-footer')).toContainText('v0');
  const marked = await page.locator('.cm-highlightSpace, .cm-highlightTab').allTextContents();
  expect(marked.every(text => /^[ \t]+$/.test(text))).toBe(true);
  expect(await backup(page)).toBe(source);
  await page.locator('.cm-content').focus();
  // Native focus returns before CodeMirror restores the DOM selection across decorated spans.
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe('甲');
  await page.keyboard.insertText('替换');
  expect(await backup(page)).toBe(source.replace('<p>甲', '<p>替换'));
  await toggle(page).click(); await markers(page, false);
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  expect(await backup(page)).toBe(source);
  await toggle(page).click(); await markers(page, true);
  await page.getByRole('button', { name: '重做', exact: true }).click();
  expect(await backup(page)).toBe(source.replace('<p>甲', '<p>替换'));
});

test('whitespace preference reconfigures cached XHTML and CSS states independently of wrapping', async ({ page }) => {
  const css = 'p {\r\n\t  color: red;  \r\n}';
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'spaces.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.css]: css })) });
  const chapter = await page.locator('.book-files button.active').getAttribute('title');
  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  await markers(page, false); await toggle(page).click(); await markers(page, true);
  await page.getByRole('button', { name: '自动换行', exact: true }).click(); await markers(page, true);
  await expect(page.locator('.cm-content')).not.toHaveClass(/cm-lineWrapping/);
  expect(await backup(page)).toBe(css);
  await page.locator(`.book-files button[title="${chapter}"]`).click();
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.cm-highlightSpace').first()).toBeVisible();
  await toggle(page).click(); await markers(page, false);
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); await markers(page, false);
  await expect(page.locator('.modified')).toHaveCount(0);
  await toggle(page).click(); await markers(page, true);
  await page.reload(); await markers(page, false);
});

test('invalid source supports markers but composition blocks display changes', async ({ page }) => {
  const invalid = source.replace('</html>', '');
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'invalid.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(invalid) });
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  await page.locator('.cm-content').dispatchEvent('compositionstart');
  await expect(toggle(page)).toBeDisabled(); await markers(page, false);
  await page.locator('.cm-content').dispatchEvent('compositionend');
  await toggle(page).click(); await markers(page, true);
  expect(await backup(page)).toBe(invalid);
  await expect(page.locator('.modified')).toHaveCount(0);
});
