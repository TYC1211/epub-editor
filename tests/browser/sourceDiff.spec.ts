import { expect, test } from '@playwright/test';
import { sample } from '../../src/sample';

test('line differences show separated additions and deletions without changing the source', async ({ page }) => {
  await page.goto('/');
  const changed = sample.replace('一本书的修改', '每一本书的修改').replace('相同的段落。', '不同的段落。');
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(changed);
  await page.getByRole('button', { name: '原文对照', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '原文对照', exact: true });
  await dialog.getByRole('button', { name: '逐行差异', exact: true }).click();
  const diff = dialog.getByRole('region', { name: '源码逐行差异' });
  await expect(diff).toContainText('新增 2 行，删除 2 行');
  await expect(diff.locator('.diff-insert')).toHaveCount(2);
  await expect(diff.locator('.diff-delete')).toHaveCount(2);
  await expect(diff.locator('.diff-insert').first()).toContainText('每一本书的修改');
  await dialog.getByRole('button', { name: '并排源码', exact: true }).click();
  await expect(dialog.getByLabel('原始源码')).toHaveValue(sample);
  await expect(dialog.getByLabel('当前源码')).toHaveValue(changed);
});

test('large mobile comparisons fall back explicitly and keep raw comparison available', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const original = '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>长章节</title></head><body>\n' + '<p>测试</p>\n'.repeat(1001) + '</body></html>';
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'large.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(original) });
  await page.getByRole('button', { name: '代码', exact: true }).click();
  await page.getByRole('button', { name: '原文对照', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '原文对照', exact: true });
  await dialog.getByRole('button', { name: '逐行差异', exact: true }).click();
  await expect(dialog.getByRole('region', { name: '源码逐行差异' })).toContainText('超过 1000 行');
  await dialog.getByRole('button', { name: '并排源码', exact: true }).click();
  await expect(dialog.getByLabel('原始源码')).toHaveValue(original);
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
});
