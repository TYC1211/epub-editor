import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import type { DraftOrigin, DraftRecord, DraftSummary } from '../../src/core/drafts';
import { createFixture, paths } from '../fixtures/book';
import { createZipSizeFixture, largeAssetPath, understateLastEntrySize, zipEntryByteLimit, zipSizeEditedText, zipSizeOriginalText, zipSizeSource } from '../fixtures/zipSizeLimits';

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
  // Actual 24 MiB inflation precedes activation; normal preview assertions still have the 5s default.
  await expect(page.locator(`.book-files button.file-item.active[title="${paths.one}"]`)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(page.locator('.sync-badge')).toBeVisible();
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await expect(reading(page).locator('#zip-size')).toHaveText(text);
}
async function importBook(page: Page, bytes: Uint8Array, name: string) {
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name, mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await ready(page, zipSizeOriginalText);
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
  await reading(page).locator('#zip-size').click(); await page.locator('.reading-pane').getByRole('button', { name: '编辑文字', exact: true }).click();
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
  await expect(page.locator('.draft-status')).toHaveText('草稿已保存到本机'); await expect(page.locator('.draft-status')).toBeVisible();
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
function verifyDraft(rows: Awaited<ReturnType<typeof stored>>, bytes: Uint8Array, source: string, changes: [string, string][]) {
  expect(rows.origins).toEqual([{ id: `epub:${hash(bytes)}`, bytes: bytes.length, sha256: hash(bytes) }]);
  expect(rows.drafts).toHaveLength(1); expect(rows.heads).toHaveLength(1);
  expect(rows.drafts[0]).toMatchObject({ originId: rows.origins[0].id, snapshot: { activePath: paths.one, lastChapter: paths.one, source, changes, pending: null } });
  expect(rows.heads[0]).toMatchObject({ id: rows.drafts[0].id, version: rows.drafts[0].version, changedFiles: changes.length, hasPending: false });
}
async function restore(page: Page, text: string) {
  await page.reload(); const panel = page.getByRole('dialog', { name: '本地草稿', exact: true });
  await expect(panel).toBeVisible(); await panel.getByRole('button', { name: '恢复草稿', exact: true }).click(); await expect(panel).not.toBeVisible();
  await ready(page, text); await history(page, 0, 0);
}
async function exportBook(page: Page, info: TestInfo, name: string, bytes: Uint8Array, source: string) {
  const [download] = await Promise.all([page.waitForEvent('download'), header(page, '导出 EPUB').click()]);
  const file = info.outputPath(name); await download.saveAs(file); const outputBytes = await readFile(file);
  const before = await JSZip.loadAsync(bytes, { checkCRC32: true }), after = await JSZip.loadAsync(outputBytes, { checkCRC32: true });
  const names = (zip: JSZip) => Object.keys(zip.files).filter(path => !zip.files[path].dir).sort();
  expect(names(after)).toEqual(names(before));
  for (const path of names(before)) {
    const actual = await after.file(path)!.async('uint8array'), original = await before.file(path)!.async('uint8array');
    if (path === paths.one) expect(actual).toEqual(new TextEncoder().encode(source));
    else { expect(actual.length).toBe(original.length); expect(hash(actual)).toBe(hash(original)); }
    if (path === largeAssetPath) expect(actual.length).toBe(zipEntryByteLimit);
  }
  expect(outputBytes.readUInt16LE(8)).toBe(0); expect(outputBytes.subarray(30, 38).toString()).toBe('mimetype'); return file;
}

test('real 24 MiB entry survives unchanged export, single reading edit/undo/redo, full-origin draft restore and edited export/reimport', async ({ page }, info) => {
  test.slow(); const fixture = await createZipSizeFixture(), edited = fixture.source.replace(zipSizeOriginalText, zipSizeEditedText);
  await importBook(page, fixture.bytes, 'zip-entry-24m.epub'); await filename(page, 'zip-entry-24m.epub'); await backup(page, fixture.source); await history(page, 0, 0);
  await expect(page.locator('.book-files button.file-item')).toHaveCount(5);
  await expect(page.locator(`.asset-item[title="${largeAssetPath}"]`)).toHaveText('entry-size.png');
  await expect(reading(page).locator('img')).toHaveCount(1); await expect(reading(page).locator('#zip-size')).toHaveCSS('color', 'rgb(45, 110, 70)');
  await expect.poll(() => reading(page).getByAltText('测试图片').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);
  const previewCharacters = await page.locator('.reading-frame').evaluate((element: HTMLIFrameElement) => element.srcdoc.length);
  expect(previewCharacters).toBeLessThan(100_000);
  await exportBook(page, info, 'zip-size-exact-unchanged.epub', fixture.bytes, fixture.source);
  await save(page); verifyDraft(await stored(page), fixture.bytes, fixture.source, []);
  await editText(page, zipSizeEditedText); await backup(page, edited); await history(page, 1, 0);
  await sourceButton(page, '撤销').click(); await ready(page, zipSizeOriginalText); await backup(page, fixture.source); await history(page, 0, 1);
  await sourceButton(page, '重做').click(); await ready(page, zipSizeEditedText); await backup(page, edited); await history(page, 1, 0);
  await save(page); verifyDraft(await stored(page), fixture.bytes, edited, [[paths.one, edited]]);
  await restore(page, zipSizeEditedText); await backup(page, edited); verifyDraft(await stored(page), fixture.bytes, edited, [[paths.one, edited]]);
  await expect(page.locator(`.asset-item[title="${largeAssetPath}"]`)).toHaveText('entry-size.png');
  const output = await exportBook(page, info, 'zip-size-exact-restored-edited.epub', fixture.bytes, edited);
  page.once('dialog', async dialog => { expect(dialog.type()).toBe('confirm'); await dialog.accept(); });
  await page.getByLabel('选择 EPUB 文件').setInputFiles(output); await filename(page, 'zip-size-exact-restored-edited.epub');
  await ready(page, zipSizeEditedText); await backup(page, edited); await history(page, 0, 0); await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page.locator(`.asset-item[title="${largeAssetPath}"]`)).toHaveText('entry-size.png');
  await writeFile(info.outputPath('zip-size-limits-summary.json'), JSON.stringify({ kind: 'accepted', zipEntryByteLimit, largeAssetPath,
    inputBytes: fixture.bytes.length, inputSha256: hash(fixture.bytes), largeAssetBytes: fixture.image.length, largeAssetSha256: hash(fixture.image),
    originalSourceSha256: hash(fixture.source), editedSourceSha256: hash(edited), previewCharacters, largeAssetNotReferencedInPreview: true,
    actualImportAndUnchangedExportVerified: true, singlePatchAndUndoRedoVerified: true, fullOriginDraftRestored: true,
    allUnchangedEntryBytesVerified: true, restoredExportReimportVerified: true }, null, 2));
});

