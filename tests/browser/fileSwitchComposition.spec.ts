import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { chapterOne, chapterTwo, createFixture, paths } from '../fixtures/book';
import { captureRenderWarnings } from './renderWarnings';

type Action = 'next' | 'previous' | 'selector' | 'sidebar' | 'contents' | 'link' | 'mobile-next';
type Probe = Window & { originalEditor?: Element; holdNavigate?: boolean; heldNavigate?: MessageEvent };
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const undo = (page: Page) => page.getByRole('button', { name: '撤销', exact: true });
const redo = (page: Page) => page.getByRole('button', { name: '重做', exact: true });
const warnings = new WeakMap<Page, string[]>(), errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  warnings.set(page, await captureRenderWarnings(page));
  const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
  await page.addInitScript(() => {
    if (window !== window.parent) return;
    const state = window as Probe; state.holdNavigate = true;
    window.addEventListener('message', event => {
      if (!state.holdNavigate || event.origin !== 'null' || event.data?.type !== 'navigate') return;
      const frame = document.querySelector<HTMLIFrameElement>('.reading-frame');
      const channel = frame?.srcdoc.match(/nonce="([a-f0-9]{48})"/)?.[1];
      if (!frame || event.source !== frame.contentWindow || !channel || event.data.channel !== channel) return;
      state.heldNavigate = event; event.stopImmediatePropagation();
    }, true);
  });
});

