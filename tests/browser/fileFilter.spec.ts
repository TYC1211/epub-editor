import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import type { DraftRecord } from '../../src/core/drafts';
import { paths } from '../fixtures/book';
import { createFileFilterFixture, filterEditedText, filterOriginalText, filterPaths, filterSource, outsideSource } from '../fixtures/fileFilter';

const input = (page: Page) => page.getByLabel('文件路径筛选', { exact: true });
const panel = (page: Page) => page.locator('.book-file-filter');
const clear = (page: Page) => panel(page).getByRole('button', { name: '清空文件筛选', exact: true });
const rows = (page: Page) => page.locator('.book-files button.file-item');
const file = (page: Page, path: string) => page.locator(`.book-files button.file-item[title="${path}"]`);
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const toolbar = (page: Page, name: string) => page.locator('.history-actions').getByRole('button', { name, exact: true });
const failures = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const messages: string[] = []; failures.set(page, messages);
  page.on('pageerror', error => messages.push(error.stack ?? error.message));
  page.on('console', message => { if (/Cannot update a component.*while rendering/.test(message.text())) messages.push(message.text()); });
});
test.afterEach(({ page }) => { expect(failures.get(page)).toEqual([]); });

async function ready(page: Page, path = paths.one) {
  await expect(page.locator('.breadcrumbs strong')).toHaveText(path);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
}
async function open(page: Page) {
  const bytes = await createFileFilterFixture(); await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'file-filter.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await ready(page); return bytes;
}
async function count(page: Page, shown: number) { await expect(panel(page).getByRole('status')).toHaveText(`显示 ${shown} / 10 条文件项`); }
async function backup(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), toolbar(page, '源码备份').click()]);
  return readFile((await download.path())!, 'utf8');
}
async function history(page: Page, undo: number, redo: number) {
  for (const [name, steps] of [['撤销', undo], ['重做', redo]] as const) await expect(toolbar(page, name).locator('.history-count')).toHaveText(String(steps));
}
async function editText(page: Page, before: string, after: string) {
  await reading(page).getByText(before, { exact: true }).click();
  await page.locator('.reading-pane').getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill(after); await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await ready(page); await expect(reading(page).getByText(after, { exact: true })).toBeVisible();
}
async function exportBook(page: Page, info: TestInfo, bytes: Uint8Array, name: string, source: string) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.header-actions').getByRole('button', { name: '导出 EPUB', exact: true }).click()]);
  const output = info.outputPath(name); await download.saveAs(output);
  const before = await JSZip.loadAsync(bytes, { checkCRC32: true }), after = await JSZip.loadAsync(await readFile(output), { checkCRC32: true });
  expect(Object.keys(after.files).sort()).toEqual(Object.keys(before.files).sort());
  for (const [path, entry] of Object.entries(before.files)) {
    expect(await after.file(path)!.async('uint8array')).toEqual(path === paths.one ? new TextEncoder().encode(source) : await entry.async('uint8array'));
  }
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
      return await new Promise<DraftRecord[]>((resolve, reject) => {
        const transaction = db.transaction('drafts', 'readonly'), request = transaction.objectStore('drafts').getAll();
        transaction.oncomplete = () => resolve(request.result); transaction.onabort = () => reject(transaction.error); request.onerror = () => reject(request.error);
      });
    } finally { db.close(); }
  });
}

