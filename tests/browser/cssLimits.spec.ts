import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import type { DraftOrigin, DraftRecord, DraftSummary } from '../../src/core/drafts';
import { paths } from '../fixtures/book';
import { createCssLimitFixture, cssCharacterLimit, cssImportRule, cssLoadLimit, cssPayloadPrefix, cssPayloadSuffix, cssText, extraStyle } from '../fixtures/cssLimits';

const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const hash = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
const failures = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = []; failures.set(page, errors);
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  page.on('console', message => { if (/Cannot update a component.*while rendering/.test(message.text())) errors.push(message.text()); });
});
test.afterEach(({ page }) => { expect(failures.get(page)).toEqual([]); });

async function importBook(page: Page, bytes: Uint8Array, name: string) {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name, mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await expect(page.locator(`.book-files button.file-item.active[title="${paths.one}"]`)).toBeVisible();
}
async function synced(page: Page, kind: string, propertyLength?: number) {
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('iframe')).toHaveAttribute('aria-busy', 'false');
  await expect(reading(page).locator('#css-edit')).toHaveText(cssText);
  await expect(reading(page).locator('#css-edit')).toHaveCSS('color', 'rgb(45, 110, 70)');
  if (kind === 'characters') expect(await reading(page).locator('body').evaluate(element =>
    getComputedStyle(element).getPropertyValue('--synthetic-budget').length)).toBe(propertyLength);
}
async function blocked(page: Page) {
  await expect(page.getByText('预览样式数量或导入展开大小超过安全限制。', { exact: true })).toBeVisible();
  await expect(page.getByText('阅读预览暂不可用', { exact: true })).toBeVisible();
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '定位解析错误', exact: true })).toHaveCount(0);
  for (const name of ['编辑文字', '定位阅读', '定位源码', '导出 EPUB']) await expect(page.getByRole('button', { name, exact: true })).toBeDisabled();
}
async function backup(page: Page) {
  const event = page.waitForEvent('download'); await page.getByRole('button', { name: '源码备份', exact: true }).click();
  return readFile((await (await event).path())!, 'utf8');
}
async function save(page: Page) {
  await page.getByRole('button', { name: /^(保存草稿|重试保存)$/ }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
}
async function restore(page: Page) {
  const panel = page.getByRole('dialog', { name: '本地草稿', exact: true });
  await expect(panel).toBeVisible(); await panel.getByRole('button', { name: '恢复草稿', exact: true }).click(); await expect(panel).not.toBeVisible();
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
function verifyDraft(rows: Awaited<ReturnType<typeof stored>>, bytes: Uint8Array, source: string, activePath: string, changes: [string, string][]) {
  expect(rows.origins).toEqual([{ id: `epub:${hash(bytes)}`, bytes: bytes.length, sha256: hash(bytes) }]);
  expect(rows.drafts).toHaveLength(1); expect(rows.heads).toHaveLength(1);
  expect(rows.drafts[0]).toMatchObject({ originId: rows.origins[0].id, snapshot: { activePath, lastChapter: paths.one, source, changes, pending: null } });
  expect(rows.heads[0]).toMatchObject({ id: rows.drafts[0].id, version: rows.drafts[0].version, changedFiles: changes.length, hasPending: false });
}
async function exportBook(page: Page, info: TestInfo, name: string, original: Uint8Array, changes = new Map<string, string>()) {
  const event = page.waitForEvent('download'); await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  const file = info.outputPath(name); await (await event).saveAs(file); const bytes = await readFile(file);
  const input = await JSZip.loadAsync(original), output = await JSZip.loadAsync(bytes);
  const files = (zip: JSZip) => Object.keys(zip.files).filter(path => !zip.files[path].dir).sort();
  expect(files(output)).toEqual(files(input));
  for (const path of files(input)) {
    const changed = changes.get(path);
    if (changed !== undefined) expect(await output.file(path)!.async('uint8array')).toEqual(new TextEncoder().encode(changed));
    else expect(hash(await output.file(path)!.async('uint8array'))).toBe(hash(await input.file(path)!.async('uint8array')));
  }
  expect(bytes.readUInt16LE(8)).toBe(0); expect(bytes.subarray(30, 38).toString()).toBe('mimetype'); return bytes;
}
async function replace(page: Page, query: string, replacement: string) {
  await page.getByRole('button', { name: '源码替换', exact: true }).click();
  const panel = page.getByRole('dialog', { name: '当前文件源码替换', exact: true });
  await panel.getByLabel('查找源码（区分大小写）', { exact: true }).fill(query);
  await panel.getByLabel('替换为（留空则删除）', { exact: true }).fill(replacement);
  await panel.getByRole('button', { name: '预览此处替换', exact: true }).click();
  await panel.getByRole('button', { name: '确认替换此处', exact: true }).click(); await expect(panel).not.toBeVisible();
}
async function summary(info: TestInfo, fixture: Awaited<ReturnType<typeof createCssLimitFixture>>, details: object) {
  await writeFile(info.outputPath('css-limits-summary.json'), JSON.stringify({ kind: fixture.kind, cssLoadLimit, cssCharacterLimit,
    inputBytes: fixture.bytes.length, inputSha256: hash(fixture.bytes), sourceCharacters: fixture.source.length, sourceSha256: hash(fixture.source),
    rootCssCharacters: fixture.rootCss.length, rootCssSha256: hash(fixture.rootCss),
    importedCssCharacters: fixture.importedCss.length, importedCssSha256: hash(fixture.importedCss), ...details }, null, 2));
}

for (const kind of ['loads', 'characters'] as const) {
  test(`${kind} CSS boundary accepts the limit, classifies only preview overflow, and saves/restores/corrects without changing original resources`, async ({ page }, info) => {
    test.slow();
    const fixture = await createCssLimitFixture(kind), { bytes, source, rootCss } = fixture;
    const propertyLength = fixture.importedCss.length - cssPayloadPrefix.length - cssPayloadSuffix.length + 2;
    await importBook(page, bytes, `css-${kind}.epub`); await synced(page, kind, propertyLength);
    await reading(page).locator('#css-edit').click(); await expect(page.getByRole('button', { name: '编辑文字', exact: true })).toBeEnabled();
    const atLimitPreviewCharacters = await page.locator('iframe').evaluate((element: HTMLIFrameElement) => element.srcdoc.length);
    await page.locator(`.book-files button.file-item[title="${paths.css}"]`).click(); await synced(page, kind, propertyLength);
    const addition = kind === 'loads' ? cssImportRule : ' ', changedCss = rootCss + addition;
    await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(addition);
    await blocked(page); expect(await backup(page)).toBe(changedCss); await expect(reading(page).locator('#css-edit')).toHaveText(cssText);
    await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
    await save(page); verifyDraft(await stored(page), bytes, changedCss, paths.css, [[paths.css, changedCss]]);
    await page.reload(); await restore(page); await blocked(page); expect(await backup(page)).toBe(changedCss);
    await expect(page.locator('iframe')).toHaveCount(0); await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: '下一章', exact: true }).click();
    await expect(reading(page).getByText('第二章的原始文字。', { exact: true })).toBeVisible();
    await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
    await exportBook(page, info, `css-${kind}-over.epub`, bytes, new Map([[paths.css, changedCss]]));
    await page.locator(`.book-files button.file-item[title="${paths.one}"]`).click(); await blocked(page); expect(await backup(page)).toBe(source);
    await page.locator(`.book-files button.file-item[title="${paths.css}"]`).click(); await blocked(page);
    await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(rootCss);
    await synced(page, kind, propertyLength); expect(await backup(page)).toBe(rootCss);
    await page.getByRole('button', { name: '撤销', exact: true }).click(); await blocked(page); expect(await backup(page)).toBe(changedCss);
    await page.getByRole('button', { name: '重做', exact: true }).click(); await synced(page, kind, propertyLength);
    await save(page); verifyDraft(await stored(page), bytes, rootCss, paths.css, []);
    await page.reload(); await restore(page); await synced(page, kind, propertyLength); expect(await backup(page)).toBe(rootCss);
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
    await page.locator(`.book-files button.file-item[title="${paths.one}"]`).click(); await synced(page, kind, propertyLength); expect(await backup(page)).toBe(source);
    await exportBook(page, info, `css-${kind}-corrected.epub`, bytes);
    await summary(info, fixture, { atLimitPreviewCharacters, propertyLength: kind === 'characters' ? propertyLength : null,
      expectedAcceptedLoads: kind === 'loads' ? cssLoadLimit : 5,
      expectedAcceptedCharacters: kind === 'characters' ? cssCharacterLimit : rootCss.length + 63 * fixture.importedCss.length,
      previewOnlyOverflowClassified: true, completeBackupVerified: true, overflowDraftRestored: true, safeChapterExportVerified: true,
      correctionHistoryVerified: true, correctedDraftRestored: true, originalEntryBytesRestored: true });
  });
}

