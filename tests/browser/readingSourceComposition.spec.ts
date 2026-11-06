import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { captureRenderWarnings } from './renderWarnings';

const original = '原始段落😀。', pending = '保留待提交😀 & 月';
const source = ['<html xmlns="http://www.w3.org/1999/xhtml">', '<head><title>阅读提交与源码组合输入</title></head>', '<body>',
  `  <p id="pending-target">${original}</p>`, '  <p id="branch">分支原文</p>', '</body>', '</html>'].join('\n');
const branch = source.replace('分支原文', '分支改文');
type Completion = 'button' | 'ControlEnter' | 'MetaEnter';
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const input = (page: Page) => page.getByLabel('编辑段落文字', { exact: true });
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
  expect(captured, 'Reading commits must not cause render-phase state updates').toEqual([]);
  expect(errors.get(page), 'Reading commits must not cause page errors').toEqual([]);
});

async function backup(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  return readFile((await download.path())!, 'utf8');
}
async function ready(page: Page, branchText: string) {
  await expect(reading(page).locator('#branch')).toHaveText(branchText);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
}
async function openWithRedo(page: Page) {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'reading-source-composition.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await ready(page, '分支原文');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(branch);
  await ready(page, '分支改文'); await undo(page).click(); await ready(page, '分支原文');
  await expect(undo(page).locator('.history-count')).toHaveText('0'); await expect(redo(page).locator('.history-count')).toHaveText('1');
  expect(await backup(page)).toBe(source);
}
async function editReading(page: Page, text: string) {
  await reading(page).locator('#pending-target').click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await input(page).fill(text);
}
async function completeReading(page: Page, action: Completion) {
  if (action === 'button') await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  else await input(page).press(action === 'ControlEnter' ? 'Control+Enter' : 'Meta+Enter');
}
async function snapshot(page: Page) {
  return {
    source: await page.locator('.cm-content').innerText(),
    cursor: await page.getByRole('button', { name: '源码光标位置' }).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    selectedText: await page.evaluate(() => window.getSelection()?.toString()),
    undo: await undo(page).locator('.history-count').textContent(),
    redo: await redo(page).locator('.history-count').textContent(),
    pending: await input(page).count() ? await input(page).inputValue() : null,
  };
}

test('reading edit opening rejects same-task source composition without moving focus or losing redo', async ({ page }) => {
  await openWithRedo(page);
  const paragraph = reading(page).locator('#pending-target');
  const code = page.locator('.cm-content'), edit = page.getByRole('button', { name: '编辑文字', exact: true });
  await paragraph.click(); await expect(paragraph).toHaveAttribute('data-selected', 'true');
  await code.press('ArrowRight');
  await expect(page.getByLabel('源码选区统计', { exact: true })).toContainText('未选择源码');
  await expect(code).toBeFocused(); await expect(edit).toBeEnabled(); await expect(input(page)).toHaveCount(0);
  const before = await snapshot(page);

  const wasEnabled = await code.evaluate(element => {
    const button = document.querySelector<HTMLButtonElement>('.selection-bar .block-actions button')!;
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    const enabled = !button.disabled;
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    return enabled;
  });
  expect(wasEnabled).toBe(true);
  await expect(page.getByRole('button', { name: '跳转行', exact: true })).toBeDisabled();
  await expect(input(page)).toHaveCount(0); await expect(edit).toBeDisabled();
  await expect(code).toBeFocused(); await expect(paragraph).toHaveAttribute('data-selected', 'true');
  await expect.poll(() => snapshot(page)).toEqual(before);

  await code.dispatchEvent('compositionend'); await expect(edit).toBeEnabled();
  await expect(input(page)).toHaveCount(0); await expect(code).toBeFocused();
  await expect(paragraph).toHaveAttribute('data-selected', 'true'); await expect.poll(() => snapshot(page)).toEqual(before);

  await edit.click(); await expect(input(page)).toBeFocused(); await expect(input(page)).toHaveValue(original);
  await input(page).fill(pending); await completeReading(page, 'button'); await expect(input(page)).toHaveCount(0);
  await expect(paragraph).toHaveText(pending);
  expect(await backup(page)).toBe(source.replace(original, '保留待提交😀 &amp; 月'));
});

for (const kind of ['changed', 'no-op'] as const) for (const action of ['button', 'ControlEnter', 'MetaEnter'] as const)
test(`${kind} reading completion via ${action} rejects same-task source composition without losing pending text or redo`, async ({ page }) => {
  const text = kind === 'changed' ? pending : original;
  await openWithRedo(page);
  await editReading(page, text);
  // Collapse the reading-selected source range before modelling a source IME.
  // A multi-line selection could itself be deleted by CodeMirror compositionstart.
  await page.locator('.cm-content').focus(); await page.keyboard.press('ArrowRight');
  await expect(page.getByLabel('源码选区统计', { exact: true })).toContainText('未选择源码');
  const complete = page.getByRole('button', { name: '完成编辑', exact: true });
  await expect(complete).toBeEnabled();
  const before = await snapshot(page);
  await page.locator('.cm-content').evaluate((element, action) => {
    const button = document.querySelector<HTMLButtonElement>('.edit-actions button.primary')!;
    if (button.disabled) throw new Error('Reading completion was not enabled before compositionstart');
    const textarea = document.querySelector<HTMLTextAreaElement>('#paragraph-text')!;
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    if (action === 'button') button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    else textarea.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Enter', code: 'Enter', ctrlKey: action === 'ControlEnter', metaKey: action === 'MetaEnter',
      isComposing: false, bubbles: true, cancelable: true,
    }));
  }, action);
  await expect.poll(() => snapshot(page)).toEqual(before);
  await page.locator('.cm-content').dispatchEvent('compositionend');
  await expect.poll(() => snapshot(page)).toEqual(before);
  expect(await backup(page)).toBe(source);

  // Prove the original redo branch remains executable. Its version changes
  // intentionally stale the preserved pending edit, even after undo restores bytes.
  await redo(page).click(); await ready(page, '分支改文'); expect(await backup(page)).toBe(branch);
  await undo(page).click(); await ready(page, '分支原文'); expect(await backup(page)).toBe(source);
  await expect(input(page)).toHaveValue(text);
  await expect(page.locator('#reading-edit-stale')).toContainText('编辑基准已过期');
  await expect(undo(page).locator('.history-count')).toHaveText('0'); await expect(redo(page).locator('.history-count')).toHaveText('1');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await editReading(page, text); await completeReading(page, action); await expect(input(page)).toHaveCount(0);
  if (kind === 'changed') {
    expect(await backup(page)).toBe(source.replace(original, '保留待提交😀 &amp; 月'));
    await expect(undo(page).locator('.history-count')).toHaveText('1'); await expect(redo(page).locator('.history-count')).toHaveText('0');
    await undo(page).click(); await ready(page, '分支原文'); expect(await backup(page)).toBe(source);
  } else {
    // A legitimate no-op closes editing without allocating history or dropping redo.
    expect(await backup(page)).toBe(source);
    await expect(undo(page).locator('.history-count')).toHaveText('0'); await expect(redo(page).locator('.history-count')).toHaveText('1');
    await redo(page).click(); await ready(page, '分支改文'); expect(await backup(page)).toBe(branch);
    await undo(page).click(); await ready(page, '分支原文'); expect(await backup(page)).toBe(source);
  }
  await expect(undo(page).locator('.history-count')).toHaveText('0'); await expect(redo(page).locator('.history-count')).toHaveText('1');
});
