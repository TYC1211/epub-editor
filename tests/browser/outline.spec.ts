import { expect, test } from '@playwright/test';

test('chapter outline locates headings and updates after heading text changes', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '章节大纲', exact: true }).click();
  const outline = page.getByRole('region', { name: '当前章节大纲' });
  await expect(outline.locator('li')).toHaveCount(3);
  await outline.getByRole('button', { name: 'H2 慢一点，更可靠', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('[data-selected]')).toHaveText('慢一点，更可靠');
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await expect(outline.getByRole('button', { name: 'H1 在文字之间', exact: true })).toBeDisabled();
  await page.getByLabel('编辑段落文字').fill('修改后的标题');
  await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await expect(outline.getByRole('button', { name: 'H2 修改后的标题', exact: true })).toBeEnabled();
});

test('mobile outline supports standalone XHTML and disables stale preview navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '章节大纲', exact: true }).click();
  const outline = page.getByRole('region', { name: '当前章节大纲' });
  await outline.getByRole('button', { name: 'H2 慢一点，更可靠', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('[data-selected]')).toHaveText('慢一点，更可靠');
  await page.getByRole('button', { name: '代码', exact: true }).click();
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText('<html');
  await expect(page.getByText('预览未同步', { exact: true })).toBeVisible();
  await expect(outline.getByRole('button', { name: 'H2 慢一点，更可靠', exact: true })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
