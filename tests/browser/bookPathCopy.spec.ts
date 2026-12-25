import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import type { DraftOrigin, DraftRecord, DraftSummary } from '../../src/core/drafts';
import { createZipNameBookFixture, nameSource, plainCss, plainCssPath, prefixCss, prefixCssEdited, prefixCssPath } from '../fixtures/zipNameIdentity';
import { createVisibilityGroupsFixture, visibilityNote, visibilityPaths } from '../fixtures/filePathVisibility';
import { chapterOne, chapterTwo, createFixture, paths } from '../fixtures/book';
import { captureRenderProbePageIDs } from './renderWarnings';

type CopyMode = 'copied' | 'denied' | 'throw' | 'pending';
interface CopyHarness {
  calls: string[]; mode: CopyMode; reads: number; fallbacks: number;
  requests: { resolve: () => void; reject: () => void; settled: boolean }[];
  clipboard: { writeText: (path: string) => Promise<void>; readText: () => Promise<string> };
}
type CopyWindow = typeof window & { pathCopyHarness: CopyHarness };
const copy = (page: Page) => page.getByRole('button', { name: '复制当前书内实际路径', exact: true });
const status = (page: Page) => page.locator('.book-path-copy [role="status"]');
const input = (page: Page) => page.getByLabel('文件路径筛选', { exact: true });
const file = (page: Page, path: string) => page.locator(`.book-files button.file-item[title="${path}"]`);
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const action = (page: Page, name: string) => page.locator('.history-actions').getByRole('button', { name, exact: true });
const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  captureRenderProbePageIDs(page);
  const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
  page.on('console', message => { if (/update listener:|Cannot update a component.*while rendering/.test(message.text())) failures.push(message.text()); });
  // This records explicit writes, not a real operating-system clipboard or a
  // browser permission pass. An accidental read/fallback is also observable.
  await page.addInitScript(() => {
    const state: CopyHarness = { calls: [], mode: 'copied', reads: 0, fallbacks: 0, requests: [], clipboard: {
      writeText(path: string) {
        if (this !== state.clipboard) throw new Error('Unbound clipboard writer');
        state.calls.push(path);
        if (state.mode === 'throw') throw new Error('Controlled synchronous failure');
        if (state.mode === 'denied') return Promise.reject(new Error('Controlled denied write'));
        if (state.mode === 'pending') return new Promise<void>((resolve, reject) => state.requests.push({ resolve, reject: () => reject(new Error('Controlled late denial')), settled: false }));
        return Promise.resolve();
      },
      readText() { state.reads++; return Promise.reject(new Error('Clipboard reads are not allowed')); },
    } };
    (window as CopyWindow).pathCopyHarness = state;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: state.clipboard });
    document.execCommand = () => { state.fallbacks++; return false; };
  });
});
test.afterEach(async ({ page }) => {
  expect(errors.get(page)).toEqual([]);
  expect(await page.evaluate(() => { const state = (window as CopyWindow).pathCopyHarness; return [state.reads, state.fallbacks]; })).toEqual([0, 0]);
});

