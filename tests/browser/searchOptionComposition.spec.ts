import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { captureRenderWarnings } from './renderWarnings';

const filename = 'search-options.xhtml';
const source = ['<html xmlns="http://www.w3.org/1999/xhtml">', '<head><title>搜索选项输入保护</title></head>', '<body>',
  '<p id="first">共同 Alpha 甲😀乙</p>', '<p id="second">共同 alpha 丙丁</p>', '</body>', '</html>'].join('\r\n');
const query = (page: Page) => page.getByLabel('搜索内容', { exact: true });
const scope = (page: Page) => page.getByLabel('搜索文件范围', { exact: true });
const caseSensitive = (page: Page) => page.getByLabel('区分大小写', { exact: true });
const sourceMode = (page: Page) => page.getByLabel('源码模式', { exact: true });
const counter = (page: Page) => page.locator('.search-navigation span');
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
    query: await query(page).inputValue(), scope: await scope(page).inputValue(),
    caseSensitive: await caseSensitive(page).isChecked(), sourceMode: await sourceMode(page).isChecked(),
    active: await counter(page).textContent(), results: await page.locator('.search-results button').allTextContents(),
    source: await page.locator('.cm-content').innerText(),
    cursor: await page.getByRole('button', { name: '源码光标位置' }).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    undo: await history(page, '撤销').textContent(), redo: await history(page, '重做').textContent(),
  };
}

for (const action of ['scope', 'case', 'source', 'settled-case'] as const)
test(`query composition rejects ${action} changes without resetting its active result or history`, async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: filename, mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(filename);
  await expect(page.frameLocator('iframe').locator('#first')).toHaveText('共同 Alpha 甲😀乙');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(' ');
  await expect(history(page, '撤销')).toHaveText('1'); await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(history(page, '重做')).toHaveText('1'); await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await page.getByRole('button', { name: '全书搜索', exact: true }).click(); await query(page).fill('共同');
  await expect(page.locator('.search-results button')).toHaveCount(2);
  await page.getByRole('button', { name: '上一结果', exact: true }).click(); await expect(counter(page)).toHaveText('2 / 2');
  // The accepted navigation must finish before the cursor becomes our baseline.
  await expect(page.frameLocator('iframe').locator('#second')).toHaveAttribute('data-selected', 'true');
  await query(page).focus();
  const option = action === 'scope' ? scope(page) : action === 'source' ? sourceMode(page) : caseSensitive(page);
  await expect(option).toBeEnabled(); const before = await snapshot(page);
  if (action === 'settled-case') {
    await query(page).dispatchEvent('compositionstart');
    await expect(page.getByRole('button', { name: '下一结果', exact: true })).toBeDisabled();
  }
  await option.evaluate((element, { settled, filename }) => {
    if (!settled) document.querySelector<HTMLInputElement>('input[aria-label="搜索内容"]')!
      .dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    if (element instanceof HTMLSelectElement) {
      element.value = filename; element.dispatchEvent(new Event('change', { bubbles: true }));
    } else (element as HTMLInputElement).click(); // Native click reaches React's checkbox onChange path.
  }, { settled: action === 'settled-case', filename });
  await expect.poll(() => snapshot(page)).toEqual(before); await expect(query(page)).toBeFocused();
  for (const control of [scope(page), caseSensitive(page), sourceMode(page)]) await expect(control).toBeDisabled();
  await query(page).dispatchEvent('compositionend');
  for (const control of [scope(page), caseSensitive(page), sourceMode(page)]) await expect(control).toBeEnabled();
  await expect.poll(() => snapshot(page)).toEqual(before); await expect(query(page)).toBeFocused();
  if (action === 'scope') { await option.selectOption(filename); await expect(option).toHaveValue(filename); }
  else { await option.check(); await expect(option).toBeChecked(); }
  await expect(page.locator('.search-results button')).toHaveCount(2); await expect(counter(page)).toHaveText('0 / 2');
  if (action === 'source') await expect(page.getByRole('region', { name: '全书搜索结果' }).getByRole('status')).toContainText('匹配行');
  await page.getByRole('button', { name: '下一结果', exact: true }).click(); await expect(counter(page)).toHaveText('1 / 2');
  expect(await backup(page)).toBe(source);
  await page.getByRole('button', { name: '重做', exact: true }).click(); expect(await backup(page)).toBe(source + ' ');
  await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toBe(source);
  await expect(history(page, '撤销')).toHaveText('0'); await expect(history(page, '重做')).toHaveText('1');
});