test('literal full-path filtering preserves chapter numbers and distinguishes same-name CSS, Unicode and resources', async ({ page }) => {
  await open(page); await count(page, 10); await expect(rows(page)).toHaveCount(9);
  await expect(file(page, paths.one).getByText('one.xhtml', { exact: true })).toBeVisible();
  await input(page).fill('  TWO.XHTML  '); await count(page, 1);
  await expect(rows(page)).toHaveCount(1); await expect(file(page, paths.two)).toContainText('非主线');
  await expect(file(page, paths.two).locator('.file-icon')).toHaveText('02');
  await expect(panel(page)).toContainText('当前文件不在筛选列表中，仍保持打开');
  await input(page).press('Enter'); await ready(page); await history(page, 0, 0); expect(await backup(page)).toBe(filterSource);
  await input(page).fill('SHARED.CSS'); await count(page, 2); await expect(rows(page)).toHaveCount(2);
  for (const path of [filterPaths.shared, filterPaths.nestedShared]) {
    await expect(file(page, path).getByText(path, { exact: true })).toBeVisible();
  }
  await input(page).fill('parts/shared.css'); await count(page, 1);
  await expect(file(page, filterPaths.nestedShared).getByText(filterPaths.nestedShared, { exact: true })).toBeVisible();
  await file(page, filterPaths.nestedShared).click(); await ready(page, filterPaths.nestedShared);
  expect(await backup(page)).toBe('p { color: rgb(100, 90, 80); }'); await expect(input(page)).toHaveValue('parts/shared.css');
  await input(page).fill('附注'); await count(page, 1); await file(page, filterPaths.unicode).click(); await ready(page, filterPaths.unicode);
  await expect(page.getByLabel('CSS 源码')).toContainText('中文路径的样式文件');
  await input(page).fill('IMAGES/PIXEL'); await count(page, 1); await expect(rows(page)).toHaveCount(0);
  await expect(page.locator(`.asset-item[title="${paths.image}"]`)).toHaveText('pixel.png'); await ready(page, filterPaths.unicode);
  for (const query of ['.*', '*', '[', '第一章的原始文字', '%E9%99%84%E6%B3%A8']) {
    await input(page).fill(query); await count(page, 0); await expect(panel(page)).toContainText('没有匹配的文件路径；这不是正文搜索结果');
  }
  await clear(page).click(); await expect(input(page)).toBeFocused(); await count(page, 10); await expect(rows(page)).toHaveCount(9);
  await history(page, 0, 0); await expect(page.locator('.modified')).toHaveCount(0);
});

test('only the current visible file is marked as current for assistive technology', async ({ page }) => {
  await open(page);
  const current = page.locator('.book-files button.file-item[aria-current="true"]');
  await expect(current).toHaveAttribute('title', paths.one);
  await expect(current).toHaveAccessibleName(/01.*one\.xhtml/);
  await input(page).fill('shared.css');
  await expect(current).toHaveCount(0);
  await file(page, filterPaths.nestedShared).click();
  await ready(page, filterPaths.nestedShared);
  await expect(current).toHaveAttribute('title', filterPaths.nestedShared);
  await expect(current).toHaveAccessibleName(filterPaths.nestedShared);
  await expect(file(page, filterPaths.shared)).not.toHaveAttribute('aria-current');
  await clear(page).click();
  await file(page, paths.two).click();
  await ready(page, paths.two);
  await expect(current).toHaveAttribute('title', paths.two);
});

