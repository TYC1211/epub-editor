import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';

test('preview zoom follows chapter switching and never changes exported EPUB resources', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles('public/latest-test.epub');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByLabel('阅读缩放').selectOption('150');
  await expect(page.frameLocator('iframe').locator('html')).toHaveCSS('zoom', '1.5');
  await page.getByRole('button', { name: '下一章', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('#resource-top')).toBeVisible();
  await expect(page.frameLocator('iframe').locator('html')).toHaveCSS('zoom', '1.5');
  await expect(page.locator('.modified')).toHaveCount(0);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  const path = await (await download).path();
  const exported = await JSZip.loadAsync(await readFile(path!));
  const original = await JSZip.loadAsync(await readFile('public/latest-test.epub'));
  for (const [name, entry] of Object.entries(original.files)) {
    if (!entry.dir) expect(await exported.file(name)!.async('uint8array')).toEqual(await entry.async('uint8array'));
  }
});

test('zoom retains a visible paragraph and mobile layout remains within viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles('public/latest-test.epub');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '阅读', exact: true }).click();
  const frame = page.frameLocator('iframe');
  await frame.locator('#scroll-target').evaluate(element => element.scrollIntoView({ block: 'start' }));
  await expect.poll(() => frame.locator('#scroll-target').evaluate(element => Math.abs(element.getBoundingClientRect().top))).toBeLessThan(2);
  await page.getByLabel('阅读缩放').selectOption('125');
  await expect(frame.locator('html')).toHaveCSS('zoom', '1.25');
  await expect.poll(() => frame.locator('#scroll-target').evaluate(element => Math.abs(element.getBoundingClientRect().top))).toBeLessThan(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
