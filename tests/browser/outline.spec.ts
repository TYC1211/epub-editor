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

test('the outline shows ruby base text and locates the annotated heading', async ({ page }) => {
  const heading = '<h2 id="ruby-outline">前<ruby>日<rp>（</rp><rt>に</rt><rp>）</rp>本<rt>ほん</rt></ruby>後</h2>';
  const source = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>注音大纲</title></head><body>\n<h1>普通标题</h1>\n${heading}\n</body></html>`;
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'ruby-outline.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('ruby-outline.xhtml');
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  await expect(frame.locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await page.getByRole('button', { name: '章节大纲', exact: true }).click();
  const outline = page.getByRole('region', { name: '当前章节大纲' });
  const item = outline.getByRole('button', { name: 'H2 前日本後', exact: true });
  await item.click();
  await expect(item).toHaveAttribute('aria-current', 'location');
  const target = frame.locator('#ruby-outline');
  await expect(target).toHaveAttribute('data-selected', 'true');
  await expect(target.locator('rt')).toHaveText(['に', 'ほん']);
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${heading.length} UTF-16 · 1 行`);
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
