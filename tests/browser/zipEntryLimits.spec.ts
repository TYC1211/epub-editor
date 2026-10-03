import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import type { DraftOrigin, DraftRecord, DraftSummary } from '../../src/core/drafts';
import { createFixture, paths } from '../fixtures/book';
import { corruptLastEntryCrc, createZipEntryFixture, extraCssText, zipEditedText, zipEntryLimit, zipOriginalText, zipSource } from '../fixtures/zipEntryLimits';

const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
// Avoid repeatedly computing accessible names for all 2996 sidebar file buttons.
const headerButton = (page: Page, name: string) => page.locator('.header-actions').getByRole('button', { name, exact: true });
const sourceButton = (page: Page, name: string) => page.locator('.history-actions').getByRole('button', { name, exact: true });
const hash = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
const failures = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = []; failures.set(page, errors);
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  page.on('console', message => { if (/Cannot update a component.*while rendering/.test(message.text())) errors.push(message.text()); });
});
test.afterEach(({ page }) => { expect(failures.get(page)).toEqual([]); });

async function ready(page: Page, text: string, path = paths.one) {
  // The file becoming active does not imply that its preview has finished parsing/initializing.
  await expect(page.locator(`.book-files button.file-item.active[title="${path}"]`)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(page.locator('.sync-badge')).toBeVisible();
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await expect(reading(page).locator('#zip-count')).toHaveText(text);
}
async function importBook(page: Page, bytes: Uint8Array, name: string) {
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name, mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await ready(page, zipOriginalText);
}
async function backup(page: Page, source: string) {
  const [download] = await Promise.all([page.waitForEvent('download'), sourceButton(page, '源码备份').click()]);
  expect(await readFile((await download.path())!, 'utf8')).toBe(source);
}
async function filename(page: Page, name: string) {
  await headerButton(page, '书籍信息').click();
  const information = page.getByRole('dialog', { name: '书籍信息', exact: true });
  await expect(information.locator('.book-info-list > div').first().locator('dd')).toHaveText(name);
  await information.getByRole('button', { name: '关闭信息', exact: true }).click();
}
async function editText(page: Page, value: string) {
  await reading(page).locator('#zip-count').click(); await page.locator('.reading-pane').getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.locator('.inline-editor').getByLabel('编辑段落文字').fill(value);
  await page.locator('.inline-editor').getByRole('button', { name: '完成编辑', exact: true }).click();
  await ready(page, value);
}
async function history(page: Page, undo: number, redo: number) {
  for (const [name, count] of [['撤销', undo], ['重做', redo]] as const) {
    const button = sourceButton(page, name);
    await expect(button.locator('.history-count')).toHaveText(String(count));
    if (count) await expect(button).toBeEnabled(); else await expect(button).toBeDisabled();
  }
}
async function save(page: Page) {
  await page.locator('.draft-status-bar').getByRole('button', { name: /^(保存草稿|重试保存)$/ }).click();
  await expect(page.locator('.draft-status')).toHaveText('草稿已保存到本机');
  await expect(page.locator('.draft-status')).toBeVisible();
}
async function stored(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      const tx = db.transaction(['origins', 'drafts', 'heads'], 'readonly');
      const complete = new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error); });
      const result = await Promise.all(['origins', 'drafts', 'heads'].map(name => new Promise<unknown[]>((resolve, reject) => {
        const request = tx.objectStore(name).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
      })));
      await complete;
      const origins = await Promise.all((result[0] as DraftOrigin[]).map(async origin => ({ id: origin.id, bytes: origin.bytes.length,
        sha256: [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(origin.bytes)))].map(byte => byte.toString(16).padStart(2, '0')).join('') })));
      return { origins, drafts: result[1] as DraftRecord[], heads: result[2] as DraftSummary[] };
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
  await expect(panel).toBeVisible(); await panel.getByRole('button', { name: '恢复草稿', exact: true }).click(); await expect(panel).not.toBeVisible();
  await ready(page, text); await history(page, 0, 0);
}
async function exportBook(page: Page, info: TestInfo, name: string, bytes: Uint8Array, source: string) {
  const [download] = await Promise.all([page.waitForEvent('download'), headerButton(page, '导出 EPUB').click()]);
  const file = info.outputPath(name); await download.saveAs(file); const outputBytes = await readFile(file);
  const before = await JSZip.loadAsync(bytes, { checkCRC32: true }), after = await JSZip.loadAsync(outputBytes, { checkCRC32: true });
  const names = (zip: JSZip) => Object.keys(zip.files).filter(path => !zip.files[path].dir).sort();
  expect(names(after)).toEqual(names(before));
  for (const path of names(before)) {
    const actual = await after.file(path)!.async('uint8array');
    if (path === paths.one) expect(actual).toEqual(new TextEncoder().encode(source));
    else expect(hash(actual)).toBe(hash(await before.file(path)!.async('uint8array')));
  }
  expect(outputBytes.readUInt16LE(8)).toBe(0); expect(outputBytes.subarray(30, 38).toString()).toBe('mimetype'); return file;
}