test('the narrow file selector distinguishes same-name stylesheets without changing their paths', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await expect(page.locator('.sidebar')).toBeHidden();
  const selector = page.getByLabel('选择书内文件');
  await expect(selector).toBeVisible();
  const pathsToCheck = [filterPaths.shared, filterPaths.nestedShared];
  const labels = await selector.locator('option').evaluateAll((options, paths) =>
    (options as HTMLOptionElement[]).filter(option => paths.includes(option.value)).map(option => option.label), pathsToCheck);
  expect(labels).toEqual(pathsToCheck);

  for (const [path, color] of [[filterPaths.shared, 'rgb(80, 90, 100)'], [filterPaths.nestedShared, 'rgb(100, 90, 80)']]) {
    await selector.selectOption({ label: path });
    await expect(selector).toHaveValue(path);
    await ready(page, path);
    await page.getByRole('button', { name: '代码', exact: true }).click();
    await expect(page.getByLabel('CSS 源码')).toContainText(color);
    await history(page, 0, 0);
  }
  await selector.selectOption({ label: 'one.xhtml' });
  await ready(page);
  expect(await backup(page)).toBe(filterSource);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('filtering does not restrict spine steps, TOC, search or non-spine XHTML and an empty list does not drop exported files', async ({ page }, info) => {
  const bytes = await open(page); await input(page).fill('two.xhtml');
  await page.getByRole('button', { name: '下一章', exact: true }).click(); await ready(page, paths.two);
  await expect(file(page, paths.two)).toHaveClass(/active/); await expect(input(page)).toHaveValue('two.xhtml');
  await page.getByRole('button', { name: '上一章', exact: true }).click(); await ready(page);
  await count(page, 1); await expect(panel(page)).toContainText('当前文件不在筛选列表中');
  await input(page).fill('shared.css');
  await page.locator('.sidebar-contents button').filter({ hasText: '第二章' }).click(); await ready(page, paths.two); await count(page, 2);
  await page.locator('.header-actions').getByRole('button', { name: '全书搜索', exact: true }).click();
  await page.getByLabel('搜索内容').fill('第一章的原始文字'); await expect(page.locator('.search-results button')).toHaveCount(1);
  await page.locator('.search-results button').click(); await ready(page); await expect(input(page)).toHaveValue('shared.css'); await count(page, 2);
  await page.getByLabel('搜索内容').press('Escape');
  await input(page).fill('outside'); await file(page, filterPaths.outside).click(); await ready(page, filterPaths.outside);
  expect(await backup(page)).toBe(outsideSource); await expect(reading(page).locator('#outside')).toHaveText('未列入阅读顺序的正文。');
  await expect(page.getByRole('button', { name: '上一章', exact: true })).toBeDisabled(); await expect(page.getByRole('button', { name: '下一章', exact: true })).toBeDisabled();
  await input(page).fill('no-such-file'); await count(page, 0); await history(page, 0, 0);
  await exportBook(page, info, bytes, 'file-filter-empty-list-unchanged.epub', filterSource);
});

test('filter-only changes preserve exact CRLF, cursor/selection and both undo/redo branches', async ({ page }) => {
  test.slow(); await open(page); await editText(page, filterOriginalText, filterEditedText);
  await editText(page, filterEditedText, '第二次文件筛选修改。'); await toolbar(page, '撤销').click(); await ready(page);
  const edited = filterSource.replace(filterOriginalText, filterEditedText);
  const offset = edited.indexOf(filterEditedText), prefix = edited.slice(0, offset).split('\r\n'), position = `${prefix.length}:${prefix.at(-1)!.length + 1}`;
  await toolbar(page, '跳转行').click(); await page.getByLabel('行号或行号:列号').fill(position); await page.getByRole('button', { name: '跳转', exact: true }).click();
  await page.locator('.cm-content').evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.press('Shift+ArrowRight');
  const cursor = await page.getByRole('button', { name: '源码光标位置', exact: true }).textContent(), footer = await page.locator('.pane-footer').textContent();
  for (const query of ['SHARED.CSS', 'no-such-file', 'x'.repeat(129), 'Text/', '']) {
    await input(page).fill(query); await history(page, 1, 1);
    await expect(page.getByRole('button', { name: '源码光标位置', exact: true })).toHaveText(cursor!); await expect(page.locator('.pane-footer')).toHaveText(footer!);
    expect(await backup(page)).toBe(edited);
  }
  await expect(file(page, paths.one).locator('i[title="内容已修改"]')).toBeVisible();
  // Ordinary ASCII key events test the retained selection without starting the
  // browser's simulated Chinese composition (which can join an existing history group).
  await page.locator('.cm-content').focus(); await page.keyboard.type('XY');
  expect(await backup(page)).toBe(edited.replace(filterEditedText, 'XY' + filterEditedText.slice(2))); await history(page, 2, 0);
  await toolbar(page, '撤销').click(); expect(await backup(page)).toBe(edited); await history(page, 1, 1);
  await toolbar(page, '撤销').click(); expect(await backup(page)).toBe(filterSource); await history(page, 0, 2);
});

test('the full 128-unit query is accepted, overflow is explicit and reversible, and invalid source remains intact', async ({ page }) => {
  await open(page); const invalid = filterSource.replace('</html>', '');
  // Delete only the final ASCII tag. Whole-document insertText normalizes CRLF
  // differently across engines before any filter interaction takes place.
  const lines = filterSource.split('\r\n');
  await toolbar(page, '跳转行').click(); await page.getByLabel('行号或行号:列号').fill(`${lines.length}:${lines.at(-1)!.length + 1}`);
  await page.getByRole('button', { name: '跳转', exact: true }).click();
  await page.locator('.cm-content').evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  for (let index = 0; index < '</html>'.length; index++) await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Backspace');
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  for (const query of ['x'.repeat(128), '😀'.repeat(64)]) {
    await input(page).fill(query); await count(page, 0); await expect(input(page)).toHaveValue(query); await expect(input(page)).toHaveAttribute('aria-invalid', 'false');
  }
  const overflow = '😀'.repeat(64) + 'x'; await input(page).fill(overflow); await expect(input(page)).toHaveValue(overflow);
  await expect(input(page)).toHaveAttribute('aria-invalid', 'true'); await expect(panel(page).getByRole('status')).toHaveText('文件筛选最多 128 个 UTF-16 字符，请缩短或清空；未执行筛选。');
  await expect(rows(page)).toHaveCount(0); await expect(panel(page)).not.toContainText('没有匹配的文件路径');
  expect(await backup(page)).toBe(invalid); await history(page, 1, 0);
  await input(page).press('Escape'); await expect(input(page)).toHaveValue(''); await expect(input(page)).toBeFocused(); await count(page, 10);
  await file(page, paths.two).click(); await ready(page, paths.two); await input(page).fill('ONE.XHTML'); await file(page, paths.one).click();
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible(); expect(await backup(page)).toBe(invalid); await history(page, 1, 0);
  await toolbar(page, '撤销').click(); await ready(page); expect(await backup(page)).toBe(filterSource);
});

test('composition defers filtering and protects Escape/row actions; source/reading composition and dialogs pause controls', async ({ page }) => {
  await open(page); await input(page).fill('Text/'); await count(page, 3); await input(page).dispatchEvent('compositionstart');
  await input(page).evaluate((element: HTMLInputElement) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, '附');
    element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText', data: '附', isComposing: true }));
  });
  await expect(input(page)).toHaveValue('附'); await expect(panel(page).getByRole('status')).toHaveText('输入中，文件筛选暂未更新。');
  await expect(rows(page)).toHaveCount(3); await expect(clear(page)).toBeDisabled(); await expect(file(page, paths.two)).toBeDisabled();
  await input(page).dispatchEvent('keydown', { key: 'Escape' }); await clear(page).dispatchEvent('click'); await file(page, paths.two).dispatchEvent('click');
  await expect(input(page)).toHaveValue('附'); await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await input(page).dispatchEvent('compositionend', { data: '附' }); await count(page, 1); await expect(file(page, filterPaths.unicode)).toBeEnabled();
  for (const change of [{ isComposing: true }, { repeat: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }, { shiftKey: true }]) {
    await input(page).dispatchEvent('keydown', { key: 'Escape', ...change }); await expect(input(page)).toHaveValue('附');
  }
  await input(page).press('Escape'); await count(page, 10);
  await page.locator('.cm-content').dispatchEvent('compositionstart'); await expect(input(page)).toBeDisabled(); await expect(file(page, paths.two)).toBeDisabled();
  await file(page, paths.two).dispatchEvent('click'); await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await page.locator('.cm-content').dispatchEvent('compositionend'); await ready(page); await expect(input(page)).toBeEnabled();
  await reading(page).getByText(filterOriginalText, { exact: true }).click(); await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  const pending = page.getByLabel('编辑段落文字'); await pending.fill('尚未提交的筛选文字'); await pending.dispatchEvent('compositionstart');
  await expect(input(page)).toBeDisabled(); await file(page, paths.two).dispatchEvent('click'); await expect(pending).toHaveValue('尚未提交的筛选文字');
  await pending.dispatchEvent('compositionend'); await expect(input(page)).toBeDisabled(); await page.locator('.inline-editor').getByRole('button', { name: '取消', exact: true }).click();
  await input(page).fill('xhtml'); await page.locator('.header-actions').getByRole('button', { name: '书籍信息', exact: true }).click();
  await expect(input(page)).toBeDisabled(); await expect(clear(page)).toBeDisabled(); await file(page, paths.two).dispatchEvent('click');
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one); await page.keyboard.press('Escape');
  await expect(input(page)).toBeEnabled(); await expect(input(page)).toHaveValue('xhtml'); await history(page, 0, 0); expect(await backup(page)).toBe(filterSource);
  await input(page).dispatchEvent('compositionstart');
  await input(page).evaluate((element: HTMLInputElement) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, '附');
    element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText', data: '附', isComposing: true }));
  });
  await page.locator('.header-actions').getByRole('button', { name: '书籍信息', exact: true }).dispatchEvent('click');
  await expect(input(page)).toBeDisabled(); await input(page).dispatchEvent('compositionend', { data: '附' });
  await count(page, 4); await expect(input(page)).toHaveValue('附');
  await page.getByRole('dialog', { name: '书籍信息', exact: true }).getByRole('button', { name: '关闭信息', exact: true }).click();
  await expect(input(page)).toBeEnabled(); await count(page, 1); await expect(file(page, filterPaths.unicode)).toBeEnabled();
  await history(page, 0, 0); expect(await backup(page)).toBe(filterSource);
});

