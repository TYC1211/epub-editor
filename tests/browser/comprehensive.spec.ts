import { expect, test } from '@playwright/test';

test('loads comprehensive fixture, local resources and encoded cross-chapter links', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  const toc = page.locator('.sidebar').getByRole('navigation', { name: '书籍目录' });
  await toc.getByRole('button', { name: '资源测试章', exact: true }).click();
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('#resource-top')).toBeVisible();
  await expect.poll(() => frame.getByAltText('书内 PNG 资源测试图').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(320);
  await expect(frame.locator('#resource-editable')).toHaveCSS('color', 'rgb(45, 110, 70)');
  await expect(frame.locator('body')).toHaveCSS('font-size', '18px');
  await expect(frame.locator('.background-sample')).toHaveCSS('background-image', /data:image\/png;base64,/);
  await frame.getByText('打开中文路径与中文锚点', { exact: true }).click();
  await expect(frame.locator('[data-selected]')).toHaveText('附录 A · 中文路径与嵌套目录');
  await toc.getByRole('button', { name: '滚动定位 · 段落二十', exact: true }).click();
  await expect(frame.locator('[data-selected]')).toContainText('滚动段落 20');
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('comprehensive search locates identical text in distinct chapters', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  await page.getByLabel('搜索内容').fill('跨章节共同标记-EPUB-TEST');
  const results = page.locator('.search-results button');
  await expect(results).toHaveCount(2);
  await results.filter({ hasText: 'EPUB/Text/resources.xhtml' }).click();
  await expect(page.frameLocator('iframe').locator('#resource-top')).toBeVisible();
  await results.filter({ hasText: 'EPUB/Text/附录 A.xhtml' }).click();
  await expect(page.frameLocator('iframe').locator('[data-selected]')).toHaveText('全书搜索标记：跨章节共同标记-EPUB-TEST。');
  await expect(page.locator('.cm-content')).toContainText('附录 A · 中文路径与嵌套目录');
});

test('failed fixture download preserves the current document', async ({ page }) => {
  await page.route('**/latest-test.epub', route => route.fulfill({ status: 503, body: 'unavailable' }));
  await page.goto('/');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  const before = await page.locator('.cm-content').innerText();
  await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click();
  await expect(page.getByText('无法读取示例 EPUB。', { exact: true })).toBeVisible();
  const status = page.locator('.workspace-footer').getByRole('status');
  await expect(status).toContainText('最新版本综合测试.epub');
  await expect(status).toContainText('当前项目已保留。');
  expect((await status.boundingBox())!.y).toBeLessThan((await page.locator('.document-bar').boundingBox())!.y);
  expect(await page.locator('.cm-content').innerText()).toBe(before);
  await expect(page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true })).toBeEnabled();
  const dismiss = page.getByRole('button', { name: '关闭提示', exact: true });
  await dismiss.click();
  await expect(status).not.toContainText('最新版本综合测试.epub');
  await expect(page.getByRole('button', { name: '打开 EPUB', exact: true })).toBeFocused();
  await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click();
  await expect(status).toContainText('最新版本综合测试.epub');
});
