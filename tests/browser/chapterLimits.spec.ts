import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import type { DraftOrigin, DraftRecord, DraftSummary } from '../../src/core/drafts';
import { createFixture, paths } from '../fixtures/book';
import { characterLimit, editedText, fillerParagraphs, largeChapter, originalText, searchMarker } from '../fixtures/chapterLimits';

const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const hash = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
const runtimeErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = []; runtimeErrors.set(page, errors);
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  page.on('console', message => { if (/Cannot update a component.*while rendering/.test(message.text())) errors.push(message.text()); });
});
test.afterEach(({ page }) => { expect(runtimeErrors.get(page)).toEqual([]); });
async function backup(page: Page, button = '源码备份') {
  const event = page.waitForEvent('download'); await page.getByRole('button', { name: button, exact: true }).click();
  return readFile((await (await event).path())!, 'utf8');
}
async function save(page: Page) {
  await page.getByRole('button', { name: /^(保存草稿|重试保存)$/ }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
}
async function restore(page: Page) {
  const panel = page.getByRole('dialog', { name: '本地草稿', exact: true });
  await expect(panel).toBeVisible(); await panel.getByRole('button', { name: '恢复草稿', exact: true }).click();
  await expect(panel).not.toBeVisible();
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
async function verifyEntries(original: Uint8Array, output: Uint8Array, changed?: { path: string; source: string }) {
  const input = await JSZip.loadAsync(original), zip = await JSZip.loadAsync(output);
  const files = (archive: JSZip) => Object.keys(archive.files).filter(path => !archive.files[path].dir).sort();
  expect(files(zip)).toEqual(files(input));
  for (const path of files(input)) {
    if (path === changed?.path) expect(await zip.file(path)!.async('string')).toBe(changed.source);
    else expect(hash(await zip.file(path)!.async('uint8array'))).toBe(hash(await input.file(path)!.async('uint8array')));
  }
  const bytes = Buffer.from(output); expect(bytes.readUInt16LE(8)).toBe(0); expect(bytes.subarray(30, 38).toString()).toBe('mimetype');
}

test('an exactly-at-limit EPUB supports search and single-step edits without accepting growth or leaking preview bytes', async ({ page }, info) => {
  test.slow();
  const source = largeChapter(), bytes = await createFixture({ [paths.one]: source }), expected = source.replace(originalText, editedText);
  const timingsMs: Record<string, number> = {};
  async function timed<T>(name: string, action: () => Promise<T>) {
    const start = performance.now(), result = await action(); timingsMs[name] = Math.round(performance.now() - start); return result;
  }
  await page.goto('/');
  await timed('importAndPreview', async () => {
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'limit.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
    await expect(page.locator(`.book-files button.file-item.active[title="${paths.one}"]`)).toBeVisible();
    await expect(reading(page).locator('#limit-edit')).toHaveText(originalText);
    await expect(page.locator('iframe')).toHaveAttribute('aria-busy', 'false');
    await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  });
  await timed('searchAndNavigation', async () => {
    await page.getByRole('button', { name: '全书搜索', exact: true }).click();
    const results = page.getByRole('region', { name: '全书搜索结果' });
    await results.getByLabel('搜索内容').fill(searchMarker); await expect(results.locator('.search-results button')).toHaveCount(2);
    await results.locator('.search-results button').last().click();
    await expect(reading(page).locator('[data-selected]')).toHaveText(searchMarker + '末尾😀。');
    await expect(results.locator('.search-navigation > span')).toHaveText('2 / 2');
    await results.getByRole('button', { name: '上一结果', exact: true }).click();
    await expect(reading(page).locator('[data-selected]')).toHaveText(searchMarker + '开头。');
    expect(await backup(page)).toBe(source); await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
    await results.getByRole('button', { name: '关闭搜索', exact: true }).click();
  });
  await timed('rejectedReadingGrowthAndPendingSave', async () => {
    await reading(page).locator('#limit-edit').click(); await page.getByRole('button', { name: '编辑文字', exact: true }).click();
    await page.getByLabel('编辑段落文字').fill(editedText + '甲');
    await page.getByRole('button', { name: '完成编辑', exact: true }).click();
    await expect(page.getByLabel('编辑段落文字')).toHaveValue(editedText + '甲');
    await expect(page.getByText('原型支持不超过 100 万字符的单章 XHTML。', { exact: true })).toBeVisible();
    await expect(reading(page).locator('#limit-edit')).toHaveText(originalText); expect(await backup(page)).toBe(source);
    expect(await backup(page, '备份文字')).toBe(editedText + '甲');
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
    await save(page);
    const rows = await stored(page); expect(rows.drafts).toHaveLength(1); expect(rows.heads).toHaveLength(1);
    expect(rows.origins).toEqual([{ id: `epub:${hash(bytes)}`, bytes: bytes.length, sha256: hash(bytes) }]);
    expect(rows.drafts[0].snapshot).toMatchObject({ source, changes: [], pending: { text: editedText + '甲', baseSource: source } });
    expect(rows.heads[0]).toMatchObject({ hasPending: true, pendingStale: false });
    await page.getByRole('button', { name: '取消', exact: true }).click();
  });
  await timed('acceptedEditAndHistory', async () => {
    await reading(page).locator('#limit-edit').click(); await page.getByRole('button', { name: '编辑文字', exact: true }).click();
    await page.getByLabel('编辑段落文字').fill(editedText); await page.getByRole('button', { name: '完成编辑', exact: true }).click();
    await expect(reading(page).locator('#limit-edit')).toHaveText(editedText); expect(await backup(page)).toBe(expected);
    await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
    await page.getByRole('button', { name: '撤销', exact: true }).click();
    await expect(reading(page).locator('#limit-edit')).toHaveText(originalText); expect(await backup(page)).toBe(source);
    await page.getByRole('button', { name: '重做', exact: true }).click();
    await expect(reading(page).locator('#limit-edit')).toHaveText(editedText); expect(await backup(page)).toBe(expected);
  });
  const exported = await timed('exportAndByteVerification', async () => {
    const event = page.waitForEvent('download'); await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
    const file = info.outputPath('limit-edited.epub'); await (await event).saveAs(file);
    const output = await readFile(file); await verifyEntries(bytes, output, { path: paths.one, source: expected }); return output;
  });
  await timed('reimportAndSourceVerification', async () => {
    page.on('dialog', dialog => dialog.accept());
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'limit-edited.epub', mimeType: 'application/epub+zip', buffer: exported });
    await page.getByRole('button', { name: '书籍信息', exact: true }).click();
    const panel = page.getByRole('dialog', { name: '书籍信息', exact: true });
    await expect(panel.locator('.book-info-list > div').first().locator('dd')).toHaveText('limit-edited.epub');
    await panel.getByRole('button', { name: '关闭信息', exact: true }).click();
    await expect(reading(page).locator('#limit-edit')).toHaveText(editedText); expect(await backup(page)).toBe(expected);
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  });
  await writeFile(info.outputPath('chapter-limits-summary.json'), JSON.stringify({ sourceCharacters: source.length,
    sourceUtf8Bytes: Buffer.byteLength(source), fillerParagraphs, inputBytes: bytes.length, inputSha256: hash(bytes),
    originalSourceSha256: hash(source), editedSourceSha256: hash(expected), rejectedReadingGrowth: true, pendingSavedWithoutApplying: true,
    singleStepHistoryVerified: true, editedReimportVerified: true, timingsMs }, null, 2));
});

