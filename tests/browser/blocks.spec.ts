import { expect, test } from '@playwright/test';

test('mixed-content paragraph converts to heading with one undo and survives draft restore', async ({ page }) => {
  await page.goto('/');
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  await frame.locator('p').filter({ hasText: '这一段有' }).click();
  await page.getByLabel('段落或标题类型').selectOption('h2');
  await expect(frame.locator('h2').filter({ hasText: '这一段有' })).toBeVisible();
  await expect(page.locator('.cm-content')).toContainText('<h2>这一段有<strong>加粗</strong>');
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(frame.locator('p').filter({ hasText: '这一段有' })).toBeVisible();
  await page.getByRole('button', { name: '重做', exact: true }).click();
  await expect(frame.locator('h2').filter({ hasText: '这一段有' })).toBeVisible();
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('dialog').getByRole('button', { name: '恢复草稿', exact: true }).click();
  await expect(frame.locator('h2').filter({ hasText: '这一段有' })).toBeVisible();
  await expect(frame.locator('h2 strong')).toHaveText('加粗');
});
