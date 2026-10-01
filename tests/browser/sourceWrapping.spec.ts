import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { createFixture, paths } from '../fixtures/book';

const text = '长行甲😀乙'.repeat(150);
const source = `<html xmlns="http://www.w3.org/1999/xhtml">\r\n<head><title>换行显示</title></head>\r\n<body><p>${text}</p></body>\r\n</html>`;
const toggle = (page: Page) => page.getByRole('button', { name: '自动换行', exact: true });
async function backup(page: Page) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: '源码备份', exact: true }).click();
  return readFile((await (await pending).path())!, 'utf8');
}
async function wrapping(page: Page, enabled: boolean) {
  await expect(toggle(page)).toHaveAttribute('aria-pressed', String(enabled));
  if (enabled) await expect(page.locator('.cm-content')).toHaveClass(/cm-lineWrapping/);
  else await expect(page.locator('.cm-content')).not.toHaveClass(/cm-lineWrapping/);
}

test('source wrapping changes long-line layout without modifying CRLF, cursor or undo/redo', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'wrap.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await wrapping(page, true);
  await page.getByRole('button', { name: '跳转行', exact: true }).click();
  await page.getByLabel('行号或行号:列号').fill('3:10');
  await page.getByRole('button', { name: '跳转', exact: true }).click();
  await page.keyboard.insertText('新增');
  const cursor = await page.getByRole('button', { name: '源码光标位置' }).textContent();
  const footer = await page.locator('.pane-footer').textContent();
  const wrappedHeight = await page.locator('.cm-activeLine').evaluate(el => el.getBoundingClientRect().height);
  await toggle(page).click(); await wrapping(page, false);
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(cursor!);
  await expect(page.locator('.pane-footer')).toHaveText(footer!);
  await expect.poll(() => page.locator('.cm-activeLine').evaluate(el => el.getBoundingClientRect().height)).toBeLessThan(wrappedHeight);
  await expect.poll(() => page.locator('.cm-scroller').evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await backup(page)).toBe(source.replace('<body><p>', '<body><p>新增'));
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  expect(await backup(page)).toBe(source);
  await toggle(page).click(); await wrapping(page, true);
  await page.getByRole('button', { name: '重做', exact: true }).click();
  expect(await backup(page)).toBe(source.replace('<body><p>', '<body><p>新增'));
});

test('display toggle preserves a nonempty source selection', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'selection.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await page.getByRole('button', { name: '跳转行', exact: true }).click();
  await page.getByLabel('行号或行号:列号').fill('3:10');
  await page.getByRole('button', { name: '跳转', exact: true }).click();
  await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.press('Shift+ArrowRight');
  await toggle(page).click(); await wrapping(page, false);
  await toggle(page).click(); await wrapping(page, true);
  await page.locator('.cm-content').focus(); await page.keyboard.insertText('替换');
  expect(await backup(page)).toBe(source.replace('<body><p>长行', '<body><p>替换'));
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  expect(await backup(page)).toBe(source);
});

test('session wrapping applies to CSS and previously cached chapters and resets on reload', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'wrap.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  const active = await page.locator('.book-files button.active').getAttribute('title');
  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  await expect(page.getByLabel('CSS 源码')).toBeVisible();
  await toggle(page).click(); await wrapping(page, false);
  await page.locator(`.book-files button[title="${active}"]`).click(); await wrapping(page, false);
  await toggle(page).click(); await wrapping(page, true);
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); await wrapping(page, true);
  await expect(page.locator('.modified')).toHaveCount(0);
  await toggle(page).click(); await wrapping(page, false);
  await page.reload(); await wrapping(page, true);
});

test('invalid source retains exact bytes and composition prevents display reconfiguration', async ({ page }) => {
  const invalid = source.replace('</html>', '');
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'invalid.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(invalid) });
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  await page.locator('.cm-content').dispatchEvent('compositionstart');
  await expect(toggle(page)).toBeDisabled(); await wrapping(page, true);
  await page.locator('.cm-content').dispatchEvent('compositionend');
  await toggle(page).click(); await wrapping(page, false);
  await expect(page.locator('.modified')).toHaveCount(0);
  expect(await backup(page)).toBe(invalid);
});
