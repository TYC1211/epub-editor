import { expect, test, type Page } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { chapterOne, createFixture } from '../fixtures/book';

const dialogs = [
  { name: 'book information', title: '书籍信息', close: '关闭信息' },
  { name: 'book contents', title: '书籍目录', close: '关闭目录' },
] as const;
const failures = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = []; failures.set(page, errors);
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  page.on('console', message => { if (/Cannot update a component|update listener:/.test(message.text())) errors.push(message.text()); });
});
test.afterEach(({ page }) => { expect(failures.get(page)).toEqual([]); });

async function openBook(page: Page) {
  const bytes = await createFixture();
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'dialog-lifecycle.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await expect(page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await expect(page.frameLocator('iframe').locator('html')).toHaveAttribute('data-preview-ready', 'true');
  return bytes;
}
async function backup(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  return readFile((await download.path())!, 'utf8');
}
const settleClose = (page: Page) => page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

for (const entry of dialogs) {
  test(`${entry.name} ignores a queued close from its previous opening without changing source or redo`, async ({ page }, info) => {
    const bytes = await openBook(page);
    await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText(chapterOne.replace('原始文字', '保留重做分支'));
    await expect(page.frameLocator('iframe').getByText('第一章的保留重做分支。', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '撤销', exact: true }).click();
    await expect(page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
    const cursor = await page.getByRole('button', { name: '源码光标位置' }).textContent();
    await page.getByRole('button', { name: entry.title, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: entry.title, exact: true });
    await expect(dialog).toBeVisible();
    await dialog.evaluate(element => { const native = element as HTMLDialogElement; native.close(); native.showModal(); });
    await settleClose(page);
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: entry.close, exact: true }).click();
    await expect(dialog).not.toBeVisible();
    expect(await backup(page)).toBe(chapterOne);
    await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(cursor!);
    await expect(page.locator('.modified')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: '重做', exact: true }).locator('.history-count')).toHaveText('1');
    await writeFile(info.outputPath('dialog-input.epub'), bytes);
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.header-actions').getByRole('button', { name: '导出 EPUB', exact: true }).click()]);
    const path = info.outputPath('dialog-unchanged.epub'); await download.saveAs(path);
    const before = await JSZip.loadAsync(bytes, { checkCRC32: true }), after = await JSZip.loadAsync(await readFile(path), { checkCRC32: true });
    expect(Object.keys(after.files).sort()).toEqual(Object.keys(before.files).sort());
    for (const [name, original] of Object.entries(before.files)) {
      expect(Buffer.from(await after.file(name)!.async('uint8array')), name).toEqual(Buffer.from(await original.async('uint8array')));
    }
    await page.getByRole('button', { name: '重做', exact: true }).click();
    await expect(page.frameLocator('iframe').getByText('第一章的保留重做分支。', { exact: true })).toBeVisible();
  });

  test(`${entry.name} keeps native close, Escape and repeated button closes synchronized`, async ({ page }) => {
    await openBook(page);
    const open = page.getByRole('button', { name: entry.title, exact: true });
    const dialog = page.getByRole('dialog', { name: entry.title, exact: true });
    await open.click(); await expect(dialog).toBeVisible();
    await dialog.evaluate(element => (element as HTMLDialogElement).close()); await expect(dialog).not.toBeVisible();
    await open.click(); await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape'); await expect(dialog).not.toBeVisible();
    for (let index = 0; index < 2; index++) {
      await open.click(); await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: entry.close, exact: true }).click();
      await settleClose(page); await expect(dialog).not.toBeVisible();
    }
    expect(await backup(page)).toBe(chapterOne);
    await expect(page.locator('.modified')).toHaveCount(0);
  });
}
