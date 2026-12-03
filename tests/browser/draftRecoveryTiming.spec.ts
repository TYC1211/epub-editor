import { expect, test, type Page } from '@playwright/test';
import { sample } from '../../src/sample';
import { createFixture, paths } from '../fixtures/book';
import { captureRenderWarnings } from './renderWarnings';

interface OpenGate { queued: Array<() => void>; held: number; released: boolean; release: () => void }
type RecoveryWindow = Window & { draftRecoveryOpen?: OpenGate };
const panel = (page: Page) => page.getByRole('dialog', { name: '本地草稿', exact: true });
const rows = (page: Page) => page.locator('.draft-row');
const source = (page: Page) => page.locator('.cm-content');
const query = (page: Page) => page.getByLabel('搜索内容', { exact: true });
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const warnings = new WeakMap<Page, string[]>(), errors = new WeakMap<Page, string[]>();
async function frames(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
async function releaseList(page: Page) {
  await page.evaluate(() => (window as RecoveryWindow).draftRecoveryOpen!.release());
}
async function delivered(page: Page) {
  // DraftPanel stays mounted while closed; real rows prove that the list arrived.
  await expect(rows(page)).toHaveCount(1);
  await frames(page);
}
async function snapshot(page: Page) {
  return {
    dialogs: await page.locator('dialog[open]').count(),
    source: await source(page).innerText(),
    cursor: await page.getByRole('button', { name: '源码光标位置' }).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    query: await query(page).count() ? await query(page).inputValue() : null,
    results: await page.locator('.search-navigation span').allTextContents(),
    history: await page.locator('.history-count').allTextContents(),
    view: await page.locator('.split-view').getAttribute('class'),
  };
}
async function closeRecovery(page: Page) {
  await expect(panel(page)).toBeVisible();
  await panel(page).getByRole('button', { name: '关闭草稿', exact: true }).click();
  await frames(page); await expect(panel(page)).not.toBeVisible();
}

test.beforeEach(async ({ page }) => {
  warnings.set(page, await captureRenderWarnings(page));
  const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
  page.on('console', message => { if (message.text().includes('update listener:')) failures.push(message.text()); });
  await page.goto('/');
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const state: OpenGate = { queued: [], held: 0, released: false, release: () => {
      state.released = true;
      for (const complete of state.queued.splice(0)) complete();
    } };
    (window as RecoveryWindow).draftRecoveryOpen = state;
    const open = IDBFactory.prototype.open;
    const success = Object.getOwnPropertyDescriptor(IDBRequest.prototype, 'onsuccess')!;
    IDBFactory.prototype.open = function(this: IDBFactory, name: string, version?: number) {
      const request = version === undefined ? open.call(this, name) : open.call(this, name, version);
      if (name !== 'page-between-drafts') return request;
      // Hold only delivery of the real existing database's open success. No
      // query results, transactions, records or native request errors are faked.
      Object.defineProperty(request, 'onsuccess', {
        configurable: true,
        get: () => success.get!.call(request),
        set: (handler: ((this: IDBRequest, event: Event) => unknown) | null) => {
          success.set!.call(request, handler && function(event: Event) {
            const complete = () => handler.call(request, event);
            if (state.released) complete();
            else { state.held++; state.queued.push(complete); }
          });
        },
      });
      return request;
    };
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => (window as RecoveryWindow).draftRecoveryOpen!.held)).toBeGreaterThan(0);
  await expect(reading(page).getByText('一本书的修改，可以从一个词开始。', { exact: true })).toBeVisible();
  await expect(rows(page)).toHaveCount(0); await expect(page.locator('dialog[open]')).toHaveCount(0);
});
test.afterEach(async ({ page }, info) => {
  const captured = warnings.get(page)!;
  if (captured.length) await info.attach('preview-render-warnings', { body: captured.join('\n'), contentType: 'text/plain' });
  expect(captured).toEqual([]); expect(errors.get(page)).toEqual([]);
});