async function mode(page: Page, value: CopyMode) { await page.evaluate(value => { (window as CopyWindow).pathCopyHarness.mode = value; }, value); }
async function calls(page: Page) { return page.evaluate(() => (window as CopyWindow).pathCopyHarness.calls); }
async function settle(page: Page, index: number, denied = false) {
  await page.evaluate(({ index, denied }) => {
    const request = (window as CopyWindow).pathCopyHarness.requests[index];
    if (!request || request.settled) throw new Error('Expected one outstanding controlled write');
    request.settled = true; if (denied) request.reject(); else request.resolve();
    return new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }, { index, denied });
}
async function ready(page: Page, path = paths.one, standalone = false) {
  if (standalone) await expect(page.locator('.breadcrumbs strong')).toHaveText(path);
  else await expect(page.getByLabel('选择书内文件', { exact: true })).toHaveValue(path);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
}
async function open(page: Page, info?: TestInfo) {
  const bytes = await createZipNameBookFixture(); if (info) await writeFile(info.outputPath('path-copy-input.epub'), bytes);
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'path-copy.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await expect(file(page, paths.one)).toHaveClass(/active/); await ready(page);
  await expect(copy(page)).toBeEnabled(); await expect(status(page)).toHaveText(''); expect(await calls(page)).toEqual([]); return bytes;
}
async function backup(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), action(page, '源码备份').click()]); return readFile((await download.path())!, 'utf8');
}
async function history(page: Page, undo: number, redo: number) {
  await expect(action(page, '撤销').locator('.history-count')).toHaveText(String(undo));
  await expect(action(page, '重做').locator('.history-count')).toHaveText(String(redo));
}
async function selectCssNumber(page: Page) {
  await action(page, '跳转行').click(); await page.getByLabel('行号或行号:列号').fill(`1:${prefixCss.indexOf('90') + 1}`);
  await page.getByRole('dialog', { name: '跳转到源码行', exact: true }).getByRole('button', { name: '跳转', exact: true }).click();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.press('Shift+ArrowRight');
}
async function editCss(page: Page) { await selectCssNumber(page); await page.keyboard.insertText('91'); await ready(page, prefixCssPath); }
async function save(page: Page) {
  await page.locator('.draft-status-bar').getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.locator('.draft-status')).toHaveText('草稿已保存到本机');
}
async function stored(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => { const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    try {
      const tx = db.transaction(['origins', 'drafts', 'heads'], 'readonly');
      const complete = new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error); });
      const rows = await Promise.all(['origins', 'drafts', 'heads'].map(name => new Promise<unknown[]>((resolve, reject) => { const request = tx.objectStore(name).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); })));
      await complete;
      const origins = await Promise.all((rows[0] as DraftOrigin[]).map(async origin => ({ id: origin.id, bytes: origin.bytes.length,
        sha256: [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(origin.bytes)))].map(byte => byte.toString(16).padStart(2, '0')).join('') })));
      return { origins, drafts: rows[1] as DraftRecord[], heads: rows[2] as DraftSummary[] };
    } finally { db.close(); }
  });
}
async function exportBook(page: Page, info: TestInfo, bytes: Uint8Array, name: string, edited = false) {
  await page.getByRole('button', { name: '检查书籍', exact: true }).click(); await expect(page.locator('.check-title')).toContainText('基础检查通过（不代替 EPUBCheck）');
  await page.getByRole('button', { name: '关闭检查', exact: true }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.header-actions').getByRole('button', { name: '导出 EPUB', exact: true }).click()]);
  const output = info.outputPath(name); await download.saveAs(output);
  const before = await JSZip.loadAsync(bytes, { checkCRC32: true }), after = await JSZip.loadAsync(await readFile(output), { checkCRC32: true });
  expect(Object.keys(after.files).sort()).toEqual(Object.keys(before.files).sort()); expect(Object.keys(after.files)).toHaveLength(11);
  for (const [path, entry] of Object.entries(before.files)) expect(await after.file(path)!.async('uint8array')).toEqual(edited && path === prefixCssPath ? new TextEncoder().encode(prefixCssEdited) : await entry.async('uint8array'));
}

test('explicit copying uses real hidden and plain paths and preserves CRLF source selections and a real redo branch in the unchanged full export', async ({ page }, info) => {
  const bytes = await open(page, info); await file(page, prefixCssPath).click(); await ready(page, prefixCssPath);
  await editCss(page); await action(page, '撤销').click(); await ready(page, prefixCssPath); await history(page, 0, 1);
  await selectCssNumber(page);
  const cursor = await page.getByRole('button', { name: '源码光标位置', exact: true }).textContent(), selection = await page.getByLabel('源码选区统计', { exact: true }).textContent();
  await input(page).fill('not-a-book-path'); await expect(page.locator('.book-files button.file-item')).toHaveCount(0); await expect(copy(page)).toBeEnabled();
  await copy(page).click(); await expect(status(page)).toHaveText('已复制实际路径（不是显示转义或链接）。'); expect(await calls(page)).toEqual([prefixCssPath]);
  await expect(page.getByRole('button', { name: '源码光标位置', exact: true })).toHaveText(cursor!); await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(selection!);
  expect(await backup(page)).toBe(prefixCss); await history(page, 0, 1);
  await input(page).fill('names.css'); await file(page, plainCssPath).click(); await ready(page, plainCssPath); await expect(status(page)).toHaveText('');
  await copy(page).click(); await expect(status(page)).toContainText('已复制实际路径'); expect(await backup(page)).toBe(plainCss);
  await input(page).fill(''); await file(page, prefixCssPath).click(); await ready(page, prefixCssPath); await history(page, 0, 1); expect(await backup(page)).toBe(prefixCss);
  await file(page, paths.one).click(); await ready(page); await copy(page).click(); await expect(status(page)).toContainText('已复制实际路径');
  expect(await calls(page)).toEqual([prefixCssPath, plainCssPath, paths.one]); expect(await backup(page)).toBe(nameSource);
  await expect(page.locator('.modified')).toHaveCount(0); await exportBook(page, info, bytes, 'path-copy-unchanged.epub');
});

test('copy feedback never enters a raw CSS draft, original ZIP identity or edited full export and is absent after restoration', async ({ page }, info) => {
  const bytes = await open(page, info); await file(page, prefixCssPath).click(); await ready(page, prefixCssPath); await editCss(page);
  await copy(page).click(); await expect(status(page)).toContainText('已复制实际路径'); await save(page); await history(page, 1, 0);
  const data = await stored(page), fingerprint = createHash('sha256').update(bytes).digest('hex');
  expect(data.origins).toEqual([{ id: `epub:${fingerprint}`, bytes: bytes.length, sha256: fingerprint }]); expect(data.drafts).toHaveLength(1); expect(data.heads).toHaveLength(1);
  const record = data.drafts[0]; expect(record.schema).toBe(1); expect(record.originId).toBe(`epub:${fingerprint}`);
  expect(record.snapshot).toMatchObject({ activePath: prefixCssPath, source: prefixCssEdited, changes: [[prefixCssPath, prefixCssEdited]], pending: null });
  expect(Object.keys(record.snapshot).sort()).toEqual(['activePath', 'source', 'changes', 'revision', 'lastChapter', 'mobileView', 'codeSelection', 'readingScroll', 'pending'].sort());
  expect(data.heads[0]).toMatchObject({ id: record.id, originId: record.originId, version: record.version, changedFiles: 1, hasPending: false });
  expect(await calls(page)).toEqual([prefixCssPath]); await page.reload();
  const recovery = page.getByRole('dialog', { name: '本地草稿', exact: true }); await expect(recovery).toBeVisible(); await recovery.getByRole('button', { name: '恢复草稿', exact: true }).click(); await expect(recovery).not.toBeVisible();
  await ready(page, prefixCssPath); await expect(status(page)).toHaveText(''); await expect(copy(page)).toBeEnabled(); expect(await calls(page)).toEqual([]);
  expect(await backup(page)).toBe(prefixCssEdited); await history(page, 0, 0); await copy(page).click(); await expect(status(page)).toContainText('已复制实际路径'); expect(await calls(page)).toEqual([prefixCssPath]);
  const restored = await stored(page); expect(restored.origins).toEqual(data.origins); expect(restored.drafts).toHaveLength(1); expect(restored.heads).toHaveLength(1);
  expect(restored.drafts[0]).toMatchObject({ id: record.id, schema: 1, originId: record.originId, snapshot: { activePath: prefixCssPath, source: prefixCssEdited, changes: [[prefixCssPath, prefixCssEdited]], pending: null } });
  expect(restored.drafts[0].version).toBeGreaterThanOrEqual(record.version);
  expect(restored.heads[0]).toMatchObject({ id: record.id, originId: record.originId, version: restored.drafts[0].version, changedFiles: 1, hasPending: false });
  await file(page, paths.one).click(); await ready(page); await expect(reading(page).locator('p.accent')).toHaveCSS('color', 'rgb(70, 80, 91)');
  await exportBook(page, info, bytes, 'path-copy-edited.epub', true);
});

test('missing APIs, blocked getters, synchronous failures and denied writes have honest feedback and never read, fall back or automatically retry', async ({ page }) => {
  await open(page);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }));
  await copy(page).click(); await expect(status(page)).toHaveText('浏览器未提供剪贴板写入，请手动复制实际路径。'); expect(await calls(page)).toEqual([]);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, get() { throw new Error('Controlled inaccessible API'); } }));
  await copy(page).click(); await expect(status(page)).toHaveText('浏览器未提供剪贴板写入，请手动复制实际路径。'); expect(await calls(page)).toEqual([]);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: (window as CopyWindow).pathCopyHarness.clipboard }));
  for (const value of ['throw', 'denied'] as const) {
    await mode(page, value); await copy(page).click(); await expect(status(page)).toHaveText('未能确认复制成功，请检查浏览器权限或手动复制实际路径。'); await expect(copy(page)).toBeEnabled();
  }
  expect(await calls(page)).toEqual([paths.one, paths.one]); await mode(page, 'copied');
  expect(await calls(page)).toEqual([paths.one, paths.one]); await copy(page).click(); await expect(status(page)).toContainText('已复制实际路径');
  expect(await calls(page)).toEqual([paths.one, paths.one, paths.one]); expect(await backup(page)).toBe(nameSource); await history(page, 0, 0);
});