test('true next-byte preflight rejection and understated-size actual inflation failure preserve the old edited project/history/draft', async ({ page }, info) => {
  test.slow(); const original = await createFixture({ [paths.one]: zipSizeSource }), over = await createZipSizeFixture(zipEntryByteLimit + 1);
  const understated = understateLastEntrySize(over.bytes), edited = zipSizeSource.replace(zipSizeOriginalText, zipSizeEditedText), secondText = 'ZIP 单条目二次修改。';
  await writeFile(info.outputPath('rejected-size-over-input.epub'), over.bytes); await writeFile(info.outputPath('understated-size-input.epub'), understated);
  await importBook(page, original, 'current-size-small.epub'); await editText(page, zipSizeEditedText); await editText(page, secondText);
  await sourceButton(page, '撤销').click(); await ready(page, zipSizeEditedText); await history(page, 1, 1); await backup(page, edited);
  await save(page); const saved = await stored(page); verifyDraft(saved, original, edited, [[paths.one, edited]]);
  let confirmations = 0;
  page.on('dialog', async dialog => { expect(dialog.type()).toBe('confirm'); expect(dialog.message()).toContain('当前'); confirmations++; await dialog.accept(); });
  for (const [bytes, name, error] of [[over.bytes, 'rejected-size-over.epub', 'EPUB 解压大小或压缩比例超过安全限制。'],
    [understated, 'understated-size.epub', `解压数据超出声明大小：${largeAssetPath}`]] as const) {
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name, mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
    await expect(page.locator('.workspace-footer').getByText(error, { exact: true })).toBeVisible({ timeout: 20_000 });
    await ready(page, zipSizeEditedText); await backup(page, edited); await history(page, 1, 1); await filename(page, 'current-size-small.epub');
    await expect(page.locator('.book-files button.file-item')).toHaveCount(5); await expect(page.locator(`.asset-item[title="${largeAssetPath}"]`)).toHaveCount(0);
    const after = await stored(page); verifyDraft(after, original, edited, [[paths.one, edited]]);
    expect(after.drafts[0].id).toBe(saved.drafts[0].id); expect(after.drafts[0].version).toBeGreaterThanOrEqual(saved.drafts[0].version);
  }
  expect(confirmations).toBe(2);
  await sourceButton(page, '重做').click(); await ready(page, secondText); await backup(page, zipSizeSource.replace(zipSizeOriginalText, secondText));
  await sourceButton(page, '撤销').click(); await ready(page, zipSizeEditedText); await history(page, 1, 1);
  await save(page); verifyDraft(await stored(page), original, edited, [[paths.one, edited]]); await restore(page, zipSizeEditedText);
  await backup(page, edited); await filename(page, 'current-size-small.epub'); verifyDraft(await stored(page), original, edited, [[paths.one, edited]]);
  await exportBook(page, info, 'retained-size-current-edited.epub', original, edited);
  await writeFile(info.outputPath('zip-size-limits-summary.json'), JSON.stringify({ kind: 'rejected', zipEntryByteLimit, largeAssetPath,
    rejectedInputBytes: over.bytes.length, rejectedInputSha256: hash(over.bytes), largeAssetBytes: over.image.length, largeAssetSha256: hash(over.image),
    understatedInputBytes: understated.length, understatedInputSha256: hash(understated), understatedDeclaredBytes: zipEntryByteLimit,
    retainedInputBytes: original.length, retainedInputSha256: hash(original), editedSourceSha256: hash(edited),
    preflightNextByteRejectionVerified: true, actualInflationOverflowVerified: true, oldProjectAndRedoBranchVerified: true,
    noFailedOriginOrPartialDraftVerified: true, draftRestored: true, retainedExportBytesVerified: true }, null, 2));
});
