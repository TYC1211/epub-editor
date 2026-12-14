import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { createFixture, paths } from '../fixtures/book';

const source = ['<?xml version="1.0" encoding="UTF-8"?>', '<!DOCTYPE html>',
  '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="zh-CN">',
  '<head><title>源码折叠</title><link rel="stylesheet" href="../Styles/book.css" /></head>', '<body id="start">',
  '<section id="a">', '  <p id="first">甲😀乙原文。</p>', '  <p>保留甲。</p>', '</section>',
  '<section id="b">', '  <p>乙😀丙原文。</p>', '  <p>保留乙。</p>', '</section>',
  '<p id="outside">外部文字😀末尾。</p>', '<img src="../Images/pixel.png" alt="测试图片" />', '</body></html>'].join('\r\n');
const css = 'body {\r\n  font-size: 18px;\r\n}\r\np {\r\n  color: rgb(45, 110, 70);\r\n}';
const expanded = (page: Page) => page.locator('.history-actions').getByRole('button', { name: '展开源码折叠', exact: true });
const action = (page: Page, name: string) => page.locator('.history-actions').getByRole('button', { name, exact: true });
const header = (page: Page, name: string) => page.locator('.header-actions').getByRole('button', { name, exact: true });
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
  page.on('console', message => { if (/Cannot update a component.*while rendering/.test(message.text())) failures.push(message.text()); });
});
test.afterEach(({ page }) => { expect(errors.get(page)).toEqual([]); });

async function count(page: Page, value: number) {
  await expect(expanded(page).locator('.history-count')).toHaveText(String(value));
  // Count real closed gutter markers, not CodeMirror's optional placeholder widget or hidden spacer.
  await expect(page.locator('.cm-foldGutter .cm-gutterElement:not(:first-child) span[title="Unfold line"]')).toHaveCount(value);
  if (!value) await expect(expanded(page)).toBeDisabled();
}
async function foldLine(page: Page, text: string) {
  const line = page.locator('.cm-line').filter({ hasText: text }).first(); await expect(line).toBeVisible();
  await line.scrollIntoViewIfNeeded();
  const markers = page.locator('.cm-foldGutter span[title="Fold line"]');
  const index = async () => {
    const box = await line.boundingBox();
    return markers.evaluateAll((elements, y) => elements.findIndex(element => {
      const rect = element.getBoundingClientRect(); return rect.top <= y && rect.bottom >= y;
    }), box!.y + box!.height / 2);
  };
  await expect.poll(index).toBeGreaterThanOrEqual(0); await markers.nth(await index()).click();
}
async function foldSections(page: Page) {
  await foldLine(page, '<section id="a">'); await foldLine(page, '<section id="b">'); await count(page, 2);
  await expect(page.locator('.cm-content')).not.toContainText('甲😀乙原文。');
  await expect(page.locator('.cm-content')).not.toContainText('乙😀丙原文。');
}
async function backup(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), action(page, '源码备份').click()]);
  return readFile((await download.path())!, 'utf8');
}
async function jump(page: Page, target: string) {
  await action(page, '跳转行').click(); await page.getByLabel('行号或行号:列号').fill(target);
  await page.getByRole('dialog', { name: '跳转到源码行', exact: true }).getByRole('button', { name: '跳转', exact: true }).click();
  // Arrow movement must wait for CodeMirror's scheduled visual measurements, not a fixed sleep.
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
async function ready(page: Page) {
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
}
async function importChapter(page: Page, value = source) {
  await page.goto('/'); await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'folds.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(value) });
  await ready(page); await count(page, 0); expect(await backup(page)).toBe(value);
}
async function history(page: Page, undo: number, redo: number) {
  await expect(action(page, '撤销').locator('.history-count')).toHaveText(String(undo));
  await expect(action(page, '重做').locator('.history-count')).toHaveText(String(redo));
}
async function importBook(page: Page, info: TestInfo) {
  const bytes = await createFixture({ [paths.one]: source, [paths.css]: css });
  await writeFile(info.outputPath('folds-input.epub'), bytes); await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'folds.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await ready(page); await count(page, 0); return bytes;
}
async function exportBook(page: Page, info: TestInfo, name: string, bytes: Uint8Array, changed = source) {
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  await expect(page.locator('.check-title')).toContainText('基础检查通过（不代替 EPUBCheck）');
  await page.getByRole('button', { name: '关闭检查', exact: true }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), header(page, '导出 EPUB').click()]);
  const path = info.outputPath(name); await download.saveAs(path);
  const before = await JSZip.loadAsync(bytes, { checkCRC32: true }), after = await JSZip.loadAsync(await readFile(path), { checkCRC32: true });
  expect(Object.keys(after.files).sort()).toEqual(Object.keys(before.files).sort());
  for (const [path, entry] of Object.entries(before.files)) {
    expect(Buffer.from(await after.file(path)!.async('uint8array'))).toEqual(Buffer.from(path === paths.one ? changed : await entry.async('uint8array')));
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
      await complete; return rows;
    } finally { db.close(); }
  });
}

