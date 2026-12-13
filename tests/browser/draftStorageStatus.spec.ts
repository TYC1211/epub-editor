import { expect, test, type Page } from '@playwright/test';

interface Deferred<T> { resolve: (value: T) => void; reject: (error: Error) => void }
interface StorageHarness {
  estimates: Deferred<StorageEstimate>[];
  reads: Deferred<boolean>[];
  requests: Deferred<boolean>[];
}
type StorageWindow = Window & { draftStorage?: StorageHarness };
const panel = (page: Page) => page.getByRole('dialog', { name: '本地草稿', exact: true });
const requestButton = (page: Page) => panel(page).getByRole('button', { name: '申请持久存储', exact: true });
const capacityLine = (page: Page) => panel(page).locator('.storage-info > p').first();

async function openPanel(page: Page) {
  await page.getByRole('button', { name: '本地草稿', exact: true }).click();
  await expect(panel(page)).toBeVisible();
}
async function count(page: Page, kind: keyof StorageHarness) {
  return page.evaluate(kind => (window as StorageWindow).draftStorage![kind].length, kind);
}
async function settle(page: Page, kind: keyof StorageHarness, index: number, value: StorageEstimate | boolean | 'error') {
  await expect.poll(() => count(page, kind)).toBeGreaterThan(index);
  await page.evaluate(async ({ kind, index, value }) => {
    const pending = (window as StorageWindow).draftStorage![kind][index];
    if (value === 'error') pending.reject(new Error('controlled storage failure'));
    else (pending.resolve as (value: StorageEstimate | boolean) => void)(value);
    // Allow promise handlers and React commits, not a guessed API delay.
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }, { kind, index, value });
}
async function capacity(page: Page, index: number, usage = 5, persistent = false) {
  await settle(page, 'estimates', index, { usage: usage * 1024 * 1024, quota: 100 * 1024 * 1024 });
  await settle(page, 'reads', index, persistent);
}

let warnings: string[];
test.beforeEach(async ({ page }) => {
  warnings = [];
  page.on('console', message => { if (message.text().includes('Cannot update a component')) warnings.push(message.text()); });
  page.on('pageerror', error => warnings.push(error.message));
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const state: StorageHarness = { estimates: [], reads: [], requests: [] };
    (window as StorageWindow).draftStorage = state;
    StorageManager.prototype.estimate = () => new Promise<StorageEstimate>((resolve, reject) => state.estimates.push({ resolve, reject }));
    StorageManager.prototype.persisted = () => new Promise<boolean>((resolve, reject) => state.reads.push({ resolve, reject }));
    StorageManager.prototype.persist = () => new Promise<boolean>((resolve, reject) => state.requests.push({ resolve, reject }));
  });
  await page.goto('/');
  await expect(page.frameLocator('iframe').locator('html')).toHaveAttribute('data-preview-ready', 'true');
});
test.afterEach(() => { expect(warnings, 'Storage promises must not cause page errors or render-phase updates').toEqual([]); });

test('a late persisted read cannot undo a newer persistence grant', async ({ page }) => {
  await openPanel(page);
  await settle(page, 'estimates', 0, { usage: 5 * 1024 * 1024, quota: 100 * 1024 * 1024 });
  await expect.poll(() => count(page, 'reads')).toBe(1);
  await requestButton(page).click();
  await settle(page, 'requests', 0, true);
  await expect(panel(page).getByText('浏览器已允许持久存储；仍建议导出独立备份。')).toBeVisible();
  await settle(page, 'reads', 0, false);
  await expect(capacityLine(page)).toHaveText(/本源站点已使用 5\.0 MiB.*已允许持久存储/);
});

test('only one persistence request runs at a time; denial and failure allow retry without editing source', async ({ page }) => {
  await openPanel(page); await capacity(page, 0);
  await requestButton(page).click();
  await expect(requestButton(page)).toBeDisabled();
  await expect(requestButton(page)).toHaveAttribute('aria-busy', 'true');
  await requestButton(page).dispatchEvent('click');
  expect(await count(page, 'requests')).toBe(1);
  await settle(page, 'requests', 0, false);
  await expect(panel(page).getByText(/浏览器未允许持久存储，草稿仍可保存/)).toBeVisible();
  await expect(requestButton(page)).toBeEnabled();
  await requestButton(page).click(); await settle(page, 'requests', 1, 'error');
  await expect(panel(page).getByText('申请持久存储失败；请定期导出文件。')).toBeVisible();
  await expect(requestButton(page)).toBeEnabled();
  await requestButton(page).click(); await settle(page, 'requests', 2, true);
  await expect(capacityLine(page)).toHaveText(/本源站点已使用 5\.0 MiB.*已允许持久存储/);
  await panel(page).getByRole('button', { name: '关闭草稿', exact: true }).click();
  await expect(page.locator('.cm-content')).toContainText('一本书的修改，可以从一个词开始。');
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
});

