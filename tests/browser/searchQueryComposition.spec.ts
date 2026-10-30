import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { captureRenderWarnings } from './renderWarnings';

const source = ['<html xmlns="http://www.w3.org/1999/xhtml">', '<head><title>搜索框自身输入</title></head>', '<body>',
  '<p id="first">共同 Alpha 甲😀乙</p>', '<p id="second">共同 alpha 丙丁</p>', '</body>', '</html>'].join('\r\n');
const query = (page: Page) => page.getByLabel('搜索内容');
const header = (page: Page) => page.getByRole('button', { name: '全书搜索', exact: true });
const close = (page: Page) => page.getByRole('button', { name: '关闭搜索', exact: true });
const jump = (page: Page) => page.getByRole('dialog', { name: '跳转到源码行', exact: true });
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
async function open(page: Page) {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'query-composition.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('query-composition.xhtml');
  await expect(page.frameLocator('iframe').locator('#first')).toHaveText('共同 Alpha 甲😀乙');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(' ');
  await expect(history(page, '撤销')).toHaveText('1'); await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(history(page, '重做')).toHaveText('1'); await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await header(page).click(); await query(page).fill('共同'); await expect(page.locator('.search-results button')).toHaveCount(2);
  await page.getByRole('button', { name: '上一结果', exact: true }).click();
  await expect(page.locator('.search-navigation span')).toHaveText('2 / 2');
  await query(page).focus();
}
async function snapshot(page: Page) {
  return {
    query: await query(page).count() ? await query(page).inputValue() : null,
    active: await page.locator('.search-navigation span').allTextContents(),
    results: await page.locator('.search-results button').allTextContents(),
    source: await page.locator('.cm-content').innerText(),
    cursor: await page.getByRole('button', { name: '源码光标位置' }).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    jumpDialogs: await jump(page).count(),
    undo: await history(page, '撤销').textContent(),
    redo: await history(page, '重做').textContent(),
  };
}

for (const action of ['panel-close', 'header-close', 'goto-shortcut', 'settled-panel-close', 'settled-header-close'] as const)
test(`query composition blocks ${action} and keeps its query, active result and redo`, async ({ page }) => {
  await open(page); const before = await snapshot(page);
  if (action.startsWith('settled')) {
    await query(page).dispatchEvent('compositionstart');
    await expect(page.getByRole('button', { name: '下一结果', exact: true })).toBeDisabled();
  }
  await query(page).evaluate((element, action) => {
    if (!action.startsWith('settled')) element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    if (action === 'goto-shortcut') element.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'g', code: 'KeyG', ctrlKey: true, altKey: true, isComposing: false, bubbles: true, cancelable: true,
    }));
    else if (action.endsWith('header-close')) document.querySelector<HTMLButtonElement>('button[aria-keyshortcuts="Control+Shift+F Meta+Shift+F"]')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    else document.querySelector<HTMLButtonElement>('.search-controls button')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }, action);
  await expect.poll(() => snapshot(page)).toEqual(before); await expect(query(page)).toBeFocused();
  await expect(close(page)).toBeDisabled(); await expect(header(page)).toBeDisabled();
  await query(page).dispatchEvent('compositionend'); await expect(close(page)).toBeEnabled(); await expect(header(page)).toBeEnabled();
  await expect.poll(() => snapshot(page)).toEqual(before); await expect(query(page)).toBeFocused();
  if (action === 'goto-shortcut') {
    await query(page).press('ControlOrMeta+Alt+g'); await expect(jump(page)).toBeVisible();
    await page.keyboard.press('Escape'); await expect(jump(page)).toHaveCount(0);
    await expect(query(page)).toHaveValue('共同'); await close(page).click();
  } else if (action.endsWith('header-close')) await header(page).click();
  else await close(page).click();
  await expect(query(page)).toHaveCount(0); expect(await backup(page)).toBe(source);
  await page.getByRole('button', { name: '重做', exact: true }).click(); expect(await backup(page)).toBe(source + ' ');
  await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toBe(source);
  await expect(history(page, '撤销')).toHaveText('0'); await expect(history(page, '重做')).toHaveText('1');
});

test('replacing a project during query composition clears the retired panel composition state', async ({ page }) => {
  await open(page); await query(page).dispatchEvent('compositionstart');
  const replacement = source.replace('搜索框自身输入', '替换后的项目');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'after-query.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(replacement) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('after-query.xhtml'); await expect(query(page)).toHaveCount(0);
  await expect(header(page)).toBeEnabled(); await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+Shift+f');
  await expect(query(page)).toBeFocused(); await expect(query(page)).toHaveValue('');
  await query(page).fill('共同'); await expect(page.locator('.search-results button')).toHaveCount(2);
  await query(page).press('Escape'); await expect(query(page)).toHaveCount(0);
  expect(await backup(page)).toBe(replacement);
  await expect(history(page, '撤销')).toHaveText('0'); await expect(history(page, '重做')).toHaveText('0');
});