test('unfolding two real gutter folds preserves CRLF/emoji source, nonempty selection, revision and a real redo branch', async ({ page }) => {
  await importChapter(page); await jump(page, '14:17'); await page.keyboard.insertText('新增');
  const changed = source.replace('>外部', '>新增外部'); expect(await backup(page)).toBe(changed); await history(page, 1, 0);
  await action(page, '撤销').click(); await ready(page); await history(page, 0, 1);
  await foldSections(page); await jump(page, '14:17'); await page.keyboard.press('Shift+ArrowRight');
  const position = await page.getByRole('button', { name: '源码光标位置' }).textContent(), footer = await page.locator('.pane-footer').textContent();
  await expanded(page).click(); await count(page, 0); await history(page, 0, 1);
  await expect(page.locator('.cm-content')).toContainText('甲😀乙原文。'); await expect(page.locator('.cm-content')).toContainText('乙😀丙原文。');
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(position!); await expect(page.locator('.pane-footer')).toHaveText(footer!);
  await expect(page.locator('.modified')).toHaveCount(0); expect(await backup(page)).toBe(source);
  await page.locator('.cm-content').focus(); await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe('外');
  await action(page, '重做').click(); await ready(page); expect(await backup(page)).toBe(changed); await history(page, 1, 0);
  await action(page, '撤销').click(); expect(await backup(page)).toBe(source); await history(page, 0, 1); await count(page, 0);
  await expect(reading(page).locator('#first')).toHaveText('甲😀乙原文。');
});

test('locating a multiline reading paragraph reveals the selected source and preserves unrelated folds', async ({ page }) => {
  const chapter = source.replace('<p id="first">甲😀乙原文。</p>', '<p id="first">\r\n    甲😀乙原文。\r\n  </p>');
  await importChapter(page, chapter);
  await jump(page, '16:17'); await page.keyboard.insertText('新增');
  await action(page, '撤销').click(); await ready(page); await history(page, 0, 1);

  await foldLine(page, '<p id="first">'); await foldLine(page, '<section id="b">'); await count(page, 2);
  await expect(page.locator('.cm-content')).not.toContainText('甲😀乙原文。');
  await reading(page).locator('#first').click();
  await page.getByRole('button', { name: '定位源码', exact: true }).click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.locator('.cm-line').filter({ hasText: '甲😀乙原文。' })).toBeInViewport();
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toContain('甲😀乙原文。');
  await count(page, 1); await expect(page.locator('.cm-content')).not.toContainText('乙😀丙原文。');
  await history(page, 0, 1); expect(await backup(page)).toBe(chapter);
});

test('unfold is current-file only across cached XHTML/CSS states, layout preferences and byte-identical full EPUB export', async ({ page }, info) => {
  const bytes = await importBook(page, info); await foldSections(page);
  await page.getByRole('button', { name: '自动换行', exact: true }).click(); await page.getByRole('button', { name: '显示空白', exact: true }).click();
  await page.getByLabel('源码字号').selectOption('130'); await count(page, 2); expect(await backup(page)).toBe(source);
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); await count(page, 0);
  await foldLine(page, 'body {'); await foldLine(page, 'p {'); await count(page, 2);
  await page.locator(`.book-files button[title="${paths.two}"]`).click(); await count(page, 0);
  await page.locator(`.book-files button[title="${paths.one}"]`).click(); await count(page, 2);
  await expanded(page).click(); await count(page, 0); await history(page, 0, 0); expect(await backup(page)).toBe(source);
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); await count(page, 2);
  await expanded(page).click(); await count(page, 0); expect(await backup(page)).toBe(css); await history(page, 0, 0);
  await page.locator(`.book-files button[title="${paths.one}"]`).click(); await ready(page); await count(page, 0);
  await expect(page.locator('.modified')).toHaveCount(0); await expect(page.locator('.cm-content')).not.toHaveClass(/cm-lineWrapping/);
  await exportBook(page, info, 'folds-unchanged.epub', bytes);
});

test('invalid current XML still unfolds stored ranges without claiming preview synchronization or discarding source history', async ({ page }) => {
  await importChapter(page); await foldSections(page); await jump(page, '16:8'); await page.keyboard.press('Shift+End'); await page.keyboard.press('Backspace');
  const invalid = source.replace('</html>', ''); await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible(); await count(page, 2);
  const footer = await page.locator('.pane-footer').textContent(); await expanded(page).click(); await count(page, 0);
  expect(await backup(page)).toBe(invalid); await history(page, 1, 0); await expect(page.locator('.pane-footer')).toHaveText(footer!);
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible(); await expect(page.locator('.sync-badge')).not.toHaveText('预览已同步');
  await action(page, '撤销').click(); await ready(page); expect(await backup(page)).toBe(source); await history(page, 0, 1);
});