test('3000 real file records import, expose the final stylesheet, edit/save/restore/export and reimport without losing unused assets', async ({ page }, info) => {
  test.slow(); const fixture = await createZipEntryFixture(), edited = zipSource.replace(zipOriginalText, zipEditedText);
  await importBook(page, fixture.bytes, 'zip-count-3000.epub'); await filename(page, 'zip-count-3000.epub');
  await expect(page.locator('.book-files button.file-item')).toHaveCount(2996); await backup(page, zipSource); await history(page, 0, 0);
  await expect(reading(page).locator('#zip-count')).toHaveCSS('color', 'rgb(45, 110, 70)');
  await expect.poll(() => reading(page).getByAltText('测试图片').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);
  await page.locator(`.book-files button.file-item[title="${fixture.lastPath}"]`).click();
  await ready(page, zipOriginalText, fixture.lastPath); await backup(page, extraCssText(fixture.extraCount)); await history(page, 0, 0);
  await page.locator(`.book-files button.file-item[title="${paths.one}"]`).click(); await ready(page, zipOriginalText);
  await editText(page, zipEditedText); await backup(page, edited); await history(page, 1, 0);
  await exportBook(page, info, 'zip-3000-edited.epub', fixture.bytes, edited);
  await save(page); verifyDraft(await stored(page), fixture.bytes, edited);
  await restore(page, zipEditedText); await backup(page, edited); verifyDraft(await stored(page), fixture.bytes, edited);
  await expect(page.locator('.book-files button.file-item')).toHaveCount(2996);
  const output = await exportBook(page, info, 'zip-3000-restored.epub', fixture.bytes, edited);
  page.once('dialog', async dialog => { expect(dialog.type()).toBe('confirm'); await dialog.accept(); });
  await page.getByLabel('选择 EPUB 文件').setInputFiles(output); await filename(page, 'zip-3000-restored.epub');
  await ready(page, zipEditedText); await backup(page, edited); await history(page, 0, 0); await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page.locator('.book-files button.file-item')).toHaveCount(2996);
  await writeFile(info.outputPath('zip-entry-limits-summary.json'), JSON.stringify({ kind: 'accepted', zipEntryLimit, physicalRecords: fixture.count,
    fileRecords: fixture.fileCount, inputBytes: fixture.bytes.length, inputSha256: hash(fixture.bytes), originalSourceSha256: hash(zipSource),
    editedSourceSha256: hash(edited), extraCssFiles: fixture.extraCount, lastPath: fixture.lastPath,
    completeImportVerified: true, finalCssVerified: true, singlePatchAndHistoryVerified: true, draftRestored: true,
    allUnchangedEntryBytesVerified: true, restoredExportReimportVerified: true }, null, 2));
});

test('early 3001-record rejection and late 3000th-record CRC failure both preserve the current edited book, redo branch and real draft', async ({ page }, info) => {
  test.slow(); const original = await createFixture({ [paths.one]: zipSource }), exact = await createZipEntryFixture(), over = await createZipEntryFixture(zipEntryLimit + 1);
  const edited = zipSource.replace(zipOriginalText, zipEditedText), secondText = 'ZIP 条目二次修改。';
  const corrupted = corruptLastEntryCrc(exact.bytes);
  await writeFile(info.outputPath('rejected-3001-input.epub'), over.bytes); await writeFile(info.outputPath('late-crc-input.epub'), corrupted);
  await importBook(page, original, 'current-small.epub'); await editText(page, zipEditedText); await editText(page, secondText);
  await sourceButton(page, '撤销').click(); await ready(page, zipEditedText); await history(page, 1, 1); await backup(page, edited);
  await save(page); const saved = await stored(page); verifyDraft(saved, original, edited);
  let confirmations = 0;
  page.on('dialog', async dialog => { expect(dialog.type()).toBe('confirm'); expect(dialog.message()).toContain('当前'); confirmations++; await dialog.accept(); });
  for (const [bytes, name, error] of [[over.bytes, 'rejected-3001.epub', 'ZIP 目录过大或结构异常。'],
    [corrupted, 'late-crc.epub', `ZIP 校验和不一致：${exact.lastPath}`]] as const) {
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name, mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
    await expect(page.locator('.workspace-footer').getByText(error, { exact: true })).toBeVisible({ timeout: 20_000 });
    await ready(page, zipEditedText); await backup(page, edited); await history(page, 1, 1); await filename(page, 'current-small.epub');
    await expect(page.locator('.book-files button.file-item')).toHaveCount(5);
    await expect(page.locator(`.book-files button.file-item[title="${exact.lastPath}"]`)).toHaveCount(0);
    const after = await stored(page); verifyDraft(after, original, edited);
    expect(after.drafts[0].id).toBe(saved.drafts[0].id); expect(after.drafts[0].version).toBeGreaterThanOrEqual(saved.drafts[0].version);
  }
  expect(confirmations).toBe(2);
  await sourceButton(page, '重做').click(); await ready(page, secondText); await backup(page, zipSource.replace(zipOriginalText, secondText));
  await sourceButton(page, '撤销').click(); await ready(page, zipEditedText); await history(page, 1, 1);
  await save(page); verifyDraft(await stored(page), original, edited); await restore(page, zipEditedText);
  await backup(page, edited); await filename(page, 'current-small.epub'); verifyDraft(await stored(page), original, edited);
  await exportBook(page, info, 'retained-current-edited.epub', original, edited);
  await writeFile(info.outputPath('zip-entry-limits-summary.json'), JSON.stringify({ kind: 'rejected', zipEntryLimit,
    rejectedInputRecords: over.count, rejectedInputBytes: over.bytes.length, rejectedInputSha256: hash(over.bytes),
    crcInputRecords: exact.count, crcInputBytes: corrupted.length, crcInputSha256: hash(corrupted), crcFailurePath: exact.lastPath,
    retainedInputBytes: original.length, retainedInputSha256: hash(original), editedSourceSha256: hash(edited),
    earlyRejectionVerified: true, lateCrcFailureVerified: true, originalProjectAndHistoryVerified: true,
    onlyAcceptedOriginAndDraftVerified: true, redoAfterFailureVerified: true, draftRestored: true, retainedExportBytesVerified: true }, null, 2));
});
