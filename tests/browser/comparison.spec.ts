import { expect, test } from '@playwright/test';
import { sample } from '../../src/sample';
import { createFixture, paths } from '../fixtures/book';

test('standalone comparison preserves the original source and is read-only even when current XML is invalid', async ({ page }) => {
  const original = sample.replace(/\n/g, '\r\n');
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'original.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(original) });
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText('<broken');
  await page.getByRole('button', { name: '原文对照', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '原文对照', exact: true });
  await expect(dialog.getByLabel('原始源码')).toHaveValue(sample);
  await expect(dialog.getByLabel('当前源码')).toHaveValue('<broken');
  await expect(dialog).toContainText(`CRLF ${(original.match(/\r\n/g) ?? []).length} · LF 0 · CR 0`);
  await expect(dialog.getByLabel('当前源码')).toHaveAttribute('readonly', '');
  await dialog.getByLabel('当前源码').focus();
  await page.keyboard.type('must-not-change');
  await expect(dialog.getByLabel('当前源码')).toHaveValue('<broken');
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(page.locator('.cm-content')).toContainText('<broken');
});

test('mobile EPUB comparison uses the active CSS original and current version', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'compare.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await page.getByLabel('选择书内文件').selectOption(paths.css);
  await page.getByRole('button', { name: '代码', exact: true }).click();
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText('.accent { color: blue; }');
  await page.getByRole('button', { name: '原文对照', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '原文对照', exact: true });
  await expect(dialog).toContainText(paths.css);
  await expect(dialog.getByLabel('原始源码')).toHaveValue(/@import "parts\/type.css"/);
  await expect(dialog.getByLabel('当前源码')).toHaveValue('.accent { color: blue; }');
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await dialog.getByRole('button', { name: '关闭对照', exact: true }).click();
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await page.getByRole('button', { name: '原文对照', exact: true }).click();
  await expect(dialog).toContainText('内容与原始文件一致');
});

for (const dismissal of ['Escape', 'close button'] as const) {
  test(`closing source comparison with ${dismissal} returns focus to its opener`, async ({ page }) => {
    await page.goto('/');
    const opener = page.getByRole('button', { name: '原文对照', exact: true });
    await opener.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: '原文对照', exact: true });
    const source = dialog.getByLabel('当前源码');
    await source.focus();
    await expect(source).toBeFocused();

    if (dismissal === 'Escape') await page.keyboard.press('Escape');
    else await dialog.getByRole('button', { name: '关闭对照', exact: true }).click();

    await expect(dialog).not.toBeVisible();
    await expect(opener).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
  });
}
