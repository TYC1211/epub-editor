import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { chapterOne, chapterTwo, createFixture, navigation, paths } from '../fixtures/book';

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

test('book checks explain a TOC target present in ZIP but missing from the manifest', async ({ page }) => {
  const href = 'Text/附录%20A.xhtml#second';
  const toc = navigation.replace('Text/two.xhtml#second', href).replace('第二章</a>', '未登记附录</a>');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'undeclared-toc.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.nav]: toc, 'OPS/Text/附录 A.xhtml': chapterTwo })) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await expect(page.locator('.sidebar').getByText('未登记附录（未在 manifest 登记）', { exact: true })).toBeVisible();

  const check = page.getByRole('button', { name: '检查书籍', exact: true });
  const report = page.getByRole('region', { name: '检查结果', exact: true });
  await check.click();
  await expect(report).toContainText(`目录链接目标未在 manifest 中登记：${href}`, { timeout: 3000 });
  await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  await expect(page.locator('.workspace-footer').getByRole('status')).toContainText('检查发现错误，已阻止导出');
  await report.getByRole('button', { name: `打开检查文件 ${paths.nav}`, exact: true }).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.nav);
  const editor = page.locator('.cm-content');
  await editor.focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(navigation);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await check.click();
  await expect(report).toContainText('基础检查通过');
});

test('book checks report a TOC entry without href and keep legitimate text placeholders usable', async ({ page }) => {
  const toc = navigation.replace('<li><a href="Text/two.xhtml#second">第二章</a></li>',
    '<li><span>分组</span><ol><li><a>缺少链接的第二章</a></li></ol></li>');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'missing-toc-href.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.nav]: toc })) });
  const contents = page.locator('.sidebar').getByRole('navigation', { name: '书籍目录', exact: true });
  await expect(contents.getByText('分组', { exact: true })).toBeVisible();
  const withoutHref = contents.getByText('缺少链接的第二章（缺少 href）', { exact: true });
  await expect(withoutHref).toBeVisible();
  await expect(withoutHref).toHaveAttribute('title', '目录链接缺少 href 属性。');
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  const report = page.getByRole('region', { name: '检查结果', exact: true });
  await expect(report.locator('.issue-error')).toHaveText([/目录链接缺少 href 属性。$/], { timeout: 3000 });
  await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  await expect(page.locator('.workspace-footer').getByRole('status')).toContainText('检查发现错误，已阻止导出');
  await report.getByRole('button', { name: `打开检查文件 ${paths.nav}`, exact: true }).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.nav);
  await expect(page.locator('.cm-content')).toContainText('<a>缺少链接的第二章</a>');
});

test('narrow book contents explains an unregistered target and retains other entries', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const extra = 'OPS/Text/未登记 附录.xhtml';
  const toc = navigation.replace('</ol>', '<li><a href="Text/未登记%20附录.xhtml#second">未登记目标</a></li>' +
    '<li><a href="Images/pixel.png">已登记图片</a></li><li><a href="Text/../Text/缺失%20附录.xhtml#section">缺少文件</a></li></ol>');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'directory-feedback.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.nav]: toc, [extra]: chapterTwo })) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await page.getByRole('button', { name: '书籍目录', exact: true }).click();
  const contents = page.getByRole('dialog', { name: '书籍目录', exact: true });
  const unregistered = contents.getByText('未登记目标（未在 manifest 登记）', { exact: true });
  await expect(unregistered).toBeVisible({ timeout: 3000 });
  await expect(unregistered).toHaveAttribute('title', `目录目标未在 manifest 中登记：${extra}`);
  await expect(contents.getByText('已登记图片（链接不可用）', { exact: true })).toBeVisible();
  const missing = contents.getByText('缺少文件（目标文件不存在）', { exact: true });
  await expect(missing).toBeVisible({ timeout: 3000 });
  await expect(missing).toHaveAttribute('title', '目录目标文件不存在：OPS/Text/缺失 附录.xhtml');
  await expect(contents.getByRole('button', { name: '缺少文件', exact: true })).toHaveCount(0);
  await expect(contents.getByRole('button', { name: '未登记目标', exact: true })).toHaveCount(0);
  await contents.getByRole('button', { name: '第二章', exact: true }).press('Enter');
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
});

test('narrow book contents explains an invalid href and keeps the valid chapter available', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const href = 'Text/附录%ZZ.xhtml#second';
  const toc = navigation.replace('<ol>', `<ol><li><a href="${href}">路径编码错误</a></li><li><a>缺少属性</a></li>`);
  await page.goto('/');
  const reason = await page.evaluate(() => {
    try { decodeURIComponent('%ZZ'); }
    catch (error) { if (error instanceof Error) return error.message; }
    throw new Error('Expected a URI decoding error');
  });
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'directory-diagnostic.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.nav]: toc })) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await page.getByRole('button', { name: '书籍目录', exact: true }).click();
  const contents = page.getByRole('dialog', { name: '书籍目录', exact: true });
  const invalid = contents.getByText('路径编码错误（路径或编码无效）', { exact: true });
  await expect(invalid).toBeVisible({ timeout: 3000 });
  await expect(invalid).toHaveAttribute('title', `目录链接路径或编码无效：${href} — ${reason}`);
  await expect(contents.getByText('缺少属性（缺少 href）', { exact: true })).toBeVisible();
  for (const name of ['路径编码错误', '缺少属性']) await expect(contents.getByRole('button', { name, exact: true })).toHaveCount(0);
  await contents.getByRole('button', { name: '第二章', exact: true }).press('Enter');
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
});
