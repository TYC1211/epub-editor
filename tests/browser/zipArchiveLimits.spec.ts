import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import type { DraftOrigin, DraftRecord, DraftSummary } from '../../src/core/drafts';
import { createFixture, paths } from '../fixtures/book';
import { archiveAssetPaths, archiveEditedText, archiveOriginalText, archiveOversizeExportText, archiveSource, createZipArchiveFixture, zipArchiveByteLimit } from '../fixtures/zipArchiveLimits';

// Keep whole-package checks outside the small reading preview and real draft UI.
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const header = (page: Page, name: string) => page.locator('.header-actions').getByRole('button', { name, exact: true });
const sourceButton = (page: Page, name: string) => page.locator('.history-actions').getByRole('button', { name, exact: true });
const hash = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
const failures = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = []; failures.set(page, errors);
  page.on('pageerror', failure => errors.push(failure.stack ?? failure.message));
  page.on('console', message => { if (/Cannot update a component.*while rendering/.test(message.text())) errors.push(message.text()); });
});
test.afterEach(({ page }) => { expect(failures.get(page)).toEqual([]); });

async function ready(page: Page, text: string) {
  await expect(page.locator(`.book-files button.file-item.active[title="${paths.one}"]`)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await expect(reading(page).locator('#zip-archive')).toHaveText(text);
}
async function backup(page: Page, source: string) {
  const [download] = await Promise.all([page.waitForEvent('download'), sourceButton(page, '源码备份').click()]);
  expect(await readFile((await download.path())!, 'utf8')).toBe(source);
}
async function filename(page: Page, name: string) {
  await header(page, '书籍信息').click(); const panel = page.getByRole('dialog', { name: '书籍信息', exact: true });
  await expect(panel.locator('.book-info-list > div').first().locator('dd')).toHaveText(name);
  await panel.getByRole('button', { name: '关闭信息', exact: true }).click();
}
async function editText(page: Page, text: string) {
  await reading(page).locator('#zip-archive').click(); await page.locator('.reading-pane').getByRole('button', { name: '编辑文字', exact: true }).click();
  const panel = page.locator('.inline-editor'); await panel.getByLabel('编辑段落文字').fill(text);
  await panel.getByRole('button', { name: '完成编辑', exact: true }).click(); await ready(page, text);
}
async function history(page: Page, undo: number, redo: number) {
  for (const [name, count] of [['撤销', undo], ['重做', redo]] as const) {
    const button = sourceButton(page, name); await expect(button.locator('.history-count')).toHaveText(String(count));
    if (count) await expect(button).toBeEnabled(); else await expect(button).toBeDisabled();
  }
}
async function save(page: Page) {
  await page.locator('.draft-status-bar').getByRole('button', { name: /^(保存草稿|重试保存)$/ }).click();
  await expect(page.locator('.draft-status')).toHaveText('草稿已保存到本机', { timeout: 20_000 });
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
      const origins = await Promise.all((rows[0] as DraftOrigin[]).map(async origin => ({ id: origin.id, bytes: origin.bytes.length,
        sha256: [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(origin.bytes)))].map(byte => byte.toString(16).padStart(2, '0')).join('') })));
      return { origins, drafts: rows[1] as DraftRecord[], heads: rows[2] as DraftSummary[] };
    } finally { db.close(); }
  });
}
function verifyDraft(rows: Awaited<ReturnType<typeof stored>>, bytes: Uint8Array, source: string) {
  expect(rows.origins).toEqual([{ id: `epub:${hash(bytes)}`, bytes: bytes.length, sha256: hash(bytes) }]);
  expect(rows.drafts).toHaveLength(1); expect(rows.heads).toHaveLength(1);
  expect(rows.drafts[0]).toMatchObject({ originId: rows.origins[0].id, snapshot: { activePath: paths.one, lastChapter: paths.one,
    source, changes: [[paths.one, source]], pending: null } });
  expect(rows.heads[0]).toMatchObject({ id: rows.drafts[0].id, version: rows.drafts[0].version, changedFiles: 1, hasPending: false });
}
async function restore(page: Page, text: string) {
  await page.reload(); const panel = page.getByRole('dialog', { name: '本地草稿', exact: true });
  await expect(panel).toBeVisible(); await panel.getByRole('button', { name: '恢复草稿', exact: true }).click();
  await expect(panel).not.toBeVisible({ timeout: 20_000 }); await ready(page, text); await history(page, 0, 0);
}
async function exportBook(page: Page, info: TestInfo, name: string, bytes: Uint8Array, source: string, expectedLength?: number) {
  const [download] = await Promise.all([page.waitForEvent('download'), header(page, '导出 EPUB').click()]);
  const file = info.outputPath(name); await download.saveAs(file); const output = await readFile(file);
  if (expectedLength !== undefined) expect(output.length).toBe(expectedLength);
  const before = await JSZip.loadAsync(bytes, { checkCRC32: true }), after = await JSZip.loadAsync(output, { checkCRC32: true });
  expect(Object.keys(after.files).sort()).toEqual(Object.keys(before.files).sort());
  for (const [path, entry] of Object.entries(before.files)) expect(hash(await after.file(path)!.async('uint8array'))).toBe(
    hash(path === paths.one ? new TextEncoder().encode(source) : await entry.async('uint8array')));
  expect(output.readUInt16LE(8)).toBe(0); expect(output.subarray(30, 38).toString()).toBe('mimetype');
  return file;
}

