import { expect, test } from '@playwright/test';
import { createFixture, paths } from '../fixtures/book';
test('searches current book content and navigates to another chapter source', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'search.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await expect(page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  await page.getByLabel('搜索内容').fill('原始文字');
  const results = page.getByRole('region', { name: '全书搜索结果' });
  await expect(results.locator('.search-results button')).toHaveCount(2);
  await results.locator('.search-results button').filter({ hasText: paths.two }).click();
  await expect(page.frameLocator('iframe').getByText('第二章的原始文字。', { exact: true })).toBeVisible();
  await expect(page.locator('.cm-content')).toContainText('第二章的原始文字');
  await expect(page.frameLocator('iframe').locator('[data-selected]')).toHaveText('第二章的原始文字。');
});
test('search decodes entities and updates results after source changes', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  await page.getByLabel('搜索内容').fill('风 & 月');
  await expect(page.locator('.search-results button')).toHaveCount(1);
  await page.locator('.search-results button').click();
  await expect(page.frameLocator('iframe').locator('[data-selected]')).toContainText('风 & 月');
  await page.getByLabel('搜索内容').fill('不存在');
  await expect(page.locator('.search-results button')).toHaveCount(0);
});
