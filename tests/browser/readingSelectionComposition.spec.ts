import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { captureRenderWarnings } from './renderWarnings';

const source = ['<html xmlns="http://www.w3.org/1999/xhtml">', '<head><title>选择与组合输入</title></head>', '<body>',
  '  <h1 id="first">起始标题</h1>', '  <p id="caret">保留光标😀。</p>', '  <h2 id="last">目标标题</h2>',
  '  <p id="branch">分支原文</p>', '</body>', '</html>'].join('\n');
const branch = source.replace('分支原文', '分支改文');
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const undo = (page: Page) => page.getByRole('button', { name: '撤销', exact: true });
const redo = (page: Page) => page.getByRole('button', { name: '重做', exact: true });
const warnings = new WeakMap<Page, string[]>(), errors = new WeakMap<Page, string[]>();
type SelectionProbe = Window & { holdReadingSelection?: boolean; heldReadingSelection?: MessageEvent; composeOnReadingSelection?: string };
test.beforeEach(async ({ page }) => {
  warnings.set(page, await captureRenderWarnings(page));
  const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
  await page.addInitScript(() => {
    if (window !== window.parent) return;
    const state = window as SelectionProbe; state.holdReadingSelection = true;
    window.addEventListener('message', event => {
      if ((!state.holdReadingSelection && !state.composeOnReadingSelection) || event.origin !== 'null' || event.data?.type !== 'select') return;
      const frame = document.querySelector<HTMLIFrameElement>('.reading-frame');
      const channel = frame?.srcdoc.match(/nonce="([a-f0-9]{48})"/)?.[1];
      if (!frame || event.source !== frame.contentWindow || !channel || event.data.channel !== channel) return;
      if (state.composeOnReadingSelection === event.data.id) {
        state.composeOnReadingSelection = undefined;
        document.querySelector('#paragraph-text')!.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      } else if (state.holdReadingSelection) {
        state.heldReadingSelection = event; event.stopImmediatePropagation();
      }
    }, true);
  });
});
test.afterEach(async ({ page }, info) => {
  const captured = warnings.get(page)!;
  if (captured.length) await info.attach('preview-render-warnings', { body: captured.join('\n'), contentType: 'text/plain' });
  expect(captured).toEqual([]); expect(errors.get(page)).toEqual([]);
});
async function ready(page: Page, text = '分支原文') {
  await expect(reading(page).locator('#branch')).toHaveText(text);
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
}
async function backup(page: Page) {
  const code = page.getByRole('button', { name: '代码', exact: true });
  if (await code.isVisible()) await code.click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  return readFile((await download.path())!, 'utf8');
}
async function openWithRedo(page: Page) {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'selection.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await ready(page);
  const code = page.getByRole('button', { name: '代码', exact: true });
  if (await code.isVisible()) await code.click();
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(branch);
  await ready(page, '分支改文'); await undo(page).click(); await ready(page);
  expect(await backup(page)).toBe(source);
  await page.getByRole('button', { name: '章节大纲', exact: true }).click();
  await page.getByRole('button', { name: '跳转行', exact: true }).click();
  await page.getByLabel('行号或行号:列号').fill(`5:${source.split('\n')[4].indexOf('保留') + 2}`);
  await page.getByRole('button', { name: '跳转', exact: true }).click();
  await page.locator('.cm-content').focus();
  await expect(reading(page).locator('[data-selected]')).toHaveText('保留光标😀。');
  await expect(undo(page).locator('.history-count')).toHaveText('0');
  await expect(redo(page).locator('.history-count')).toHaveText('1');
}
async function snapshot(page: Page) {
  return {
    source: await page.locator('.cm-content').innerText(),
    cursor: await page.getByRole('button', { name: '源码光标位置' }).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    selectedText: await page.evaluate(() => window.getSelection()?.toString()),
    readingSelection: await reading(page).locator('[data-selected]').allTextContents(),
    view: await page.locator('.split-view').getAttribute('class'),
    undo: await undo(page).locator('.history-count').textContent(),
    redo: await redo(page).locator('.history-count').textContent(),
  };
}

