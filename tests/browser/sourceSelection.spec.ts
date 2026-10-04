import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import type { DraftOrigin, DraftRecord, DraftSummary } from '../../src/core/drafts';
import { chapterOne, createFixture, paths } from '../fixtures/book';

const source = chapterOne.replace('第一章的原始文字。', '甲😀乙原文。').replaceAll('\n', '\r\n');
const css = 'p {\r\n  color: rgb(45, 110, 70);\r\n}';
const action = (page: Page, name: string) => page.locator('.history-actions').getByRole('button', { name, exact: true });
const summary = (page: Page) => page.getByLabel('源码选区统计', { exact: true });
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
  page.on('console', message => { if (/update listener:|Cannot update a component.*while rendering/.test(message.text())) failures.push(message.text()); });
});
test.afterEach(({ page }) => { expect(errors.get(page)).toEqual([]); });

async function selected(page: Page, units: number, lines: number, ranges = 1, selectedRanges = ranges) {
  await expect(summary(page)).toHaveText((units ? `选区 ${units.toLocaleString()} UTF-16 · ${lines} 行` : '未选择源码') +
    (ranges > 1 ? ` · ${selectedRanges}/${ranges} 范围选中` : ''));
}
async function ready(page: Page) {
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
}
async function backup(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), action(page, '源码备份').click()]);
  return readFile((await download.path())!, 'utf8');
}
async function jump(page: Page, input: string) {
  await action(page, '跳转行').click(); await page.getByLabel('行号或行号:列号').fill(input);
  await page.getByRole('dialog', { name: '跳转到源码行', exact: true }).getByRole('button', { name: '跳转', exact: true }).click();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
function position(text: string, offset: number) {
  const prefix = text.slice(0, offset).split('\n'); return `${prefix.length}:${prefix.at(-1)!.length + 1}`;
}
async function all(page: Page) {
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a');
}
async function history(page: Page, undo: number, redo: number) {
  await expect(action(page, '撤销').locator('.history-count')).toHaveText(String(undo));
  await expect(action(page, '重做').locator('.history-count')).toHaveText(String(redo));
}
async function importChapter(page: Page, text: string) {
  await page.goto('/'); await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'selection.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(text) });
  await selected(page, 0, 0); expect(await backup(page)).toBe(text);
}
async function importBook(page: Page, info: TestInfo) {
  const bytes = await createFixture({ [paths.one]: source, [paths.css]: css }); await writeFile(info.outputPath('selection-input.epub'), bytes);
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'selection.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await ready(page); await selected(page, 0, 0); return bytes;
}
async function exportBook(page: Page, info: TestInfo, name: string, bytes: Uint8Array, text = source) {
  await page.getByRole('button', { name: '检查书籍', exact: true }).click(); await expect(page.locator('.check-title')).toContainText('基础检查通过（不代替 EPUBCheck）');
  await page.getByRole('button', { name: '关闭检查', exact: true }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.header-actions').getByRole('button', { name: '导出 EPUB', exact: true }).click()]);
  const file = info.outputPath(name); await download.saveAs(file);
  const before = await JSZip.loadAsync(bytes, { checkCRC32: true }), after = await JSZip.loadAsync(await readFile(file), { checkCRC32: true });
  expect(Object.keys(after.files).sort()).toEqual(Object.keys(before.files).sort());
  for (const [path, entry] of Object.entries(before.files)) {
    expect(Buffer.from(await after.file(path)!.async('uint8array'))).toEqual(Buffer.from(path === paths.one ? text : await entry.async('uint8array')));
  }
}
async function stored(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      const tx = db.transaction(['origins', 'drafts', 'heads'], 'readonly');
      const complete = new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error); });
      const rows = await Promise.all(['origins', 'drafts', 'heads'].map(name => new Promise<unknown[]>((resolve, reject) => {
        const request = tx.objectStore(name).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
      })));
      await complete;
      const origins = await Promise.all((rows[0] as DraftOrigin[]).map(async origin => ({ id: origin.id,
        sha256: [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(origin.bytes)))].map(byte => byte.toString(16).padStart(2, '0')).join('') })));
      return { origins, drafts: rows[1] as DraftRecord[], heads: rows[2] as DraftSummary[] };
    } finally { db.close(); }
  });
}