test('raw source over the limit remains back-up-able but cannot overwrite a saved draft; correction and reload recover the saved source', async ({ page }) => {
  test.slow();
  const source = largeChapter(), file = { name: 'limit.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) };
  await page.goto('/'); await page.getByLabel('选择 XHTML 文件').setInputFiles(file);
  await expect(reading(page).locator('#limit-edit')).toHaveText(originalText); await save(page);
  await page.clock.install(); await page.clock.pauseAt(new Date(Date.now() + 1000));
  const before = await stored(page);
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(' ');
  await page.clock.runFor(300);
  await expect(page.getByText('原型支持不超过 100 万字符的单章 XHTML。', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '下载 XHTML', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '定位解析错误', exact: true })).toHaveCount(0);
  await expect(reading(page).locator('#limit-edit')).toHaveText(originalText);
  await page.getByRole('button', { name: /^(保存草稿|重试保存)$/ }).click();
  await expect(page.getByText('草稿未保存', { exact: true })).toBeVisible();
  await expect(page.getByText(/草稿文本类型或大小不符合当前版本要求/)).toBeVisible();
  expect(await backup(page)).toBe(source + ' '); expect(await stored(page)).toEqual(before);
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await page.clock.runFor(300);
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible(); expect(await backup(page)).toBe(source);
  await save(page);
  const corrected = await stored(page); expect(corrected.drafts[0].snapshot.source).toBe(source);
  expect(corrected.drafts[0].version).toBeGreaterThan(before.drafts[0].version);
  await expect(page.getByRole('button', { name: '重做', exact: true }).locator('.history-count')).toHaveText('1');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ ...file, name: 'too-large.xhtml', buffer: Buffer.from(source + ' ') });
  await expect(page.getByText('文件超过 100 万字符的限制。', { exact: true })).toBeVisible();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(file.name); expect(await backup(page)).toBe(source);
  await expect(page.getByRole('button', { name: '重做', exact: true }).locator('.history-count')).toHaveText('1');
  // Only freeze the source-change window. A paused clock also freezes the
  // fresh page's database subscription scheduling, not just preview parsing.
  await page.clock.resume(); await page.reload(); await restore(page);
  await expect(reading(page).locator('#limit-edit')).toHaveText(originalText); expect(await backup(page)).toBe(source);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
});

