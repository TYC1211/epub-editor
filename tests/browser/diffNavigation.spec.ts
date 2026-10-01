import { expect, test } from '@playwright/test';

test('difference navigation groups edits, retains context and can show all unchanged lines', async ({ page }) => {
  const original = '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>对照</title></head><body>\n' +
    Array.from({ length: 40 }, (_, index) => `<p>原段落 ${index}</p>\n`).join('') + '</body></html>';
  const current = original.replace('原段落 10', '修改段落 10').replace('原段落 30', '修改段落 30');
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'hunks.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(original) });
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(current);
  await page.getByRole('button', { name: '原文对照', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '原文对照', exact: true });
  await dialog.getByRole('button', { name: '逐行差异', exact: true }).click();
  const diff = dialog.getByRole('region', { name: '源码逐行差异' });
  await expect(diff.getByRole('status')).toHaveText('改动 1 / 2');
  await expect(diff.getByRole('button', { name: '上一处', exact: true })).toBeDisabled();
  await expect(diff.locator('.diff-skip')).toHaveCount(3);
  await expect(diff.locator('[data-active-change].diff-insert')).toContainText('修改段落 10');
  await diff.getByRole('button', { name: '下一处', exact: true }).click();
  await expect(diff.getByRole('status')).toHaveText('改动 2 / 2');
  await expect(diff.locator('[data-active-change].diff-insert')).toContainText('修改段落 30');
  await expect(diff.getByRole('button', { name: '下一处', exact: true })).toBeDisabled();
  await diff.getByLabel('仅看改动（含上下文）').uncheck();
  await expect(diff.locator('.diff-skip')).toHaveCount(0);
  await expect(diff.locator('tbody tr')).toHaveCount(44);
  await diff.getByRole('button', { name: '上一处', exact: true }).click();
  await expect(diff.getByRole('status')).toHaveText('改动 1 / 2');
  await dialog.getByRole('button', { name: '并排源码', exact: true }).click();
  await expect(dialog.getByLabel('当前源码')).toHaveValue(current);
});

test('unchanged mobile comparison has no navigable hunks', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: '代码', exact: true }).click();
  await page.getByRole('button', { name: '原文对照', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '原文对照', exact: true });
  await dialog.getByRole('button', { name: '逐行差异', exact: true }).click();
  await expect(dialog.getByRole('status')).toHaveText('没有改动区段');
  await expect(dialog.getByRole('button', { name: '上一处', exact: true })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: '下一处', exact: true })).toBeDisabled();
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
});