test('raw UTF-16 source including CRLF/emoji and tags is counted, while a range ending at the next line start does not include that line', async ({ page }) => {
  await importChapter(page, source); await ready(page); await all(page); await selected(page, source.length, 5);
  await expect(summary(page)).toHaveAttribute('title', /CRLF占2/); expect(await backup(page)).toBe(source); await history(page, 0, 0);
  await jump(page, '2:1'); await page.keyboard.press('Shift+ArrowDown');
  await selected(page, '<!DOCTYPE html>\r\n'.length, 1); expect(await backup(page)).toBe(source);
  await page.locator('.cm-content').focus(); await page.keyboard.press('ArrowRight'); await selected(page, 0, 0);
  await page.keyboard.press('Shift+ArrowUp'); await selected(page, '<!DOCTYPE html>\r\n'.length, 1);
  await page.keyboard.press('ArrowRight'); await selected(page, 0, 0); await history(page, 0, 0);
  await expect(page.locator('.modified')).toHaveCount(0); await expect(page.locator('.pane-footer')).toContainText('v0');
});

test('a two-unit emoji selection and real redo branch survive layout changes and existing source folding without source normalization', async ({ page }) => {
  await importChapter(page, source); await ready(page); await jump(page, position(source, source.indexOf('😀'))); await page.keyboard.press('Shift+ArrowRight'); await selected(page, 2, 1);
  await page.keyboard.insertText('😁'); expect(await backup(page)).toBe(source.replace('😀', '😁')); await action(page, '撤销').click(); await ready(page); await history(page, 0, 1);
  await jump(page, position(source, source.indexOf('😀'))); await page.keyboard.press('Shift+ArrowRight'); await selected(page, 2, 1);
  await page.getByRole('button', { name: '自动换行', exact: true }).click(); await page.getByRole('button', { name: '显示空白', exact: true }).click();
  await page.getByLabel('源码字号').selectOption('130'); await selected(page, 2, 1); await history(page, 0, 1);
  // Existing HTML fold at line 3 may hide the selection visually, but not in the immutable state.
  await page.locator('.cm-foldGutter span[title="Fold line"]').first().click();
  const unfold = action(page, '展开源码折叠'); await expect(unfold.locator('.history-count')).toHaveText('1'); await selected(page, 2, 1);
  await unfold.click(); await selected(page, 2, 1); await expect(unfold.locator('.history-count')).toHaveText('0');
  await page.locator('.cm-content').focus(); await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe('😀');
  expect(await backup(page)).toBe(source); await action(page, '重做').click(); expect(await backup(page)).toBe(source.replace('😀', '😁')); await history(page, 1, 0);
});

test('current and cached XHTML/CSS selections are recomputed per activation, never leak to a new project, and do not change full EPUB bytes', async ({ page }, info) => {
  const bytes = await importBook(page, info); await all(page); await selected(page, source.length, 5);
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); await selected(page, 0, 0); await all(page); await selected(page, css.length, 3);
  await page.locator(`.book-files button[title="${paths.two}"]`).click(); await selected(page, 0, 0);
  await page.locator(`.book-files button[title="${paths.one}"]`).click(); await selected(page, source.length, 5); expect(await backup(page)).toBe(source);
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); await selected(page, css.length, 3); expect(await backup(page)).toBe(css);
  await page.locator(`.book-files button[title="${paths.one}"]`).click(); await ready(page); await selected(page, source.length, 5); await history(page, 0, 0);
  await expect(page.locator('.modified')).toHaveCount(0); await exportBook(page, info, 'selection-unchanged.epub', bytes);
  const fresh = '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>新选区项目</title></head><body><p>新文字。</p></body></html>';
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'new-selection.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(fresh) });
  await ready(page); await selected(page, 0, 0); expect(await backup(page)).toBe(fresh); await history(page, 0, 0);
});

