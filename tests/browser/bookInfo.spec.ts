import { expect, test, type Page } from '@playwright/test';
import { captureRenderWarnings } from './renderWarnings';

const renderWarnings = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => { renderWarnings.set(page, await captureRenderWarnings(page)); });
test.afterEach(async ({ page }, testInfo) => {
  const warnings = renderWarnings.get(page)!;
  if (warnings.length) await testInfo.attach('preview-render-warnings', { body: warnings.join('\n'), contentType: 'text/plain' });
  expect(warnings, 'Book information workflows must not cause render-phase state updates').toEqual([]);
});

test('read-only book information shows metadata and counts, and Escape returns to editing', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '书籍信息', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '书籍信息', exact: true });
  await expect(dialog).toContainText('页间测试用例');
  await expect(dialog).toContainText('zh-CN');
  await expect(dialog).toContainText('3 个条目（1 个非主线）');
  await expect(dialog).toContainText('4 个 XHTML · 2 个 CSS · 1 个图片');
  await expect(dialog.locator('input, textarea')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('button', { name: '书籍信息', exact: true })).toBeFocused();
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('book information fits a mobile screen and closes via its button', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles('public/latest-test.epub');
  await page.getByRole('button', { name: '书籍信息', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '书籍信息', exact: true });
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await dialog.getByRole('button', { name: '关闭信息', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('button', { name: '书籍信息', exact: true })).toBeFocused();
});
