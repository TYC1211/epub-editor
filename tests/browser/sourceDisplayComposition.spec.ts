import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { captureRenderWarnings } from './renderWarnings';

const original = '甲😀乙原文。';
const pending = '保留未提交的中文😀文字';
const source = ['<html xmlns="http://www.w3.org/1999/xhtml">', '<head><title>源码显示即时输入保护</title></head>',
  '<body>', `\t  <p id="target">${original}</p>`, '</body>', '</html>'].join('\r\n');
const marked = (text: string) => Buffer.from('\uFEFF' + text);
const actions = ['font', 'wrapping', 'whitespace'] as const;
type Action = typeof actions[number];
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const input = (page: Page) => page.getByLabel('编辑段落文字');
const control = (page: Page, action: Action) => action === 'font' ? page.getByLabel('源码字号', { exact: true })
  : page.getByRole('button', { name: action === 'wrapping' ? '自动换行' : '显示空白', exact: true });
const history = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).locator('.history-count');
const warnings = new WeakMap<Page, string[]>(), errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  warnings.set(page, await captureRenderWarnings(page));
  const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
  page.on('console', message => { if (/update listener:/.test(message.text())) failures.push(message.text()); });
});
test.afterEach(async ({ page }, info) => {
  const captured = warnings.get(page)!;
  if (captured.length) await info.attach('preview-render-warnings', { body: captured.join('\n'), contentType: 'text/plain' });
  expect(captured).toEqual([]); expect(errors.get(page)).toEqual([]);
});
async function backup(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  return readFile((await download.path())!);
}
async function ready(page: Page) {
  await expect(reading(page).locator('#target')).toHaveText(original);
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
}
async function open(page: Page, readingEdit: boolean) {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'display-composition.xhtml', mimeType: 'application/xhtml+xml', buffer: marked(source) });
  await ready(page);
  const code = page.locator('.cm-content');
  await code.focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(' ');
  await expect(history(page, '撤销')).toHaveText('1');
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await ready(page);
  await expect(history(page, '撤销')).toHaveText('0'); await expect(history(page, '重做')).toHaveText('1');
  expect(await backup(page)).toEqual(marked(source));
  if (readingEdit) {
    await reading(page).locator('#target').click();
    await page.getByRole('button', { name: '编辑文字', exact: true }).click(); await input(page).fill(pending);
  }
  // A synthetic composition must start at a caret, rather than a selected XML block
  // which CodeMirror may replace while processing the simulated composition end.
  await code.focus(); await page.keyboard.press('ControlOrMeta+End');
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText('未选择源码');
  if (readingEdit) await input(page).focus();
}
async function snapshot(page: Page) {
  return {
    source: await page.locator('.cm-content').innerText(),
    cursor: await page.getByRole('button', { name: '源码光标位置' }).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    revision: await page.locator('.pane-footer > span').last().textContent(),
    undo: await history(page, '撤销').textContent(), redo: await history(page, '重做').textContent(),
    preview: await reading(page).locator('#target').textContent(),
    previewDocument: await page.locator('iframe[title="阅读预览"]').getAttribute('srcdoc'),
    pending: await input(page).count() ? await input(page).inputValue() : null,
  };
}
async function display(page: Page, changed: readonly Action[] = []) {
  const zoom = changed.includes('font') ? 150 : 100;
  await expect(control(page, 'font')).toHaveValue(String(zoom));
  for (const selector of ['.cm-scroller', '.cm-content', '.cm-lineNumbers']) {
    await expect.poll(async () => Math.abs(await page.locator(selector).evaluate(element => parseFloat(getComputedStyle(element).fontSize)) - 13 * zoom / 100)).toBeLessThan(0.02);
  }
  const wrapping = !changed.includes('wrapping'), whitespace = changed.includes('whitespace');
  await expect(control(page, 'wrapping')).toHaveAttribute('aria-pressed', String(wrapping));
  if (wrapping) await expect(page.locator('.cm-content')).toHaveClass(/cm-lineWrapping/);
  else await expect(page.locator('.cm-content')).not.toHaveClass(/cm-lineWrapping/);
  await expect(control(page, 'whitespace')).toHaveAttribute('aria-pressed', String(whitespace));
  if (whitespace) {
    await expect(page.locator('.cm-highlightSpace').first()).toBeVisible();
    await expect(page.locator('.cm-highlightTab').first()).toBeVisible();
  } else await expect(page.locator('.cm-highlightSpace, .cm-highlightTab')).toHaveCount(0);
}
async function retry(page: Page, action: Action) {
  if (action === 'font') await control(page, action).selectOption('150');
  else await control(page, action).click();
}
async function branch(page: Page) {
  expect(await backup(page)).toEqual(marked(source));
  await page.getByRole('button', { name: '重做', exact: true }).click();
  expect(await backup(page)).toEqual(marked(source + ' '));
  await expect(history(page, '撤销')).toHaveText('1'); await expect(history(page, '重做')).toHaveText('0');
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  expect(await backup(page)).toEqual(marked(source));
  await expect(history(page, '撤销')).toHaveText('0'); await expect(history(page, '重做')).toHaveText('1');
}

