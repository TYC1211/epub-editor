import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import type { DraftOrigin, DraftRecord, DraftSummary } from '../../src/core/drafts';
import { createFixture, paths } from '../fixtures/book';
import { fixtureZipEnd } from '../fixtures/zipEntryLimits';
import { createZipRatioFixture, ratioAssetPath, ratioCompressedBytes, ratioEditedText, ratioEntryBytes, ratioOriginalText,
  ratioSource, zipRatioLimit, zipRatioThreshold } from '../fixtures/zipRatioLimits';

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
  await expect(page.locator(`.book-files button.file-item.active[title="${paths.one}"]`)).toBeVisible();
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await expect(reading(page).locator('#zip-ratio')).toHaveText(text);
}
async function importBook(page: Page, bytes: Uint8Array, name: string) {
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name, mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await ready(page, ratioOriginalText);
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
  await reading(page).locator('#zip-ratio').click(); await page.locator('.reading-pane').getByRole('button', { name: '编辑文字', exact: true }).click();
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
  await expect(panel).not.toBeVisible(); await ready(page, text); await history(page, 0, 0);
}
async function exportBook(page: Page, info: TestInfo, name: string, bytes: Uint8Array, source: string, storeAsset: boolean) {
  const [download] = await Promise.all([page.waitForEvent('download'), header(page, '导出 EPUB').click()]);
  const file = info.outputPath(name); await download.saveAs(file); const output = await readFile(file);
  const before = await JSZip.loadAsync(bytes, { checkCRC32: true }), after = await JSZip.loadAsync(output, { checkCRC32: true });
  expect(Object.keys(after.files).sort()).toEqual(Object.keys(before.files).sort());
  for (const [path, entry] of Object.entries(before.files)) {
    const actual = await after.file(path)!.async('uint8array');
    expect(hash(actual)).toBe(hash(path === paths.one ? new TextEncoder().encode(source) : await entry.async('uint8array')));
    if (path === ratioAssetPath) expect(actual.length).toBe(ratioEntryBytes);
  }
  expect(output.readUInt16LE(8)).toBe(0); expect(output.subarray(30, 38).toString()).toBe('mimetype');
  if (storeAsset) {
    const { last, local } = fixtureZipEnd(output);
    expect(output.readUInt16LE(last + 10)).toBe(0); expect(output.readUInt16LE(local + 8)).toBe(0);
    expect(output.readUInt32LE(last + 20)).toBe(ratioEntryBytes); expect(output.readUInt32LE(last + 24)).toBe(ratioEntryBytes);
  }
  return file;
}

test('exactly-300x input exports as safe STORE, retains one CRLF edit and real original draft, and reimports the restored export', async ({ page }, info) => {
  test.slow(); const fixture = await createZipRatioFixture(), edited = ratioSource.replace(ratioOriginalText, ratioEditedText);
  await writeFile(info.outputPath('ratio-exact-input.epub'), fixture.bytes);
  await importBook(page, fixture.bytes, 'ratio-exact.epub'); await filename(page, 'ratio-exact.epub'); await backup(page, ratioSource); await history(page, 0, 0);
  await expect(page.locator(`.asset-item[title="${ratioAssetPath}"]`)).toHaveText('ratio.png'); await expect(reading(page).locator('img')).toHaveCount(1);
  await expect.poll(() => reading(page).getByAltText('测试图片').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);
  await exportBook(page, info, 'ratio-exact-unchanged.epub', fixture.bytes, ratioSource, true);
  await editText(page, ratioEditedText); await backup(page, edited); await history(page, 1, 0);
  await sourceButton(page, '撤销').click(); await ready(page, ratioOriginalText); await backup(page, ratioSource); await history(page, 0, 1);
  await sourceButton(page, '重做').click(); await ready(page, ratioEditedText); await history(page, 1, 0);
  await save(page); verifyDraft(await stored(page), fixture.bytes, edited);
  await restore(page, ratioEditedText); await backup(page, edited); verifyDraft(await stored(page), fixture.bytes, edited);
  const output = await exportBook(page, info, 'ratio-restored-edited.epub', fixture.bytes, edited, true);
  page.once('dialog', async dialog => { expect(dialog.type()).toBe('confirm'); await dialog.accept(); });
  await page.getByLabel('选择 EPUB 文件').setInputFiles(output); await filename(page, 'ratio-restored-edited.epub');
  await ready(page, ratioEditedText); await backup(page, edited); await history(page, 0, 0); await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page.locator(`.asset-item[title="${ratioAssetPath}"]`)).toHaveText('ratio.png');
  await writeFile(info.outputPath('zip-ratio-summary.json'), JSON.stringify({ kind: 'accepted', zipRatioLimit, zipRatioThreshold, ratioAssetPath,
    inputBytes: fixture.bytes.length, inputSha256: hash(fixture.bytes), assetBytes: fixture.image.length, assetSha256: hash(fixture.image),
    compressedAssetBytes: fixture.compressed.length, originalSourceSha256: hash(ratioSource), editedSourceSha256: hash(edited),
    genuineRatio300Imported: true, safeStoreExportsVerified: true, allEntryBytesVerified: true, singlePatchAndHistoryVerified: true,
    fullOriginalDraftRestored: true, restoredExportReimported: true, largeAssetNotReferencedInPreview: true }, null, 2));
});

