import { expect, test, type Page } from '@playwright/test';
import { createFixture, paths } from '../fixtures/book';

const toggle = (page: Page) => page.getByRole('button', { name: '全书搜索', exact: true });
const query = (page: Page) => page.getByLabel('搜索内容');
const code = (page: Page) => page.locator('.cm-content');
const searchShortcut = 'ControlOrMeta+Shift+f';

test('closing toolbar search returns focus to the toolbar', async ({ page }) => {
  await page.goto('/');
  const opener = toggle(page);
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(query(page)).toBeFocused();
  await expect(opener).toHaveAttribute('aria-expanded', 'true');
  await expect(opener).toHaveAttribute('aria-controls', (await page.getByRole('region', { name: '全书搜索结果' }).getAttribute('id'))!);
  await page.keyboard.press('Escape');
  await expect(query(page)).toHaveCount(0);
  await expect(opener).toHaveAttribute('aria-expanded', 'false');
  await expect(opener).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(query(page)).toBeFocused();
  await page.getByRole('button', { name: '关闭搜索', exact: true }).click();
  await expect(query(page)).toHaveCount(0);
  await expect(opener).toBeFocused();

  await opener.click();
  await expect(query(page)).toBeFocused();
  await opener.click();
  await expect(query(page)).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('closing shortcut search returns to the current source view without moving its selection or history', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'search-focus.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture()) });
  const activePath = page.locator('.breadcrumbs strong');
  await expect(activePath).toHaveText(paths.one);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await code(page).focus();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.insertText(' ');
  const undo = page.getByRole('button', { name: '撤销', exact: true });
  const redo = page.getByRole('button', { name: '重做', exact: true });
  await undo.click();
  await expect(redo).toBeEnabled();
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await page.getByRole('button', { name: '选中当前行', exact: true }).click();
  await expect(code(page)).toBeFocused();
  const selection = page.getByLabel('源码选区统计', { exact: true });
  await expect(selection).toContainText('UTF-16');
  const originalSelection = await selection.textContent();
  const cursor = page.getByRole('button', { name: '源码光标位置', exact: true });
  const originalCursor = await cursor.textContent();

  await page.keyboard.press(searchShortcut);
  await expect(query(page)).toBeFocused();
  await page.keyboard.press(searchShortcut);
  await page.keyboard.press('Escape');
  await expect(query(page)).toHaveCount(0);
  await expect(code(page)).toBeFocused();
  await expect(selection).toHaveText(originalSelection!);
  await expect(cursor).toHaveText(originalCursor!);
  await expect(undo).toBeDisabled();
  await expect(redo).toBeEnabled();

  await page.keyboard.press(searchShortcut);
  await query(page).fill('第二章的原始文字');
  await expect(page.locator('.search-results button')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(activePath).toHaveText(paths.two);
  await expect(page.frameLocator('iframe[title="阅读预览"]').locator('[data-selected]')).toHaveText('第二章的原始文字。');
  await expect(selection).toContainText('UTF-16');
  const matchSelection = await selection.textContent();
  await page.getByRole('button', { name: '关闭搜索', exact: true }).click();
  await expect(code(page)).toBeFocused();
  await expect(selection).toHaveText(matchSelection!);
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('closing shortcut search uses the toolbar when the narrow source view is hidden', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: '代码', exact: true }).click();
  await code(page).focus();
  await page.keyboard.press(searchShortcut);
  await expect(query(page)).toBeFocused();
  await page.getByRole('button', { name: '阅读', exact: true }).click();
  await expect(code(page)).toBeHidden();
  await query(page).press('Escape');
  await expect(query(page)).toHaveCount(0);
  await expect(toggle(page)).toBeFocused();
});

test('Escape from a search result returns to the current source after a chapter change', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'search-result-escape.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture()) });
  const activePath = page.locator('.breadcrumbs strong');
  await expect(activePath).toHaveText(paths.one);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await code(page).focus();
  await page.keyboard.press(searchShortcut);
  await query(page).fill('第二章的原始文字');
  const result = page.locator('.search-results button');
  await expect(result).toHaveCount(1);
  await query(page).press('Enter');
  await expect(activePath).toHaveText(paths.two);
  await expect(page.frameLocator('iframe[title="阅读预览"]').locator('[data-selected]')).toHaveText('第二章的原始文字。');
  const selection = page.getByLabel('源码选区统计', { exact: true });
  await expect(selection).toContainText('UTF-16');
  const matchSelection = await selection.textContent();
  await result.focus();
  await expect(result).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(query(page)).toHaveCount(0);
  await expect(code(page)).toBeFocused();
  await expect(selection).toHaveText(matchSelection!);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('Escape closes from search controls while leaving native selects, dialogs and composed keys alone', async ({ page }) => {
  await page.goto('/');
  await toggle(page).click();
  const scope = page.getByLabel('搜索文件范围', { exact: true });
  await scope.focus();
  await page.keyboard.press('Escape');
  await expect(scope).toBeFocused();
  await expect(query(page)).toBeVisible();

  await code(page).focus();
  await page.keyboard.press('Escape');
  await expect(code(page)).toBeFocused();
  await expect(query(page)).toBeVisible();
  await page.getByRole('button', { name: '跳转行', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(query(page)).toBeVisible();

  const option = page.getByLabel('区分大小写', { exact: true });
  await option.focus();
  expect(await option.evaluate(element => [
    { isComposing: true }, { repeat: true }, { altKey: true }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true },
  ].every(init => element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...init }))))).toBe(true);
  await option.evaluate(element => {
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    event.preventDefault();
    element.dispatchEvent(event);
  });
  await expect(option).toBeFocused();
  const consumed = await option.evaluate(element => {
    const input = document.querySelector<HTMLInputElement>('.search-controls input[aria-label="搜索内容"]')!;
    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    element.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(consumed).toBe(false);
  await expect(query(page)).toBeVisible();
  await query(page).dispatchEvent('compositionend');
  await expect(option).toBeEnabled();
  await option.focus();
  await page.keyboard.press('Escape');
  await expect(query(page)).toHaveCount(0);
  await expect(toggle(page)).toBeFocused();

  await page.keyboard.press('Enter');
  await query(page).fill('相同的段落');
  const next = page.getByRole('button', { name: '下一结果', exact: true });
  await expect(next).toBeEnabled();
  await next.focus();
  await page.keyboard.press('Escape');
  await expect(query(page)).toHaveCount(0);
  await expect(toggle(page)).toBeFocused();
});
