import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { chapterOne, createFixture, paths } from '../fixtures/book';
import { captureRenderWarnings } from './renderWarnings';
import { installSourceBackupProbe, readSourceBackupProbe, sourceBackupProbeEnabled } from './sourceBackupProbe';

type Action = 'result' | 'next' | 'previous' | 'mobile-result';
type Probe = Window & { originalEditor?: Element };
const branch = chapterOne.replace('第一章的原始文字', '第一章的改动文字');
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const undo = (page: Page) => page.getByRole('button', { name: '撤销', exact: true });
const redo = (page: Page) => page.getByRole('button', { name: '重做', exact: true });
const counter = (page: Page) => page.locator('.search-navigation span');
const warnings = new WeakMap<Page, string[]>(), errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  warnings.set(page, await captureRenderWarnings(page));
  await installSourceBackupProbe(page);
  const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
});
test.afterEach(async ({ page }, info) => {
  if (sourceBackupProbeEnabled) {
    const records = await readSourceBackupProbe(page).catch(() => null);
    if (records) await info.attach('source-backup-probe', { body: JSON.stringify(records, null, 2), contentType: 'application/json' });
  }
  const captured = warnings.get(page)!;
  if (captured.length) await info.attach('preview-render-warnings', { body: captured.join('\n'), contentType: 'text/plain' });
  expect(captured).toEqual([]); expect(errors.get(page)).toEqual([]);
});
async function ready(page: Page, path = paths.one) {
  await expect(page.locator('.breadcrumbs strong')).toHaveText(path);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
}
async function backup(page: Page) {
  const code = page.getByRole('button', { name: '代码', exact: true });
  if (await code.isVisible()) await code.click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  return readFile((await download.path())!, 'utf8');
}
function actionButton(page: Page, action: Action) {
  return action === 'result' || action === 'mobile-result' ? page.locator('.search-results button').first()
    : page.getByRole('button', { name: action === 'next' ? '下一结果' : '上一结果', exact: true });
}
async function snapshot(page: Page) {
  return {
    path: await page.locator('.breadcrumbs strong').textContent(),
    source: await page.locator('.cm-content').innerText(),
    sameEditor: await page.locator('.cm-content').evaluate(element => element === (window as Probe).originalEditor),
    cursor: await page.getByRole('button', { name: '源码光标位置' }).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    readingSelection: await reading(page).locator('[data-selected]').allTextContents(),
    view: await page.locator('.split-view').getAttribute('class'),
    result: await counter(page).textContent(),
    active: await page.locator('.search-results button[aria-current="true"]').allTextContents(),
    query: await page.getByLabel('搜索内容').inputValue(),
    undo: await undo(page).locator('.history-count').textContent(),
    redo: await redo(page).locator('.history-count').textContent(),
  };
}

for (const action of ['result', 'next', 'previous', 'mobile-result'] as const)
test(`${action} rejects same-task source composition without accepting or replaying a search target`, async ({ page }) => {
  if (action === 'mobile-result') await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'search-composition.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await ready(page);
  const code = page.getByRole('button', { name: '代码', exact: true });
  if (await code.isVisible()) await code.click();
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(branch);
  await expect(reading(page).getByText('第一章的改动文字。', { exact: true })).toHaveCount(1); await ready(page);
  await undo(page).click(); await expect(reading(page).getByText('第一章的原始文字。', { exact: true })).toHaveCount(1); await ready(page);
  expect(await backup(page)).toBe(chapterOne);
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  await page.getByLabel('搜索内容').fill('原始文字');
  await expect(page.locator('.search-results button')).toHaveCount(2);
  if (action === 'next') {
    await page.locator('.search-results button').first().click(); await expect(counter(page)).toHaveText('1 / 2');
    await expect(page.getByLabel('源码选区统计', { exact: true })).toContainText('选区');
  } else await expect(counter(page)).toHaveText('0 / 2');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+End');
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText('未选择源码');
  await page.locator('.cm-content').evaluate(element => { (window as Probe).originalEditor = element; });
  const button = actionButton(page, action); await expect(button).toBeEnabled();
  const before = await snapshot(page);
  await page.locator('.cm-content').evaluate((element, action) => {
    const button = action === 'result' || action === 'mobile-result' ? document.querySelector<HTMLButtonElement>('.search-results button')
      : [...document.querySelectorAll<HTMLButtonElement>('.search-navigation button')].find(button => button.textContent === (action === 'next' ? '下一结果' : '上一结果'));
    if (!button || button.disabled) throw new Error('Search action was not enabled');
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }, action);
  await expect.poll(() => snapshot(page)).toEqual(before);
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.locator('.cm-content').dispatchEvent('compositionend');
  await expect(button).toBeEnabled();
  await expect.poll(() => snapshot(page)).toEqual(before);
  await button.click();
  const crossFile = action === 'next' || action === 'previous';
  await ready(page, crossFile ? paths.two : paths.one);
  await expect(counter(page)).toHaveText(crossFile ? '2 / 2' : '1 / 2');
  await expect(reading(page).getByText(crossFile ? '第二章的原始文字。' : '第一章的原始文字。', { exact: true })).toHaveAttribute('data-selected', 'true');
  if (crossFile) {
    await page.locator(`.book-files button.file-item[title="${paths.one}"]`).click(); await ready(page);
  }
  expect(await backup(page)).toBe(chapterOne);
  await redo(page).click(); await expect(reading(page).getByText('第一章的改动文字。', { exact: true })).toHaveCount(1);
  expect(await backup(page)).toBe(branch);
  await undo(page).click();
  // The restored chapter adds a search result above the source toolbar.
  await expect(page.locator('.search-results button')).toHaveCount(2);
  expect(await backup(page)).toBe(chapterOne);
  await expect(undo(page).locator('.history-count')).toHaveText('0');
  await expect(redo(page).locator('.history-count')).toHaveText('1');
});