for (const side of ['source', 'reading'] as const) for (const action of actions)
test(`${action} rejects same-task ${side} composition without changing source display or redo`, async ({ page }) => {
  await open(page, side === 'reading'); await display(page);
  const target = side === 'reading' ? input(page) : page.locator('.cm-content');
  const node = await target.elementHandle(), frame = await page.locator('iframe[title="阅读预览"]').elementHandle();
  await expect(control(page, action)).toBeEnabled(); const before = await snapshot(page);
  await target.evaluate((element, action) => {
    const item = action === 'font' ? document.querySelector<HTMLSelectElement>('select[aria-label="源码字号"]')
      : [...document.querySelectorAll<HTMLButtonElement>('.pane-footer button')].find(button => button.textContent === (action === 'wrapping' ? '自动换行' : '显示空白'));
    if (!item || item.disabled) throw new Error('Source display control was not enabled before compositionstart');
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    if (item instanceof HTMLSelectElement) {
      item.value = '150'; item.dispatchEvent(new Event('change', { bubbles: true }));
    } else item.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }, action);
  await display(page); await expect.poll(() => snapshot(page)).toEqual(before);
  for (const item of actions) await expect(control(page, item)).toBeDisabled();
  expect(await node!.evaluate(element => element.isConnected)).toBe(true);
  expect(await frame!.evaluate(element => element.isConnected)).toBe(true);
  await target.dispatchEvent('compositionend');
  for (const item of actions) await expect(control(page, item)).toBeEnabled();
  await display(page); await expect.poll(() => snapshot(page)).toEqual(before);
  expect(await node!.evaluate(element => element.isConnected)).toBe(true);
  await retry(page, action); await display(page, [action]);
  await expect.poll(() => snapshot(page)).toEqual(before);
  if (side === 'reading') {
    await expect(input(page)).toHaveValue(pending);
    expect(await node!.evaluate(element => element.isConnected)).toBe(true);
    await page.getByRole('button', { name: '取消', exact: true }).click();
  }
  await branch(page);
});

test('query composition allows all three source display controls without changing source or redo', async ({ page }) => {
  await open(page, false); await display(page);
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  const query = page.getByLabel('搜索内容'); await query.fill('甲');
  await expect(page.locator('.search-results button')).toHaveCount(1);
  const before = await snapshot(page);
  await query.evaluate(element => {
    const font = document.querySelector<HTMLSelectElement>('select[aria-label="源码字号"]')!;
    const buttons = ['自动换行', '显示空白'].map(label => [...document.querySelectorAll<HTMLButtonElement>('.pane-footer button')].find(button => button.textContent === label)!);
    if (font.disabled || buttons.some(button => button.disabled)) throw new Error('Source display controls were not enabled');
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    font.value = '150'; font.dispatchEvent(new Event('change', { bubbles: true }));
    for (const button of buttons) button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
  await display(page, actions); await expect.poll(() => snapshot(page)).toEqual(before);
  await expect(query).toHaveValue('甲');
  for (const item of actions) await expect(control(page, item)).toBeEnabled();
  await query.dispatchEvent('compositionend'); await display(page, actions);
  await expect.poll(() => snapshot(page)).toEqual(before);
  await page.getByRole('button', { name: '关闭搜索', exact: true }).click(); await branch(page);
});
