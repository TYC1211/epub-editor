import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import type { DraftOrigin, DraftRecord, DraftSummary } from '../../src/core/drafts';
import { createZipNameBookFixture, nameSource, plainCss, plainCssPath, prefixCss, prefixCssEdited, prefixCssPath } from '../fixtures/zipNameIdentity';
import { createVisibilityGroupsFixture, visibilityDirCss, visibilityNote, visibilityPaths } from '../fixtures/filePathVisibility';
import { chapterTwo, paths } from '../fixtures/book';

const file = (page: Page, path: string) => page.locator(`.book-files button.file-item[title="${path}"]`);
const input = (page: Page) => page.getByLabel('文件路径筛选', { exact: true });
const note = (page: Page) => page.locator('.file-path-note');
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const action = (page: Page, name: string) => page.locator('.history-actions').getByRole('button', { name, exact: true });
const failures = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = []; failures.set(page, errors);
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  page.on('console', message => { if (/update listener:|Cannot update a component.*while rendering/.test(message.text())) errors.push(message.text()); });
});
test.afterEach(({ page }) => { expect(failures.get(page)).toEqual([]); });

async function ready(page: Page, path = paths.one) {
  await expect(page.getByLabel('选择书内文件', { exact: true })).toHaveValue(path);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
}
async function open(page: Page, info: TestInfo) {
  const bytes = await createZipNameBookFixture(); await writeFile(info.outputPath('path-display-input.epub'), bytes);
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'path-display.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await expect(file(page, paths.one)).toHaveClass(/active/); await ready(page); return bytes;
}
async function backup(page: Page) {
  const [item] = await Promise.all([page.waitForEvent('download'), action(page, '源码备份').click()]); return readFile((await item.path())!, 'utf8');
}
async function history(page: Page, undo: number, redo: number) {
  await expect(action(page, '撤销').locator('.history-count')).toHaveText(String(undo));
  await expect(action(page, '重做').locator('.history-count')).toHaveText(String(redo));
}
async function editCss(page: Page) {
  await action(page, '跳转行').click(); await page.getByLabel('行号或行号:列号').fill(`1:${prefixCss.indexOf('90') + 1}`);
  await page.getByRole('dialog', { name: '跳转到源码行', exact: true }).getByRole('button', { name: '跳转', exact: true }).click();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.insertText('91'); await ready(page, prefixCssPath);
}
async function save(page: Page) {
  await page.locator('.draft-status-bar').getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.locator('.draft-status')).toHaveText('草稿已保存到本机');
}
async function drafts(page: Page) {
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
async function exportBook(page: Page, info: TestInfo, input: Uint8Array, name: string, edited = false) {
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  await expect(page.locator('.check-title')).toContainText('基础检查通过（不代替 EPUBCheck）');
  await page.getByRole('button', { name: '关闭检查', exact: true }).click();
  const [item] = await Promise.all([page.waitForEvent('download'), page.locator('.header-actions').getByRole('button', { name: '导出 EPUB', exact: true }).click()]);
  const path = info.outputPath(name); await item.saveAs(path);
  const before = await JSZip.loadAsync(input, { checkCRC32: true }), after = await JSZip.loadAsync(await readFile(path), { checkCRC32: true });
  expect(Object.keys(after.files).sort()).toEqual(Object.keys(before.files).sort()); expect(Object.keys(after.files)).toHaveLength(11);
  for (const [path, entry] of Object.entries(before.files)) expect(await after.file(path)!.async('uint8array')).toEqual(edited && path === prefixCssPath ? new TextEncoder().encode(prefixCssEdited) : await entry.async('uint8array'));
}

test('a visible escape distinguishes the real prefix name while filtering and opening keep raw paths and full original bytes', async ({ page }, info) => {
  const bytes = await open(page, info); await expect(file(page, plainCssPath).locator('bdi')).toHaveText('names.css');
  await expect(file(page, plainCssPath).locator('.file-path-marker')).toHaveCount(0);
  await expect(file(page, prefixCssPath).locator('bdi')).toHaveText('\\uFEFFnames.css');
  await expect(file(page, prefixCssPath).locator('.file-path-marker')).toHaveAttribute('aria-label', '路径含 1 个已标示的不可见或方向字符');
  await expect(file(page, prefixCssPath).locator('.file-path-marker')).toHaveAttribute('title', '可视路径：\\uFEFFnames.css');
  await file(page, prefixCssPath).click(); await ready(page, prefixCssPath); expect(await backup(page)).toBe(prefixCss);
  await expect(note(page).locator('code')).toHaveText('\\uFEFFnames.css'); await expect(note(page).locator('code')).toHaveAttribute('dir', 'ltr');
  await input(page).fill('names.css'); await expect(page.locator('.book-files button.file-item')).toHaveCount(2);
  for (const [query, count] of [['\\uFEFF', 1], ['%EF%BB%BF', 0]] as const) {
    await input(page).fill(query); await expect(page.locator('.book-files button.file-item')).toHaveCount(count);
    if (count) await expect(file(page, prefixCssPath)).toBeVisible();
    await expect(note(page).locator('code')).toHaveText('\\uFEFFnames.css'); expect(await backup(page)).toBe(prefixCss); await history(page, 0, 0);
  }
  await input(page).fill('names.css'); await file(page, plainCssPath).click(); await ready(page, plainCssPath);
  await expect(note(page)).toHaveCount(0); expect(await backup(page)).toBe(plainCss);
  await input(page).fill(''); await file(page, paths.one).click(); await ready(page); expect(await backup(page)).toBe(nameSource);
  await expect(page.locator('.modified')).toHaveCount(0); await exportBook(page, info, bytes, 'path-display-unchanged.epub');
});

test('the visible path never enters an edited CSS draft or full export and is recomputed after restoring the raw identity', async ({ page }, info) => {
  const bytes = await open(page, info); await file(page, prefixCssPath).click(); await ready(page, prefixCssPath);
  await editCss(page); expect(await backup(page)).toBe(prefixCssEdited); await history(page, 1, 0); await save(page);
  const stored = await drafts(page); expect(stored.drafts).toHaveLength(1); expect(stored.heads).toHaveLength(1);
  const fingerprint = createHash('sha256').update(bytes).digest('hex'), record = stored.drafts[0]; expect(record.schema).toBe(1);
  expect(stored.origins).toEqual([{ id: `epub:${fingerprint}`, bytes: bytes.length, sha256: fingerprint }]);
  expect(record.originId).toBe(`epub:${fingerprint}`);
  expect(record.snapshot).toMatchObject({ activePath: prefixCssPath, source: prefixCssEdited, changes: [[prefixCssPath, prefixCssEdited]], pending: null });
  expect(Object.keys(record.snapshot).sort()).toEqual(['activePath', 'source', 'changes', 'revision', 'lastChapter', 'mobileView', 'codeSelection', 'readingScroll', 'pending'].sort());
  expect(stored.heads[0]).toMatchObject({ id: record.id, originId: record.originId, version: record.version, changedFiles: 1, hasPending: false });
  await page.reload(); const panel = page.getByRole('dialog', { name: '本地草稿', exact: true }); await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: '恢复草稿', exact: true }).click(); await expect(panel).not.toBeVisible(); await ready(page, prefixCssPath);
  await expect(note(page).locator('code')).toHaveText('\\uFEFFnames.css'); expect(await backup(page)).toBe(prefixCssEdited); await history(page, 0, 0);
  const restored = await drafts(page); expect(restored.origins).toEqual(stored.origins);
  expect(restored.drafts).toHaveLength(1); expect(restored.heads).toHaveLength(1);
  expect(restored.drafts[0]).toMatchObject({ id: record.id, schema: 1, originId: record.originId,
    snapshot: { activePath: prefixCssPath, source: prefixCssEdited, changes: [[prefixCssPath, prefixCssEdited]], pending: null } });
  expect(restored.drafts[0].version).toBeGreaterThanOrEqual(record.version);
  expect(restored.heads[0]).toMatchObject({ id: record.id, originId: record.originId, version: restored.drafts[0].version, changedFiles: 1, hasPending: false });
  await file(page, plainCssPath).click(); await ready(page, plainCssPath); expect(await backup(page)).toBe(plainCss); await expect(note(page)).toHaveCount(0);
  await file(page, paths.one).click(); await ready(page); await expect(reading(page).locator('p.accent')).toHaveCSS('color', 'rgb(70, 80, 91)');
  await exportBook(page, info, bytes, 'path-display-edited.epub', true);
});

