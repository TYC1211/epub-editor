import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import type { DraftOrigin, DraftRecord, DraftSummary } from '../../src/core/drafts';
import { chapterOne, createFixture, paths } from '../fixtures/book';

const source = chapterOne.replace('第一章的原始文字。', '甲😀乙原文。').replaceAll('\n', '\r\n');
const css = 'p {\r\n  color: rgb(45, 110, 70);\r\n}';
const marked = (text: string) => Buffer.from('\uFEFF' + text);
const action = (page: Page, name: string) => page.locator('.history-actions').getByRole('button', { name, exact: true });
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
  page.on('console', message => { if (/update listener:|Cannot update a component.*while rendering/.test(message.text())) failures.push(message.text()); });
});
test.afterEach(({ page }) => { expect(errors.get(page)).toEqual([]); });

async function ready(page: Page) {
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
}
async function history(page: Page, undo: number, redo: number) {
  await expect(action(page, '撤销').locator('.history-count')).toHaveText(String(undo));
  await expect(action(page, '重做').locator('.history-count')).toHaveText(String(redo));
}
async function download(page: Page, button: ReturnType<Page['getByRole']>, info?: TestInfo, name?: string) {
  const [item] = await Promise.all([page.waitForEvent('download'), button.click()]);
  if (info && name) await item.saveAs(info.outputPath(name));
  return readFile((await item.path())!);
}
async function backup(page: Page, info?: TestInfo, name?: string) {
  return download(page, action(page, '源码备份'), info, name);
}
async function jump(page: Page, value: string) {
  await action(page, '跳转行').click(); await page.getByLabel('行号或行号:列号').fill(value);
  await page.getByRole('dialog', { name: '跳转到源码行', exact: true }).getByRole('button', { name: '跳转', exact: true }).click();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
function position(text: string, offset: number) {
  const prefix = text.slice(0, offset).split('\n'); return `${prefix.length}:${prefix.at(-1)!.length + 1}`;
}
async function save(page: Page) {
  await page.locator('.draft-status-bar').getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.locator('.draft-status')).toHaveText('草稿已保存到本机');
}
async function restore(page: Page) {
  const panel = page.getByRole('dialog', { name: '本地草稿', exact: true }); await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: '恢复草稿', exact: true }).first().click(); await expect(panel).not.toBeVisible(); await ready(page);
}
async function stored(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      const tx = db.transaction(['origins', 'drafts', 'heads'], 'readonly');
      const done = new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error); });
      const rows = await Promise.all(['origins', 'drafts', 'heads'].map(name => new Promise<unknown[]>((resolve, reject) => {
        const request = tx.objectStore(name).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
      })));
      await done;
      const origins = await Promise.all((rows[0] as DraftOrigin[]).map(async origin => ({ id: origin.id,
        sha256: [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(origin.bytes)))].map(byte => byte.toString(16).padStart(2, '0')).join('') })));
      return { origins, drafts: rows[1] as DraftRecord[], heads: rows[2] as DraftSummary[] };
    } finally { db.close(); }
  });
}
async function importBook(page: Page, info: TestInfo) {
  const input = await createFixture({ [paths.one]: marked(source), [paths.css]: marked(css) }); await writeFile(info.outputPath('bom-input.epub'), input);
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'bom.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(input) });
  await ready(page); return input;
}
async function exportBook(page: Page, info: TestInfo, name: string, input: Uint8Array, changes: Record<string, Uint8Array> = {}) {
  await page.getByRole('button', { name: '检查书籍', exact: true }).click(); await expect(page.locator('.check-title')).toContainText('基础检查通过（不代替 EPUBCheck）');
  await page.getByRole('button', { name: '关闭检查', exact: true }).click();
  const output = await download(page, page.locator('.header-actions').getByRole('button', { name: '导出 EPUB', exact: true }), info, name);
  const before = await JSZip.loadAsync(input, { checkCRC32: true }), after = await JSZip.loadAsync(output, { checkCRC32: true });
  expect(Object.keys(after.files).sort()).toEqual(Object.keys(before.files).sort());
  for (const [path, entry] of Object.entries(before.files)) expect(Buffer.from(await after.file(path)!.async('uint8array'))).toEqual(Buffer.from(changes[path] ?? await entry.async('uint8array')));
  return output;
}

