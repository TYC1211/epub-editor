import { expect, test, type Page } from '@playwright/test';
import { createFixture, paths } from '../fixtures/book';

async function openBook(page: Page) {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({
    name: 'contents-focus.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()),
  });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  const opener = page.getByRole('button', { name: '书籍目录', exact: true });
  const dialog = page.getByRole('dialog', { name: '书籍目录', exact: true });
  const editor = page.locator('.cm-content');
  await editor.focus();
  await expect(editor).toBeFocused();
  return { opener, dialog };
}

for (const closeWith of ['close button', 'Escape', 'native close'] as const) {
  test(`book contents restores the opener after ${closeWith}`, async ({ page }) => {
    const { opener, dialog } = await openBook(page);
    await opener.click();
    await expect(dialog).toBeVisible();
    const filter = dialog.getByRole('textbox', { name: '筛选书籍目录标题', exact: true });
    await filter.focus();
    await expect(filter).toBeFocused();

    if (closeWith === 'close button') await dialog.getByRole('button', { name: '关闭目录', exact: true }).press('Enter');
    else if (closeWith === 'Escape') await page.keyboard.press('Escape');
    else await dialog.evaluate(element => (element as HTMLDialogElement).close());

    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
  });
}

test('book contents navigation does not force focus to the opener', async ({ page }) => {
  const { opener, dialog } = await openBook(page);
  await opener.evaluate(element => {
    // Activate without native pointer focus, which differs across browsers.
    (element as HTMLButtonElement).click();
  });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: '第二章', exact: true }).press('Enter');

  await expect(dialog).toBeHidden();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
  await expect(page.frameLocator('iframe[title="阅读预览"]').locator('#second')).toHaveAttribute('data-selected', 'true');
  await expect(opener).not.toBeFocused();
});
