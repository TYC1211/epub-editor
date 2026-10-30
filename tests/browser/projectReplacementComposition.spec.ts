import { expect, test, type ElementHandle, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { sample } from '../../src/sample';
import { createFixture, paths } from '../fixtures/book';
import { captureRenderWarnings } from './renderWarnings';

interface ReplaceSignals { confirmations: string[] }
interface FlushGate { held: number; committed: boolean; release: () => void }
type ReplaceWindow = Window & { replaceSignals?: ReplaceSignals; replaceFlushGate?: FlushGate };
const original = sample.replace('一个词', '待保留原项目').replace(/\n/g, '\r\n');
const marked = (text: string) => Buffer.from('\ufeff' + text);
const source = (page: Page) => page.locator('.cm-content');
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const history = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).locator('.history-count');
const reset = (page: Page) => page.getByRole('button', { name: '重新载入 XHTML 示例 ↗', exact: true });
const warnings = new WeakMap<Page, string[]>(), errors = new WeakMap<Page, string[]>();
async function frames(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
async function ready(page: Page) {
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
}
async function snapshot(page: Page) {
  return { path: await page.locator('.breadcrumbs strong').textContent(), source: await source(page).innerText(),
    cursor: await page.getByRole('button', { name: '源码光标位置' }).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    undo: await history(page, '撤销').textContent(), redo: await history(page, '重做').textContent(),
    view: await page.locator('.split-view').getAttribute('class') };
}
async function confirmations(page: Page) {
  return page.evaluate(() => (window as ReplaceWindow).replaceSignals!.confirmations);
}
async function backup(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  return readFile((await download.path())!);
}
async function importedWithRedo(page: Page) {
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'keep-current.xhtml', mimeType: 'application/xhtml+xml', buffer: marked(original) });
  await ready(page);
  await source(page).focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(' ');
  await expect(history(page, '撤销')).toHaveText('1'); await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(history(page, '重做')).toHaveText('1'); await ready(page);
  await source(page).focus(); await page.keyboard.press('ControlOrMeta+End');
}
async function finishRejected(page: Page, before: Awaited<ReturnType<typeof snapshot>>, editor: ElementHandle<SVGElement | HTMLElement>) {
  await expect(page.locator('.prototype-label')).toHaveText('阶段 C · 本地草稿');
  expect(await editor.evaluate(node => node.isConnected)).toBe(true);
  expect(await snapshot(page)).toEqual(before); expect(await confirmations(page)).toEqual([]);
  await expect(page.getByText('请先完成输入法输入，再切换项目。', { exact: true })).toBeVisible();
  await expect(source(page)).toBeFocused();
  await source(page).dispatchEvent('compositionend'); await frames(page);
  expect(await snapshot(page)).toEqual(before); expect(await confirmations(page)).toEqual([]);
  expect(await editor.evaluate(node => node.isConnected)).toBe(true);
}

test.beforeEach(async ({ page }) => {
  warnings.set(page, await captureRenderWarnings(page)); const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
  page.on('console', message => { if (message.text().includes('update listener:')) failures.push(message.text()); });
  await page.addInitScript(() => {
    const signals: ReplaceSignals = { confirmations: [] }; (window as ReplaceWindow).replaceSignals = signals;
    window.confirm = message => { signals.confirmations.push(message ?? ''); return true; };
  });
  await page.goto('/'); await ready(page);
});
test.afterEach(async ({ page }, info) => {
  const captured = warnings.get(page)!;
  if (captured.length) await info.attach('preview-render-warnings', { body: captured.join('\n'), contentType: 'text/plain' });
  expect(captured).toEqual([]); expect(errors.get(page)).toEqual([]);
});

