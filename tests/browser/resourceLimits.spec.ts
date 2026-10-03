import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import type { DraftOrigin, DraftRecord, DraftSummary } from '../../src/core/drafts';
import { paths } from '../fixtures/book';
import { createResourceFixture, editedResourceText, imageElement, imageRule, imageUrlCharacters, mixedImportedCss,
  originalResourceText, resourceCharacterLimit, tailPath, tailUrlCharacters } from '../fixtures/resourceLimits';

const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const hash = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
const errors = new WeakMap<Page, string[]>();
const resourceError = '预览资源展开超过安全限制；仅停止预览，原书资源仍保留。';
test.beforeEach(({ page }) => {
  const messages: string[] = []; errors.set(page, messages);
  page.on('pageerror', failure => messages.push(failure.stack ?? failure.message));
  page.on('console', message => { if (/Cannot update a component.*while rendering/.test(message.text())) messages.push(message.text()); });
});
test.afterEach(({ page }) => { expect(errors.get(page)).toEqual([]); });

async function importBook(page: Page, bytes: Uint8Array, name: string) {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name, mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await expect(page.locator(`.book-files button.file-item.active[title="${paths.one}"]`)).toBeVisible();
}
async function sync(page: Page, count: number) {
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('iframe')).toHaveAttribute('aria-busy', 'false');
  await expect(reading(page).locator('img')).toHaveCount(count);
  if (count) await expect.poll(() => reading(page).locator('img').evaluateAll(elements =>
    elements.every(element => (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth === 1))).toBe(true);
}
async function blocked(page: Page) {
  await expect(page.getByText(resourceError, { exact: true })).toBeVisible();
  await expect(page.getByText('阅读预览暂不可用', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '定位解析错误', exact: true })).toHaveCount(0);
  for (const name of ['导出 EPUB', '编辑文字', '定位阅读']) await expect(page.getByRole('button', { name, exact: true })).toBeDisabled();
}
async function backup(page: Page) {
  const event = page.waitForEvent('download'); await page.getByRole('button', { name: '源码备份', exact: true }).click();
  return readFile((await (await event).path())!, 'utf8');
}
async function setSource(page: Page, source: string) {
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(source);
}
async function deleteReference(page: Page, query: string) {
  // Native insertText can normalize CRLF in Chromium/Firefox. Review a local
  // literal deletion instead of retyping the document or normalizing expectations.
  await page.getByRole('button', { name: '源码替换', exact: true }).click();
  const panel = page.getByRole('dialog', { name: '当前文件源码替换', exact: true });
  await panel.getByLabel('查找源码（区分大小写）', { exact: true }).fill(query);
  await panel.getByLabel('替换为（留空则删除）', { exact: true }).fill('');
  await panel.getByRole('button', { name: '预览此处替换', exact: true }).click();
  await panel.getByRole('button', { name: '确认替换此处', exact: true }).click(); await expect(panel).not.toBeVisible();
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
      const transaction = db.transaction(['origins', 'drafts', 'heads'], 'readonly');
      const complete = new Promise<void>((resolve, reject) => { transaction.oncomplete = () => resolve(); transaction.onabort = () => reject(transaction.error); });
      const rows = await Promise.all(['origins', 'drafts', 'heads'].map(name => new Promise<unknown[]>((resolve, reject) => {
        const request = transaction.objectStore(name).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
      })));
      await complete;
      const origins = await Promise.all((rows[0] as DraftOrigin[]).map(async origin => ({ id: origin.id, bytes: origin.bytes.length,
        sha256: [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(origin.bytes)))].map(byte => byte.toString(16).padStart(2, '0')).join('') })));
      return { origins, drafts: rows[1] as DraftRecord[], heads: rows[2] as DraftSummary[] };
    } finally { db.close(); }
  });
}
function verifyDraft(rows: Awaited<ReturnType<typeof stored>>, bytes: Uint8Array, source: string, changes: [string, string][], activePath = paths.one) {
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
async function reimport(page: Page, bytes: Uint8Array, name: string, source: string, count: number) {
  page.on('dialog', dialog => dialog.accept());
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name, mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await page.getByRole('button', { name: '书籍信息', exact: true }).click();
  const panel = page.getByRole('dialog', { name: '书籍信息', exact: true });
  await expect(panel.locator('.book-info-list > div').first().locator('dd')).toHaveText(name);
  await panel.getByRole('button', { name: '关闭信息', exact: true }).click(); await sync(page, count);
  expect(await backup(page)).toBe(source); await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
}
async function summary(info: TestInfo, fixture: Awaited<ReturnType<typeof createResourceFixture>>, details: object) {
  await writeFile(info.outputPath('resource-limits-summary.json'), JSON.stringify({ resourceCharacterLimit,
    inputBytes: fixture.bytes.length, inputSha256: hash(fixture.bytes), sourceCharacters: fixture.source.length, sourceSha256: hash(fixture.source),
    imageBytes: fixture.image.length, imageSha256: hash(fixture.image), tailBytes: fixture.tail.length, tailSha256: hash(fixture.tail),
    imagePath: paths.image, tailPath, imageUrlCharacters, tailUrlCharacters, ...details }, null, 2));
}

test('exact shared image/inline/imported-CSS budget loads actual PNGs, resets across navigation and permits safe reading edits/export', async ({ page }, info) => {
  test.slow();
  const fixture = await createResourceFixture(96, true), { bytes, source } = fixture;
  await importBook(page, bytes, 'mixed-budget.epub'); await sync(page, 97);
  const images = await reading(page).locator('img').evaluateAll(elements => elements.map(element => element.getAttribute('src')!.length));
  expect(images).toEqual([...Array<number>(96).fill(imageUrlCharacters), tailUrlCharacters]);
  for (const selector of ['#inline-paint', '.css-paint']) expect(await reading(page).locator(selector).evaluate(element =>
    getComputedStyle(element).backgroundImage.startsWith('url("data:image/png;base64,'))).toBe(true);
  expect(await backup(page)).toBe(source); await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  const initialPreviewCharacters = await page.locator('iframe').evaluate((element: HTMLIFrameElement) => element.srcdoc.length);
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: '下一章', exact: true }).click(); await sync(page, 0);
    await expect(reading(page).getByText('第二章的原始文字。', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '上一章', exact: true }).click(); await sync(page, 97);
  }
  await save(page); verifyDraft(await stored(page), bytes, source, []);
  await reading(page).locator('#resource-edit').click(); await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill(editedResourceText); await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await sync(page, 97); await expect(reading(page).locator('#resource-edit')).toHaveText(editedResourceText);
  const edited = source.replace(originalResourceText, editedResourceText); expect(await backup(page)).toBe(edited);
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
  const exported = await exportBook(page, info, 'mixed-edited.epub', bytes, new Map([[paths.one, edited]]));
  await reimport(page, exported, 'mixed-edited.epub', edited, 97);
  await summary(info, fixture, { workflow: 'mixed-exact', budgetCharges: { bodyImages: 96, inlineUrls: 1, importedCssCharges: 2, tailImages: 1 },
    initialPreviewCharacters, actualImageUrlCharacters: images.reduce((sum, length) => sum + length, 0), allPngsDecoded: true,
    repeatedNavigationVerified: true, draftOriginalVerified: true, safeEditVerified: true, editedReimportVerified: true });
});

