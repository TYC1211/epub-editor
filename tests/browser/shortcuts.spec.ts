import { expect, test } from '@playwright/test';

test('search shortcut opens or refocuses existing search without clearing its query', async ({ page }) => {
  await page.goto('/');
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+Shift+f');
  const query = page.getByLabel('搜索内容');
  await expect(query).toBeFocused();
  await query.fill('风 & 月');
  await expect(page.locator('.search-results button')).toHaveCount(1);
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+Shift+f');
  await expect(query).toBeFocused();
  await expect(query).toHaveValue('风 & 月');
  await page.keyboard.press('Escape');
  await expect(query).toHaveCount(0);
});

test('save shortcut persists a standalone draft instead of downloading a file', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  let downloads = 0;
  page.on('download', () => downloads++);
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+s');
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  expect(downloads).toBe(0);
});
