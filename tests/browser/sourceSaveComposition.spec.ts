import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { DraftOrigin, DraftRecord, DraftSummary } from '../../src/core/drafts';
import { sample } from '../../src/sample';
import { captureRenderWarnings } from './renderWarnings';

type OriginEvidence = Omit<DraftOrigin, 'bytes'> & { bytes: number[] };
interface Stores { origins: OriginEvidence[]; drafts: DraftRecord[]; heads: DraftSummary[] }
type IdentityWindow = Window & { firstSaveDigests?: Promise<void>[] };
const empty: Stores = { origins: [], drafts: [], heads: [] };
const idle = '编辑后自动保存本机草稿', saved = '草稿已保存到本机';
const code = (page: Page) => page.locator('.cm-content');
const query = (page: Page) => page.getByLabel('搜索内容', { exact: true });
const save = (page: Page) => page.getByRole('button', { name: '保存草稿', exact: true });
const copy = (page: Page) => page.getByRole('button', { name: '另存草稿副本', exact: true });
const status = (page: Page) => page.locator('.draft-status-bar .draft-status');
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const warnings = new WeakMap<Page, string[]>(), errors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  warnings.set(page, await captureRenderWarnings(page));
  const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
  page.on('console', message => { if (message.text().includes('update listener:')) failures.push(message.text()); });
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const pending: Promise<void>[] = []; (window as IdentityWindow).firstSaveDigests = pending;
    const digest = SubtleCrypto.prototype.digest;
    // Observe the actual native fingerprints, without changing their results or
    // timing. A frozen page clock does not drain native digest promises itself.
    SubtleCrypto.prototype.digest = function(algorithm, data) {
      const result = digest.call(this, algorithm, data);
      pending.push(result.then(() => undefined, () => undefined));
      return result;
    };
  });
});
test.afterEach(async ({ page }, info) => {
  const captured = warnings.get(page)!;
  if (captured.length) await info.attach('preview-render-warnings', { body: captured.join('\n'), contentType: 'text/plain' });
  expect(captured).toEqual([]); expect(errors.get(page)).toEqual([]);
});