test('clean source reset rejects same-task composition before replacing the editor', async ({ page }) => {
  await source(page).focus(); await page.keyboard.press('ControlOrMeta+End');
  const before = await snapshot(page), editor = (await source(page).elementHandle())!;
  await source(page).evaluate(element => {
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    [...document.querySelectorAll<HTMLButtonElement>('.sidebar button')].find(button => button.textContent === '重新载入 XHTML 示例 ↗')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await finishRejected(page, before, editor);
  expect(await backup(page)).toEqual(Buffer.from(sample));
  await reset(page).click();
  await expect.poll(() => editor.evaluate(node => node.isConnected)).toBe(false); await ready(page);
  expect(await backup(page)).toEqual(Buffer.from(sample));
});

for (const action of ['imported-reset', 'xhtml', 'epub', 'demo'] as const)
test(`${action} refuses same-task source composition without confirming or replacing a BOM CRLF project`, async ({ page }) => {
  await importedWithRedo(page);
  const nextSource = sample.replace('一个词', '明确切换后的新项目'), nextBook = Buffer.from(await createFixture());
  let demoRequests = 0;
  page.on('request', request => { if (request.url().endsWith('/demo.epub')) demoRequests++; });
  await page.route('**/demo.epub', route => route.fulfill({ contentType: 'application/epub+zip', body: nextBook }));
  const before = await snapshot(page), editor = (await source(page).elementHandle())!;
  await source(page).evaluate((element, { action, bytes }) => {
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    if (action === 'xhtml' || action === 'epub') {
      const input = document.querySelector<HTMLInputElement>(`input[aria-label="选择 ${action === 'epub' ? 'EPUB' : 'XHTML'} 文件"]`)!;
      const transfer = new DataTransfer(), data = Uint8Array.from(atob(bytes), character => character.charCodeAt(0));
      transfer.items.add(new File([data], action === 'epub' ? 'next.epub' : 'next.xhtml', { type: action === 'epub' ? 'application/epub+zip' : 'application/xhtml+xml' }));
      input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      const label = action === 'demo' ? '载入示例 EPUB ↗' : '重新载入 XHTML 示例 ↗';
      [...document.querySelectorAll<HTMLButtonElement>('.sidebar button')].find(button => button.textContent === label)!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
  }, { action, bytes: (action === 'epub' ? nextBook : Buffer.from(nextSource)).toString('base64') });
  await finishRejected(page, before, editor); expect(demoRequests).toBe(0);
  expect(await backup(page)).toEqual(marked(original));
  await page.getByRole('button', { name: '重做', exact: true }).click(); expect(await backup(page)).toEqual(marked(original + ' '));
  await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toEqual(marked(original));
  if (action === 'imported-reset') await reset(page).click();
  else if (action === 'demo') await page.getByRole('button', { name: '载入示例 EPUB ↗', exact: true }).click();
  else await page.getByLabel(`选择 ${action === 'epub' ? 'EPUB' : 'XHTML'} 文件`).setInputFiles({
    name: action === 'epub' ? 'next.epub' : 'next.xhtml', mimeType: action === 'epub' ? 'application/epub+zip' : 'application/xhtml+xml',
    buffer: action === 'epub' ? nextBook : Buffer.from(nextSource),
  });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(action === 'imported-reset' ? 'chapter-01.xhtml' : action === 'xhtml' ? 'next.xhtml' : paths.one);
  await ready(page); await expect(history(page, '撤销')).toHaveText('0'); await expect(history(page, '重做')).toHaveText('0');
  if (action === 'demo') expect(demoRequests).toBe(1);
  if (action === 'xhtml' || action === 'imported-reset') expect(await backup(page)).toEqual(Buffer.from(action === 'xhtml' ? nextSource : sample));
  else await expect(reading(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
});

test('a late source composition during a real draft flush prevents the pending reset confirmation and replacement', async ({ page }) => {
  await importedWithRedo(page);
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  await page.evaluate(() => {
    let armed = true, deliver: (() => void) | undefined;
    const gate: FlushGate = { held: 0, committed: false, release: () => { const complete = deliver; deliver = undefined; complete?.(); } };
    (window as ReplaceWindow).replaceFlushGate = gate;
    const completion = Object.getOwnPropertyDescriptor(IDBTransaction.prototype, 'oncomplete')!;
    // Dexie caches the database's transaction function when opening it. Observe
    // the native completion handler assignment instead of replacing that factory.
    Object.defineProperty(IDBTransaction.prototype, 'oncomplete', {
      ...completion,
      get: function(this: IDBTransaction) { return completion.get!.call(this); },
      set: function(this: IDBTransaction, handler: ((this: IDBTransaction, event: Event) => unknown) | null) {
        const transaction = this;
        if (!armed || transaction.db.name !== 'page-between-drafts' || transaction.mode !== 'readwrite' ||
          !Array.from(transaction.objectStoreNames).includes('drafts') || typeof handler !== 'function') {
          completion.set!.call(transaction, handler); return;
        }
        armed = false;
        // Requests and the real commit run normally; only Dexie's completion
        // callback delivery is held after that native completion event arrives.
        completion.set!.call(transaction, function(event: Event) {
          gate.held++; gate.committed = true; deliver = () => handler.call(transaction, event);
        });
      },
    });
  });
  await source(page).focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(' ');
  await expect(history(page, '撤销')).toHaveText('1');
  await expect(page.getByTitle('内容已修改', { exact: true })).toBeVisible();
  await reset(page).dispatchEvent('click');
  await expect.poll(() => page.evaluate(() => (window as ReplaceWindow).replaceFlushGate!.held)).toBe(1);
  expect(await page.evaluate(() => (window as ReplaceWindow).replaceFlushGate!.committed)).toBe(true);
  await expect(page.locator('.prototype-label')).toHaveText('正在处理文件…');
  await source(page).focus(); const before = await snapshot(page), editor = (await source(page).elementHandle())!;
  await source(page).dispatchEvent('compositionstart');
  await page.evaluate(() => (window as ReplaceWindow).replaceFlushGate!.release());
  await finishRejected(page, before, editor);
  expect(await backup(page)).toEqual(marked(original + ' '));
  await reset(page).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText('chapter-01.xhtml'); await ready(page);
  expect((await confirmations(page)).length).toBe(1);
  expect(await backup(page)).toEqual(Buffer.from(sample));
});
