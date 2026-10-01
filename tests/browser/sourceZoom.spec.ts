import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { createFixture, paths } from '../fixtures/book';

const source = '<html xmlns="http://www.w3.org/1999/xhtml">\r\n<head><title>源码字号</title></head>\r\n<body><p>甲😀乙</p></body>\r\n</html>';
async function backup(page: Page) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: '源码备份', exact: true }).click();
  return readFile((await (await pending).path())!, 'utf8');
}
async function fontSize(page: Page, zoom: number) {
  await expect(page.getByLabel('源码字号')).toHaveValue(String(zoom));
  for (const selector of ['.cm-content', '.cm-lineNumbers']) {
    // Engines quantize fractional CSS sizes (Firefox uses 1/64px increments).
    await expect.poll(async () => Math.abs(await page.locator(selector).evaluate(el => parseFloat(getComputedStyle(el).fontSize)) - 13 * zoom / 100)).toBeLessThan(0.02);
  }
}

test('source font sizes change text and gutter without changing selection, bytes or undo/redo', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'font.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await fontSize(page, 100);
  await page.getByRole('button', { name: '跳转行', exact: true }).click();
  await page.getByLabel('行号或行号:列号').fill('3:10');
  await page.getByRole('button', { name: '跳转', exact: true }).click();
  await page.keyboard.press('Shift+ArrowRight');
  const cursor = await page.getByRole('button', { name: '源码光标位置' }).textContent();
  for (const zoom of [115, 130, 150]) {
    await page.getByLabel('源码字号').selectOption(String(zoom)); await fontSize(page, zoom);
    await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(cursor!);
    await expect(page.locator('.pane-footer')).toContainText('v0');
    await expect(page.locator('.modified')).toHaveCount(0);
  }
  expect(await backup(page)).toBe(source);
  await page.locator('.cm-content').focus(); await page.keyboard.insertText('替换');
  expect(await backup(page)).toBe(source.replace('甲', '替换'));
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await page.getByLabel('源码字号').selectOption('100'); await fontSize(page, 100);
  expect(await backup(page)).toBe(source);
  await page.getByRole('button', { name: '重做', exact: true }).click();
  expect(await backup(page)).toBe(source.replace('甲', '替换'));
});

test('source font preference reconfigures cached CSS and chapters independently of reading zoom', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'font.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  const chapter = await page.locator('.book-files button.active').getAttribute('title');
  await page.getByLabel('阅读缩放').selectOption('125');
  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  await page.getByLabel('源码字号').selectOption('150'); await fontSize(page, 150);
  await page.locator(`.book-files button[title="${chapter}"]`).click(); await fontSize(page, 150);
  await expect(page.getByLabel('阅读缩放')).toHaveValue('125');
  await expect(page.frameLocator('iframe').locator('html')).toHaveCSS('zoom', '1.25');
  await page.getByLabel('源码字号').selectOption('115'); await fontSize(page, 115);
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); await fontSize(page, 115);
  await expect(page.locator('.modified')).toHaveCount(0);
  await page.reload(); await fontSize(page, 100);
});

test('invalid source can be enlarged while composition locks the font control', async ({ page }) => {
  const invalid = source.replace('</html>', '');
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'invalid.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(invalid) });
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  await page.locator('.cm-content').dispatchEvent('compositionstart');
  await expect(page.getByLabel('源码字号')).toBeDisabled();
  await page.locator('.cm-content').dispatchEvent('compositionend');
  await page.getByLabel('源码字号').selectOption('150'); await fontSize(page, 150);
  expect(await backup(page)).toBe(invalid);
  await expect(page.locator('.modified')).toHaveCount(0);
});