test('one unresolved write rejects duplicate actions without claiming success or pausing editing, filtering and navigation', async ({ page }) => {
  await open(page); await mode(page, 'pending'); await copy(page).click(); await expect(status(page)).toHaveText('正在请求复制实际路径…');
  await expect(status(page)).toHaveAttribute('aria-busy', 'true'); await expect(copy(page)).toBeDisabled();
  await copy(page).dispatchEvent('click'); await copy(page).dispatchEvent('click'); expect(await calls(page)).toEqual([paths.one]);
  await expect(file(page, paths.two)).toBeEnabled(); await expect(input(page)).toBeEnabled(); await expect(page.getByRole('button', { name: '下一章', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '自动换行', exact: true }).click(); await expect(status(page)).toHaveText('正在请求复制实际路径…');
  await settle(page, 0); await expect(status(page)).toHaveText('已复制实际路径（不是显示转义或链接）。'); await expect(status(page)).toHaveAttribute('aria-busy', 'false'); await expect(copy(page)).toBeEnabled();
  expect(await calls(page)).toEqual([paths.one]); expect(await backup(page)).toBe(nameSource); await history(page, 0, 0);
});

test('keyboard copy retains button focus through a rejected write and allows Enter to retry', async ({ page }) => {
  await open(page);
  await mode(page, 'pending');
  await copy(page).focus();
  await page.keyboard.press('Enter');
  await expect(status(page)).toHaveAttribute('aria-busy', 'true');
  await expect(copy(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(copy(page)).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await calls(page)).toEqual([paths.one]);
  await settle(page, 0, true);
  await expect(copy(page)).toBeEnabled();
  await expect(copy(page)).toBeFocused();
  await mode(page, 'copied');
  await page.keyboard.press('Enter');
  await expect(status(page)).toContainText('已复制实际路径');
  expect(await calls(page)).toEqual([paths.one, paths.one]);
});

test('a late fulfilled write cannot replace a newer pending request even when the active path returns through an ABA chapter switch', async ({ page }) => {
  await open(page); await mode(page, 'pending'); await copy(page).click(); await expect(status(page)).toHaveText('正在请求复制实际路径…');
  await page.getByRole('button', { name: '下一章', exact: true }).click(); await ready(page, paths.two); await expect(status(page)).toHaveText(''); await expect(copy(page)).toBeEnabled();
  await page.getByRole('button', { name: '上一章', exact: true }).click(); await ready(page); await expect(status(page)).toHaveText(''); await copy(page).click();
  await settle(page, 0); await expect(status(page)).toHaveText('正在请求复制实际路径…'); await expect(copy(page)).toBeDisabled(); expect(await calls(page)).toEqual([paths.one, paths.one]);
  await settle(page, 1); await expect(status(page)).toContainText('已复制实际路径'); await expect(copy(page)).toBeEnabled(); expect(await backup(page)).toBe(nameSource); await history(page, 0, 0);
});

test('late rejections are retired across a same-path new project and late successes after standalone import have no stale UI', async ({ page }) => {
  await open(page); await mode(page, 'pending'); await copy(page).click(); await expect(status(page)).toHaveText('正在请求复制实际路径…');
  const newSource = chapterOne.replace('第一章的原始文字。', '同路径的新书项目。');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'new-copy-project.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.one]: newSource })) });
  await expect(reading(page).getByText('同路径的新书项目。', { exact: true })).toBeVisible(); await ready(page); expect(await backup(page)).toBe(newSource);
  await expect(status(page)).toHaveText(''); await expect(copy(page)).toBeEnabled(); await copy(page).click();
  await settle(page, 0, true); await expect(status(page)).toHaveText('正在请求复制实际路径…'); await expect(copy(page)).toBeDisabled();
  await settle(page, 1); await expect(status(page)).toContainText('已复制实际路径'); expect(await calls(page)).toEqual([paths.one, paths.one]);
  await copy(page).click(); await expect(status(page)).toHaveText('正在请求复制实际路径…');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'copy-standalone.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(chapterTwo) });
  await ready(page, 'copy-standalone.xhtml', true); await expect(copy(page)).toHaveCount(0); await settle(page, 2); await expect(status(page)).toHaveCount(0);
  expect(await backup(page)).toBe(chapterTwo); await history(page, 0, 0);
});

test('filter and both editor composition, pending reading text and modals pause the explicit copy action and retire old feedback', async ({ page }) => {
  await open(page);
  // Exercise the same-tick guard before disabled props can be committed, not
  // only a click on an already-disabled native button.
  await input(page).evaluate(element => {
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    document.querySelector<HTMLButtonElement>('.book-path-copy button')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await expect(copy(page)).toBeDisabled(); await copy(page).dispatchEvent('click'); expect(await calls(page)).toEqual([]); await input(page).dispatchEvent('compositionend'); await expect(copy(page)).toBeEnabled();
  await page.locator('.cm-content').dispatchEvent('compositionstart'); await expect(copy(page)).toBeDisabled(); await copy(page).dispatchEvent('click'); await page.locator('.cm-content').dispatchEvent('compositionend'); await ready(page); await expect(copy(page)).toBeEnabled();
  await reading(page).locator('p.accent').click(); await page.locator('.reading-pane').getByRole('button', { name: '编辑文字', exact: true }).click();
  const pending = page.getByLabel('编辑段落文字'); await pending.fill('未提交的路径复制测试'); await pending.dispatchEvent('compositionstart');
  await expect(copy(page)).toBeDisabled(); await copy(page).dispatchEvent('click'); await pending.dispatchEvent('compositionend'); await expect(copy(page)).toBeDisabled();
  await page.locator('.inline-editor').getByRole('button', { name: '取消', exact: true }).click(); await ready(page); expect(await calls(page)).toEqual([]);
  await mode(page, 'pending'); await copy(page).click(); await expect(status(page)).toHaveText('正在请求复制实际路径…');
  await page.locator('.header-actions').getByRole('button', { name: '书籍信息', exact: true }).click(); await expect(copy(page)).toBeDisabled(); await copy(page).dispatchEvent('click'); await expect(status(page)).toHaveText('');
  await settle(page, 0); await expect(status(page)).toHaveText('');
  await page.getByRole('dialog', { name: '书籍信息', exact: true }).getByRole('button', { name: '关闭信息', exact: true }).click();
  await expect(copy(page)).toBeEnabled(); await expect(status(page)).toHaveText(''); expect(await calls(page)).toEqual([paths.one]); expect(await backup(page)).toBe(nameSource); await history(page, 0, 0);
});

test('busy and failed replacement retire the copy request without changing the real path, raw query, source or redo branch', async ({ page }) => {
  await open(page); await file(page, prefixCssPath).click(); await ready(page, prefixCssPath); await editCss(page); await action(page, '撤销').click(); await ready(page, prefixCssPath); await history(page, 0, 1);
  await input(page).fill('names.css'); await save(page); await mode(page, 'pending'); await copy(page).click(); await expect(status(page)).toHaveText('正在请求复制实际路径…');
  page.on('dialog', dialog => dialog.accept()); let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/latest-test.epub', async route => { await gate; await route.fulfill({ status: 500, body: 'controlled copy load failure' }); });
  try {
    const requested = page.waitForRequest(request => request.url().endsWith('/latest-test.epub'));
    await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click(); await requested;
    await expect(copy(page)).toBeDisabled(); await copy(page).dispatchEvent('click'); await expect(status(page)).toHaveText(''); await settle(page, 0, true); await expect(status(page)).toHaveText('');
    await expect(page.getByLabel('选择书内文件', { exact: true })).toHaveValue(prefixCssPath); await expect(input(page)).toHaveValue('names.css'); expect(await calls(page)).toEqual([prefixCssPath]);
  } finally { release(); }
  await expect(copy(page)).toBeEnabled(); await expect(status(page)).toHaveText(''); await expect(page.locator('.workspace-footer [role="status"]')).toContainText('无法读取示例 EPUB');
  expect(await backup(page)).toBe(prefixCss); await history(page, 0, 1); await action(page, '重做').click(); await ready(page, prefixCssPath); expect(await backup(page)).toBe(prefixCssEdited); await history(page, 1, 0);
});

test('direction characters in spine and non-spine paths are copied as actual characters, never visible escapes, while raw filtering and numbering remain intact', async ({ page }) => {
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'copy-groups.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createVisibilityGroupsFixture()) });
  await expect(file(page, paths.one)).toHaveClass(/active/); await ready(page); expect(await calls(page)).toEqual([]);
  await input(page).fill(visibilityPaths.second); await expect(file(page, visibilityPaths.second).locator('.file-icon')).toHaveText('02'); await file(page, visibilityPaths.second).click(); await ready(page, visibilityPaths.second);
  await copy(page).click(); await expect(status(page)).toContainText('已复制实际路径'); expect(await backup(page)).toBe(chapterTwo); await history(page, 0, 0);
  await input(page).fill(visibilityPaths.note); await file(page, visibilityPaths.note).click(); await ready(page, visibilityPaths.note); await copy(page).click(); await expect(status(page)).toContainText('已复制实际路径');
  await expect(page.locator('.file-path-note code')).toHaveText('Ghost/\\uFEFFnote.xhtml'); expect(await calls(page)).toEqual([visibilityPaths.second, visibilityPaths.note]);
  expect(await backup(page)).toBe(visibilityNote); await history(page, 0, 0); await expect(page.locator('.modified')).toHaveCount(0);
  await page.getByRole('button', { name: '检查书籍', exact: true }).click(); await expect(page.locator('.check-title')).toContainText('基础检查通过（不代替 EPUBCheck）');
});
