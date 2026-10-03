import { expect, test } from '@playwright/test';

test('PC search navigation reveals the active result inside its list without moving page or input focus', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  const source = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>搜索可视范围</title></head><body>${Array.from({ length: 40 }, (_, index) => `<p id="p-${index}">共同文字😀 第 ${index} 段</p>`).join('\n')}</body></html>`;
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'visibility.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  const query = page.getByLabel('搜索内容'), list = page.locator('.search-results');
  await query.fill('共同文字'); await expect(list.locator('button')).toHaveCount(40);
  const windowScroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
  const panelScroll = await page.locator('.search-panel').evaluate(element => element.scrollTop);
  for (const [key, index] of [['Shift+Enter', 39], ['Enter', 0], ['Shift+Enter', 39], ['Shift+Enter', 38]] as const) {
    await query.press(key);
    await expect(page.locator('.search-navigation span')).toHaveText(`${index + 1} / 40`);
    const active = list.locator('button[aria-current="true"]');
    await expect(active).toContainText(`第 ${index} 段`);
    await expect.poll(async () => active.evaluate(element => {
      const container = element.parentElement!, box = container.getBoundingClientRect(), item = element.getBoundingClientRect();
      return item.top >= box.top + container.clientTop - 1 && item.bottom <= box.top + container.clientTop + container.clientHeight + 1;
    })).toBe(true);
    await expect(query).toBeFocused(); await expect(query).toBeInViewport();
    expect(await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }))).toEqual(windowScroll);
    expect(await page.locator('.search-panel').evaluate(element => element.scrollTop)).toBe(panelScroll);
    await expect(page.frameLocator('iframe').locator(`#p-${index}`)).toHaveAttribute('data-selected', 'true');
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  }
  // Manual result scrolling is not reset by display settings or unrelated renders.
  await list.evaluate(element => { element.scrollTop = 0; });
  await page.getByLabel('源码字号').selectOption('130');
  expect(await list.evaluate(element => element.scrollTop)).toBe(0);
  await query.fill('没有匹配'); await expect(list.locator('button')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '下一结果', exact: true })).toBeDisabled();
  await query.fill('共同文字'); await expect(list.locator('button')).toHaveCount(40);
  expect(await list.evaluate(element => element.scrollTop)).toBe(0);
  await expect(page.locator('.search-navigation span')).toHaveText('0 / 40');
});
