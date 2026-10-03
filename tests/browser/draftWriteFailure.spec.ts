import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { DraftOrigin, DraftRecord, DraftSummary } from '../../src/core/drafts';
import { sample } from '../../src/sample';

type OriginEvidence = Omit<DraftOrigin, 'bytes'> & { bytes: number[] };
interface Stores { origins: OriginEvidence[]; drafts: DraftRecord[]; heads: DraftSummary[] }
interface FailedWrite {
  headWriteSucceeded: boolean;
  aborted: boolean;
  nativeErrorName?: string;
  origin?: OriginEvidence;
  draft?: DraftRecord;
  head?: DraftSummary;
}
type FailureWindow = Window & { draftFailure?: { failNext: boolean; attempts: FailedWrite[] } };
const frame = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const panel = (page: Page) => page.getByRole('dialog', { name: '本地草稿', exact: true });

async function setSource(page: Page, text: string) {
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(text);
}
async function save(page: Page) {
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
}
async function stored(page: Page): Promise<Stores> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      const transaction = db.transaction(['origins', 'drafts', 'heads'], 'readonly');
      const complete = new Promise<void>((resolve, reject) => { transaction.oncomplete = () => resolve(); transaction.onabort = () => reject(transaction.error); });
      const records = await Promise.all(['origins', 'drafts', 'heads'].map(name => new Promise<unknown[]>((resolve, reject) => {
        const request = transaction.objectStore(name).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
      })));
      await complete;
      return { origins: (records[0] as DraftOrigin[]).map(origin => ({ ...origin, bytes: Array.from(origin.bytes) })),
        drafts: records[1] as DraftRecord[], heads: records[2] as DraftSummary[] };
    } finally { db.close(); }
  });
}
async function armFailure(page: Page) {
  await page.evaluate(() => { (window as FailureWindow).draftFailure!.failNext = true; });
}
async function failedWrite(page: Page): Promise<FailedWrite> {
  await expect(page.getByText('草稿未保存', { exact: true })).toBeVisible();
  await expect(page.getByText(/本地存储空间不足/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as FailureWindow).draftFailure!.attempts[0]?.aborted)).toBe(true);
  const attempt = await page.evaluate(() => (window as FailureWindow).draftFailure!.attempts[0]);
  expect(attempt.headWriteSucceeded).toBe(true); expect(attempt.nativeErrorName).toBe('ConstraintError');
  expect(attempt.origin).toBeDefined(); expect(attempt.draft).toBeDefined(); expect(attempt.head).toBeDefined();
  expect(attempt.draft!.version).toBe(attempt.head!.version);
  return attempt;
}
async function backup(page: Page, label: string, expected: string) {
  const event = page.waitForEvent('download');
  await page.getByRole('button', { name: label, exact: true }).click();
  expect(await readFile((await (await event).path())!, 'utf8')).toBe(expected);
}
async function restore(page: Page) {
  await expect(panel(page)).toBeVisible();
  await panel(page).getByRole('button', { name: '恢复草稿', exact: true }).click();
  await expect(panel(page)).not.toBeVisible();
}

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const state = { failNext: false, attempts: [] as FailedWrite[] };
    (window as FailureWindow).draftFailure = state;
    const put = IDBObjectStore.prototype.put, add = IDBObjectStore.prototype.add;
    const nativeError = Object.getOwnPropertyDescriptor(IDBRequest.prototype, 'error')!.get!;
    IDBObjectStore.prototype.put = function(this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
      if (!state.failNext || this.name !== 'heads' || this.transaction.db.name !== 'page-between-drafts') return put.call(this, value, key);
      state.failNext = false;
      const head = value as DraftSummary, transaction = this.transaction;
      const attempt: FailedWrite = { headWriteSucceeded: false, aborted: false }; state.attempts.push(attempt);
      // Actually write the summary and inspect all three stores inside the same
      // native transaction before an asynchronous request failure aborts it.
      const written = put.call(this, value, key);
      written.addEventListener('success', () => { attempt.headWriteSucceeded = true; });
      const origin = transaction.objectStore('origins').get(head.originId);
      origin.addEventListener('success', () => { attempt.origin = { ...origin.result, bytes: Array.from(origin.result.bytes) }; });
      const draft = transaction.objectStore('drafts').get(head.id);
      draft.addEventListener('success', () => { attempt.draft = draft.result; });
      const summary = this.get(head.id);
      summary.addEventListener('success', () => { attempt.head = summary.result; });
      // A duplicate add yields a real native async ConstraintError. Only the
      // exposed error classification is mapped to quota; this is not real disk
      // exhaustion and does not replace IndexedDB or fake transaction rollback.
      const failed = add.call(this, value, key);
      Object.defineProperty(failed, 'error', { configurable: true, get: () => new DOMException('controlled late quota failure', 'QuotaExceededError') });
      failed.addEventListener('error', () => { attempt.nativeErrorName = nativeError.call(failed)?.name; });
      transaction.addEventListener('abort', () => { attempt.aborted = true; });
      return failed;
    };
  });
  await page.goto('/'); await expect(frame(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
});
test.afterEach(() => { expect(errors, 'Late request errors must be handled by the draft writer').toEqual([]); });