test('busy and failed loading leave the query, current project and redo branch unchanged', async ({ page }) => {
  await open(page); await editText(page, filterOriginalText, filterEditedText); await toolbar(page, '撤销').click(); await ready(page); await input(page).fill('xhtml');
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/latest-test.epub', async route => { await gate; await route.fulfill({ status: 500, body: 'fixture unavailable' }); });
  try {
    const requested = page.waitForRequest(request => request.url().endsWith('/latest-test.epub'));
    await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click(); await requested;
    await expect(input(page)).toBeDisabled(); await expect(file(page, paths.two)).toBeDisabled();
    await input(page).dispatchEvent('keydown', { key: 'Escape' }); await clear(page).dispatchEvent('click'); await file(page, paths.two).dispatchEvent('click');
    await expect(input(page)).toHaveValue('xhtml'); await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  } finally { release(); }
  await expect(input(page)).toBeEnabled(); await count(page, 4); await history(page, 0, 1); expect(await backup(page)).toBe(filterSource);
  await toolbar(page, '重做').click(); await ready(page); expect(await backup(page)).toBe(filterSource.replace(filterOriginalText, filterEditedText));
  await expect(input(page)).toHaveValue('xhtml');
});

test('queries survive file edits but never enter drafts/exports, and reset on restore or same-file reimport', async ({ page }, info) => {
  test.slow(); const bytes = await open(page), edited = filterSource.replace(filterOriginalText, filterEditedText);
  await input(page).fill('one.xhtml'); await editText(page, filterOriginalText, filterEditedText); await count(page, 1); await expect(input(page)).toHaveValue('one.xhtml');
  await input(page).fill('no-such-file'); await save(page);
  const records = await drafts(page); expect(records).toHaveLength(1); expect(records[0].snapshot).toMatchObject({ activePath: paths.one, source: edited, changes: [[paths.one, edited]], pending: null });
  expect(Object.keys(records[0].snapshot).sort()).toEqual(['activePath', 'source', 'changes', 'revision', 'lastChapter', 'mobileView', 'codeSelection', 'readingScroll', 'pending'].sort());
  await exportBook(page, info, bytes, 'file-filter-edited.epub', edited); await page.reload();
  const recovery = page.getByRole('dialog', { name: '本地草稿', exact: true }); await recovery.getByRole('button', { name: '恢复草稿', exact: true }).click();
  await ready(page); await expect(input(page)).toHaveValue(''); await count(page, 10); await history(page, 0, 0); expect(await backup(page)).toBe(edited);
  await input(page).fill('shared.css');
  page.on('dialog', async dialog => { expect(dialog.type()).toBe('confirm'); if (dialog.message().includes('检测到这个原始文件')) await dialog.dismiss(); else await dialog.accept(); });
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'file-filter.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await expect(input(page)).toHaveValue(''); await ready(page); await count(page, 10); await history(page, 0, 0); expect(await backup(page)).toBe(filterSource);
  await input(page).fill('shared.css');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'standalone.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(outsideSource) });
  await expect(input(page)).toHaveCount(0); await expect(page.locator('.breadcrumbs strong')).toHaveText('standalone.xhtml');
});
