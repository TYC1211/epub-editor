import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import type { DraftOrigin, DraftRecord, DraftSummary } from '../../src/core/drafts';
import { paths } from '../fixtures/book';
import { createSearchLimitFixture, firstScanSource, navScanSource, scanQuery, searchScanLimit } from '../fixtures/searchLimits';

const panel = (page: Page) => page.getByRole('region', { name: '全书搜索结果', exact: true });
const hits = (page: Page) => panel(page).locator('.search-results button');
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const hash = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
const failures = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = []; failures.set(page, errors);
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  page.on('console', message => { if (/Cannot update a component.*while rendering/.test(message.text())) errors.push(message.text()); });
});
test.afterEach(({ page }) => { expect(failures.get(page)).toEqual([]); });

async function ready(page: Page, path: string) {
  await expect(page.locator(`.book-files button.file-item.active[title="${path}"]`)).toBeVisible();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('iframe')).toHaveAttribute('aria-busy', 'false');
}
async function importBook(page: Page, bytes: Uint8Array, name: string) {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name, mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await ready(page, paths.one);
}
async function search(page: Page) {
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  await panel(page).getByLabel('搜索内容', { exact: true }).fill(scanQuery);
}
async function report(page: Page, count: number, truncated: boolean, sourceMode = false) {
  const status = panel(page).getByRole('status');
  await expect(status).toHaveText(`${count} 个匹配${sourceMode ? '行' : '段落'}${truncated ? ' （结果/扫描大小达到限制，请缩小查询或选择单个文件）' : ''}`);
  await expect(hits(page)).toHaveCount(count);
  await expect(panel(page).locator('.search-warning')).toHaveCount(0);
}
async function backup(page: Page, source: string) {
  const event = page.waitForEvent('download'); await page.getByRole('button', { name: '源码备份', exact: true }).click();
  expect(await readFile((await (await event).path())!, 'utf8')).toBe(source);
}
async function located(page: Page, path: string, source: string, counter: string, textMode = true) {
  await ready(page, path); await expect(panel(page).locator('.search-navigation span')).toHaveText(counter);
  await expect(panel(page).locator('.search-results button[aria-current="true"] strong')).toHaveText(path);
  await backup(page, source);
  if (textMode) await expect(reading(page).locator('#scan-hit')).toHaveAttribute('data-selected', 'true');
}
async function exportBook(page: Page, info: TestInfo, name: string, bytes: Uint8Array, changes = new Map<string, string>()) {
  const event = page.waitForEvent('download'); await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  const path = info.outputPath(name); await (await event).saveAs(path); const outputBytes = await readFile(path);
  const input = await JSZip.loadAsync(bytes), output = await JSZip.loadAsync(outputBytes);
  const entries = (zip: JSZip) => Object.keys(zip.files).filter(path => !zip.files[path].dir).sort();
  expect(entries(output)).toEqual(entries(input)); expect(entries(output)).toHaveLength(27);
  for (const path of entries(input)) {
    const change = changes.get(path);
    if (change === undefined) expect(hash(await output.file(path)!.async('uint8array'))).toBe(hash(await input.file(path)!.async('uint8array')));
    else expect(await output.file(path)!.async('uint8array')).toEqual(new TextEncoder().encode(change));
  }
  expect(outputBytes.readUInt16LE(8)).toBe(0); expect(outputBytes.subarray(30, 38).toString()).toBe('mimetype');
}
async function verifyDraft(page: Page, bytes: Uint8Array) {
  const rows = await page.evaluate(async () => {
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
  expect(rows.origins).toEqual([{ id: `epub:${hash(bytes)}`, bytes: bytes.length, sha256: hash(bytes) }]);
  expect(rows.drafts).toHaveLength(1); expect(rows.heads).toHaveLength(1);
  expect(rows.drafts[0]).toMatchObject({ originId: rows.origins[0].id, snapshot: { activePath: paths.one, lastChapter: paths.one,
    source: firstScanSource, changes: [[paths.one, firstScanSource]], pending: null } });
  expect(rows.heads[0]).toMatchObject({ id: rows.drafts[0].id, version: rows.drafts[0].version, changedFiles: 1, hasPending: false });
}
async function summary(info: TestInfo, fixture: Awaited<ReturnType<typeof createSearchLimitFixture>>, details: object) {
  await writeFile(info.outputPath('search-limits-summary.json'), JSON.stringify({ searchScanLimit, inputBytes: fixture.bytes.length,
    inputSha256: hash(fixture.bytes), expectedInputCharacters: fixture.totalCharacters, xhtmlFiles: fixture.files.length,
    firstSourceSha256: hash(fixture.files[0].source), navSourceSha256: hash(navScanSource),
    fileCharacters: fixture.files.map(file => ({ path: file.path, units: file.source.length, sha256: hash(file.source) })), ...details }, null, 2));
}

test('exact sixteen-million-unit book search reaches the final navigation file in both modes without changing source/history/export', async ({ page }, info) => {
  test.slow(); const fixture = await createSearchLimitFixture();
  expect(fixture.totalCharacters).toBe(searchScanLimit);
  await importBook(page, fixture.bytes, 'search-exact.epub'); await search(page); await report(page, 2, false);
  await expect(panel(page).getByLabel('搜索文件范围').locator('option').first()).toHaveText('全部 XHTML（22 个文件）');
  expect(await hits(page).locator('strong').allTextContents()).toEqual([paths.one, paths.nav]);
  for (const sourceMode of [false, true]) {
    if (sourceMode) { await panel(page).getByLabel('源码模式', { exact: true }).check(); await report(page, 2, false, true); }
    await hits(page).last().click(); await located(page, paths.nav, navScanSource, '2 / 2', !sourceMode);
    await panel(page).getByRole('button', { name: '下一结果', exact: true }).click(); await located(page, paths.one, firstScanSource, '1 / 2', !sourceMode);
    await panel(page).getByRole('button', { name: '上一结果', exact: true }).click(); await located(page, paths.nav, navScanSource, '2 / 2', !sourceMode);
    for (const name of ['撤销', '重做']) await expect(page.getByRole('button', { name, exact: true })).toBeDisabled();
    await expect(page.locator('.modified')).toHaveCount(0); await report(page, 2, false, sourceMode);
  }
  await exportBook(page, info, 'search-exact-unchanged.epub', fixture.bytes);
  await summary(info, fixture, { textAndSourceBoundaryVerified: true, finalFileIncluded: true, expectedGlobalHits: 2,
    expectedTruncated: false, navigationHistoryUnchanged: true, allOriginalEntryBytesVerified: true });
});

test('one extra book-source unit truncates the whole final file; scoped search and explicit correction restore results/history/draft/export', async ({ page }, info) => {
  test.slow(); const fixture = await createSearchLimitFixture(true);
  expect(fixture.totalCharacters).toBe(searchScanLimit + 1);
  await importBook(page, fixture.bytes, 'search-one-over.epub'); await search(page); await report(page, 1, true);
  await expect(hits(page).locator('strong')).toHaveText(paths.one);
  await panel(page).getByLabel('源码模式', { exact: true }).check(); await report(page, 1, true, true);
  await panel(page).getByLabel('搜索文件范围').selectOption(paths.nav); await report(page, 1, false, true);
  await hits(page).click(); await located(page, paths.nav, navScanSource, '1 / 1', false);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await panel(page).getByLabel('搜索文件范围').selectOption(''); await report(page, 1, true, true);
  await hits(page).click(); await located(page, paths.one, firstScanSource + ' ', '1 / 1', false);
  await panel(page).getByLabel('源码模式', { exact: true }).uncheck(); await report(page, 1, true);
  await exportBook(page, info, 'search-over-unchanged.epub', fixture.bytes);
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.press('Backspace');
  await ready(page, paths.one); await backup(page, firstScanSource); await report(page, 2, false);
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await report(page, 1, true); await backup(page, firstScanSource + ' ');
  await page.getByRole('button', { name: '重做', exact: true }).click(); await report(page, 2, false); await backup(page, firstScanSource);
  await page.getByRole('button', { name: /^(保存草稿|重试保存)$/ }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible(); await verifyDraft(page, fixture.bytes);
  await page.reload(); const drafts = page.getByRole('dialog', { name: '本地草稿', exact: true });
  await expect(drafts).toBeVisible(); await drafts.getByRole('button', { name: '恢复草稿', exact: true }).click(); await expect(drafts).not.toBeVisible();
  await ready(page, paths.one); await backup(page, firstScanSource); await verifyDraft(page, fixture.bytes);
  for (const name of ['撤销', '重做']) await expect(page.getByRole('button', { name, exact: true })).toBeDisabled();
  await expect(panel(page)).toHaveCount(0); await search(page); await report(page, 2, false);
  await hits(page).last().click(); await located(page, paths.nav, navScanSource, '2 / 2');
  await exportBook(page, info, 'search-corrected.epub', fixture.bytes, new Map([[paths.one, firstScanSource]]));
  await summary(info, fixture, { textAndSourceOverflowVerified: true, excludedWholeFinalFile: true, expectedGlobalHits: 1,
    expectedTruncated: true, singleFileScopeVerified: true, oneUnitCorrectionVerified: true, correctionHistoryVerified: true,
    overflowUnchangedExportVerified: true, correctedDraftRestored: true, expectedCorrectedCharacters: searchScanLimit,
    correctedResults: 2, unchangedEntryBytesVerified: true });
});
