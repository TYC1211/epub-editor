import { expect, test } from '@playwright/test';

for (const dismissal of ['Escape', 'close button'] as const) {
  test(`dismissing local drafts with ${dismissal} returns focus to its opener`, async ({ page }) => {
    await page.goto('/');
    const opener = page.getByRole('button', { name: '本地草稿', exact: true });
    const dialog = page.getByRole('dialog', { name: '本地草稿', exact: true });
    const close = dialog.getByRole('button', { name: '关闭草稿', exact: true });
    // Some browsers activate a button by pointer without making it the active element.
    await page.locator('.cm-content').focus();
    await opener.evaluate(button => (button as HTMLButtonElement).click());
    await expect(dialog).toBeVisible();
    await close.focus();
    if (dismissal === 'Escape') await page.keyboard.press('Escape');
    else await close.click();
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
  });
}
