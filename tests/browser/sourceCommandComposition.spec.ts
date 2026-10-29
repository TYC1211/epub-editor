import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { captureRenderWarnings } from './renderWarnings';

const source = ['<html xmlns="http://www.w3.org/1999/xhtml">', '<head><title>结构工具组合输入</title></head>', '<body>',
  '  <p>甲😀乙丙</p>', '  <p>丁戊己</p>', '  <p>末段壬癸</p>',
  '  <p><strong>保留格式</strong>尾巴</p>', '  <p id="branch">分支原文</p>', '</body>', '</html>'].join('\n');
const branch = source.replace('分支原文', '分支改文');
const swapped = source.replace('  <p>甲😀乙丙</p>\n  <p>丁戊己</p>', '  <p>丁戊己</p>\n  <p>甲😀乙丙</p>');
const actions = [
  { key: 'strong', label: '加粗', position: '4:6', characters: 2, expected: source.replace('甲😀', '<strong>甲😀</strong>') },
  { key: 'emphasis', label: '强调', position: '4:6', characters: 2, expected: source.replace('甲😀', '<em>甲😀</em>') },
  { key: 'remove format', label: '移除内联格式', position: '7:14', characters: 1, expected: source.replace('<strong>保留格式</strong>', '保留格式') },
  { key: 'split paragraph', label: '拆分段落', position: '4:7', characters: 0, expected: source.replace('甲😀乙丙', '甲</p>\n  <p>😀乙丙') },
  { key: 'merge paragraph', label: '合并下一段', position: '4:7', characters: 0, expected: source.replace('甲😀乙丙</p>\n  <p>丁戊己', '甲😀乙丙丁戊己') },
  { key: 'move up', label: '段落上移', position: '5:7', characters: 0, expected: swapped },
  { key: 'move down', label: '段落下移', position: '4:7', characters: 0, expected: swapped },
  { key: 'block type', label: '段落或标题类型', position: '4:7', characters: 0, expected: source.replace('<p>甲😀乙丙</p>', '<h2>甲😀乙丙</h2>') },
] as const;
type Action = typeof actions[number];
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const undo = (page: Page) => page.getByRole('button', { name: '撤销', exact: true });
const redo = (page: Page) => page.getByRole('button', { name: '重做', exact: true });
const warnings = new WeakMap<Page, string[]>(), errors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  warnings.set(page, await captureRenderWarnings(page));
  const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
});
test.afterEach(async ({ page }, testInfo) => {
  const captured = warnings.get(page)!;
  if (captured.length) await testInfo.attach('preview-render-warnings', { body: captured.join('\n'), contentType: 'text/plain' });
  expect(captured, 'Source commands must not cause render-phase state updates').toEqual([]);
  expect(errors.get(page), 'Source commands must not cause page errors').toEqual([]);
});

async function backup(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  return readFile((await download.path())!, 'utf8');
}
async function jump(page: Page, position: string) {
  await page.getByRole('button', { name: '跳转行', exact: true }).click();
  await page.getByLabel('行号或行号:列号').fill(position);
  await page.getByRole('button', { name: '跳转', exact: true }).click();
  const [line, column] = position.split(':');
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(`第 ${line} 行 · 第 ${column} 列`);
}
async function ready(page: Page, text: string) {
  await expect(reading(page).locator('#branch')).toHaveText(text);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
}
async function openWithRedo(page: Page) {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'source-commands.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await ready(page, '分支原文');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(branch);
  await ready(page, '分支改文');
  await undo(page).click(); await ready(page, '分支原文');
  await expect(undo(page).locator('.history-count')).toHaveText('0');
  await expect(redo(page).locator('.history-count')).toHaveText('1');
}
async function snapshot(page: Page) {
  return {
    source: await page.locator('.cm-content').innerText(),
    cursor: await page.getByRole('button', { name: '源码光标位置' }).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    selectedText: await page.evaluate(() => window.getSelection()?.toString()),
    undo: await undo(page).locator('.history-count').textContent(),
    redo: await redo(page).locator('.history-count').textContent(),
  };
}
function commandFor(page: Page, action: Action) {
  return action.key === 'block type' ? page.getByLabel(action.label, { exact: true }) : page.getByRole('button', { name: action.label, exact: true });
}
async function prepareCommand(page: Page, action: Action) {
  await jump(page, action.position);
  for (let index = 0; index < action.characters; index++) await page.keyboard.press('Shift+ArrowRight');
  await expect(commandFor(page, action)).toBeEnabled();
  await page.locator('.cm-content').focus();
}

for (const action of actions) test(`${action.key} rejects a same-task source composition command without consuming the redo branch`, async ({ page }) => {
  await openWithRedo(page); expect(await backup(page)).toBe(source);
  await prepareCommand(page, action);
  const before = await snapshot(page);
  await page.locator('.cm-content').evaluate((element, action) => {
    const control = action.key === 'block type'
      ? document.querySelector<HTMLSelectElement>('select[aria-label="段落或标题类型"]')
      : [...document.querySelectorAll<HTMLButtonElement>('.text-format-actions button')].find(item => item.textContent === action.label);
    if (!control || control.disabled) throw new Error('Source command was not enabled before compositionstart');
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    if (control instanceof HTMLSelectElement) {
      control.value = 'h2'; control.dispatchEvent(new Event('change', { bubbles: true }));
    } else control.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }, { key: action.key, label: action.label });
  await expect.poll(() => snapshot(page)).toEqual(before);
  await page.locator('.cm-content').dispatchEvent('compositionend');
  await expect.poll(() => snapshot(page)).toEqual(before);
  expect(await backup(page)).toBe(source);

  // The rejected command must leave the original, executable redo branch intact.
  await redo(page).click(); await ready(page, '分支改文'); expect(await backup(page)).toBe(branch);
  await expect(undo(page).locator('.history-count')).toHaveText('1'); await expect(redo(page).locator('.history-count')).toHaveText('0');
  await undo(page).click(); await ready(page, '分支原文'); expect(await backup(page)).toBe(source);
  await expect(undo(page).locator('.history-count')).toHaveText('0'); await expect(redo(page).locator('.history-count')).toHaveText('1');
  await prepareCommand(page, action);
  if (action.key === 'block type') await commandFor(page, action).selectOption('h2');
  else await commandFor(page, action).click();
  expect(await backup(page)).toBe(action.expected);
  await expect(undo(page).locator('.history-count')).toHaveText('1'); await expect(redo(page).locator('.history-count')).toHaveText('0');
  await undo(page).click(); await ready(page, '分支原文'); expect(await backup(page)).toBe(source);
  await expect(undo(page).locator('.history-count')).toHaveText('0'); await expect(redo(page).locator('.history-count')).toHaveText('1');
});
