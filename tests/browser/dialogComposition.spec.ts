import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { chapterOne, createFixture, paths } from '../fixtures/book';
import { captureRenderWarnings } from './renderWarnings';

const source = chapterOne.replace(/\n/g, '\r\n');
const text = '第一章的原始文字。', search = '第一章的原始文字', pending = '对话框前保留的中文😀文字';
const entries = [
  { key: 'contents', title: '书籍目录', close: '关闭目录' },
  { key: 'info', title: '书籍信息', close: '关闭信息' },
  { key: 'drafts', title: '本地草稿', close: '关闭草稿' },
  { key: 'comparison', title: '原文对照', close: '关闭对照' },
] as const;
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const query = (page: Page) => page.getByLabel('搜索内容', { exact: true });
const pendingInput = (page: Page) => page.getByLabel('编辑段落文字', { exact: true });
const history = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).locator('.history-count');
const warnings = new WeakMap<Page, string[]>(), errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  warnings.set(page, await captureRenderWarnings(page));
  const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
  page.on('console', message => { if (message.text().includes('update listener:')) failures.push(message.text()); });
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
async function openWithRedo(page: Page) {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'dialog-composition.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.one]: source })) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await expect(reading(page).getByText(text, { exact: true })).toBeVisible();
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(' ');
  await expect(history(page, '撤销')).toHaveText('1'); await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(history(page, '重做')).toHaveText('1'); await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  expect(await backup(page)).toBe(source);
}
async function snapshot(page: Page) {
  return {
    openDialogs: await page.locator('dialog[open]').count(),
    path: await page.locator('.breadcrumbs strong').textContent(),
    query: await query(page).count() ? await query(page).inputValue() : null,
    result: await page.locator('.search-navigation span').allTextContents(),
    pending: await pendingInput(page).count() ? await pendingInput(page).inputValue() : null,
    source: await page.locator('.cm-content').innerText(),
    cursor: await page.getByRole('button', { name: '源码光标位置' }).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    view: await page.locator('.split-view').getAttribute('class'),
    undo: await history(page, '撤销').textContent(), redo: await history(page, '重做').textContent(),
  };
}

for (const inputKind of ['source', 'reading', 'query'] as const) for (const entry of entries)
test(`${inputKind}-${entry.key} refuses same-task composition without opening a dialog or changing the active input`, async ({ page }) => {
  await openWithRedo(page);
  if (inputKind === 'query') {
    await page.getByRole('button', { name: '全书搜索', exact: true }).click(); await query(page).fill(search);
    await expect(page.locator('.search-results button')).toHaveCount(1);
    await page.getByRole('button', { name: '下一结果', exact: true }).click();
    await expect(page.locator('.search-navigation span')).toHaveText('1 / 1');
    await expect(reading(page).locator('[data-selected]')).toHaveText(text);
  } else if (inputKind === 'reading') {
    await reading(page).getByText(text, { exact: true }).click();
    await page.getByRole('button', { name: '编辑文字', exact: true }).click(); await pendingInput(page).fill(pending);
  } else {
    await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+End');
    await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText('未选择源码');
  }
  const input = inputKind === 'query' ? query(page) : inputKind === 'reading' ? pendingInput(page) : page.locator('.cm-content');
  const scope = entry.key === 'comparison' ? page.locator('.code-pane') : page.locator('.header-actions');
  const button = scope.getByRole('button', { name: entry.title, exact: true });
  await input.focus(); await expect(button).toBeEnabled(); const before = await snapshot(page);
  expect(before.openDialogs).toBe(0);
  await input.evaluate((element, { title, comparison }) => {
    const scope = document.querySelector(comparison ? '.code-pane' : '.header-actions')!;
    const button = [...scope.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.trim() === title);
    if (!button || button.disabled) throw new Error('Dialog entry was not enabled');
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }, { title: entry.title, comparison: entry.key === 'comparison' });
  await expect.poll(() => snapshot(page)).toEqual(before); await expect(input).toBeFocused();
  await expect(button).toBeDisabled();
  await input.dispatchEvent('compositionend'); await expect(button).toBeEnabled();
  await expect.poll(() => snapshot(page)).toEqual(before); await expect(input).toBeFocused();
  await button.click(); const dialog = page.getByRole('dialog', { name: entry.title, exact: true });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: entry.close, exact: true }).click(); await expect(dialog).not.toBeVisible();
  if (inputKind === 'query') { await expect(query(page)).toHaveValue(search); await expect(page.locator('.search-navigation span')).toHaveText('1 / 1'); }
  if (inputKind === 'reading') await expect(pendingInput(page)).toHaveValue(pending);
  if (await query(page).count()) await page.getByRole('button', { name: '关闭搜索', exact: true }).click();
  if (inputKind === 'reading') await page.getByRole('button', { name: '取消', exact: true }).click();
  expect(await backup(page)).toBe(source);
  await page.getByRole('button', { name: '重做', exact: true }).click(); expect(await backup(page)).toBe(source + ' ');
  await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toBe(source);
  await expect(history(page, '撤销')).toHaveText('0'); await expect(history(page, '重做')).toHaveText('1');
});