for (const action of ['outline', 'preview', 'mobile outline'] as const)
test(`${action} selection rejects same-task source composition without moving the cursor or losing redo`, async ({ page }) => {
  if (action === 'mobile outline') await page.setViewportSize({ width: 390, height: 844 });
  await openWithRedo(page);
  const heading = page.getByRole('region', { name: '当前章节大纲' }).getByRole('button', { name: 'H2 目标标题', exact: true });
  await expect(heading).toBeEnabled();
  if (action === 'preview') {
    // Hold a real current-frame message before the application sees it, then
    // replay that native event in the source composition task without replacing
    // its WindowProxy, opaque origin or authenticated channel.
    await reading(page).locator('#last').click();
    await expect.poll(() => page.evaluate(() => !!(window as SelectionProbe).heldReadingSelection)).toBe(true);
    await page.locator('.cm-content').focus();
  }
  const before = await snapshot(page);
  await page.locator('.cm-content').evaluate((element, action) => {
    const button = document.querySelector<HTMLButtonElement>('.outline-panel button[aria-label="H2 目标标题"]')!;
    if (button.disabled) throw new Error('Outline heading was not enabled');
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    if (action === 'preview') {
      const state = window as SelectionProbe;
      const event = state.heldReadingSelection!;
      state.holdReadingSelection = false;
      window.dispatchEvent(event);
    } else button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }, action);
  await expect.poll(() => snapshot(page)).toEqual(before);
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.locator('.cm-content').dispatchEvent('compositionend');
  await expect.poll(() => snapshot(page)).toEqual(before);
  if (action === 'preview') await reading(page).locator('#last').click();
  else await heading.click();
  await expect(reading(page).locator('[data-selected]')).toHaveText('目标标题');
  await expect(page.getByLabel('源码选区统计', { exact: true })).not.toHaveText(before.selection!);
  expect(await backup(page)).toBe(source);
  await redo(page).click(); await ready(page, '分支改文'); expect(await backup(page)).toBe(branch);
  await undo(page).click(); await ready(page); expect(await backup(page)).toBe(source);
  await expect(undo(page).locator('.history-count')).toHaveText('0');
  await expect(redo(page).locator('.history-count')).toHaveText('1');
});

test('same-paragraph preview selection cannot move the source caret during reading composition', async ({ page }) => {
  await openWithRedo(page);
  const paragraph = reading(page).locator('#caret');
  const paragraphId = await paragraph.getAttribute('data-source-node');
  expect(paragraphId).toBeTruthy();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  const input = page.getByLabel('编辑段落文字'), pending = '尚未提交的中文😀文字';
  await input.fill(pending);
  const code = page.locator('.cm-content'), cursor = page.getByRole('button', { name: '源码光标位置' });
  await code.press('ControlOrMeta+End'); await expect(cursor).toHaveText('第 9 行 · 第 8 列');
  await input.focus();
  const complete = page.getByRole('button', { name: '完成编辑', exact: true });
  await expect(complete).toBeEnabled();
  const before = await snapshot(page);

  await page.evaluate(id => {
    const state = window as SelectionProbe;
    state.holdReadingSelection = false;
    state.composeOnReadingSelection = id;
  }, paragraphId!);
  // The native frame message starts composition in the capture listener,
  // then continues to the app's original listener without redispatch.
  await paragraph.evaluate((element: HTMLElement) => element.click());
  await expect(complete).toBeDisabled();
  await expect(cursor).toHaveText(before.cursor!);
  await expect.poll(() => snapshot(page)).toEqual(before);
  await expect(input).toBeFocused(); await expect(input).toHaveValue(pending);

  await input.dispatchEvent('compositionend'); await expect(complete).toBeEnabled();
  await expect.poll(() => snapshot(page)).toEqual(before);
  await expect(input).toBeFocused(); await expect(input).toHaveValue(pending);

  await paragraph.click();
  await expect(cursor).toContainText('第 5 行');
  await expect(page.getByLabel('源码选区统计', { exact: true })).toContainText('选区 ');
  await expect(paragraph).toHaveAttribute('data-selected', 'true');
  await expect(input).toHaveValue(pending);
});
