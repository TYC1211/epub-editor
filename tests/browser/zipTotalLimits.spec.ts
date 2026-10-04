import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import type { DraftOrigin, DraftRecord, DraftSummary } from '../../src/core/drafts';
import { createFixture, paths } from '../fixtures/book';
import { createZipTotalFixture, totalAssetPaths, totalEditedText, totalOriginalText, totalSource, understateLastTotalEntry, zipTotalByteLimit } from '../fixtures/zipTotalLimits';
import { exportScheduleProbeEnabled, installExportScheduleProbe, readExportScheduleProbe, startExportScheduleProbe } from './exportScheduleProbe';

const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const header = (page: Page, name: string) => page.locator('.header-actions').getByRole('button', { name, exact: true });
const sourceButton = (page: Page, name: string) => page.locator('.history-actions').getByRole('button', { name, exact: true });
const hash = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
const failures = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  await installExportScheduleProbe(page);
  const errors: string[] = []; failures.set(page, errors);
  page.on('pageerror', failure => errors.push(failure.stack ?? failure.message));
  page.on('console', message => { if (/Cannot update a component.*while rendering/.test(message.text())) errors.push(message.text()); });
});
test.afterEach(({ page }) => { expect(failures.get(page)).toEqual([]); });

async function measured<T>(info: TestInfo, times: Record<string, number>, name: string, work: () => Promise<T>): Promise<T> {
  const start = Date.now();
  await writeFile(info.outputPath('zip-total-stage.json'), JSON.stringify({ current: name, timingsMs: times }, null, 2));
  // Playwright passes a step-info argument; never forward it into fixture parameters.
  try { return await test.step(name, () => work()); }
  finally {
    times[name] = Date.now() - start;
    await writeFile(info.outputPath('zip-total-stage.json'), JSON.stringify({ completedOrFailed: name, timingsMs: times }, null, 2));
  }
}
async function ready(page: Page, text: string) {
  // Whole 128 MiB inflation precedes activation; the small preview keeps normal 5s assertions.
  await expect(page.locator(`.book-files button.file-item.active[title="${paths.one}"]`)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await expect(reading(page).locator('#zip-total')).toHaveText(text);
}
async function filename(page: Page, name: string) {
  await header(page, '书籍信息').click(); const panel = page.getByRole('dialog', { name: '书籍信息', exact: true });
  await expect(panel.locator('.book-info-list > div').first().locator('dd')).toHaveText(name);
  await panel.getByRole('button', { name: '关闭信息', exact: true }).click();
}
async function backup(page: Page, source: string) {
  const [download] = await Promise.all([page.waitForEvent('download'), sourceButton(page, '源码备份').click()]);
  expect(await readFile((await download.path())!, 'utf8')).toBe(source);
}
async function importBook(page: Page, info: TestInfo, fixture: Awaited<ReturnType<typeof createZipTotalFixture>>, name: string) {
  const file = info.outputPath(name); await writeFile(file, fixture.bytes);
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles(file);
  await ready(page, totalOriginalText); await filename(page, name); await backup(page, totalSource);
  await expect(page.locator('.book-files button.file-item')).toHaveCount(5);
  for (const path of totalAssetPaths) await expect(page.locator(`.asset-item[title="${path}"]`)).toBeVisible();
  await expect(reading(page).locator('img')).toHaveCount(1); await expect(reading(page).locator('#zip-total')).toHaveCSS('color', 'rgb(45, 110, 70)');
  await expect.poll(() => reading(page).getByAltText('测试图片').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);
  const previewCharacters = await page.locator('.reading-frame').evaluate((element: HTMLIFrameElement) => element.srcdoc.length);
  expect(previewCharacters).toBeLessThan(100_000); return previewCharacters;
}
async function editText(page: Page, text: string) {
  await reading(page).locator('#zip-total').click(); await page.locator('.reading-pane').getByRole('button', { name: '编辑文字', exact: true }).click();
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
  await expect(panel).not.toBeVisible({ timeout: 30_000 }); await ready(page, text); await history(page, 0, 0);
}
async function exportBook(page: Page, info: TestInfo, name: string, bytes: Uint8Array, source: string, cumulative = false) {
  // Pre-set from the core's full-resource compression work; no preview timeout is relaxed.
  await startExportScheduleProbe(page);
  let download;
  try { [download] = await Promise.all([page.waitForEvent('download', { timeout: 90_000 }), header(page, '导出 EPUB').click()]); }
  finally {
    if (exportScheduleProbeEnabled) {
      const probe = await readExportScheduleProbe(page).catch(failure => ({ probeReadFailed: String(failure) }));
      await writeFile(info.outputPath(name + '-schedule.json'), JSON.stringify(probe, null, 2));
    }
  }
  const file = info.outputPath(name); await download.saveAs(file); const output = await readFile(file);
  expect(output.length).toBeLessThan(64 * 1024 * 1024);
  const before = await JSZip.loadAsync(bytes, { checkCRC32: true }), after = await JSZip.loadAsync(output, { checkCRC32: true });
  expect(Object.keys(after.files).sort()).toEqual(Object.keys(before.files).sort()); let actualTotal = 0;
  for (const [path, entry] of Object.entries(before.files)) {
    const actual = await after.file(path)!.async('uint8array'); actualTotal += actual.length;
    expect(hash(actual)).toBe(hash(path === paths.one ? new TextEncoder().encode(source) : await entry.async('uint8array')));
  }
  if (cumulative) expect(actualTotal).toBe(zipTotalByteLimit);
  expect(output.readUInt16LE(8)).toBe(0); expect(output.subarray(30, 38).toString()).toBe('mimetype');
  return file;
}
function details(fixture: Awaited<ReturnType<typeof createZipTotalFixture>>) {
  return { zipTotalByteLimit, totalAssetPaths, inputBytes: fixture.bytes.length, inputSha256: hash(fixture.bytes), otherBytes: fixture.otherBytes,
    imageBytes: fixture.images.map(image => image.length), imageSha256: fixture.images.map(hash), originalSourceSha256: hash(totalSource) };
}

test('exact cumulative 128 MiB fully imports and exports unmodified, then reimports with every declared large resource retained', async ({ page }, info) => {
  test.setTimeout(180_000); const timingsMs: Record<string, number> = {};
  const fixture = await measured(info, timingsMs, 'construct', createZipTotalFixture);
  const previewCharacters = await measured(info, timingsMs, 'importAndPreview', () => importBook(page, info, fixture, 'total-original-input.epub'));
  await history(page, 0, 0);
  const file = await measured(info, timingsMs, 'exportAndByteChecks', () => exportBook(page, info, 'total-unchanged.epub', fixture.bytes, totalSource, true));
  await measured(info, timingsMs, 'reimport', async () => {
    await page.getByLabel('选择 EPUB 文件').setInputFiles(file); await filename(page, 'total-unchanged.epub');
    await ready(page, totalOriginalText); await backup(page, totalSource); await history(page, 0, 0); await expect(page.locator('.modified')).toHaveCount(0);
    for (const path of totalAssetPaths) await expect(page.locator(`.asset-item[title="${path}"]`)).toBeVisible();
  });
  await writeFile(info.outputPath('zip-total-summary.json'), JSON.stringify({ kind: 'unchanged', ...details(fixture), previewCharacters, timingsMs,
    actualCumulativeImportVerified: true, allEntryBytesVerified: true, unmodifiedReimportVerified: true, largeAssetsNotReferencedInPreview: true }, null, 2));
});

test('one equal-byte CRLF edit and real original draft survive restore and cumulative-limit export/reimport with independent history', async ({ page }, info) => {
  test.setTimeout(180_000); const timingsMs: Record<string, number> = {};
  const fixture = await measured(info, timingsMs, 'construct', createZipTotalFixture), edited = totalSource.replace(totalOriginalText, totalEditedText);
  const previewCharacters = await measured(info, timingsMs, 'importAndPreview', () => importBook(page, info, fixture, 'total-edited-input.epub'));
  await measured(info, timingsMs, 'editAndHistory', async () => {
    await editText(page, totalEditedText); await backup(page, edited); await history(page, 1, 0);
    await sourceButton(page, '撤销').click(); await ready(page, totalOriginalText); await backup(page, totalSource); await history(page, 0, 1);
    await sourceButton(page, '重做').click(); await ready(page, totalEditedText); await history(page, 1, 0);
  });
  await measured(info, timingsMs, 'draftSaveRestore', async () => {
    await save(page); verifyDraft(await stored(page), fixture.bytes, edited);
    await restore(page, totalEditedText); await backup(page, edited); verifyDraft(await stored(page), fixture.bytes, edited);
  });
  const file = await measured(info, timingsMs, 'exportAndByteChecks', () => exportBook(page, info, 'total-restored-edited.epub', fixture.bytes, edited, true));
  await measured(info, timingsMs, 'reimport', async () => {
    page.once('dialog', async dialog => { expect(dialog.type()).toBe('confirm'); await dialog.accept(); });
    await page.getByLabel('选择 EPUB 文件').setInputFiles(file); await filename(page, 'total-restored-edited.epub');
    await ready(page, totalEditedText); await backup(page, edited); await history(page, 0, 0); await expect(page.locator('.modified')).toHaveCount(0);
    for (const path of totalAssetPaths) await expect(page.locator(`.asset-item[title="${path}"]`)).toBeVisible();
  });
  await writeFile(info.outputPath('zip-total-summary.json'), JSON.stringify({ kind: 'edited', ...details(fixture), previewCharacters, timingsMs,
    editedSourceSha256: hash(edited), equalBytePatchAndHistoryVerified: true, fullOriginalDraftRestored: true, allEntryBytesVerified: true,
    restoredExportReimportVerified: true, largeAssetsNotReferencedInPreview: true }, null, 2));
});

test('true next cumulative byte and understated last-entry inflation fail without replacing the old book, redo branch or saved origin', async ({ page }, info) => {
  test.slow(); const timingsMs: Record<string, number> = {}, original = await createFixture({ [paths.one]: totalSource });
  const over = await measured(info, timingsMs, 'construct', () => createZipTotalFixture(1)), understated = understateLastTotalEntry(over.bytes);
  const rejected = info.outputPath('total-over-input.epub'), damaged = info.outputPath('total-understated-input.epub');
  await writeFile(rejected, over.bytes); await writeFile(damaged, understated);
  const edited = totalSource.replace(totalOriginalText, totalEditedText), second = 'ZIP 累计解压二次修改。';
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'current-total-small.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(original) });
  await ready(page, totalOriginalText); await editText(page, totalEditedText); await editText(page, second);
  await sourceButton(page, '撤销').click(); await ready(page, totalEditedText); await history(page, 1, 1); await backup(page, edited);
  await save(page); const saved = await stored(page); verifyDraft(saved, original, edited);
  let confirmations = 0;
  page.on('dialog', async dialog => { expect(dialog.type()).toBe('confirm'); expect(dialog.message()).toContain('当前'); confirmations++; await dialog.accept(); });
  for (const [file, label, error] of [[rejected, 'cumulativePreflight', 'EPUB 解压大小或压缩比例超过安全限制。'],
    [damaged, 'lastEntryInflation', `解压数据超出声明大小：${totalAssetPaths[5]}`]] as const) {
    await measured(info, timingsMs, label, async () => {
      await expect(page.locator('.workspace-footer')).not.toContainText(error);
      await page.getByLabel('选择 EPUB 文件').setInputFiles(file);
      await expect(page.locator('.workspace-footer').getByText(error, { exact: true })).toBeVisible({ timeout: 30_000 });
      await expect(header(page, '导出 EPUB')).toBeEnabled(); await ready(page, totalEditedText); await backup(page, edited);
      await filename(page, 'current-total-small.epub'); await history(page, 1, 1);
      for (const path of totalAssetPaths) await expect(page.locator(`.asset-item[title="${path}"]`)).toHaveCount(0);
      const after = await stored(page); verifyDraft(after, original, edited); expect(after.drafts[0].id).toBe(saved.drafts[0].id);
      expect(after.drafts[0].version).toBeGreaterThanOrEqual(saved.drafts[0].version);
    });
  }
  expect(confirmations).toBe(2); await sourceButton(page, '重做').click(); await ready(page, second);
  await sourceButton(page, '撤销').click(); await ready(page, totalEditedText); await history(page, 1, 1);
  await save(page); await restore(page, totalEditedText); await backup(page, edited); verifyDraft(await stored(page), original, edited);
  await exportBook(page, info, 'retained-total-current-edited.epub', original, edited);
  await writeFile(info.outputPath('zip-total-summary.json'), JSON.stringify({ kind: 'rejected', ...details(over), timingsMs,
    understatedInputSha256: hash(understated), understatedDeclaredBytes: over.images[5].length - 1, retainedInputSha256: hash(original), editedSourceSha256: hash(edited),
    trueNextCumulativeByteRejected: true, actualLastInflationOverflowVerified: true, oldProjectAndRedoPreserved: true,
    noFailedOriginsOrPartialDrafts: true, retainedDraftRestored: true, retainedExportVerified: true }, null, 2));
});