test('spine numbering, non-spine XHTML and assets flag full-path characters even when a resource basename itself is plain', async ({ page }) => {
  const bytes = await createVisibilityGroupsFixture(); await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'path-groups.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await expect(file(page, paths.one)).toHaveClass(/active/); await ready(page);
  await expect(file(page, visibilityPaths.second).locator('bdi')).toHaveText('\\u200Ftwo.xhtml');
  await expect(file(page, visibilityPaths.second).locator('.file-icon')).toHaveText('02');
  await expect(file(page, visibilityPaths.note).locator('bdi')).toHaveText('\\uFEFFnote.xhtml');
  const asset = page.locator(`.asset-item[title="${visibilityPaths.image}"]`);
  await expect(asset.locator('bdi')).toHaveText('pixel.png'); await expect(asset.locator('.file-path-marker')).toHaveAttribute('title', '可视路径：Ghost/\\u200Bdir/pixel.png');
  await input(page).fill(visibilityPaths.second); await expect(page.locator('.book-files button.file-item')).toHaveCount(1);
  await expect(file(page, visibilityPaths.second).locator('.file-icon')).toHaveText('02');
  await file(page, visibilityPaths.second).click(); await ready(page, visibilityPaths.second); expect(await backup(page)).toBe(chapterTwo);
  await expect(note(page).locator('code')).toHaveText('OPS/Text/\\u200Ftwo.xhtml'); await history(page, 0, 0);
  await input(page).fill(visibilityPaths.note); await expect(page.locator('.book-files button.file-item')).toHaveCount(1);
  await file(page, visibilityPaths.note).click(); await ready(page, visibilityPaths.note); expect(await backup(page)).toBe(visibilityNote);
  await expect(note(page).locator('code')).toHaveText('Ghost/\\uFEFFnote.xhtml'); await history(page, 0, 0);
  await input(page).fill('Ghost/\\uFEFFnote.xhtml'); await expect(page.locator('.book-files button.file-item')).toHaveCount(1);
  await expect(file(page, visibilityPaths.note)).toBeVisible();
  await expect(note(page).locator('code')).toHaveText('Ghost/\\uFEFFnote.xhtml'); expect(await backup(page)).toBe(visibilityNote);
  await input(page).fill(''); await expect(file(page, visibilityPaths.second).locator('.file-icon')).toHaveText('02');
  await expect(page.getByRole('button', { name: '上一章', exact: true })).toBeDisabled(); await expect(page.getByRole('button', { name: '下一章', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '检查书籍', exact: true }).click(); await expect(page.locator('.check-title')).toContainText('基础检查通过（不代替 EPUBCheck）');
});

test('the narrow file selector displays marked paths but opens their unmodified file identities', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const bytes = await createVisibilityGroupsFixture();
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'path-groups.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await ready(page);
  await expect(page.locator('.sidebar')).toBeHidden();
  const selector = page.getByLabel('选择书内文件');
  await expect(selector).toBeVisible();
  const targets = [
    [plainCssPath, 'names.css', plainCss],
    [prefixCssPath, '\\uFEFFnames.css', prefixCss],
    [visibilityPaths.second, 'OPS/Text/\\u200Ftwo.xhtml', chapterTwo],
    [visibilityPaths.note, 'Ghost/\\uFEFFnote.xhtml', visibilityNote],
    [visibilityPaths.dirCss, 'Ghost/\\u200Bdir/dir.css', visibilityDirCss],
  ];
  const options = Object.fromEntries(await selector.locator('option').evaluateAll(items =>
    (items as HTMLOptionElement[]).map(option => [option.value, option.label])));
  expect(targets.map(([path]) => options[path])).toEqual(targets.map(([, label]) => label));
  expect(options[paths.one]).toBe('one.xhtml');
  expect(options[visibilityPaths.image]).toBeUndefined();

  for (const [path, label, source] of targets) {
    await selector.selectOption({ label });
    await expect(selector).toHaveValue(path);
    await ready(page, path);
    await page.locator('.mobile-tabs').getByRole('button', { name: '代码', exact: true }).click();
    expect(await backup(page)).toBe(source);
    await history(page, 0, 0);
  }
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('the document bar distinguishes marked EPUB paths on desktop and narrow screens without changing the open file identity', async ({ page }) => {
  const bytes = await createVisibilityGroupsFixture();
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'path-groups.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await ready(page);
  const bar = page.locator('.breadcrumbs'), current = bar.locator('strong');
  const selector = page.getByLabel('选择书内文件', { exact: true });

  await file(page, plainCssPath).click(); await expect(current).toHaveText('names.css');
  await file(page, prefixCssPath).click(); await expect(current).toHaveText('\\uFEFFnames.css');
  await expect(current.locator('bdi')).toHaveAttribute('dir', 'ltr');
  await expect(bar).toHaveAttribute('title', '\\uFEFFnames.css');
  await ready(page, prefixCssPath); expect(await backup(page)).toBe(prefixCss);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.sidebar')).toBeHidden();
  await expect(current).toHaveText('\\uFEFFnames.css');
  await expect(bar).toHaveAttribute('title', '\\uFEFFnames.css');
  await selector.selectOption({ value: visibilityPaths.dirCss });
  await ready(page, visibilityPaths.dirCss);
  await expect(current).toHaveText('Ghost/\\u200Bdir/dir.css');
  await expect(bar).toHaveAttribute('title', 'Ghost/\\u200Bdir/dir.css');
  await page.locator('.mobile-tabs').getByRole('button', { name: '代码', exact: true }).click();
  expect(await backup(page)).toBe(visibilityDirCss);

  await selector.selectOption({ value: visibilityPaths.second }); await ready(page, visibilityPaths.second);
  await expect(current).toHaveText('OPS/Text/\\u200Ftwo.xhtml');
  await selector.selectOption({ value: paths.one }); await ready(page);
  await expect(current).toHaveText(paths.one);
  await expect(bar).toHaveAttribute('title', paths.one);
  await history(page, 0, 0);
  await expect(page.locator('.modified')).toHaveCount(0);
});

for (const layout of ['desktop', 'narrow'] as const) {
  test(`source dialogs identify the original EPUB file (${layout})`, async ({ page }) => {
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const bytes = await createZipNameBookFixture();
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'source-dialogs.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
    await ready(page);
    const select = page.getByLabel('选择书内文件', { exact: true });
    const openFile = async (path: string) => {
      if (layout === 'narrow') {
        await select.selectOption({ value: path });
        await page.locator('.mobile-tabs').getByRole('button', { name: '代码', exact: true }).click();
      } else await file(page, path).click();
      await ready(page, path);
    };
    const openDialog = async (button: string, title: string, label: string, suffix = '') => {
      await action(page, button).click();
      const dialog = page.getByRole('dialog', { name: title, exact: true });
      await expect(dialog).toBeVisible();
      const header = dialog.locator('.draft-header p');
      expect.soft(await header.textContent()).toBe(label + suffix);
      expect.soft(await header.locator('bdi[dir="ltr"]').allTextContents()).toEqual([label]);
      return dialog;
    };
    const close = async (dialog: ReturnType<Page['getByRole']>) => {
      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();
    };

    await openFile(plainCssPath);
    await close(await openDialog('原文对照', '原文对照', 'names.css', ' · 内容与原始文件一致'));
    await openFile(prefixCssPath);
    const marked = '\\uFEFFnames.css';
    await close(await openDialog('原文对照', '原文对照', marked, ' · 内容与原始文件一致'));
    await close(await openDialog('源码替换', '当前文件源码替换', marked));
    await close(await openDialog('跳转行', '跳转到源码行', marked));
    await editCss(page);
    expect(await backup(page)).toBe(prefixCssEdited);
    const restore = await openDialog('恢复原文', '恢复当前文件原文', marked);
    await restore.getByRole('button', { name: '确认恢复此文件', exact: true }).click();
    await expect(restore).not.toBeVisible();
    await ready(page, prefixCssPath);
    expect(await backup(page)).toBe(prefixCss);
    await action(page, '撤销').click();
    expect(await backup(page)).toBe(prefixCssEdited);
    await openFile(plainCssPath);
    expect(await backup(page)).toBe(plainCss);
  });
}

test('display hints never bypass paused filtering or row guards and a controlled failed replacement preserves the actual source redo branch', async ({ page }, info) => {
  await open(page, info); await file(page, prefixCssPath).click(); await ready(page, prefixCssPath); await editCss(page);
  await action(page, '撤销').click(); await ready(page, prefixCssPath); await history(page, 0, 1);
  await input(page).fill('names.css'); await input(page).dispatchEvent('compositionstart');
  await expect(file(page, plainCssPath)).toBeDisabled(); await file(page, plainCssPath).dispatchEvent('click');
  await expect(note(page).locator('code')).toHaveText('\\uFEFFnames.css'); expect(await backup(page)).toBe(prefixCss); await history(page, 0, 1);
  await input(page).dispatchEvent('compositionend');
  await page.locator('.header-actions').getByRole('button', { name: '书籍信息', exact: true }).click();
  await expect(file(page, plainCssPath)).toBeDisabled(); await file(page, plainCssPath).dispatchEvent('click');
  await expect(note(page).locator('code')).toHaveText('\\uFEFFnames.css'); await page.keyboard.press('Escape');
  await save(page); page.on('dialog', dialog => dialog.accept());
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/latest-test.epub', async route => { await gate; await route.fulfill({ status: 500, body: 'controlled path-display load failure' }); });
  try {
    const requested = page.waitForRequest(request => request.url().endsWith('/latest-test.epub'));
    await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click(); await requested;
    await expect(input(page)).toBeDisabled(); await expect(file(page, plainCssPath)).toBeDisabled(); await file(page, plainCssPath).dispatchEvent('click');
    await expect(note(page).locator('code')).toHaveText('\\uFEFFnames.css'); await expect(input(page)).toHaveValue('names.css');
  } finally { release(); }
  await expect(input(page)).toBeEnabled(); await expect(page.locator('.workspace-footer [role="status"]')).toContainText('无法读取示例 EPUB');
  expect(await backup(page)).toBe(prefixCss); await history(page, 0, 1);
  await action(page, '重做').click(); await ready(page, prefixCssPath); expect(await backup(page)).toBe(prefixCssEdited); await history(page, 1, 0);
});