for (const kind of ['source', 'query'] as const) test(`${kind} composition defers the initial recovery prompt and preserves the active input`, async ({ page }) => {
  if (kind === 'query') {
    await page.getByRole('button', { name: '全书搜索', exact: true }).click(); await query(page).fill('一个词');
    await expect(page.locator('.search-results button')).toHaveCount(1);
  } else { await source(page).focus(); await page.keyboard.press('ControlOrMeta+End'); }
  const input = kind === 'query' ? query(page) : source(page);
  await input.focus(); const before = await snapshot(page); expect(before.dialogs).toBe(0);
  await input.dispatchEvent('compositionstart');
  await releaseList(page); await delivered(page);
  await expect.poll(() => snapshot(page)).toEqual(before); await expect(input).toBeFocused();
  await input.dispatchEvent('compositionend'); await closeRecovery(page);
  expect(await snapshot(page)).toEqual(before);
  await expect(rows(page)).toHaveCount(1);
});

test('an initial recovery prompt waits for a busy remote import to fail', async ({ page }) => {
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/latest-test.epub', async route => { await gate; await route.fulfill({ status: 500, body: 'controlled import failure' }); });
  try {
    const requested = page.waitForRequest(request => request.url().endsWith('/latest-test.epub'));
    await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click(); await requested;
    await expect(page.getByText('正在处理文件…', { exact: true })).toBeVisible();
    await releaseList(page); await delivered(page); await expect(panel(page)).not.toBeVisible();
  } finally { release(); }
  await expect(page.getByText('无法读取示例 EPUB：HTTP 500。', { exact: true })).toBeVisible();
  await closeRecovery(page); await expect(source(page)).toContainText('一本书的修改，可以从一个词开始。');
});

test('an initial recovery prompt waits for an existing comparison dialog to close', async ({ page }) => {
  await page.getByRole('button', { name: '原文对照', exact: true }).click();
  const comparison = page.getByRole('dialog', { name: '原文对照', exact: true });
  await expect(comparison).toBeVisible();
  await releaseList(page); await delivered(page);
  await expect(comparison).toBeVisible(); await expect(panel(page)).not.toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await comparison.getByRole('button', { name: '关闭对照', exact: true }).click(); await closeRecovery(page);
});

test('manually opening and closing drafts before the list arrives consumes the initial prompt', async ({ page }) => {
  await page.getByRole('button', { name: '本地草稿', exact: true }).click();
  await closeRecovery(page); await expect(rows(page)).toHaveCount(0);
  await releaseList(page); await delivered(page); await expect(panel(page)).not.toBeVisible();
  await page.getByRole('button', { name: '本地草稿', exact: true }).click();
  await expect(rows(page)).toHaveCount(1); await closeRecovery(page);
});

test('new source input during deferred recovery cancels the automatic prompt', async ({ page }, info) => {
  await page.evaluate(() => {
    const journal: unknown[] = [];
    (window as Window & { recoveryInputJournal?: unknown[] }).recoveryInputJournal = journal;
    const record = (kind: string, event?: Event) => journal.push({ kind, time: performance.now(), trusted: event?.isTrusted,
      data: (event as InputEvent | undefined)?.data, inputType: (event as InputEvent | undefined)?.inputType,
      source: document.querySelector('.cm-content')?.textContent, dirty: !!document.querySelector('[title="内容已修改"]'),
      dialogs: document.querySelectorAll('dialog[open]').length });
    for (const kind of ['compositionstart', 'compositionend', 'beforeinput', 'input']) document.addEventListener(kind, event => record(kind, event), true);
    const show = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = function() { record('showModal'); return show.call(this); };
  });
  try {
    await source(page).focus(); await page.keyboard.press('ControlOrMeta+End');
    await source(page).dispatchEvent('compositionstart'); await releaseList(page); await delivered(page);
    await expect(panel(page)).not.toBeVisible(); await expect(source(page)).toBeFocused();
    await page.keyboard.insertText('<!-- 新输入😀 -->');
    await expect(source(page)).toContainText('<!-- 新输入😀 -->');
    await expect(page.getByTitle('内容已修改', { exact: true })).toBeVisible();
    await source(page).dispatchEvent('compositionend');
    await frames(page); await expect(panel(page)).not.toBeVisible();
  } finally {
    await info.attach('recovery-input-events', { body: JSON.stringify(await page.evaluate(() => (window as Window & { recoveryInputJournal?: unknown[] }).recoveryInputJournal), null, 2), contentType: 'application/json' });
  }
});

