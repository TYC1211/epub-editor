import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import type { DraftOrigin, DraftRecord, DraftSummary } from '../../src/core/drafts';
import { chapterOne, createFixture, paths } from '../fixtures/book';

// Reuse the fixed selection fixture; this is not an additional book sample.
const source = chapterOne.replace('第一章的原始文字。', '甲😀乙原文。').replaceAll('\n', '\r\n');
const css = 'p {\r\n  color: rgb(45, 110, 70);\r\n}';
const action = (page: Page, name: string) => page.locator('.history-actions').getByRole('button', { name, exact: true });
const lineButton = (page: Page) => action(page, '选中当前行');
const summary = (page: Page) => page.getByLabel('源码选区统计', { exact: true });
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
  page.on('console', message => { if (/update listener:|Cannot update a component.*while rendering/.test(message.text())) failures.push(message.text()); });
});
test.afterEach(({ page }) => { expect(errors.get(page)).toEqual([]); });

async function selected(page: Page, units: number, lines: number, ranges = 1) {
  await expect(summary(page)).toHaveText((units ? `选区 ${units.toLocaleString()} UTF-16 · ${lines} 行` : '未选择源码') +
    (ranges > 1 ? ` · ${ranges}/${ranges} 范围选中` : ''));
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
async function jump(page: Page, position: string) {
  await action(page, '跳转行').click(); await page.getByLabel('行号或行号:列号').fill(position);
  await page.getByRole('dialog', { name: '跳转到源码行', exact: true }).getByRole('button', { name: '跳转', exact: true }).click();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
async function history(page: Page, undo: number, redo: number) {
  await expect(action(page, '撤销').locator('.history-count')).toHaveText(String(undo));
  await expect(action(page, '重做').locator('.history-count')).toHaveText(String(redo));
}
async function importChapter(page: Page, text = source) {
  await page.goto('/'); await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'line.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(text) });
  await selected(page, 0, 0); expect(await backup(page)).toBe(text);
}
async function importBook(page: Page, info: TestInfo) {
  const bytes = await createFixture({ [paths.one]: source, [paths.css]: css }); await writeFile(info.outputPath('line-selection-input.epub'), bytes);
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'line.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await ready(page); return bytes;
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
async function save(page: Page) {
  await page.locator('.draft-status-bar').getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.locator('.draft-status')).toHaveText('草稿已保存到本机');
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

test('one empty caret selects a full original source line including CRLF, focuses code and never counts the following line', async ({ page }) => {
  await importChapter(page); await ready(page); await jump(page, '2:4'); await expect(lineButton(page)).toBeEnabled();
  await lineButton(page).click(); await selected(page, '<!DOCTYPE html>\r\n'.length, 1);
  await expect(page.locator('.cm-content')).toBeFocused();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toContain('<!DOCTYPE html>');
  await expect(page.getByLabel('源码光标位置', { exact: true })).toHaveText('第 3 行 · 第 1 列');
  await expect(lineButton(page)).toBeDisabled(); const selectedText = await summary(page).textContent();
  await lineButton(page).dispatchEvent('click'); await expect(summary(page)).toHaveText(selectedText!);
  expect(await backup(page)).toBe(source); await history(page, 0, 0); await expect(page.locator('.pane-footer')).toContainText('v0');
  await expect(page.locator('.modified')).toHaveCount(0);
  await jump(page, '5:10'); await lineButton(page).click(); await selected(page, source.split('\r\n')[4].length, 1);
  expect(await backup(page)).toBe(source); await history(page, 0, 0);
});

test('an interior blank line selects its real CRLF while an empty final line or document has no selectable text', async ({ page }) => {
  const text = '<html xmlns="http://www.w3.org/1999/xhtml"><body>\r\n\r\n</body></html>\r\n';
  await importChapter(page, text); await ready(page); await jump(page, '2:1'); await lineButton(page).click(); await selected(page, 2, 1);
  await jump(page, '4:1'); await expect(lineButton(page)).toBeDisabled(); await lineButton(page).dispatchEvent('click'); await selected(page, 0, 0);
  expect(await backup(page)).toBe(text); await history(page, 0, 0);
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'empty-line.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from('') });
  await expect(page.locator('.breadcrumbs')).toContainText('empty-line.xhtml'); await expect(lineButton(page)).toBeDisabled();
  await lineButton(page).dispatchEvent('click'); await selected(page, 0, 0); expect(await backup(page)).toBe(''); await history(page, 0, 0);
});

test('selection survives display changes and existing folding without consuming a real redo branch', async ({ page }) => {
  await importChapter(page); await ready(page); await jump(page, '2:4'); await page.keyboard.insertText('新');
  const edited = source.replace('<!DOCTYPE html>', '<!D新OCTYPE html>');
  expect(await backup(page)).toBe(edited); await action(page, '撤销').click(); await ready(page); await history(page, 0, 1);
  await jump(page, '2:4'); await page.locator('.cm-foldGutter span[title="Fold line"]').first().click();
  await lineButton(page).click(); await selected(page, '<!DOCTYPE html>\r\n'.length, 1);
  await page.getByRole('button', { name: '自动换行', exact: true }).click(); await page.getByRole('button', { name: '显示空白', exact: true }).click();
  await page.getByLabel('源码字号').selectOption('150'); await selected(page, '<!DOCTYPE html>\r\n'.length, 1); await history(page, 0, 1);
  expect(await backup(page)).toBe(source); await action(page, '重做').click(); expect(await backup(page)).toBe(edited); await history(page, 1, 0);
  await action(page, '撤销').click(); expect(await backup(page)).toBe(source); await history(page, 0, 1);
});

test('cached XHTML and CSS selections stay independent, full EPUB bytes remain unchanged, and a new project recalculates availability', async ({ page }, info) => {
  const bytes = await importBook(page, info); await jump(page, '2:4'); await lineButton(page).click(); await selected(page, '<!DOCTYPE html>\r\n'.length, 1);
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); await jump(page, '2:3'); await lineButton(page).click();
  await selected(page, (css.split('\r\n')[1] + '\r\n').length, 1);
  await page.locator(`.book-files button[title="${paths.two}"]`).click(); await selected(page, 0, 0); await expect(lineButton(page)).toBeEnabled();
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); await expect(lineButton(page)).toBeDisabled();
  await selected(page, (css.split('\r\n')[1] + '\r\n').length, 1); expect(await backup(page)).toBe(css);
  await page.locator(`.book-files button[title="${paths.one}"]`).click(); await selected(page, '<!DOCTYPE html>\r\n'.length, 1); await ready(page);
  await history(page, 0, 0); await expect(page.locator('.modified')).toHaveCount(0); await exportBook(page, info, 'line-selection-unchanged.epub', bytes);
  const fresh = '<html xmlns="http://www.w3.org/1999/xhtml"><body><p>新项目😀</p></body></html>';
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'new-line.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(fresh) });
  await ready(page); await selected(page, 0, 0); await expect(lineButton(page)).toBeEnabled(); await lineButton(page).click();
  await selected(page, fresh.length, 1); expect(await backup(page)).toBe(fresh); await history(page, 0, 0);
});

test('the existing original ZIP and main selection draft fields restore without line metadata and only an explicit reading patch changes the export', async ({ page }, info) => {
  const bytes = await importBook(page, info), digest = createHash('sha256').update(bytes).digest('hex');
  await reading(page).locator('p.accent').click(); await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('甲😀乙新文。');
  await page.locator('.inline-editor').getByRole('button', { name: '完成编辑', exact: true }).click(); await ready(page);
  const edited = source.replace('甲😀乙原文。', '甲😀乙新文。'); await jump(page, '2:4'); await lineButton(page).click();
  await selected(page, '<!DOCTYPE html>\r\n'.length, 1); await history(page, 1, 0); await save(page);
  const saved = await stored(page), anchor = edited.indexOf('<!DOCTYPE html>'), head = anchor + '<!DOCTYPE html>\r\n'.length;
  expect(saved.origins).toEqual([{ id: `epub:${digest}`, sha256: digest }]); expect(saved.drafts).toHaveLength(1); expect(saved.heads).toHaveLength(1);
  expect(saved.drafts[0].snapshot).toMatchObject({ source: edited, changes: [[paths.one, edited]], codeSelection: { anchor, head }, pending: null });
  expect(Object.keys(saved.drafts[0].snapshot).sort()).toEqual(['activePath', 'source', 'changes', 'revision', 'lastChapter', 'mobileView', 'codeSelection', 'readingScroll', 'pending'].sort());
  await page.reload(); const panel = page.getByRole('dialog', { name: '本地草稿', exact: true }); await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: '恢复草稿', exact: true }).click(); await expect(panel).not.toBeVisible(); await ready(page);
  await selected(page, '<!DOCTYPE html>\r\n'.length, 1); await expect(lineButton(page)).toBeDisabled(); await history(page, 0, 0);
  expect(await backup(page)).toBe(edited); expect((await stored(page)).origins).toEqual(saved.origins);
  await exportBook(page, info, 'line-selection-restored-edited.epub', bytes, edited);
});