test('composition, a modal and pending reading text suspend the control without consuming folds or edits', async ({ page }, info) => {
  await importBook(page, info); await foldSections(page);
  await page.locator('.cm-content').dispatchEvent('compositionstart'); await expect(expanded(page)).toBeDisabled();
  await expanded(page).dispatchEvent('click'); await count(page, 2); await page.locator('.cm-content').dispatchEvent('compositionend');
  await expect(expanded(page)).toBeEnabled(); await header(page, '书籍信息').click(); await expect(expanded(page)).toBeDisabled();
  await expanded(page).dispatchEvent('click'); await count(page, 2);
  await page.getByRole('dialog', { name: '书籍信息', exact: true }).getByRole('button', { name: '关闭信息', exact: true }).click();
  await reading(page).locator('#outside').click(); await page.locator('.reading-pane').getByRole('button', { name: '编辑文字', exact: true }).click();
  const input = page.getByLabel('编辑段落文字'); await input.fill('尚未提交的文字'); await expect(expanded(page)).toBeDisabled();
  await input.dispatchEvent('compositionstart'); await expanded(page).dispatchEvent('click'); await count(page, 2); await expect(input).toHaveValue('尚未提交的文字');
  await input.dispatchEvent('compositionend'); await page.locator('.inline-editor').getByRole('button', { name: '取消', exact: true }).click();
  await expect(expanded(page)).toBeEnabled(); await expanded(page).click(); await count(page, 0); expect(await backup(page)).toBe(source); await history(page, 0, 0);
});

test('saved origin/snapshot/version stay unchanged after unfolding and refresh restores text, not folds or modification history', async ({ page }, info) => {
  await page.clock.install(); const bytes = await importBook(page, info);
  await reading(page).locator('#outside').click(); await page.locator('.reading-pane').getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('保存后的外部文字😀。'); await page.locator('.inline-editor').getByRole('button', { name: '完成编辑', exact: true }).click(); await ready(page);
  const changed = source.replace('外部文字😀末尾。', '保存后的外部文字😀。'); expect(await backup(page)).toBe(changed); await foldSections(page);
  await page.locator('.draft-status-bar').getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.locator('.draft-status')).toHaveText('草稿已保存到本机'); const saved = await stored(page);
  expect(saved.map(rows => rows.length)).toEqual([1, 1, 1]);
  const footer = await page.locator('.pane-footer').textContent(); await expanded(page).click(); await count(page, 0); await page.clock.runFor(2000);
  expect(await stored(page)).toEqual(saved); await expect(page.locator('.pane-footer')).toHaveText(footer!); await history(page, 1, 0); expect(await backup(page)).toBe(changed);
  await foldSections(page); await page.reload();
  const panel = page.getByRole('dialog', { name: '本地草稿', exact: true }); await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: '恢复草稿', exact: true }).click(); await expect(panel).not.toBeVisible(); await ready(page); await count(page, 0); await history(page, 0, 0);
  expect(await backup(page)).toBe(changed); await exportBook(page, info, 'folds-restored-edited.epub', bytes, changed);
});

test('a failed deferred import preserves old folds, then a genuinely new independent XHTML resets them', async ({ page }, info) => {
  await importBook(page, info); await foldSections(page);
  await page.evaluate(() => {
    const original = File.prototype.arrayBuffer;
    (window as unknown as { rejectFoldImport: () => void }).rejectFoldImport = () => {};
    File.prototype.arrayBuffer = function () {
      if (this.name !== 'folds-fail.epub') return original.call(this);
      return new Promise<ArrayBuffer>((_, reject) => {
        (window as unknown as { rejectFoldImport: () => void }).rejectFoldImport = () => { File.prototype.arrayBuffer = original; reject(new Error('受控读取失败')); };
      });
    };
  });
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'folds-fail.epub', mimeType: 'application/epub+zip', buffer: Buffer.from('invalid') });
  await expect(expanded(page)).toBeDisabled(); await expanded(page).dispatchEvent('click'); await count(page, 2);
  await page.evaluate(() => (window as unknown as { rejectFoldImport: () => void }).rejectFoldImport());
  await expect(page.locator('.workspace-footer')).toContainText('受控读取失败'); await expect(expanded(page)).toBeEnabled(); expect(await backup(page)).toBe(source);
  const fresh = source.replace('源码折叠', '新项目源码');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'fresh.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(fresh) });
  await ready(page); await count(page, 0); await history(page, 0, 0); expect(await backup(page)).toBe(fresh);
});