test('draft activation restores its saved source selection instead of the current live selection', async ({ page }) => {
  await openWithRedo(page, 'next');
  await page.keyboard.press('ControlOrMeta+End');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowLeft');
  const cursor = await page.getByRole('button', { name: '源码光标位置' }).textContent();
  const selection = await page.getByLabel('源码选区统计', { exact: true }).textContent();
  await expect(page.getByLabel('源码选区统计', { exact: true })).toContainText('选区 3 UTF-16');
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('dialog', { name: '本地草稿', exact: true }).getByRole('button', { name: '恢复草稿', exact: true }).first().click();
  await ready(page, paths.one);
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(cursor!);
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(selection!);
  expect(await backup(page)).toBe(chapterOne);
  await expect(undo(page).locator('.history-count')).toHaveText('0');
  await expect(redo(page).locator('.history-count')).toHaveText('0');
});
test.afterEach(async ({ page }, info) => {
  const captured = warnings.get(page)!;
  if (captured.length) await info.attach('preview-render-warnings', { body: captured.join('\n'), contentType: 'text/plain' });
  expect(captured).toEqual([]); expect(errors.get(page)).toEqual([]);
});
async function ready(page: Page, path: string) {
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
async function selectFile(page: Page, path: string) {
  const selector = page.getByLabel('选择书内文件');
  if (await selector.isVisible()) await selector.selectOption(path);
  else await page.locator(`.book-files button.file-item[title="${path}"]`).click();
}
async function openWithRedo(page: Page, action: Action) {
  const path = action === 'previous' ? paths.two : paths.one;
  const original = action === 'previous' ? chapterTwo : chapterOne;
  const text = action === 'previous' ? '第二章' : '第一章';
  const branch = original.replace('原始文字', '重做文字');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'switch-composition.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await ready(page, paths.one);
  if (path !== paths.one) { await selectFile(page, path); await ready(page, path); }
  const code = page.getByRole('button', { name: '代码', exact: true });
  if (await code.isVisible()) await code.click();
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(branch);
  await expect(reading(page).getByText(`${text}的重做文字。`, { exact: true })).toHaveCount(1); await ready(page, path);
  await undo(page).click(); await expect(reading(page).getByText(`${text}的原始文字。`, { exact: true })).toHaveCount(1); await ready(page, path);
  expect(await backup(page)).toBe(original);
  if (action === 'link') {
    await reading(page).getByText('前往第二章', { exact: true }).click();
    await expect.poll(() => page.evaluate(() => !!(window as Probe).heldNavigate)).toBe(true);
  }
  await page.locator('.cm-content').focus(); await page.keyboard.press('ArrowRight');
  await page.locator('.cm-content').evaluate(element => { (window as Probe).originalEditor = element; });
  return { path, original, branch, text };
}
async function navigate(page: Page, action: Action) {
  if (action === 'selector') await page.getByLabel('选择书内文件').selectOption(paths.css);
  else if (action === 'sidebar') await page.locator(`.book-files button.file-item[title="${paths.two}"]`).click();
  else if (action === 'contents') await page.locator('.sidebar').getByRole('navigation', { name: '书籍目录' }).getByRole('button', { name: '第二章', exact: true }).click();
  else if (action === 'link') await reading(page).getByText('前往第二章', { exact: true }).click();
  else await page.getByRole('button', { name: action === 'previous' ? '上一章' : '下一章', exact: true }).click();
}
async function snapshot(page: Page) {
  return {
    path: await page.locator('.breadcrumbs strong').textContent(),
    selectedFile: await page.getByLabel('选择书内文件').inputValue(),
    source: await page.locator('.cm-content').innerText(),
    sameEditor: await page.locator('.cm-content').evaluate(element => element === (window as Probe).originalEditor),
    cursor: await page.getByRole('button', { name: '源码光标位置' }).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    view: await page.locator('.split-view').getAttribute('class'),
    undo: await undo(page).locator('.history-count').textContent(),
    redo: await redo(page).locator('.history-count').textContent(),
  };
}

for (const action of ['next', 'previous', 'selector', 'sidebar', 'contents', 'link', 'mobile-next'] as const)
test(`${action} rejects same-task source composition without replacing the editor or changing history`, async ({ page }) => {
  if (action === 'mobile-next' || action === 'selector') await page.setViewportSize({ width: 390, height: 844 });
  const initial = await openWithRedo(page, action);
  if (action === 'selector') await expect(page.getByLabel('选择书内文件')).toBeVisible();
  const before = await snapshot(page);
  await page.locator('.cm-content').evaluate((element, { action, target }) => {
    const selector = document.querySelector<HTMLSelectElement>('select[aria-label="选择书内文件"]')!;
    const button = action === 'sidebar' ? document.querySelector<HTMLButtonElement>(`.book-files button.file-item[title="${target}"]`)
      : action === 'contents' ? [...document.querySelectorAll<HTMLButtonElement>('.sidebar nav[aria-label="书籍目录"] button')].find(button => button.textContent?.trim() === '第二章')
      : document.querySelector<HTMLButtonElement>(`button[aria-label="${action === 'previous' ? '上一章' : '下一章'}"]`);
    if (action !== 'link' && (action === 'selector' ? selector.disabled : !button || button.disabled)) throw new Error('Navigation was not enabled');
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    if (action === 'selector') { selector.value = target; selector.dispatchEvent(new Event('change', { bubbles: true })); }
    else if (action === 'link') {
      const state = window as Probe; state.holdNavigate = false;
      window.dispatchEvent(state.heldNavigate!);
    } else button!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }, { action, target: action === 'selector' ? paths.css : paths.two });
  await expect.poll(() => snapshot(page)).toEqual(before);
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.locator('.cm-content').dispatchEvent('compositionend');
  await expect.poll(() => snapshot(page)).toEqual(before);
  await navigate(page, action);
  await ready(page, action === 'previous' ? paths.one : action === 'selector' ? paths.css : paths.two);
  await selectFile(page, initial.path); await ready(page, initial.path);
  expect(await backup(page)).toBe(initial.original);
  await redo(page).click(); await expect(reading(page).getByText(`${initial.text}的重做文字。`, { exact: true })).toHaveCount(1);
  expect(await backup(page)).toBe(initial.branch);
  await undo(page).click(); expect(await backup(page)).toBe(initial.original);
  await expect(undo(page).locator('.history-count')).toHaveText('0');
  await expect(redo(page).locator('.history-count')).toHaveText('1');
});
