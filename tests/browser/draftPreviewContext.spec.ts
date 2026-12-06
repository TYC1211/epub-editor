import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { chapterOne, createFixture, paths } from '../fixtures/book';
import { captureRenderWarnings } from './renderWarnings';

const source = (page: Page) => page.locator('.cm-content');
const banner = (page: Page) => page.locator('.error-banner');
const failures = new WeakMap<Page, string[]>(), warnings = new WeakMap<Page, string[]>();
async function editSource(page: Page, text: string) {
  await source(page).focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(text);
  expect(await source(page).innerText()).toBe(text);
}
async function backup(page: Page) {
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: '源码备份', exact: true }).click();
  return readFile((await (await downloading).path())!);
}
test.beforeEach(async ({ page }) => {
  warnings.set(page, await captureRenderWarnings(page)); const errors: string[] = []; failures.set(page, errors);
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
});
test.afterEach(async ({ page }) => { expect(warnings.get(page)).toEqual([]); expect(failures.get(page)).toEqual([]); });

test('restored CSS draft identifies its invalid preview chapter and keeps both sources repairable', async ({ page }) => {
  await page.setViewportSize({ width: 850, height: 900 });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'preview-context.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await expect(page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  const invalid = chapterOne.replace('</html>', ''), css = '@import "parts/type.css";\n.accent { color: rgb(12, 34, 180); }';
  await editSource(page, invalid); await expect(banner(page)).toContainText('unclosed tag: html');
  await page.getByLabel('选择书内文件').selectOption(paths.css);
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  await editSource(page, css); await expect(banner(page)).toContainText('unclosed tag: html');
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  const saved = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<{ id: string; snapshot: { activePath: string; lastChapter: string; source: string; changes: [string, string][] } }[]>((resolve, reject) => {
        const request = db.transaction('drafts').objectStore('drafts').getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
      });
    } finally { db.close(); }
  });
  expect(saved).toHaveLength(1);
  expect(saved[0].snapshot).toMatchObject({ activePath: paths.css, lastChapter: paths.one, source: css });
  expect(new Map(saved[0].snapshot.changes).get(paths.one)).toBe(invalid);
  expect(new Map(saved[0].snapshot.changes).get(paths.css)).toBe(css);
  await page.reload();
  const drafts = page.getByRole('dialog', { name: '本地草稿', exact: true });
  await expect(drafts).toBeVisible();
  await drafts.locator(`.draft-row[data-draft-id="${saved[0].id}"]`).getByRole('button', { name: '恢复草稿', exact: true }).click();
  await expect(drafts).not.toBeVisible();
  await expect(page.locator('.workspace-footer').getByRole('status')).toContainText('已恢复本机草稿');
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  await expect(banner(page)).toContainText(`章节预览阶段 ${paths.one}`, { timeout: 3000 });
  await expect(banner(page)).toContainText('请打开上述章节的代码视图修正源码。');
  await expect(banner(page)).toContainText('unclosed tag: html');
  expect(await source(page).innerText()).toBe(css);
  expect(await backup(page)).toEqual(Buffer.from(css));
  const openChapter = banner(page).getByRole('button', { name: '打开预览章节源码', exact: true });
  await expect(openChapter).toBeEnabled();
  await source(page).focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText('/* temporary */');
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  const redo = page.getByRole('button', { name: '重做', exact: true });
  await expect(redo).toBeEnabled();
  await source(page).focus(); await page.keyboard.press('ControlOrMeta+Home'); await page.keyboard.press('Shift+ArrowRight');
  const selection = page.getByLabel('源码选区统计', { exact: true });
  await expect(selection).toContainText('1 UTF-16');
  const cssSelection = await selection.textContent(), cssCursor = await page.getByRole('button', { name: '源码光标位置' }).textContent();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.mobile-tabs').getByRole('button', { name: '阅读', exact: true }).click();
  await expect(openChapter).toBeEnabled();
  await openChapter.focus(); await page.keyboard.press('Enter');
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await expect(source(page)).toBeFocused({ timeout: 3000 });
  await expect(page.locator('.split-view')).toHaveClass(/show-code/);
  expect(await source(page).innerText()).toBe(invalid);
  await page.setViewportSize({ width: 850, height: 900 });
  await expect(banner(page)).toContainText('unclosed tag: html');
  await expect(banner(page).getByRole('button', { name: '打开预览章节源码', exact: true })).toHaveCount(0);
  await editSource(page, chapterOne);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await expect(banner(page)).toHaveCount(0);
  await page.getByLabel('选择书内文件').selectOption(paths.css);
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  expect(await source(page).innerText()).toBe(css);
  await expect(selection).toHaveText(cssSelection!);
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(cssCursor!);
  await expect(redo).toBeEnabled();
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(banner(page)).toHaveCount(0);
});

