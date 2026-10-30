import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { sample } from '../../src/sample';
import { chapterOne, createFixture, paths } from '../fixtures/book';
import { captureRenderWarnings } from './renderWarnings';

const standalone = sample.replaceAll('\n', '\r\n'), chapter = chapterOne.replaceAll('\n', '\r\n');
const css = 'p {\r\n  color: rgb(45, 110, 70);\r\n}\r\n';
const marked = (text: string) => Buffer.from('\uFEFF' + text);
const source = (page: Page) => page.locator('.cm-content');
const history = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).locator('.history-count');
const backup = (page: Page) => page.getByRole('button', { name: '源码备份', exact: true });
const validated = (page: Page, book: boolean) => page.locator('.header-actions').getByRole('button', { name: book ? '导出 EPUB' : '下载 XHTML', exact: true });
const warnings = new WeakMap<Page, string[]>(), errors = new WeakMap<Page, string[]>();
type OutputWindow = Window & { outputAttempts?: string[] };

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

async function ready(page: Page) {
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
}
async function frames(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
async function download(page: Page, button: Locator, info: TestInfo, name: string) {
  const [item] = await Promise.all([page.waitForEvent('download'), button.click()]);
  await item.saveAs(info.outputPath(name)); return readFile((await item.path())!);
}
async function openWithRedo(page: Page, info: TestInfo, kind: 'standalone' | 'epub-xhtml' | 'epub-css') {
  await page.goto('/');
  let input: Uint8Array | null = null;
  const text = kind === 'standalone' ? standalone : kind === 'epub-css' ? css : chapter;
  if (kind === 'standalone') {
    await writeFile(info.outputPath('input.xhtml'), marked(text));
    await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'output.xhtml', mimeType: 'application/xhtml+xml', buffer: marked(text) });
    await expect(page.locator('.breadcrumbs strong')).toHaveText('output.xhtml');
  } else {
    input = await createFixture({ [paths.one]: marked(chapter), [paths.css]: marked(css) });
    await writeFile(info.outputPath('input.epub'), input);
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'output.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(input) });
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one); await ready(page);
    if (kind === 'epub-css') await page.locator(`.book-files button[title="${paths.css}"]`).click();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(kind === 'epub-css' ? paths.css : paths.one);
  }
  await ready(page); await source(page).focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(' ');
  await expect(history(page, '撤销')).toHaveText('1'); await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(history(page, '重做')).toHaveText('1'); await ready(page);
  expect(await download(page, backup(page), info, 'before-source.txt')).toEqual(marked(text));
  await source(page).focus(); await page.keyboard.press('ControlOrMeta+End');
  return { input, text };
}
async function snapshot(page: Page) {
  return {
    source: await source(page).innerText(), path: await page.locator('.breadcrumbs strong').textContent(),
    cursor: await page.getByRole('button', { name: '源码光标位置' }).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    undo: await history(page, '撤销').textContent(), redo: await history(page, '重做').textContent(),
    view: await page.locator('.split-view').getAttribute('class'), notice: await page.locator('.workspace-footer [role="status"]').textContent(),
    checks: await page.locator('.check-panel').allTextContents(), busy: await page.locator('.prototype-label').textContent(),
  };
}
async function sameBook(before: Uint8Array, after: Uint8Array) {
  const original = await JSZip.loadAsync(before, { checkCRC32: true }), exported = await JSZip.loadAsync(after, { checkCRC32: true });
  expect(Object.keys(exported.files).sort()).toEqual(Object.keys(original.files).sort());
  for (const [name, entry] of Object.entries(original.files)) {
    expect(Buffer.from(await exported.file(name)!.async('uint8array')), name).toEqual(Buffer.from(await entry.async('uint8array')));
  }
}
async function verifyRedo(page: Page, info: TestInfo, text: string) {
  await page.getByRole('button', { name: '重做', exact: true }).click(); await ready(page);
  expect(await download(page, backup(page), info, 'redo-source.txt')).toEqual(marked(text + ' '));
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await ready(page);
  expect(await download(page, backup(page), info, 'undo-source.txt')).toEqual(marked(text));
  await expect(history(page, '撤销')).toHaveText('0'); await expect(history(page, '重做')).toHaveText('1');
}

for (const kind of ['standalone', 'epub-xhtml', 'epub-css'] as const) for (const output of ['validated', 'backup'] as const)
test(`${kind}-${output} rejects same-task source composition without producing output or changing editor state`, async ({ page }, info) => {
  const { input, text } = await openWithRedo(page, info, kind), book = kind !== 'standalone';
  const button = output === 'validated' ? validated(page, book) : backup(page);
  const downloaded: string[] = []; page.on('download', item => downloaded.push(item.suggestedFilename()));
  await page.evaluate(() => {
    const attempts: string[] = []; (window as OutputWindow).outputAttempts = attempts;
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function(this: HTMLAnchorElement) { if (this.download) attempts.push(this.download); return click.call(this); };
  });
  await source(page).focus(); await expect(button).toBeEnabled(); const before = await snapshot(page);
  await source(page).evaluate((element, { output, book }) => {
    const label = output === 'backup' ? '源码备份' : book ? '导出 EPUB' : '下载 XHTML';
    const scope = document.querySelector(output === 'backup' ? '.history-actions' : '.header-actions')!;
    const button = [...scope.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent?.trim().startsWith(label));
    if (!button || button.disabled) throw new Error('Output button was not enabled before composition');
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }, { output, book });
  await frames(page);
  expect(await page.evaluate(() => (window as OutputWindow).outputAttempts)).toEqual([]); expect(downloaded).toEqual([]);
  await expect.poll(() => snapshot(page)).toEqual(before); await expect(source(page)).toBeFocused(); await expect(button).toBeDisabled();
  await source(page).dispatchEvent('compositionend'); await ready(page); await frames(page);
  expect(await page.evaluate(() => (window as OutputWindow).outputAttempts)).toEqual([]); expect(downloaded).toEqual([]);
  expect(await snapshot(page)).toEqual(before);
  const bytes = await download(page, button, info, book && output === 'validated' ? 'normal-output.epub' : 'normal-output.txt');
  if (book && output === 'validated') await sameBook(input!, bytes);
  else expect(bytes).toEqual(marked(text));
  expect(await page.evaluate(() => (window as OutputWindow).outputAttempts!.length)).toBe(1); expect(downloaded).toHaveLength(1);
  await verifyRedo(page, info, text);
});

test('query composition still permits a normal XHTML output without changing the query or source history', async ({ page }, info) => {
  const { text } = await openWithRedo(page, info, 'standalone');
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  const query = page.getByLabel('搜索内容', { exact: true }); await query.fill('一个词');
  await expect(page.locator('.search-results button')).toHaveCount(1); await query.focus();
  const before = await snapshot(page);
  const [item] = await Promise.all([page.waitForEvent('download'), query.evaluate(element => {
    const button = [...document.querySelectorAll<HTMLButtonElement>('.header-actions button')].find(button => button.textContent?.trim().startsWith('下载 XHTML'));
    if (!button || button.disabled) throw new Error('XHTML output was not enabled');
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  })]);
  await item.saveAs(info.outputPath('query-output.xhtml')); expect(await readFile((await item.path())!)).toEqual(marked(text));
  await expect(query).toHaveValue('一个词'); await expect(query).toBeFocused(); await expect(page.locator('.search-results button')).toHaveCount(1);
  const after = await snapshot(page); expect({ ...after, notice: before.notice }).toEqual(before);
  await query.dispatchEvent('compositionend'); await page.getByRole('button', { name: '关闭搜索', exact: true }).click();
  await verifyRedo(page, info, text);
});