test('a late first-save failure rolls back all stores and retry saves the newest source at version one', async ({ page }) => {
  await armFailure(page);
  const failed = sample.replace('一个词', '第一次失败的文字'), latest = sample.replace('一个词', '失败后最新文字😀');
  await setSource(page, failed);
  const attempt = await failedWrite(page);
  expect(attempt.draft!.snapshot.source).toBe(failed); expect(attempt.draft!.version).toBe(1);
  expect(attempt.origin!.bytes).toEqual(Array.from(new TextEncoder().encode(sample)));
  expect(await stored(page)).toEqual({ origins: [], drafts: [], heads: [] });
  await setSource(page, latest); await backup(page, '源码备份', latest);
  await expect(page.getByText('草稿未保存', { exact: true })).toBeVisible();
  expect(await stored(page)).toEqual({ origins: [], drafts: [], heads: [] });
  await page.getByRole('button', { name: '重试保存', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  const result = await stored(page);
  expect(result.origins).toHaveLength(1); expect(result.drafts).toHaveLength(1); expect(result.heads).toHaveLength(1);
  expect(result.drafts[0].version).toBe(1); expect(result.heads[0].version).toBe(1); expect(result.drafts[0].snapshot.source).toBe(latest);
  await page.reload(); await restore(page);
  await backup(page, '源码备份', latest);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
});

test('a late update failure preserves the saved pending baseline and retry keeps the newest source and uncommitted text', async ({ page }) => {
  await frame(page).getByText('一本书的修改，可以从一个词开始。', { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('上次保存的未提交文字'); await save(page);
  const before = await stored(page);
  expect(before.heads[0]).toMatchObject({ hasPending: true, pendingStale: false });
  await armFailure(page);
  const failed = sample.replace('一个词', '更新失败的文字'), latest = sample.replace('一个词', '保留最新源码😀'), pending = '失败后最新未提交文字🌿';
  await setSource(page, failed);
  const attempt = await failedWrite(page);
  expect(attempt.draft!.snapshot.source).toBe(failed); expect(attempt.head).toMatchObject({ hasPending: true, pendingStale: true });
  expect(await stored(page)).toEqual(before);
  await page.getByLabel('编辑段落文字').fill(pending); await setSource(page, latest);
  await backup(page, '源码备份', latest); await backup(page, '备份文字', pending);
  expect(await stored(page)).toEqual(before);
  await page.getByRole('button', { name: '重试保存', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  const after = await stored(page);
  expect(after.origins).toEqual(before.origins); expect(after.drafts).toHaveLength(1);
  expect(after.drafts[0].version).toBe(before.drafts[0].version + 1);
  expect(after.drafts[0].snapshot).toMatchObject({ source: latest, pending: { text: pending, baseSource: sample, baseRevision: 0 } });
  expect(after.heads[0]).toMatchObject({ version: after.drafts[0].version, hasPending: true, pendingStale: true });
  await page.reload(); await restore(page);
  await expect(page.getByLabel('编辑段落文字')).toHaveValue(pending);
  await expect(page.getByText(/编辑基准已过期：源码版本已改变/)).toBeVisible();
  await backup(page, '源码备份', latest); await backup(page, '备份文字', pending);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
});

test('retry after a late failure refuses a newer cross-tab version and a copy preserves both writers', async ({ page, context }) => {
  await save(page); const before = await stored(page);
  await armFailure(page);
  const ours = sample.replace('一个词', '页面 A 失败后保留的文字'), theirs = sample.replace('一个词', '页面 B 成功保存的文字');
  await setSource(page, ours); await failedWrite(page); expect(await stored(page)).toEqual(before);
  const other = await context.newPage(); await other.goto('/'); await restore(other);
  await setSource(other, theirs); await save(other);
  const winner = await stored(other);
  expect(winner.drafts[0].version).toBeGreaterThan(before.drafts[0].version);
  expect(winner.drafts[0].snapshot.source).toBe(theirs);
  await page.getByRole('button', { name: '重试保存', exact: true }).click();
  await expect(page.getByText('草稿保存已暂停', { exact: true })).toBeVisible();
  expect(await stored(page)).toEqual(winner); await backup(page, '源码备份', ours);
  await page.getByRole('button', { name: '另存草稿副本', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  const copies = await stored(page);
  expect(copies.origins).toEqual(winner.origins); expect(copies.drafts).toHaveLength(2); expect(copies.heads).toHaveLength(2);
  expect(copies.drafts.find(record => record.id === winner.drafts[0].id)).toEqual(winner.drafts[0]);
  expect(copies.drafts.find(record => record.id !== winner.drafts[0].id)!.snapshot.source).toBe(ours);
});