async function stores(page: Page): Promise<Stores> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('page-between-drafts');
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      const transaction = db.transaction(['origins', 'drafts', 'heads'], 'readonly');
      const complete = new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve(); transaction.onabort = () => reject(transaction.error);
      });
      const records = await Promise.all(['origins', 'drafts', 'heads'].map(name => new Promise<unknown[]>((resolve, reject) => {
        const request = transaction.objectStore(name).getAll();
        request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
      })));
      await complete;
      return { origins: (records[0] as DraftOrigin[]).map(origin => ({ ...origin, bytes: Array.from(origin.bytes) })),
        drafts: records[1] as DraftRecord[], heads: records[2] as DraftSummary[] };
    } finally { db.close(); }
  });
}
async function snapshot(page: Page) {
  return {
    source: await code(page).innerText(),
    cursor: await page.getByRole('button', { name: '源码光标位置' }).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    revision: await page.locator('.pane-footer > span').last().textContent(),
    history: await page.locator('.history-count').allTextContents(),
    view: await page.locator('.split-view').getAttribute('class'),
    preview: await reading(page).locator('body').textContent(),
    previewDocument: await page.locator('iframe[title="阅读预览"]').getAttribute('srcdoc'),
    query: await query(page).count() ? await query(page).inputValue() : null,
  };
}
async function observe(page: Page) {
  return { stores: await stores(page), status: await status(page).textContent(), copies: await copy(page).count(), snapshot: await snapshot(page) };
}
async function settle(page: Page) {
  // This is a bounded observation through 750 ms of the controlled clock,
  // beyond the existing 600 ms save delay, rather than an all-future guarantee.
  await page.clock.runFor(750);
  await page.evaluate(async () => { await Promise.all((window as IdentityWindow).firstSaveDigests!); });
  await page.clock.runFor(50);
}
async function open(page: Page, mobile = false) {
  if (mobile) await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  if (mobile) await page.getByRole('button', { name: '代码', exact: true }).click();
  await code(page).focus(); await page.keyboard.press('ControlOrMeta+End');
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText('未选择源码');
  await expect(status(page)).toHaveText(idle); await expect(copy(page)).toHaveCount(0);
  expect(await stores(page)).toEqual(empty);
}
async function freeze(page: Page) {
  await page.clock.install(); await page.clock.pauseAt(new Date(Date.now() + 1000));
}
async function attach(info: TestInfo, observations: unknown) {
  await info.attach('first-save-composition-observations', { body: JSON.stringify(observations, null, 2), contentType: 'application/json' });
}
function savedStores(result: Stores, mobile: boolean) {
  expect(result.origins).toHaveLength(1); expect(result.drafts).toHaveLength(1); expect(result.heads).toHaveLength(1);
  const record = result.drafts[0], { snapshot: document, ...identity } = record;
  expect(record.id).toBeTruthy(); expect(record.version).toBe(1); expect(record.schema).toBe(1);
  expect(record.originId).toMatch(/^xhtml:[a-f0-9]{64}$/);
  expect(result.origins[0]).toEqual({ id: record.originId, kind: 'xhtml', filename: 'chapter-01.xhtml', title: 'chapter-01.xhtml',
    bytes: Array.from(new TextEncoder().encode(sample)) });
  expect(result.heads[0]).toEqual({ ...identity, changedFiles: 0, hasPending: false });
  expect(document).toEqual({ activePath: 'chapter-01.xhtml', source: sample, changes: [], revision: 0, lastChapter: '',
    mobileView: mobile ? 'code' : 'reading', codeSelection: { anchor: sample.length, head: sample.length }, readingScroll: 0, pending: null });
}
async function backup(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  expect(await readFile((await download.path())!)).toEqual(Buffer.from(sample));
}
async function rejectsFirstSave(page: Page, info: TestInfo, mobile: boolean, shortcut: boolean) {
  await open(page, mobile); await freeze(page);
  const before = await observe(page), node = await code(page).elementHandle();
  const preview = await page.locator('iframe[title="阅读预览"]').elementHandle();
  const prevented = await code(page).evaluate((element, shortcut) => {
    const button = document.querySelector<HTMLButtonElement>('button[aria-keyshortcuts="Control+S Meta+S"]')!;
    if (button.disabled) throw new Error('Save button was not enabled before compositionstart');
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    if (shortcut) {
      const event = new KeyboardEvent('keydown', { key: 's', code: 'KeyS', ctrlKey: true, isComposing: false, bubbles: true, cancelable: true });
      element.dispatchEvent(event); return event.defaultPrevented;
    }
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); return false;
  }, shortcut);
  await expect(save(page)).toBeDisabled(); await settle(page);
  const during = await observe(page);
  await code(page).dispatchEvent('compositionend'); await settle(page);
  const after = await observe(page);
  // Collect both phases before checking idle: the old handler can look paused
  // during input while its queued first save only reaches IndexedDB after end.
  await attach(info, { boundedClockAdvancePerPhase: 800, prevented, before, during, after });
  expect(prevented).toBe(shortcut);
  for (const phase of [during, after]) {
    expect(phase.stores).toEqual(empty); expect(phase.status).toBe(idle); expect(phase.copies).toBe(0);
    expect(phase.snapshot).toEqual(before.snapshot);
  }
  expect(await node!.evaluate(element => element.isConnected)).toBe(true);
  expect(await preview!.evaluate(element => element.isConnected)).toBe(true);
  await expect(save(page)).toBeEnabled(); await save(page).click(); await settle(page);
  await expect(status(page)).toHaveText(saved);
  const first = await stores(page); savedStores(first, mobile);
  await settle(page); expect(await stores(page)).toEqual(first);
  await backup(page);
  if (mobile) expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test('pristine desktop source composition rejects a same-task first-save button without replaying after end', async ({ page }, info) => {
  await rejectsFirstSave(page, info, false, false);
});
test('pristine mobile source composition rejects a same-task first-save button without replaying after end', async ({ page }, info) => {
  await rejectsFirstSave(page, info, true, false);
});
test('pristine source composition keeps Ctrl+S blocked without queuing a first save', async ({ page }, info) => {
  await rejectsFirstSave(page, info, false, true);
});
test('query composition permits a same-task first-save button and does not persist the query', async ({ page }, info) => {
  await open(page);
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  const text = '查询组合不写入草稿😀'; await query(page).fill(text); await expect(query(page)).toBeFocused();
  await freeze(page);
  const before = await observe(page);
  await query(page).evaluate(element => {
    const button = document.querySelector<HTMLButtonElement>('button[aria-keyshortcuts="Control+S Meta+S"]')!;
    if (button.disabled) throw new Error('Save button was not enabled before query compositionstart');
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
  await settle(page); const during = await observe(page);
  await query(page).dispatchEvent('compositionend'); await settle(page); const after = await observe(page);
  await attach(info, { boundedClockAdvancePerPhase: 800, before, during, after });
  expect(during.status).toBe(saved); expect(after.status).toBe(saved);
  savedStores(during.stores, false); expect(after.stores).toEqual(during.stores);
  expect(during.snapshot).toEqual(before.snapshot); expect(after.snapshot).toEqual(before.snapshot);
  expect(JSON.stringify(after.stores)).not.toContain(text);
  await expect(query(page)).toHaveValue(text); await expect(query(page)).toBeFocused(); await expect(save(page)).toBeEnabled();
  await backup(page);
});