test('complete exactly-64-MiB book and real original draft round-trip; an actual generated next byte refuses download without losing edits', async ({ page }, info) => {
  test.slow(); const fixture = await createZipArchiveFixture(), original = info.outputPath('archive-exact-input.epub');
  await writeFile(original, fixture.bytes); await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles(original);
  await ready(page, archiveOriginalText); await filename(page, 'archive-exact-input.epub'); await backup(page, archiveSource); await history(page, 0, 0);
  for (const path of archiveAssetPaths) await expect(page.locator(`.asset-item[title="${path}"]`)).toBeVisible();
  await expect(reading(page).locator('img')).toHaveCount(1);
  await expect.poll(() => reading(page).getByAltText('测试图片').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);
  await exportBook(page, info, 'archive-exact-unchanged.epub', fixture.bytes, archiveSource, zipArchiveByteLimit);
  const oversizeSource = archiveSource.replace(archiveOriginalText, archiveOversizeExportText), edited = archiveSource.replace(archiveOriginalText, archiveEditedText);
  await editText(page, archiveOversizeExportText); await backup(page, oversizeSource); await save(page);
  let downloads = 0; const downloaded = () => { downloads++; }; page.on('download', downloaded);
  await header(page, '导出 EPUB').click();
  await expect(page.locator('.workspace-footer').getByText('EPUB 压缩包超过 64 MiB 限制。', { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(header(page, '导出 EPUB')).toBeEnabled(); expect(downloads).toBe(0); page.off('download', downloaded);
  await ready(page, archiveOversizeExportText); await history(page, 1, 0); await backup(page, oversizeSource);
  verifyDraft(await stored(page), fixture.bytes, oversizeSource);
  await editText(page, archiveEditedText); await history(page, 2, 0); await backup(page, edited);
  await sourceButton(page, '撤销').click(); await ready(page, archiveOversizeExportText); await history(page, 1, 1);
  await sourceButton(page, '重做').click(); await ready(page, archiveEditedText); await history(page, 2, 0);
  await save(page); verifyDraft(await stored(page), fixture.bytes, edited); await restore(page, archiveEditedText);
  await backup(page, edited); verifyDraft(await stored(page), fixture.bytes, edited);
  const output = await exportBook(page, info, 'archive-restored-edited.epub', fixture.bytes, edited, zipArchiveByteLimit - 6);
  page.once('dialog', async dialog => { expect(dialog.type()).toBe('confirm'); await dialog.accept(); });
  await page.getByLabel('选择 EPUB 文件').setInputFiles(output); await ready(page, archiveEditedText); await filename(page, 'archive-restored-edited.epub');
  await backup(page, edited); await history(page, 0, 0); await expect(page.locator('.modified')).toHaveCount(0);
  await writeFile(info.outputPath('zip-archive-summary.json'), JSON.stringify({ kind: 'accepted', zipArchiveByteLimit, inputBytes: fixture.bytes.length,
    inputSha256: hash(fixture.bytes), imageBytes: fixture.images.map(image => image.length), imageSha256: fixture.images.map(hash), overhead: fixture.overhead,
    originalSourceSha256: hash(archiveSource), oversizeSourceSha256: hash(oversizeSource), editedSourceSha256: hash(edited),
    exactPackageRoundtripVerified: true, generatedNextByteRefusedWithoutDownload: true, failedExportSourceAndDraftPreserved: true,
    fullOriginalDraftRestored: true, singleRangeEditsAndHistoryVerified: true, allEntryBytesVerified: true, restoredExportReimported: true,
    largeAssetsNotReferencedInPreview: true }, null, 2));
});

test('complete 64-MiB-plus-one input is refused before File.arrayBuffer and preserves the old project, redo and single draft', async ({ page }, info) => {
  test.slow(); const original = await createFixture({ [paths.one]: archiveSource }), over = await createZipArchiveFixture(1);
  const rejected = info.outputPath('archive-over-input.epub'); await writeFile(rejected, over.bytes);
  await page.addInitScript(() => {
    const read = File.prototype.arrayBuffer; Object.assign(window, { __archiveOverReads: 0 });
    File.prototype.arrayBuffer = function () {
      if (this.name === 'archive-over-input.epub') (window as Window & { __archiveOverReads?: number }).__archiveOverReads!++;
      return read.call(this);
    };
  });
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'current-archive-small.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(original) });
  await ready(page, archiveOriginalText); const edited = archiveSource.replace(archiveOriginalText, archiveEditedText), second = 'ZIP 压缩包二次修改。';
  await editText(page, archiveEditedText); await editText(page, second); await sourceButton(page, '撤销').click(); await ready(page, archiveEditedText);
  await backup(page, edited); await history(page, 1, 1); await save(page); const saved = await stored(page); verifyDraft(saved, original, edited);
  let confirmations = 0;
  page.on('dialog', async dialog => { expect(dialog.type()).toBe('confirm'); expect(dialog.message()).toContain('当前'); confirmations++; await dialog.accept(); });
  await page.getByLabel('选择 EPUB 文件').setInputFiles(rejected);
  await expect(page.locator('.workspace-footer').getByText('EPUB 超过 64 MiB 的压缩包限制。', { exact: true })).toBeVisible();
  await expect(header(page, '导出 EPUB')).toBeEnabled(); expect(confirmations).toBe(1);
  expect(await page.evaluate(() => (window as Window & { __archiveOverReads?: number }).__archiveOverReads)).toBe(0);
  await filename(page, 'current-archive-small.epub'); await ready(page, archiveEditedText); await backup(page, edited); await history(page, 1, 1);
  for (const path of archiveAssetPaths) await expect(page.locator(`.asset-item[title="${path}"]`)).toHaveCount(0);
  const after = await stored(page); verifyDraft(after, original, edited); expect(after.drafts[0].id).toBe(saved.drafts[0].id);
  expect(after.drafts[0].version).toBeGreaterThanOrEqual(saved.drafts[0].version);
  await sourceButton(page, '重做').click(); await ready(page, second); await sourceButton(page, '撤销').click(); await ready(page, archiveEditedText);
  await save(page); await restore(page, archiveEditedText); await backup(page, edited); verifyDraft(await stored(page), original, edited);
  await exportBook(page, info, 'retained-archive-current-edited.epub', original, edited);
  await writeFile(info.outputPath('zip-archive-summary.json'), JSON.stringify({ kind: 'rejected', zipArchiveByteLimit, inputBytes: over.bytes.length,
    inputSha256: hash(over.bytes), imageBytes: over.images.map(image => image.length), imageSha256: over.images.map(hash), overhead: over.overhead,
    editedSourceSha256: hash(edited), retainedInputSha256: hash(original), realNextByteVerified: true, fileArrayBufferCalls: 0,
    oldProjectAndRedoPreserved: true, noFailedOriginsOrPartialDrafts: true, retainedDraftRestored: true, retainedExportVerified: true }, null, 2));
});
