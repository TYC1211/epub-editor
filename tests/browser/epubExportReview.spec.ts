import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { chapterOne, createFixture, paths } from '../fixtures/book';
import { createNumericNameBookFixture } from '../fixtures/zipNameIdentity';

test('warning review keeps a complete report after cancellation and allows an explicit retry', async ({ page }) => {
  const source = chapterOne.replace('href="../Styles/book.css"', 'href="https://example.com/book.css"');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'warning-review.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: source })) });
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  const editor = page.locator('.cm-content');
  const before = await editor.innerText();
  const element = (await editor.elementHandle())!;
  const messages: string[] = [], saved: string[] = [];
  let accept = false;
  page.on('dialog', async dialog => {
    messages.push(dialog.message());
    if (accept) await dialog.accept(); else await dialog.dismiss();
  });
  page.on('download', download => saved.push(download.suggestedFilename()));
  const output = page.getByRole('button', { name: '导出 EPUB', exact: true });
  const report = page.getByRole('region', { name: '检查结果', exact: true });
  const warning = '书籍检查有警告。基础检查不代替 EPUBCheck，仍要导出吗？';
  await output.click();
  await expect.poll(() => messages).toEqual([warning]);
  await expect(output).toBeEnabled();
  await expect(report.getByText('基础检查：0 个错误，1 个警告', { exact: true })).toBeVisible();
  await expect(report.locator('.issue-warning')).toContainText('外部样式不会在预览中加载');
  expect(saved).toEqual([]);
  expect(await editor.innerText()).toBe(before);
  expect(await element.evaluate(node => node.isConnected)).toBe(true);
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);

  accept = true;
  const [download] = await Promise.all([page.waitForEvent('download'), output.click()]);
  expect(download.suggestedFilename()).toBe('warning-review-edited.epub');
  expect(messages).toEqual([warning, warning]);
  await expect(report.locator('.issue-warning')).toContainText('外部样式不会在预览中加载');
});

test('downloaded EPUB starts with stored mimetype before a root numeric filename', async ({ page }) => {
  const input = await createNumericNameBookFixture();
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'numeric-path.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(input) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);

  const [download] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: '导出 EPUB', exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('numeric-path-edited.epub');
  const output = await readFile((await download.path())!);
  expect(output.readUInt32LE(0)).toBe(0x04034b50);
  expect(output.toString('utf8', 30, 30 + output.readUInt16LE(26))).toBe('mimetype');
  expect(output.readUInt16LE(8)).toBe(0);
  const original = await JSZip.loadAsync(input);
  const exported = await JSZip.loadAsync(output, { checkCRC32: true });
  expect(await exported.file('7')!.async('uint8array')).toEqual(await original.file('7')!.async('uint8array'));
});