test('standalone marked XHTML keeps the preamble through reading patch, real undo redo and decoded draft restore', async ({ page }, info) => {
  await writeFile(info.outputPath('bom-standalone-input.xhtml'), marked(source));
  await page.goto('/'); await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'bom.xhtml', mimeType: 'application/xhtml+xml', buffer: marked(source) }); await ready(page);
  expect(await backup(page)).toEqual(marked(source));
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a');
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${source.length} UTF-16 · 5 行`);
  await reading(page).locator('p.accent').click(); await page.locator('.reading-pane').getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('甲😀乙新文。'); await page.locator('.inline-editor').getByRole('button', { name: '完成编辑', exact: true }).click(); await ready(page);
  const edited = source.replace('甲😀乙原文。', '甲😀乙新文。'); expect(await backup(page)).toEqual(marked(edited)); await history(page, 1, 0);
  await action(page, '撤销').click(); await ready(page); expect(await backup(page)).toEqual(marked(source)); await history(page, 0, 1);
  await action(page, '重做').click(); await ready(page); await jump(page, position(edited, edited.indexOf('😀')));
  await page.keyboard.press('Shift+ArrowRight'); await save(page);
  const saved = await stored(page), offset = edited.indexOf('😀');
  expect(saved.origins).toEqual([{ id: `xhtml:${hash(marked(source))}`, sha256: hash(marked(source)) }]);
  expect(saved.drafts[0].schema).toBe(1); expect(saved.drafts[0].snapshot).toMatchObject({ source: edited, changes: [], codeSelection: { anchor: offset, head: offset + 2 } });
  await page.reload(); await restore(page); await history(page, 0, 0);
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText('选区 2 UTF-16 · 1 行');
  expect(await backup(page, info, 'bom-standalone-backup.xhtml')).toEqual(marked(edited));
  expect(await download(page, page.locator('.header-actions').getByRole('button', { name: '下载 XHTML', exact: true }), info, 'bom-standalone-edited.xhtml')).toEqual(marked(edited));
  expect((await stored(page)).origins).toEqual(saved.origins);
});

test('marked EPUB unchanged XHTML CSS and other resources retain every original byte without a source BOM character', async ({ page }, info) => {
  const input = await importBook(page, info); expect(await backup(page)).toEqual(marked(source));
  await jump(page, '1:1'); await action(page, '选中当前行').click();
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${source.split('\r\n')[0].length + 2} UTF-16 · 1 行`);
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); expect(await backup(page)).toEqual(marked(css));
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a');
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${css.length} UTF-16 · 3 行`);
  await page.locator(`.book-files button[title="${paths.two}"]`).click(); await ready(page);
  expect((await backup(page)).subarray(0, 3)).not.toEqual(Buffer.from([0xef, 0xbb, 0xbf]));
  await page.locator(`.book-files button[title="${paths.one}"]`).click(); await ready(page); await history(page, 0, 0);
  await expect(page.locator('.modified')).toHaveCount(0); await exportBook(page, info, 'bom-unchanged.epub', input);
});

test('a legacy decoded pending EPUB draft retains source offsets and only an explicit reading commit changes its full export', async ({ page }, info) => {
  const input = await importBook(page, info); await reading(page).locator('p.accent').click();
  await page.locator('.reading-pane').getByRole('button', { name: '编辑文字', exact: true }).click(); await page.getByLabel('编辑段落文字').fill('甲😀乙新文。');
  expect(await download(page, page.getByRole('button', { name: '备份文字', exact: true }))).toEqual(Buffer.from('甲😀乙新文。'));
  expect(await backup(page)).toEqual(marked(source)); await save(page);
  const pending = await stored(page); expect(pending.drafts[0].snapshot).toMatchObject({ source, changes: [], pending: { baseSource: source, baseRevision: 0, text: '甲😀乙新文。' } });
  expect(pending.origins).toEqual([{ id: `epub:${hash(input)}`, sha256: hash(input) }]);
  await page.reload(); await restore(page); await expect(page.getByLabel('编辑段落文字')).toHaveValue('甲😀乙新文。'); await history(page, 0, 0);
  await page.locator('.inline-editor').getByRole('button', { name: '完成编辑', exact: true }).click(); await ready(page);
  const edited = source.replace('甲😀乙原文。', '甲😀乙新文。'); expect(await backup(page)).toEqual(marked(edited)); await history(page, 1, 0);
  await jump(page, '2:1'); await action(page, '选中当前行').click(); await save(page);
  const saved = await stored(page); expect(saved.drafts[0].schema).toBe(1);
  expect(saved.drafts[0].snapshot).toMatchObject({ source: edited, changes: [[paths.one, edited]], codeSelection: { anchor: edited.indexOf('<!DOCTYPE html>'), head: edited.indexOf('<!DOCTYPE html>') + 17 }, pending: null });
  expect(Object.keys(saved.drafts[0].snapshot).sort()).toEqual(['activePath', 'source', 'changes', 'revision', 'lastChapter', 'mobileView', 'codeSelection', 'readingScroll', 'pending'].sort());
  await page.reload(); await restore(page); await history(page, 0, 0); expect(await backup(page)).toEqual(marked(edited));
  expect((await stored(page)).origins).toEqual(pending.origins);
  await exportBook(page, info, 'bom-restored-edited.epub', input, { [paths.one]: marked(edited) });
});

test('marked CSS edited with real source input keeps its preamble through undo redo, saved draft and complete export', async ({ page }, info) => {
  const input = await importBook(page, info); await page.locator(`.book-files button[title="${paths.css}"]`).click(); await jump(page, position(css, css.indexOf('70')));
  await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.insertText('71'); await ready(page);
  const edited = css.replace('70', '71'); expect(await backup(page)).toEqual(marked(edited)); await history(page, 1, 0);
  await action(page, '撤销').click(); await ready(page); expect(await backup(page)).toEqual(marked(css)); await history(page, 0, 1);
  await action(page, '重做').click(); await ready(page); expect(await backup(page)).toEqual(marked(edited)); await save(page);
  const saved = await stored(page); expect(saved.drafts[0].snapshot).toMatchObject({ activePath: paths.css, source: edited, changes: [[paths.css, edited]] });
  await page.reload(); await restore(page); await history(page, 0, 0); expect(await backup(page)).toEqual(marked(edited));
  await page.locator(`.book-files button[title="${paths.one}"]`).click(); await ready(page); expect(await backup(page)).toEqual(marked(source));
  await exportBook(page, info, 'bom-css-edited.epub', input, { [paths.css]: marked(edited) });
});

test('invalid marked source backup preserves its preamble but a new unmarked project does not inherit it', async ({ page }, info) => {
  const invalid = source.replace('</html>', ''); await writeFile(info.outputPath('bom-invalid-input.xhtml'), marked(invalid));
  await page.goto('/'); await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'invalid-bom.xhtml', mimeType: 'application/xhtml+xml', buffer: marked(invalid) });
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  expect(await backup(page, info, 'bom-invalid-backup.xhtml')).toEqual(marked(invalid)); await history(page, 0, 0);
  await expect(page.locator('.header-actions').getByRole('button', { name: '下载 XHTML', exact: true })).toBeDisabled();
  // Native whole-block insertText normalizes CRLF in Chromium/Firefox. Change
  // only the terminal caret so unrelated original bytes remain untouched.
  await jump(page, position(invalid, invalid.length)); await page.keyboard.insertText('尾😀');
  expect(await backup(page)).toEqual(marked(invalid + '尾😀')); await action(page, '撤销').click(); expect(await backup(page)).toEqual(marked(invalid));
  await save(page); page.on('dialog', dialog => dialog.accept());
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'plain.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) }); await ready(page);
  expect(await backup(page)).toEqual(Buffer.from(source)); await history(page, 0, 0);
  expect(await download(page, page.locator('.header-actions').getByRole('button', { name: '下载 XHTML', exact: true }))).toEqual(Buffer.from(source));
});

test('a failed original identity still preserves the marked candidate when downloading or backing up in memory', async ({ page }) => {
  await page.addInitScript((expected: number[]) => {
    const digest = SubtleCrypto.prototype.digest;
    SubtleCrypto.prototype.digest = function (algorithm, data) {
      const name = typeof algorithm === 'string' ? algorithm : algorithm.name;
      const bytes = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data);
      // Do not reject Dexie's unrelated SHA-512 startup probe or other files.
      if (name.toUpperCase() === 'SHA-256' && bytes.length === expected.length && expected.every((byte, index) => byte === bytes[index])) {
        return Promise.reject(new Error('controlled BOM identity failure'));
      }
      return digest.call(this, algorithm, data);
    };
  }, [...marked(source)]);
  await page.goto('/'); await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'candidate-bom.xhtml', mimeType: 'application/xhtml+xml', buffer: marked(source) }); await ready(page);
  await expect(page.locator('.draft-status')).toHaveText('草稿未保存'); expect(await backup(page)).toEqual(marked(source));
  await reading(page).locator('p.accent').click(); await page.locator('.reading-pane').getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('甲😀乙新文。'); await page.locator('.inline-editor').getByRole('button', { name: '完成编辑', exact: true }).click(); await ready(page);
  const edited = source.replace('甲😀乙原文。', '甲😀乙新文。'); expect(await backup(page)).toEqual(marked(edited)); await history(page, 1, 0);
  expect(await download(page, page.locator('.header-actions').getByRole('button', { name: '下载 XHTML', exact: true }))).toEqual(marked(edited));
});
