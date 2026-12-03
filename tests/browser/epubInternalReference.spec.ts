import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { chapterOne, createFixture, paths } from '../fixtures/book';

test('XHTML reference diagnostics explain malformed paths and include the remaining errors in the report', async ({ page }) => {
  const source = chapterOne.replace('</body>', '<p><a href="two.xhtml#bad%">编码错</a></p>' +
    '<p><a href="../../../outside.xhtml">越界</a></p><p><a href="missing.xhtml">缺失</a></p></body>');
  await page.goto('/');
  const malformed = await page.evaluate(() => {
    try { decodeURIComponent('bad%'); }
    catch (failure) { if (failure instanceof Error) return failure.message; }
    throw new Error('Expected a URI decoding error');
  });
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'bad-xhtml-refs.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: source })) });
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  const report = page.getByRole('region', { name: '检查结果', exact: true });
  await expect(report.getByText('基础检查：3 个错误，0 个警告', { exact: true })).toBeVisible();
  const reasons = [
    `无法解析内部引用：two.xhtml#bad% — ${malformed}`,
    '无法解析内部引用：../../../outside.xhtml — 引用越过书籍根目录：../../../outside.xhtml',
    '引用的资源不存在：missing.xhtml',
  ];
  await expect(report.locator('.issue-error')).toContainText(reasons);
  const [download] = await Promise.all([
    page.waitForEvent('download'), report.getByRole('button', { name: '下载检查报告', exact: true }).click(),
  ]);
  const text = await readFile((await download.path())!, 'utf8');
  for (const reason of reasons) expect(text).toContain(reason);
  await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  await expect(page.locator('.workspace-footer').getByRole('status')).toContainText('检查发现错误，已阻止导出');
});

test('book checks use the XLink namespace for embedded SVG references', async ({ page }) => {
  const source = chapterOne.replace('</body>',
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:link="http://www.w3.org/1999/xlink" xmlns:xlink="urn:other">' +
    '<image link:href="missing-real.png"/><image xlink:href="missing-foreign.png"/></svg></body>');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'xlink.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: source })) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  const report = page.getByRole('region', { name: '检查结果', exact: true });
  await expect(report.locator('.issue-error')).toHaveText([/引用的资源不存在：missing-real\.png$/], { timeout: 3000 });
  await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  await expect(page.locator('.workspace-footer').getByRole('status')).toContainText('检查发现错误，已阻止导出');
});