test('an unchanged over-limit EPUB chapter remains in the original, backups and safe-chapter draft/export without being truncated', async ({ page }, info) => {
  test.slow();
  const source = largeChapter(characterLimit + 1), bytes = await createFixture({ [paths.one]: source });
  await writeFile(info.outputPath('original-over-limit.epub'), bytes);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'over-limit.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await expect(page.locator(`.book-files button.file-item.active[title="${paths.one}"]`)).toBeVisible();
  await expect(page.getByText('原型支持不超过 100 万字符的单章 XHTML。', { exact: true })).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0); await expect(page.getByRole('button', { name: '定位解析错误', exact: true })).toHaveCount(0);
  expect(await backup(page)).toBe(source);
  await page.getByRole('button', { name: /^(保存草稿|重试保存)$/ }).click(); await expect(page.getByText('草稿未保存', { exact: true })).toBeVisible();
  expect(await stored(page)).toEqual({ origins: [], drafts: [], heads: [] });
  await page.getByRole('button', { name: '下一章', exact: true }).click();
  await expect(reading(page).getByText('第二章的原始文字。', { exact: true })).toBeVisible(); await save(page);
  const rows = await stored(page); expect(rows.drafts).toHaveLength(1);
  expect(rows.origins).toEqual([{ id: `epub:${hash(bytes)}`, bytes: bytes.length, sha256: hash(bytes) }]);
  expect(rows.drafts[0].snapshot).toMatchObject({ activePath: paths.two, lastChapter: paths.two, changes: [], pending: null });
  expect(rows.heads[0]).toMatchObject({ changedFiles: 0, hasPending: false });
  await page.reload(); await restore(page);
  await expect(reading(page).getByText('第二章的原始文字。', { exact: true })).toBeVisible();
  const event = page.waitForEvent('download'); await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  const file = info.outputPath('unchanged-over-limit.epub'); await (await event).saveAs(file);
  await verifyEntries(bytes, await readFile(file));
  await page.getByRole('button', { name: '上一章', exact: true }).click();
  await expect(page.getByText('原型支持不超过 100 万字符的单章 XHTML。', { exact: true })).toBeVisible(); expect(await backup(page)).toBe(source);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
});
