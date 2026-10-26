import { expect, test, type Page } from '@playwright/test';
const source = `<html xmlns="http://www.w3.org/1999/xhtml">
<head><title>拆分测试</title></head>
<body>
  <p>甲😀乙丙</p>
  <p id="keep">甲乙</p>
</body>
</html>`;
async function positionCaret(page: Page, line: number, prefix: string, characters: number) {
  // A source line can span several visual rows on mobile.
  await expect(page.locator('.cm-content')).toContainText('<title>拆分测试</title>');
  await page.getByRole('button', { name: '跳转行', exact: true }).click();
  await page.getByLabel('行号或行号:列号').fill(`${line + 1}:${prefix.length + 1}`);
  await page.getByRole('button', { name: '跳转', exact: true }).click();
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(`第 ${line + 1} 行 · 第 ${prefix.length + 1} 列`);
  await expect(page.locator('.cm-content')).toBeFocused();
  for (let index = 0; index < characters; index++) await page.keyboard.press('ArrowRight');
}

test('splits Unicode paragraph with a single undo and restores the split from a local draft', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'split.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await positionCaret(page, 3, '  <p>', 2);
  await expect(page.getByRole('button', { name: '拆分段落', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '拆分段落', exact: true }).click();
  const paragraphs = page.frameLocator('iframe').locator('p');
  await expect(paragraphs).toHaveText(['甲😀', '乙丙', '甲乙']);
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(paragraphs).toHaveText(['甲😀乙丙', '甲乙']);
  await expect(page.locator('.modified')).toHaveCount(0);
  await page.getByRole('button', { name: '重做', exact: true }).click();
  await expect(paragraphs).toHaveText(['甲😀', '乙丙', '甲乙']);
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('dialog', { name: '本地草稿' }).getByRole('button', { name: '恢复草稿', exact: true }).first().click();
  await expect(paragraphs).toHaveText(['甲😀', '乙丙', '甲乙']);
  expect(await page.locator('.cm-content').innerText()).toBe(source.replace('甲😀乙丙', '甲😀</p>\n  <p>乙丙'));
});

test('mobile split controls refuse attribute-bearing paragraphs', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'split.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await page.getByRole('button', { name: '代码', exact: true }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await positionCaret(page, 4, '  <p id="keep">', 1);
  await expect(page.getByRole('button', { name: '拆分段落', exact: true })).toBeDisabled();
  await positionCaret(page, 3, '  <p>', 2);
  await page.getByRole('button', { name: '拆分段落', exact: true }).click();
  await page.getByRole('button', { name: '阅读', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('p')).toHaveText(['甲😀', '乙丙', '甲乙']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('merges a split paragraph back to original content with independent undo', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'merge.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await positionCaret(page, 3, '  <p>', 2);
  await expect(page.getByRole('button', { name: '合并下一段', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '拆分段落', exact: true }).click();
  const paragraphs = page.frameLocator('iframe').locator('p');
  await expect(paragraphs).toHaveText(['甲😀', '乙丙', '甲乙']);
  await positionCaret(page, 3, '  <p>', 1);
  await page.getByRole('button', { name: '合并下一段', exact: true }).click();
  await expect(paragraphs).toHaveText(['甲😀乙丙', '甲乙']);
  await expect(page.locator('.modified')).toHaveCount(0);
  expect(await page.locator('.cm-content').innerText()).toBe(source);
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(paragraphs).toHaveText(['甲😀', '乙丙', '甲乙']);
  await page.getByRole('button', { name: '重做', exact: true }).click();
  await expect(paragraphs).toHaveText(['甲😀乙丙', '甲乙']);
});

test('mobile merges consecutive plain paragraphs without inserting a separator', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const plain = source.replace('  <p id="keep">甲乙</p>', '  <p>丁戊</p>');
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'merge.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(plain) });
  await page.getByRole('button', { name: '代码', exact: true }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await positionCaret(page, 3, '  <p>', 1);
  await page.getByRole('button', { name: '合并下一段', exact: true }).click();
  await page.getByRole('button', { name: '阅读', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('p')).toHaveText(['甲😀乙丙丁戊']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
