import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { createZipNameBookFixture, createZipNameFixture, nameSource, plainCss, plainCssPath, prefixCss, prefixCssEdited, prefixCssPath } from '../fixtures/zipNameIdentity';
import { paths } from '../fixtures/book';

const action = (page: Page, name: string) => page.locator('.history-actions').getByRole('button', { name, exact: true });
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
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
async function backup(page: Page) {
  const [item] = await Promise.all([page.waitForEvent('download'), action(page, '源码备份').click()]); return readFile((await item.path())!, 'utf8');
}
async function jump(page: Page, value: string) {
  await action(page, '跳转行').click(); await page.getByLabel('行号或行号:列号').fill(value);
  await page.getByRole('dialog', { name: '跳转到源码行', exact: true }).getByRole('button', { name: '跳转', exact: true }).click();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
async function save(page: Page) {
  await page.locator('.draft-status-bar').getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.locator('.draft-status')).toHaveText('草稿已保存到本机');
}
async function originals(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      const rows = await new Promise<Array<{ id: string; bytes: Uint8Array }>>((resolve, reject) => {
        const request = db.transaction('origins', 'readonly').objectStore('origins').getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
      });
      return Promise.all(rows.map(async row => ({ id: row.id, sha256: [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(row.bytes)))].map(byte => byte.toString(16).padStart(2, '0')).join('') })));
    } finally { db.close(); }
  });
}
async function importBook(page: Page, info: TestInfo) {
  const input = await createZipNameBookFixture(); await writeFile(info.outputPath('zip-names-input.epub'), input);
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'names.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(input) });
  await expect(page.locator(`.book-files .file-item.active[title="${paths.one}"]`)).toBeVisible(); await ready(page);
  return input;
}
async function exportBook(page: Page, info: TestInfo, name: string, input: Uint8Array, changed = false) {
  await page.getByRole('button', { name: '检查书籍', exact: true }).click(); await expect(page.locator('.check-title')).toContainText('基础检查通过（不代替 EPUBCheck）');
  await page.getByRole('button', { name: '关闭检查', exact: true }).click();
  const [item] = await Promise.all([page.waitForEvent('download'), page.locator('.header-actions').getByRole('button', { name: '导出 EPUB', exact: true }).click()]);
  const output = info.outputPath(name); await item.saveAs(output);
  const before = await JSZip.loadAsync(input, { checkCRC32: true }), after = await JSZip.loadAsync(await readFile(output), { checkCRC32: true });
  expect(Object.keys(after.files).sort()).toEqual(Object.keys(before.files).sort()); expect(Object.keys(after.files)).toHaveLength(11);
  for (const [path, entry] of Object.entries(before.files)) expect(await after.file(path)!.async('uint8array')).toEqual(changed && path === prefixCssPath ? new TextEncoder().encode(prefixCssEdited) : await entry.async('uint8array'));
}

test('literal prefix and plain root CSS names stay distinct, escaped references preview correctly and the full export keeps every path and byte', async ({ page }, info) => {
  const input = await importBook(page, info); await expect(reading(page).locator('p.accent')).toHaveCSS('color', 'rgb(70, 80, 90)');
  await page.locator(`.book-files button[title="${plainCssPath}"]`).click(); expect(await backup(page)).toBe(plainCss); await history(page, 0, 0);
  await page.locator(`.book-files button[title="${prefixCssPath}"]`).click(); expect(await backup(page)).toBe(prefixCss); await history(page, 0, 0);
  await page.locator(`.book-files button[title="${paths.one}"]`).click(); await ready(page); expect(await backup(page)).toBe(nameSource);
  await expect(page.locator('.modified')).toHaveCount(0); await exportBook(page, info, 'zip-names-unchanged.epub', input);
});

test('an explicit prefix-name CSS patch and original ZIP identity restore through the existing draft without changing its plain-name sibling', async ({ page }, info) => {
  const input = await importBook(page, info); await page.locator(`.book-files button[title="${prefixCssPath}"]`).click();
  await jump(page, `1:${prefixCss.indexOf('90') + 1}`); await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.insertText('91'); await ready(page);
  expect(await backup(page)).toBe(prefixCssEdited); await history(page, 1, 0); await save(page);
  const digest = createHash('sha256').update(input).digest('hex'); expect(await originals(page)).toEqual([{ id: `epub:${digest}`, sha256: digest }]);
  await page.reload(); const panel = page.getByRole('dialog', { name: '本地草稿', exact: true }); await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: '恢复草稿', exact: true }).click(); await expect(panel).not.toBeVisible(); await ready(page);
  expect(await backup(page)).toBe(prefixCssEdited); await history(page, 0, 0);
  await page.locator(`.book-files button[title="${plainCssPath}"]`).click(); expect(await backup(page)).toBe(plainCss);
  await page.locator(`.book-files button[title="${paths.one}"]`).click(); await ready(page); await expect(reading(page).locator('p.accent')).toHaveCSS('color', 'rgb(70, 80, 91)');
  expect(await originals(page)).toEqual([{ id: `epub:${digest}`, sha256: digest }]); await exportBook(page, info, 'zip-names-edited.epub', input, true);
});

test('both directions of real local and central name mismatch refuse replacement and retain the old book source redo branch and original draft bytes', async ({ page }, info) => {
  const input = await importBook(page, info), zip = await JSZip.loadAsync(input), entries = await Promise.all(Object.entries(zip.files).map(async ([central, entry]) => ({ central, contents: await entry.async('uint8array') })));
  await reading(page).locator('p.accent').click(); await page.locator('.reading-pane').getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('甲😀乙新文。'); await page.locator('.inline-editor').getByRole('button', { name: '完成编辑', exact: true }).click(); await ready(page);
  await action(page, '撤销').click(); await ready(page); await history(page, 0, 1); await save(page);
  const saved = await originals(page); page.on('dialog', dialog => dialog.accept());
  for (const [central, local] of [[plainCssPath, prefixCssPath], [prefixCssPath, plainCssPath]]) {
    // Replace the prior notice through a pure UI positioning action, so the
    // second direction cannot pass against the first rejection's stale text.
    await jump(page, '1:1'); await expect(page.locator('.workspace-footer [role="status"]')).toContainText('已定位第 1 行');
    const invalid = createZipNameFixture(entries.map(entry => entry.central === central ? { ...entry, local } : entry));
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'mismatch.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(invalid) });
    await expect(page.locator('.workspace-footer [role="status"]')).toContainText('ZIP 本地文件头与目录不一致');
    expect(await backup(page)).toBe(nameSource); await history(page, 0, 1); await expect(page.locator('.modified')).toHaveCount(0);
    expect(await originals(page)).toEqual(saved);
  }
  await action(page, '重做').click(); await ready(page); await history(page, 1, 0); expect(await backup(page)).toBe(nameSource.replace('甲😀乙原文。', '甲😀乙新文。'));
});