test('ratio next-byte and 1-MiB-exemption next-byte rejections preserve the old project, redo branch and single saved draft', async ({ page }, info) => {
  test.slow(); const original = await createFixture({ [paths.one]: ratioSource });
  const over = await createZipRatioFixture(ratioEntryBytes + 1), thresholdOver = await createZipRatioFixture(zipRatioThreshold + 1, false);
  const edited = ratioSource.replace(ratioOriginalText, ratioEditedText), secondText = 'ZIP 压缩比二次修改。';
  await writeFile(info.outputPath('rejected-ratio-over-input.epub'), over.bytes); await writeFile(info.outputPath('rejected-ratio-threshold-over-input.epub'), thresholdOver.bytes);
  await importBook(page, original, 'current-ratio-small.epub'); await editText(page, ratioEditedText); await editText(page, secondText);
  await sourceButton(page, '撤销').click(); await ready(page, ratioEditedText); await backup(page, edited); await history(page, 1, 1);
  await save(page); const saved = await stored(page); verifyDraft(saved, original, edited);
  let confirmations = 0;
  page.on('dialog', async dialog => { expect(dialog.type()).toBe('confirm'); expect(dialog.message()).toContain('当前'); confirmations++; await dialog.accept(); });
  const error = 'EPUB 解压大小或压缩比例超过安全限制。';
  for (const [bytes, name] of [[over.bytes, 'ratio-over.epub'], [thresholdOver.bytes, 'ratio-threshold-over.epub']] as const) {
    // The previous backup clears the same rejection message: require a fresh result for each candidate.
    await expect(page.locator('.workspace-footer')).not.toContainText(error);
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name, mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
    await expect(page.locator('.workspace-footer').getByText(error, { exact: true })).toBeVisible(); await expect(header(page, '导出 EPUB')).toBeEnabled();
    await ready(page, ratioEditedText); await backup(page, edited); await history(page, 1, 1); await filename(page, 'current-ratio-small.epub');
    await expect(page.locator(`.asset-item[title="${ratioAssetPath}"]`)).toHaveCount(0);
    const after = await stored(page); verifyDraft(after, original, edited); expect(after.drafts[0].id).toBe(saved.drafts[0].id);
    expect(after.drafts[0].version).toBeGreaterThanOrEqual(saved.drafts[0].version);
  }
  expect(confirmations).toBe(2); await sourceButton(page, '重做').click(); await ready(page, secondText);
  await sourceButton(page, '撤销').click(); await ready(page, ratioEditedText); await history(page, 1, 1);
  await save(page); await restore(page, ratioEditedText); await backup(page, edited); verifyDraft(await stored(page), original, edited);
  await exportBook(page, info, 'retained-ratio-current-edited.epub', original, edited, false);
  await writeFile(info.outputPath('zip-ratio-summary.json'), JSON.stringify({ kind: 'rejected', zipRatioLimit, zipRatioThreshold, ratioAssetPath,
    ratioOverBytes: over.bytes.length, ratioOverSha256: hash(over.bytes), ratioOverAssetBytes: over.image.length, ratioOverCompressedBytes: ratioCompressedBytes,
    thresholdOverBytes: thresholdOver.bytes.length, thresholdOverSha256: hash(thresholdOver.bytes), thresholdOverAssetBytes: thresholdOver.image.length,
    thresholdOverCompressedBytes: thresholdOver.compressed.length, retainedInputSha256: hash(original), editedSourceSha256: hash(edited),
    trueNextByteRejectionsVerified: true, oldProjectAndRedoPreserved: true, noFailedOriginsOrPartialDrafts: true,
    retainedDraftRestored: true, retainedExportVerified: true }, null, 2));
});