test('pending reading composition remains intact and cancelling it does not replay recovery', async ({ page }) => {
  await reading(page).getByText('一本书的修改，可以从一个词开始。', { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  const input = page.getByLabel('编辑段落文字', { exact: true }), pending = '恢复提示前保留的中文😀文字';
  await input.fill(pending); await input.dispatchEvent('compositionstart'); const before = await snapshot(page);
  await releaseList(page); await delivered(page);
  expect(await snapshot(page)).toEqual(before); await expect(input).toHaveValue(pending); await expect(input).toBeFocused();
  await input.dispatchEvent('compositionend'); await page.getByRole('button', { name: '取消', exact: true }).click();
  await frames(page); await expect(panel(page)).not.toBeVisible();
  await expect(source(page)).toContainText('一本书的修改，可以从一个词开始。');
});

test('a successful EPUB import interleaved with the initial list does not open recovery', async ({ page }) => {
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'recovery-timing.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await expect(page.getByText('正在处理文件…', { exact: true })).toBeVisible(); await expect(panel(page)).not.toBeVisible();
  await releaseList(page);
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await expect(reading(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await expect.poll(() => rows(page).count()).toBeGreaterThan(0);
  await frames(page); await expect(panel(page)).not.toBeVisible();
  await expect(source(page)).not.toContainText(sample);
});

test('opening comparison cancels an already scheduled recovery frame before it can stack dialogs', async ({ page }) => {
  await page.evaluate(() => {
    const request = window.requestAnimationFrame.bind(window), cancel = window.cancelAnimationFrame.bind(window);
    const queued = new Map<number, FrameRequestCallback>(), resumed = new Map<number, number>();
    const state = { queued: 0, released: false, release: () => {
      state.released = true;
      for (const [id, callback] of queued) {
        resumed.set(id, request(time => { resumed.delete(id); callback(time); }));
      }
      queued.clear(); state.queued = 0;
    } };
    (window as Window & { recoveryFrames?: typeof state }).recoveryFrames = state;
    window.requestAnimationFrame = callback => {
      const id = request(time => {
        if (state.released) callback(time);
        else { queued.set(id, callback); state.queued = queued.size; }
      });
      return id;
    };
    window.cancelAnimationFrame = id => {
      cancel(resumed.get(id) ?? id); resumed.delete(id);
      queued.delete(id); state.queued = queued.size;
    };
  });
  await releaseList(page); await expect(rows(page)).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => (window as Window & { recoveryFrames?: { queued: number } }).recoveryFrames!.queued)).toBeGreaterThan(0);
  await expect(panel(page)).not.toBeVisible();
  await page.getByRole('button', { name: '原文对照', exact: true }).dispatchEvent('click');
  const comparison = page.getByRole('dialog', { name: '原文对照', exact: true });
  await expect(comparison).toBeVisible();
  await page.evaluate(() => (window as Window & { recoveryFrames?: { release: () => void } }).recoveryFrames!.release());
  await frames(page); await expect(page.locator('dialog[open]')).toHaveCount(1);
  await expect(comparison).toBeVisible(); await expect(panel(page)).not.toBeVisible();
  await comparison.getByRole('button', { name: '关闭对照', exact: true }).click();
  await closeRecovery(page);
});
