import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { chapterOne, createFixture, paths } from '../fixtures/book';
import { captureRenderWarnings } from './renderWarnings';

const original = chapterOne.replace('</body>', Array.from({ length: 80 }, (_, i) => `<p id="row-${i}">阅读位置段落 ${i}。</p>`).join('') + '</body>');
const edited = original.replace('第一章的原始文字。', '第一章的改动文字。');
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
type Probe = Window & { heldNavigation?: MessageEvent; holdNavigation?: boolean; navigationCount?: number };
const warnings = new WeakMap<Page, string[]>(), errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  warnings.set(page, await captureRenderWarnings(page));
  const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
  await page.addInitScript(() => {
    if (window !== window.parent) return;
    (window as Probe).holdNavigation = false;
    window.addEventListener('message', event => {
      const state = window as Probe;
      if (!state.holdNavigation) return;
      const frame = document.querySelector<HTMLIFrameElement>('.reading-frame');
      if (!frame) return;
      const channel = frame.srcdoc.match(/nonce="([a-f0-9]{48})"/)![1];
      if (event.source !== frame.contentWindow || event.origin !== 'null' || event.data?.channel !== channel ||
        event.data.type !== 'select' || typeof event.data.navigation !== 'string') return;
      state.heldNavigation ??= event; state.navigationCount = (state.navigationCount ?? 0) + 1;
      event.stopImmediatePropagation();
    }, true);
  });
});
test.afterEach(async ({ page }, info) => {
  const captured = warnings.get(page)!;
  if (captured.length) await info.attach('preview-render-warnings', { body: captured.join('\n'), contentType: 'text/plain' });
  expect(captured).toEqual([]); expect(errors.get(page)).toEqual([]);
});
async function ready(page: Page) {
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
}
async function replaceSource(page: Page) {
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(edited);
}
const chapterLink = (page: Page) => page.locator('.sidebar').getByRole('navigation', { name: '书籍目录' }).getByRole('button', { name: '第一章', exact: true });

test('retiring a preview preserves manual reading position when its fragment selection acknowledgement was delayed', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'fragment-position.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.one]: original })) });
  await ready(page);
  await page.evaluate(() => { (window as Probe).holdNavigation = true; });
  await chapterLink(page).click();
  await expect.poll(() => page.evaluate(() => !!(window as Probe).heldNavigation)).toBe(true);
  await reading(page).locator('#row-30').evaluate(element => window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY + 8));
  await expect.poll(() => reading(page).locator('#row-30').evaluate(element => Math.abs(element.getBoundingClientRect().top + 8))).toBeLessThan(2);
  const before = await reading(page).locator('#row-30').evaluate(element => element.getBoundingClientRect().top);
  await replaceSource(page);
  await expect(reading(page).getByText('第一章的改动文字。', { exact: true })).toHaveCount(1); await ready(page);
  await expect.poll(() => reading(page).locator('#row-30').evaluate((element, top) => Math.abs(element.getBoundingClientRect().top - top), before)).toBeLessThan(2);
  // An old native acknowledgement is still from a retired WindowProxy.
  await page.evaluate(() => window.dispatchEvent((window as Probe).heldNavigation!));
  await expect.poll(() => reading(page).locator('#row-30').evaluate((element, top) => Math.abs(element.getBoundingClientRect().top - top), before)).toBeLessThan(2);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  expect(await readFile((await download.path())!, 'utf8')).toBe(edited);
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await ready(page);
  await page.evaluate(() => { (window as Probe).holdNavigation = false; });
  await chapterLink(page).click();
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBeLessThan(100);
});