test('keyboard focus stays on the persistence request through denial so Enter can retry', async ({ page }) => {
  await openPanel(page); await capacity(page, 0);
  const button = requestButton(page);
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(button).toBeDisabled();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  expect(await count(page, 'requests')).toBe(1);
  await settle(page, 'requests', 0, false);
  await expect(button).toBeEnabled();
  await expect(button).toBeFocused();
  await page.keyboard.press('Enter');
  await settle(page, 'requests', 1, true);
  await expect(capacityLine(page)).toHaveText(/已允许持久存储/);
  await expect(button).toBeFocused();
});

for (const oldResult of [true, 'error'] as const) {
  test(`a previous opening's ${oldResult === true ? 'grant' : 'failure'} cannot replace the reopened panel's result`, async ({ page }) => {
    await openPanel(page); await capacity(page, 0, 90);
    await requestButton(page).click(); await expect.poll(() => count(page, 'requests')).toBe(1);
    await panel(page).getByRole('button', { name: '关闭草稿', exact: true }).click();
    await openPanel(page); await capacity(page, 1, 10);
    await expect(requestButton(page)).toBeEnabled();
    await requestButton(page).click(); await settle(page, 'requests', 1, false);
    await settle(page, 'requests', 0, oldResult);
    await expect(panel(page).getByText(/浏览器未允许持久存储，草稿仍可保存/)).toBeVisible();
    await expect(capacityLine(page)).toHaveText(/本源站点已使用 10\.0 MiB/);
    await expect(panel(page).getByText(/已允许持久存储|申请持久存储失败/)).toHaveCount(0);
    await expect(requestButton(page)).toBeEnabled();
  });
}

test('reopening clears old quota pressure even if the new estimate fails', async ({ page }) => {
  await openPanel(page); await capacity(page, 0, 90);
  await expect(panel(page).getByText(/本地存储接近配额上限/)).toBeVisible();
  await panel(page).getByRole('button', { name: '关闭草稿', exact: true }).click();
  await openPanel(page);
  await settle(page, 'estimates', 1, 'error');
  await expect(panel(page).getByText(/无法估算容量；草稿保存仍以实际数据库写入结果为准/)).toBeVisible();
  await expect(panel(page).getByText(/本地存储接近配额上限|本源站点已使用/)).toHaveCount(0);
  await expect(requestButton(page)).toBeEnabled();
});

test('a failed persisted read does not discard a valid capacity estimate or block a persistence request', async ({ page }) => {
  await openPanel(page);
  await settle(page, 'estimates', 0, { usage: 5 * 1024 * 1024, quota: 100 * 1024 * 1024 });
  await settle(page, 'reads', 0, 'error');
  await expect(capacityLine(page)).toHaveText(/本源站点已使用 5\.0 MiB \/ 估算配额 100\.0 MiB/);
  await expect(panel(page).getByText(/无法读取持久存储状态/)).toBeVisible();
  await requestButton(page).click(); await settle(page, 'requests', 0, true);
  await expect(capacityLine(page)).toHaveText(/本源站点已使用 5\.0 MiB.*已允许持久存储/);
  await expect(panel(page).getByText(/无法读取持久存储状态/)).toHaveCount(0);
});

test('invalid or unavailable estimates remain unknown without hiding an independently granted permission', async ({ page }) => {
  const estimates = [{ usage: -1, quota: 100 }, { usage: 1, quota: Infinity }, {}];
  for (const [index, estimate] of estimates.entries()) {
    await openPanel(page); await settle(page, 'estimates', index, estimate);
    await settle(page, 'reads', index, true);
    await expect(capacityLine(page)).toHaveText('浏览器未提供有效容量估算。 · 已允许持久存储');
    await expect(panel(page).getByText(/本地存储接近配额上限|本源站点已使用/)).toHaveCount(0);
    await panel(page).getByRole('button', { name: '关闭草稿', exact: true }).click();
  }
  await page.evaluate(() => { Object.defineProperty(StorageManager.prototype, 'estimate', { configurable: true, value: undefined }); });
  await openPanel(page); await settle(page, 'reads', estimates.length, false);
  await expect(capacityLine(page)).toHaveText('浏览器未提供有效容量估算。');
  await requestButton(page).click(); await settle(page, 'requests', 0, true);
  await expect(capacityLine(page)).toHaveText('浏览器未提供有效容量估算。 · 已允许持久存储');
  await expect(panel(page).getByText(/无法估算容量/)).toHaveCount(0);
});
