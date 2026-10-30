import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { captureRenderWarnings } from './renderWarnings';

const original = ['<html xmlns="http://www.w3.org/1999/xhtml">', '<head><title>恢复与组合输入</title></head>',
  '<body><p id="target">甲😀乙</p><p id="branch">分支原文</p></body>', '</html>'].join('\r\n');
const changed = original.replace('甲😀乙', '改甲😀乙').replace(/\r\n/g, '\n');
const branch = changed.replace('分支原文', '分支改文');
const dialog = (page: Page) => page.getByRole('dialog', { name: '恢复当前文件原文', exact: true });
const open = (page: Page) => page.getByRole('button', { name: '恢复原文', exact: true });
const confirm = (page: Page) => dialog(page).getByRole('button', { name: '确认恢复此文件', exact: true });
const undo = (page: Page) => page.getByRole('button', { name: '撤销', exact: true });
const redo = (page: Page) => page.getByRole('button', { name: '重做', exact: true });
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
async function setSource(page: Page, source: string) {
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(source);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
}
async function backup(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  return readFile((await download.path())!, 'utf8');
}
async function snapshot(page: Page) {
  return {
    source: await page.locator('.cm-content').innerText(),
    cursor: await page.getByRole('button', { name: '源码光标位置' }).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    view: await page.locator('.split-view').getAttribute('class'),
    dialogs: await dialog(page).count(),
    undo: await undo(page).locator('.history-count').textContent(),
    redo: await redo(page).locator('.history-count').textContent(),
  };
}

for (const action of ['open', 'mobile-open', 'confirm'] as const)
test(`${action} rejects same-task source composition and preserves the dirty source and redo branch`, async ({ page }) => {
  if (action === 'mobile-open') await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'restore-composition.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(original) });
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  const code = page.getByRole('button', { name: '代码', exact: true });
  if (await code.isVisible()) await code.click();
  await setSource(page, changed); await undo(page).click(); await redo(page).click();
  await setSource(page, branch); await undo(page).click();
  await expect(page.frameLocator('iframe').locator('#branch')).toHaveText('分支原文');
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  expect(await backup(page)).toBe(changed);
  await expect(undo(page).locator('.history-count')).toHaveText('1');
  await expect(redo(page).locator('.history-count')).toHaveText('1');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+End');
  if (action === 'confirm') {
    await open(page).click();
    await expect(dialog(page).getByRole('button', { name: '取消恢复', exact: true })).toBeFocused();
  }
  const button = action === 'confirm' ? confirm(page) : open(page); await expect(button).toBeEnabled();
  const before = await snapshot(page);
  await page.locator('.cm-content').evaluate((element, action) => {
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('button')];
    const button = buttons.find(button => button.textContent === (action === 'confirm' ? '确认恢复此文件' : '恢复原文'));
    if (!button || button.disabled) throw new Error('Restore action was not enabled');
    // The confirmation case models a late source composition event after a
    // modal opened; it does not focus or type into the inert editor.
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }, action);
  await expect.poll(() => snapshot(page)).toEqual(before);
  if (action === 'confirm') await expect(dialog(page).getByRole('alert')).toContainText('输入法输入');
  else await expect(page.locator('.cm-content')).toBeFocused();
  await page.locator('.cm-content').dispatchEvent('compositionend'); await expect(button).toBeEnabled();
  await expect.poll(() => snapshot(page)).toEqual(before);
  if (action === 'confirm') await dialog(page).getByRole('button', { name: '取消恢复', exact: true }).click();
  expect(await backup(page)).toBe(changed);
  await redo(page).click(); expect(await backup(page)).toBe(branch);
  await undo(page).click(); expect(await backup(page)).toBe(changed);
  await open(page).click(); await confirm(page).click();
  await expect(dialog(page)).toHaveCount(0); expect(await backup(page)).toBe(original);
  await undo(page).click(); expect(await backup(page)).toBe(changed);
  await redo(page).click(); expect(await backup(page)).toBe(original);
});