test('preview-only overflow still saves/restores intact source; removing one reference restores sync/history and preserves assets on export', async ({ page }, info) => {
  test.slow();
  const fixture = await createResourceFixture(100), { bytes, source } = fixture;
  const query = imageElement(99).slice(0, -2), corrected = source.replace(query, '');
  await importBook(page, bytes, 'over-budget.epub'); await blocked(page); await expect(page.locator('iframe')).toHaveCount(0);
  expect(await backup(page)).toBe(source); await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await save(page); const before = await stored(page); verifyDraft(before, bytes, source, []);
  await page.reload(); await restore(page); await blocked(page); expect(await backup(page)).toBe(source);
  verifyDraft(await stored(page), bytes, source, []); await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '下一章', exact: true }).click(); await sync(page, 0);
  await exportBook(page, info, 'over-untouched.epub', bytes);
  await page.getByRole('button', { name: '上一章', exact: true }).click(); await blocked(page);
  await deleteReference(page, query); await sync(page, 100); expect(await backup(page)).toBe(corrected);
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
  const atLimitPreviewCharacters = await page.locator('iframe').evaluate((element: HTMLIFrameElement) => element.srcdoc.length);
  expect(atLimitPreviewCharacters).toBeGreaterThan(resourceCharacterLimit);
  await reading(page).locator('#resource-edit').click(); await expect(page.getByRole('button', { name: '编辑文字', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await blocked(page); expect(await backup(page)).toBe(source);
  await expect(reading(page).locator('#resource-edit')).toHaveText(originalResourceText);
  await page.getByRole('button', { name: '重做', exact: true }).click(); await sync(page, 100); expect(await backup(page)).toBe(corrected);
  await save(page); const after = await stored(page); verifyDraft(after, bytes, corrected, [[paths.one, corrected]]);
  expect(after.drafts[0].version).toBeGreaterThan(before.drafts[0].version);
  await page.reload(); await restore(page); await sync(page, 100); expect(await backup(page)).toBe(corrected);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
  const exported = await exportBook(page, info, 'resource-corrected.epub', bytes, new Map([[paths.one, corrected]]));
  await reimport(page, exported, 'resource-corrected.epub', corrected, 100);
  await summary(info, fixture, { workflow: 'image-overflow-recovery', rejectedCharges: 100 * imageUrlCharacters + tailUrlCharacters,
    correctedCharges: resourceCharacterLimit, atLimitPreviewCharacters, overflowSourceSavedAndRestored: true, untouchedExportVerified: true,
    stalePreviewActionsBlocked: true, singleStepCorrectionHistoryVerified: true, correctedDraftRestored: true, correctedReimportVerified: true });
});

test('CSS can exhaust the shared budget, save/restores without deleting resources, and corrects independently with fresh preview/history', async ({ page }, info) => {
  test.slow();
  const fixture = await createResourceFixture(96, true), { bytes, source } = fixture, changedCss = mixedImportedCss + imageRule;
  await importBook(page, bytes, 'css-budget.epub'); await sync(page, 97);
  await page.locator(`.book-files button.file-item[title="${paths.importedCss}"]`).click(); await sync(page, 97);
  await setSource(page, changedCss); await blocked(page); expect(await backup(page)).toBe(changedCss);
  await expect(reading(page).locator('#resource-edit')).toHaveText(originalResourceText);
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
  await save(page); verifyDraft(await stored(page), bytes, changedCss, [[paths.importedCss, changedCss]], paths.importedCss);
  await page.reload(); await restore(page); await blocked(page); await expect(page.locator('iframe')).toHaveCount(0);
  expect(await backup(page)).toBe(changedCss); await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '下一章', exact: true }).click(); await sync(page, 0);
  await exportBook(page, info, 'css-over-budget.epub', bytes, new Map([[paths.importedCss, changedCss]]));
  await page.locator(`.book-files button.file-item[title="${paths.one}"]`).click(); await blocked(page); expect(await backup(page)).toBe(source);
  await page.locator(`.book-files button.file-item[title="${paths.importedCss}"]`).click(); await blocked(page);
  await setSource(page, mixedImportedCss); await sync(page, 97); expect(await backup(page)).toBe(mixedImportedCss);
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await blocked(page); expect(await backup(page)).toBe(changedCss);
  await page.getByRole('button', { name: '重做', exact: true }).click(); await sync(page, 97);
  await save(page); verifyDraft(await stored(page), bytes, mixedImportedCss, [], paths.importedCss);
  await page.reload(); await restore(page); await sync(page, 97); expect(await backup(page)).toBe(mixedImportedCss);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await page.locator(`.book-files button.file-item[title="${paths.one}"]`).click(); await sync(page, 97); expect(await backup(page)).toBe(source);
  await exportBook(page, info, 'css-corrected-unchanged.epub', bytes);
  await summary(info, fixture, { workflow: 'css-overflow-recovery', originalCharges: resourceCharacterLimit,
    rejectedCharges: resourceCharacterLimit + 2 * imageUrlCharacters, cssOverflowSavedAndRestored: true, safeChapterExportVerified: true,
    singleStepCssCorrectionHistoryVerified: true, correctedCssDraftRestored: true, restoredUnchangedExportVerified: true });
});
