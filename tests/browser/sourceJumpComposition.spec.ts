import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { captureRenderWarnings } from './renderWarnings';

const source = ['<html xmlns="http://www.w3.org/1999/xhtml">', '<head><title>行列跳转输入保护</title></head>', '<body>',
  '<p id="target">甲😀乙</p>', '</body>', '</html>'].join('\r\n');
const dialog = (page: Page) => page.getByRole('dialog', { name: '跳转到源码行', exact: true });
const position = (page: Page) => page.getByRole('button', { name: '源码光标位置', exact: true });
const open = (page: Page) => page.getByRole('button', { name: '跳转行', exact: true });
const history = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).locator('.history-count');
const warnings = new WeakMap<Page, string[]>(), errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  warnings.set(page, await captureRenderWarnings(page));
  const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
});
test.afterEach(async ({ page }, info) => {
  const captured = warnings.get(page)!;
  if (captured.length) await info.attach('preview-render-warnings', { body: captured.join('\n'), contentType: 'text/plain' });
  expect(captured).toEqual([]); expect(errors.get(page)).toEqual([]);
});
async function backup(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  return readFile((await download.path())!, 'utf8');
}
async function snapshot(page: Page) {
  return {
    source: await page.locator('.cm-content').innerText(),
    cursor: await position(page).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    view: await page.locator('.split-view').getAttribute('class'),
    dialogs: await dialog(page).count(),
    undo: await history(page, '撤销').textContent(),
    redo: await history(page, '重做').textContent(),
  };
}

for (const action of ['toolbar', 'cursor', 'shortcut', 'mobile-toolbar', 'submit'] as const)
test(`${action} rejects same-task source composition without opening or applying a line jump`, async ({ page }) => {
  if (action === 'mobile-toolbar') await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'jump-composition.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  const code = page.getByRole('button', { name: '代码', exact: true });
  if (await code.isVisible()) await code.click();
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(' ');
  await expect(history(page, '撤销')).toHaveText('1'); await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(history(page, '重做')).toHaveText('1'); await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  expect(await backup(page)).toBe(source);
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+End');
  if (action === 'submit') {
    await open(page).click(); await dialog(page).getByLabel('行号或行号:列号').fill('4:1');
  }
  await expect(open(page)).toBeEnabled();
  const before = await snapshot(page);
  await page.locator('.cm-content').evaluate((element, action) => {
    const button = action === 'cursor' ? document.querySelector<HTMLButtonElement>('button[aria-label="源码光标位置"]')
      : [...document.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === '跳转行');
    if (!button || button.disabled) throw new Error('Line-jump entry was not enabled');
    // submit models a late source event after the modal opened, without
    // focusing or typing into the inert source editor.
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    if (action === 'submit') document.querySelector<HTMLFormElement>('.source-jump-dialog form')!.requestSubmit();
    else if (action === 'shortcut') element.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'g', code: 'KeyG', ctrlKey: true, altKey: true, isComposing: false, bubbles: true, cancelable: true,
    }));
    else button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }, action);
  await expect.poll(() => snapshot(page)).toEqual(before);
  if (action === 'submit') {
    await expect(dialog(page).getByRole('alert')).toContainText('输入法输入');
    await expect(dialog(page).getByLabel('行号或行号:列号')).toHaveValue('4:1');
  } else await expect(page.locator('.cm-content')).toBeFocused();
  await page.locator('.cm-content').dispatchEvent('compositionend'); await expect(open(page)).toBeEnabled();
  await expect.poll(() => snapshot(page)).toEqual(before);
  if (action !== 'submit') {
    if (action === 'shortcut') await page.keyboard.press('ControlOrMeta+Alt+g');
    else if (action === 'cursor') await position(page).click();
    else await open(page).click();
    await dialog(page).getByLabel('行号或行号:列号').fill('4:1');
  }
  await dialog(page).getByRole('button', { name: '跳转', exact: true }).click();
  await expect(dialog(page)).toHaveCount(0); await expect(page.locator('.cm-content')).toBeFocused();
  await expect(position(page)).toHaveText('第 4 行 · 第 1 列');
  expect(await backup(page)).toBe(source);
  await page.getByRole('button', { name: '重做', exact: true }).click(); expect(await backup(page)).toBe(source + ' ');
  await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toBe(source);
  await expect(history(page, '撤销')).toHaveText('0'); await expect(history(page, '重做')).toHaveText('1');
});
