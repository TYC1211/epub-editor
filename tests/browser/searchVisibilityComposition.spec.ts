import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { captureRenderWarnings } from './renderWarnings';

const source = ['<html xmlns="http://www.w3.org/1999/xhtml">', '<head><title>搜索入口输入保护</title></head>',
  '<body><p id="target">甲😀乙</p></body>', '</html>'].join('\r\n');
const pending = '保留未提交的中文😀文字';
const query = (page: Page) => page.getByLabel('搜索内容');
const toggle = (page: Page) => page.getByRole('button', { name: '全书搜索', exact: true });
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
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
  const editor = page.getByLabel('编辑段落文字');
  return {
    source: await page.locator('.cm-content').innerText(),
    cursor: await page.getByRole('button', { name: '源码光标位置' }).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    view: await page.locator('.split-view').getAttribute('class'),
    search: await query(page).count() ? await query(page).inputValue() : null,
    activeResult: await page.locator('.search-navigation span').allTextContents(),
    pending: await editor.count() ? await editor.inputValue() : null,
    undo: await history(page, '撤销').textContent(),
    redo: await history(page, '重做').textContent(),
  };
}

for (const action of ['source-toolbar-open', 'source-toolbar-close', 'source-shortcut-open', 'source-shortcut-refocus', 'reading-toolbar-open', 'reading-toolbar-close'] as const)
test(`${action} rejects same-task composition without changing focus, query or pending text`, async ({ page }) => {
  const existingSearch = action.endsWith('close') || action.endsWith('refocus');
  const readingInput = action.startsWith('reading');
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'search-visibility.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('search-visibility.xhtml');
  await expect(reading(page).locator('#target')).toHaveText('甲😀乙');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(' ');
  await expect(history(page, '撤销')).toHaveText('1'); await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(history(page, '重做')).toHaveText('1'); await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  expect(await backup(page)).toBe(source);
  if (existingSearch) {
    await toggle(page).click(); await query(page).fill('甲');
    await expect(page.locator('.search-results button')).toHaveCount(1);
  }
  if (readingInput) {
    await reading(page).locator('#target').click(); await page.getByRole('button', { name: '编辑文字', exact: true }).click();
    await page.getByLabel('编辑段落文字').fill(pending);
  } else {
    await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+End');
  }
  const input = readingInput ? page.getByLabel('编辑段落文字') : page.locator('.cm-content');
  await input.focus(); await expect(toggle(page)).toBeEnabled();
  const before = await snapshot(page);
  await input.evaluate((element, action) => {
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    if (action.includes('shortcut')) element.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'f', code: 'KeyF', ctrlKey: true, shiftKey: true, isComposing: false, bubbles: true, cancelable: true,
    }));
    else document.querySelector<HTMLButtonElement>('button[aria-keyshortcuts="Control+Shift+F Meta+Shift+F"]')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }, action);
  await expect.poll(() => snapshot(page)).toEqual(before); await expect(input).toBeFocused();
  await expect(toggle(page)).toBeDisabled();
  await input.dispatchEvent('compositionend'); await expect(toggle(page)).toBeEnabled();
  await expect.poll(() => snapshot(page)).toEqual(before); await expect(input).toBeFocused();
  if (action.includes('shortcut')) await page.keyboard.press('ControlOrMeta+Shift+f');
  else await toggle(page).click();
  if (action.endsWith('close')) await expect(query(page)).toHaveCount(0);
  else {
    await expect(query(page)).toBeFocused();
    await expect(query(page)).toHaveValue(existingSearch ? '甲' : '');
  }
  if (readingInput) await expect(page.getByLabel('编辑段落文字')).toHaveValue(pending);
  if (await query(page).count()) await page.getByRole('button', { name: '关闭搜索', exact: true }).click();
  if (readingInput) await page.getByRole('button', { name: '取消', exact: true }).click();
  expect(await backup(page)).toBe(source);
  await page.getByRole('button', { name: '重做', exact: true }).click(); expect(await backup(page)).toBe(source + ' ');
  await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toBe(source);
  await expect(history(page, '撤销')).toHaveText('0'); await expect(history(page, '重做')).toHaveText('1');
});