test('linked and embedded styles share the 64-load budget and a one-range correction preserves source/history/draft/export', async ({ page }, info) => {
  test.slow();
  const fixture = await createCssLimitFixture('shared'), { bytes, source } = fixture, changed = source.replace('</head>', extraStyle + '</head>');
  await importBook(page, bytes, 'css-shared.epub'); await synced(page, 'shared');
  await reading(page).locator('#css-edit').click(); await expect(page.getByRole('button', { name: '定位源码', exact: true })).toBeEnabled();
  await replace(page, '</head>', extraStyle + '</head>'); await blocked(page); expect(await backup(page)).toBe(changed);
  await expect(reading(page).locator('#css-edit')).toHaveText(cssText);
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
  await save(page); verifyDraft(await stored(page), bytes, changed, paths.one, [[paths.one, changed]]);
  await page.reload(); await restore(page); await blocked(page); expect(await backup(page)).toBe(changed);
  await replace(page, extraStyle, ''); await synced(page, 'shared'); expect(await backup(page)).toBe(source);
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await blocked(page); expect(await backup(page)).toBe(changed);
  await page.getByRole('button', { name: '重做', exact: true }).click(); await synced(page, 'shared'); expect(await backup(page)).toBe(source);
  await save(page); verifyDraft(await stored(page), bytes, source, paths.one, []);
  await page.reload(); await restore(page); await synced(page, 'shared'); expect(await backup(page)).toBe(source);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await exportBook(page, info, 'css-shared-corrected.epub', bytes);
  await summary(info, fixture, { expectedAcceptedLoads: 64, linkedSheets: 32, embeddedSheets: 32, requestedOverflowLoads: 65,
    previewOnlyOverflowClassified: true, completeBackupVerified: true, overflowDraftRestored: true,
    singleRangeCorrectionVerified: true, correctionHistoryVerified: true, correctedDraftRestored: true, originalEntryBytesRestored: true });
});
