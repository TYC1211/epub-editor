import { expect, test } from '@playwright/test';

test('narrows identical search text to one chapter and retains scope after navigation', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  await page.getByLabel('搜索内容').fill('跨章节共同标记-EPUB-TEST');
  const hits = page.locator('.search-results button');
  await expect(hits).toHaveCount(2);
  await page.getByLabel('搜索文件范围').selectOption('EPUB/Text/附录 A.xhtml');
  await expect(hits).toHaveCount(1);
  await expect(hits).toContainText('EPUB/Text/附录 A.xhtml');
  await hits.click();
  await expect(page.locator('.cm-content')).toContainText('附录 A · 中文路径与嵌套目录');
  await expect(page.getByLabel('搜索文件范围')).toHaveValue('EPUB/Text/附录 A.xhtml');
  await page.getByLabel('搜索文件范围').selectOption('');
  await expect(hits).toHaveCount(2);
});

test('mobile scope supports navigation source search without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles('public/latest-test.epub');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  await page.getByLabel('搜索文件范围').selectOption('EPUB/nav.xhtml');
  await page.getByLabel('源码模式').check();
  await page.getByLabel('搜索内容').fill('ops:type');
  await expect(page.locator('.search-results button')).toHaveCount(1);
  await expect(page.locator('.search-results button')).toContainText('EPUB/nav.xhtml');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
