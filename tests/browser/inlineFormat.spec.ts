import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const original = `<html xmlns="http://www.w3.org/1999/xhtml">
<head><title>格式测试</title></head>
<body>
  <p id="first">甲😀乙</p>
  <p id="second" class="kept">甲😀乙</p>
  <p id="mixed">甲<strong>乙</strong></p>
</body>
</html>`;
async function selectText(page: Page, line: number, prefix: string, characters: number) {
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+Home');
  for (let index = 0; index < line; index++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Home');
  // CodeMirror Home first moves to indentation, then to the actual line start.
  await page.keyboard.press('Home');
  for (let index = 0; index < prefix.length; index++) await page.keyboard.press('ArrowRight');
  for (let index = 0; index < characters; index++) await page.keyboard.press('Shift+ArrowRight');
}

test('formats only selected text in the second duplicate paragraph with one undo and exact export', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'format.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(original) });
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await selectText(page, 4, '  <p id="second" class="kept">', 2);
  await expect(page.getByRole('button', { name: '加粗', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '加粗', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('#second strong')).toHaveText('甲😀');
  await expect(page.frameLocator('iframe').locator('#first strong')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '强调', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('#second strong')).toHaveCount(0);
  await page.getByRole('button', { name: '重做', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('#second strong')).toHaveText('甲😀');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '下载 XHTML', exact: true }).click();
  const path = await (await download).path();
  expect(await readFile(path!, 'utf8')).toBe(original.replace('class="kept">甲😀', 'class="kept"><strong>甲😀</strong>'));
  await selectText(page, 4, '  <p id="second" class="kept"><strong>', 1);
  await expect(page.getByRole('button', { name: '移除内联格式', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '移除内联格式', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('#second strong')).toHaveCount(0);
  await expect(page.locator('.modified')).toHaveCount(0);
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('#second strong')).toHaveText('甲😀');
});

test('mobile supports emphasis but does not enable wrapping an existing inline structure', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'format.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(original) });
  await page.getByRole('button', { name: '代码', exact: true }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await selectText(page, 3, '  <p id="first">', 1);
  await page.getByRole('button', { name: '强调', exact: true }).click();
  await page.getByRole('button', { name: '阅读', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('#first em')).toHaveText('甲');
  await page.getByRole('button', { name: '代码', exact: true }).click();
  await selectText(page, 5, '  <p id="mixed">', 1);
  await expect(page.getByRole('button', { name: '加粗', exact: true })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('attribute-bearing emphasis cannot be removed from a mobile source selection', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const text = '<html xmlns="http://www.w3.org/1999/xhtml">\n<head><title>属性</title></head>\n<body>\n<p><em id="keep">文字</em></p>\n</body></html>';
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'attributes.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(text) });
  await page.getByRole('button', { name: '代码', exact: true }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await selectText(page, 3, '<p><em id="keep">', 1);
  await expect(page.getByRole('button', { name: '移除内联格式', exact: true })).toBeDisabled();
  await expect(page.locator('.modified')).toHaveCount(0);
});