test('CSS preparation context preserves the referenced stylesheet decoding path', async ({ page }) => {
  await page.setViewportSize({ width: 850, height: 900 });
  const bytes = await createFixture({ [paths.importedCss]: new Uint8Array([0xff]) });
  const originalCss = await (await JSZip.loadAsync(bytes)).file(paths.css)!.async('uint8array');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'imported-css-context.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await expect(banner(page)).toContainText(`EPUB 文件 ${paths.importedCss} 不是有效的 UTF-8。`);
  await expect(banner(page).getByRole('button', { name: '打开预览章节源码', exact: true })).toHaveCount(0);
  await page.getByLabel('选择书内文件').selectOption(paths.css);
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  await expect(banner(page)).toContainText(`样式处理阶段 ${paths.css}`, { timeout: 3000 });
  await expect(banner(page).getByText(`EPUB 文件 ${paths.importedCss} 不是有效的 UTF-8。`, { exact: true })).toBeVisible();
  await expect(banner(page)).not.toContainText('章节预览阶段');
  await expect(banner(page).getByRole('button', { name: '打开预览章节源码', exact: true })).toHaveCount(0);
  expect(await backup(page)).toEqual(Buffer.from(originalCss));
});


test('preview chapter source action rejects composition and stale CSS errors without taking another control focus', async ({ page }) => {
  await page.setViewportSize({ width: 850, height: 900 });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'preview-source-guards.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await expect(page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await editSource(page, chapterOne.replace('</html>', '')); await expect(banner(page)).toContainText('unclosed tag: html');
  await page.getByLabel('选择书内文件').selectOption(paths.css);
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  const openChapter = banner(page).getByRole('button', { name: '打开预览章节源码', exact: true });
  await expect(openChapter).toBeEnabled();
  const originalCss = await source(page).innerText(), editor = (await source(page).elementHandle())!;
  await page.clock.install(); await page.clock.pauseAt(new Date(Date.now() + 1000));
  // A controlled same-task composition event checks the command boundary, not real IME behavior.
  await source(page).evaluate(element => {
    const action = [...document.querySelectorAll<HTMLButtonElement>('.error-banner button')].find(button => button.textContent === '打开预览章节源码')!;
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true })); action.click();
  });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  expect(await editor.evaluate(node => node.isConnected)).toBe(true); expect(await source(page).innerText()).toBe(originalCss);
  await expect(openChapter).toBeDisabled();
  await source(page).dispatchEvent('compositionend'); await page.clock.runFor(300);
  await expect(openChapter).toBeEnabled(); await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  await source(page).focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText('/* changed after the diagnostic */');
  await expect(openChapter).toBeDisabled();
  await openChapter.evaluate(button => (button as HTMLButtonElement).click());
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css); expect(await editor.evaluate(node => node.isConnected)).toBe(true);
  await page.clock.runFor(300); await expect(openChapter).toBeEnabled();
  await openChapter.focus(); await page.keyboard.press('Enter');
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  const otherControl = page.getByLabel('阅读缩放');
  await otherControl.focus(); await page.clock.runFor(100);
  await expect(otherControl).toBeFocused(); await expect(source(page)).not.toBeFocused();
});
