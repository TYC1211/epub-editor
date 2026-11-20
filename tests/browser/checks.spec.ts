import { expect, test } from '@playwright/test';
import JSZip from 'jszip';
import { chapterOne, createFixture, paths } from '../fixtures/book';

test('opens the chapter causing a missing reference and clears stale checks after correction', async ({ page }) => {
  await page.goto('/');
  const broken = chapterOne.replace('two.xhtml#second', 'two.xhtml#missing-anchor');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'broken.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.one]: broken })) });
  await page.locator('.sidebar').getByRole('button').filter({ hasText: 'two.xhtml' }).click();
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  const results = page.getByRole('region', { name: '检查结果' });
  await expect(results).toContainText('链接目标 id 不存在');
  await results.getByRole('button', { name: `打开检查文件 ${paths.one}`, exact: true }).click();
  await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.one);
  await expect(page.locator('.cm-content')).toContainText('missing-anchor');
  await expect(results).toBeVisible();
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(chapterOne);
  await expect(results).toHaveCount(0);
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  await expect(results).toContainText('基础检查通过');
});

test('mobile checks open CSS source', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const fixture = await createFixture({ [paths.css]: '.accent { background: url("../Images/absent.png"); }' });
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'css-errors.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(fixture) });
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  const results = page.getByRole('region', { name: '检查结果' });
  await results.getByRole('button', { name: `打开检查文件 ${paths.css}`, exact: true }).click();
  await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.css);
  await expect(page.locator('.cm-content')).toBeVisible();
  await expect(page.locator('.cm-content')).toContainText('absent.png');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('missing binary resources are not opened as source and pending visual edits block navigation', async ({ page }) => {
  const zip = await JSZip.loadAsync(await createFixture());
  zip.remove(paths.image);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'missing-image.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await zip.generateAsync({ type: 'uint8array' })) });
  await expect(page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  const results = page.getByRole('region', { name: '检查结果' });
  await expect(results).toContainText(`${paths.image}（当前不可编辑）`);
  await expect(results.getByRole('button', { name: `打开检查文件 ${paths.image}`, exact: true })).toHaveCount(0);
  await page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await expect(results.getByRole('button', { name: `打开检查文件 ${paths.one}`, exact: true })).toBeDisabled();
});

test('missing image-set string candidates are reported and corrected through CSS source', async ({ page }) => {
  const css = '.accent { background-image: image-set("../Images/absent.png" 1x, "../Images/pixel.png" 2x type("image/png")); }';
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'image-set-check.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.css]: css })) });
  await expect(page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  const results = page.getByRole('region', { name: '检查结果' });
  await expect(results).toContainText('CSS 引用的资源不存在：../Images/absent.png');
  await results.getByRole('button', { name: `打开检查文件 ${paths.css}`, exact: true }).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  await page.locator('.cm-content').focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(css.replace('absent.png', 'pixel.png'));
  await expect(results).toHaveCount(0);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  await expect(results).toContainText('基础检查通过');
  await page.getByRole('button', { name: '关闭检查', exact: true }).click();
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  await expect(results).toContainText('CSS 引用的资源不存在：../Images/absent.png');
});
