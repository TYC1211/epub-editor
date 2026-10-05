import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { sample } from '../../src/sample';
import { chapterOne, chapterTwo, createFixture, paths } from '../fixtures/book';

type ProbeWindow = typeof window & { previewSrcdocWrites?: number[] };
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const failures = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const errors: string[] = []; failures.set(page, errors);
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  page.on('console', message => { if (/update listener:|Cannot update a component.*while rendering/.test(message.text())) errors.push(message.text()); });
  await page.addInitScript(() => {
    const state = window as ProbeWindow; state.previewSrcdocWrites = [];
    const set = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (name, value) {
      if (this instanceof HTMLIFrameElement && this.classList.contains('reading-frame') && name.toLowerCase() === 'srcdoc') state.previewSrcdocWrites!.push(value.length);
      return set.call(this, name, value);
    };
  });
});
test.afterEach(({ page }) => { expect(failures.get(page)).toEqual([]); });
async function ready(page: Page) {
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
}
async function writes(page: Page) { return page.evaluate(() => (window as ProbeWindow).previewSrcdocWrites!); }
async function backup(page: Page) {
  const [item] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  return readFile((await item.path())!, 'utf8');
}

test('initial and refreshed complete display loads never navigate through an empty srcdoc, without reading source from the preview', async ({ page }) => {
  await page.goto('/'); await ready(page); expect(await backup(page)).toBe(sample);
  const initial = await writes(page); expect(initial).toHaveLength(1); expect(initial[0]).toBeGreaterThan(0);
  for (const [index, word] of ['新文字😀', '再次修改😀'].entries()) {
    const source = sample.replace('一个词', word);
    await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(source);
    await expect(reading(page).locator('body')).toContainText(`一本书的修改，可以从${word}开始。`); await ready(page);
    expect(await backup(page)).toBe(source); const values = await writes(page);
    expect(values).toHaveLength(index + 2); expect(values.every(length => length > 0)).toBe(true);
    await expect(page.locator('.reading-frame')).toHaveAttribute('sandbox', 'allow-scripts');
    // Check the frame's effective origin without inspecting a blocked host WindowProxy.
    expect(await reading(page).locator('body').evaluate(() => window.origin)).toBe('null');
  }
});

test('new book/chapter activations create only complete authenticated frame loads and leave per-file source and history intact', async ({ page }) => {
  await page.goto('/'); await ready(page);
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'frame-navigation.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await expect(page.locator(`.book-files button.active[title="${paths.one}"]`)).toBeVisible();
  await expect(reading(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible(); await ready(page); expect(await backup(page)).toBe(chapterOne);
  await page.getByRole('button', { name: '下一章', exact: true }).click(); await expect(reading(page).getByText('第二章的原始文字。', { exact: true })).toBeVisible(); await ready(page);
  expect(await backup(page)).toBe(chapterTwo);
  await page.getByRole('button', { name: '上一章', exact: true }).click(); await expect(reading(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible(); await ready(page);
  expect(await backup(page)).toBe(chapterOne); const values = await writes(page);
  expect(values).toHaveLength(4); expect(values.every(length => length > 0)).toBe(true);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled(); await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
  await expect(page.locator('.modified')).toHaveCount(0);
});