test('restored original draft keeps the existing source selection but stores no summary fields and exports only the explicit text patch', async ({ page }, info) => {
  const bytes = await importBook(page, info); await reading(page).locator('p.accent').click();
  await page.locator('.reading-pane').getByRole('button', { name: '编辑文字', exact: true }).click(); await page.getByLabel('编辑段落文字').fill('甲😀乙新文。');
  await page.locator('.inline-editor').getByRole('button', { name: '完成编辑', exact: true }).click(); await ready(page);
  const edited = source.replace('甲😀乙原文。', '甲😀乙新文。'); await all(page); await selected(page, edited.length, 5); await history(page, 1, 0);
  await page.locator('.draft-status-bar').getByRole('button', { name: '保存草稿', exact: true }).click(); await expect(page.locator('.draft-status')).toHaveText('草稿已保存到本机');
  const saved = await stored(page); expect(saved.origins).toEqual([{ id: `epub:${hash(bytes)}`, sha256: hash(bytes) }]); expect(saved.drafts).toHaveLength(1); expect(saved.heads).toHaveLength(1);
  expect(saved.drafts[0].snapshot).toMatchObject({ source: edited, changes: [[paths.one, edited]], codeSelection: { anchor: 0, head: edited.length }, pending: null });
  expect(Object.keys(saved.drafts[0].snapshot).sort()).toEqual(['activePath', 'source', 'changes', 'revision', 'lastChapter', 'mobileView', 'codeSelection', 'readingScroll', 'pending'].sort());
  await page.reload(); const panel = page.getByRole('dialog', { name: '本地草稿', exact: true }); await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: '恢复草稿', exact: true }).click(); await expect(panel).not.toBeVisible(); await ready(page);
  await selected(page, edited.length, 5); await history(page, 0, 0); expect(await backup(page)).toBe(edited); expect((await stored(page)).origins).toEqual(saved.origins);
  await exportBook(page, info, 'selection-restored-edited.epub', bytes, edited);
});

test('invalid XML and synthetic composition still show actual source selection, without claiming editing permission or losing the exact source', async ({ page }) => {
  const invalid = source.replace('</html>', ''); await importChapter(page, invalid); await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  await all(page); await selected(page, invalid.length, 5);
  // CodeMirror intentionally replaces a cross-line nonempty range when IME
  // begins. Simulate a single-line selection, not an input that deletes the book.
  await jump(page, position(invalid, invalid.indexOf('😀'))); await page.keyboard.press('Shift+ArrowRight'); await selected(page, 2, 1);
  await page.locator('.cm-content').dispatchEvent('compositionstart');
  await selected(page, 2, 1); await expect(action(page, '源码替换')).toBeDisabled();
  await page.locator('.cm-content').dispatchEvent('compositionend'); await selected(page, 2, 1); expect(await backup(page)).toBe(invalid);
  await history(page, 0, 0); await expect(page.locator('.sync-badge')).not.toHaveText('预览已同步');
});

test('real multiple selections aggregate units and distinct lines while single-range semantic edit controls remain unavailable', async ({ page }) => {
  const text = '<html xmlns="http://www.w3.org/1999/xhtml">\r\n<body>\r\n<p>same 甲</p>\r\n<p>same 乙</p>\r\n</body></html>';
  await importChapter(page, text); await ready(page); await jump(page, '3:4');
  for (let index = 0; index < 4; index++) await page.keyboard.press('Shift+ArrowRight');
  await selected(page, 4, 1); await page.keyboard.press('ControlOrMeta+d'); await selected(page, 8, 2, 2);
  await expect(page.getByRole('button', { name: '加粗', exact: true })).toBeDisabled(); await expect(action(page, '定位阅读')).toBeDisabled();
  expect(await backup(page)).toBe(text); await history(page, 0, 0); await all(page); await selected(page, text.length, 5);
  await expect(page.locator('.modified')).toHaveCount(0);
});
