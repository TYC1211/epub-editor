import { expect, test } from '@playwright/test';

test('steps through spine including non-linear appendix and guards book boundaries', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '上一章', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '下一章', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('#resource-top')).toBeVisible();
  await page.getByRole('button', { name: '下一章', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('#附录目标')).toBeVisible();
  await expect(page.getByRole('button', { name: '下一章', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '上一章', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('#resource-top')).toBeVisible();
  await page.frameLocator('iframe').locator('#resource-editable').click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await expect(page.getByRole('button', { name: '上一章', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '下一章', exact: true })).toBeDisabled();
});

test('mobile chapter stepping works from CSS using the last reading chapter', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles('public/latest-test.epub');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByLabel('选择书内文件').selectOption('EPUB/Styles/book.css');
  await page.getByRole('button', { name: '下一章', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('#resource-top')).toBeVisible();
  await expect(page.getByLabel('选择书内文件')).toHaveValue('EPUB/Text/resources.xhtml');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