test('nonempty and multiple ranges, composition, reading edits, modal dialogs and held imports refuse programmatic line selection', async ({ page }) => {
  const text = '<html xmlns="http://www.w3.org/1999/xhtml">\r\n<body>\r\n<p>same 甲</p>\r\n<p>same 乙</p>\r\n</body></html>';
  await importChapter(page, text); await ready(page); await jump(page, '3:4');
  for (let index = 0; index < 4; index++) await page.keyboard.press('Shift+ArrowRight');
  await expect(lineButton(page)).toBeDisabled(); await lineButton(page).dispatchEvent('click'); await selected(page, 4, 1);
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+d');
  await selected(page, 8, 2, 2); await lineButton(page).dispatchEvent('click'); await selected(page, 8, 2, 2); expect(await backup(page)).toBe(text);
  await jump(page, '3:4'); await page.locator('.cm-content').dispatchEvent('compositionstart');
  await expect(lineButton(page)).toBeDisabled(); await lineButton(page).dispatchEvent('click'); await selected(page, 0, 0);
  await page.locator('.cm-content').dispatchEvent('compositionend'); await ready(page);
  await action(page, '跳转行').click(); await expect(lineButton(page)).toBeDisabled(); await lineButton(page).dispatchEvent('click');
  await page.keyboard.press('Escape'); await selected(page, 0, 0);
  await reading(page).getByText('same 甲', { exact: true }).click(); await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('未提交的候选'); await expect(lineButton(page)).toBeDisabled();
  const before = await summary(page).textContent(); await lineButton(page).dispatchEvent('click'); await expect(summary(page)).toHaveText(before!);
  await expect(page.getByLabel('编辑段落文字')).toHaveValue('未提交的候选'); expect(await backup(page)).toBe(text);
  await page.locator('.inline-editor').getByRole('button', { name: '取消', exact: true }).click(); await jump(page, '3:4'); await save(page);
  await page.evaluate(() => {
    const arrayBuffer = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      if (this.name === 'held-line.xhtml') {
        await new Promise<void>(resolve => { window.addEventListener('release-line-import', () => resolve(), { once: true }); document.documentElement.setAttribute('data-line-import-waiting', 'true'); });
        File.prototype.arrayBuffer = arrayBuffer;
      }
      return arrayBuffer.call(this);
    };
  });
  page.on('dialog', dialog => dialog.accept());
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'held-line.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from([0xff]) });
  await expect(page.locator('html')).toHaveAttribute('data-line-import-waiting', 'true'); await expect(lineButton(page)).toBeDisabled();
  await lineButton(page).dispatchEvent('click'); await selected(page, 0, 0);
  await page.evaluate(() => window.dispatchEvent(new Event('release-line-import'))); await expect(lineButton(page)).toBeEnabled();
  expect(await backup(page)).toBe(text); await history(page, 0, 0); await expect(page.locator('.pane-footer')).toContainText('v0');
});
