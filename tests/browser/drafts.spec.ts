import { expect, test, type Page } from '@playwright/test';
import { createFixture, chapterOne, paths } from '../fixtures/book';
import { sample } from '../../src/sample';

const frame = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const source = (page: Page) => page.locator('.cm-content');
const panel = (page: Page) => page.getByRole('dialog', { name: '本地草稿' });
async function setSource(page: Page, text: string) {
  await source(page).click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(text);
}
async function save(page: Page) {
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
}
async function importBook(page: Page, bytes?: Uint8Array) {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'same.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes ?? await createFixture()) });
  await expect(frame(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
}
async function restoreFirst(page: Page) {
  await expect(panel(page)).toBeVisible();
  await panel(page).getByRole('button', { name: '恢复草稿', exact: true }).first().click();
  await expect(panel(page)).not.toBeVisible();
}

async function stored(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    const records = await new Promise<Array<{ id: string; originId: string; version: number; snapshot: { source: string; readingScroll: number; pending: { text: string } | null } }>>((resolve, reject) => {
      const request = db.transaction('drafts').objectStore('drafts').getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    const originals = await new Promise<number>((resolve, reject) => {
      const request = db.transaction('origins').objectStore('origins').count(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    db.close(); return { records, originals };
  });
}

test('autosaves code without requiring a save button and restores after reload', async ({ page }) => {
  await page.goto('/');
  await setSource(page, sample.replace('一个词', '自动保存'));
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  await page.reload();
  await restoreFirst(page);
  await expect(source(page)).toContainText('自动保存');
  await expect(frame(page).getByText('一本书的修改，可以从自动保存开始。', { exact: true })).toBeVisible();
});

test('restores EPUB chapter and CSS changes, last file and original resources', async ({ page }) => {
  await importBook(page);
  await setSource(page, chapterOne.replace('原始文字', '已保存文字'));
  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  await setSource(page, '.accent { color: rgb(12, 34, 180); }');
  await page.locator(`.book-files button[title="${paths.two}"]`).click();
  await save(page);
  await page.reload(); await restoreFirst(page);
  await expect(frame(page).getByText('第二章的原始文字。', { exact: true })).toBeVisible();
  await page.locator(`.book-files button[title="${paths.one}"]`).click();
  await expect(frame(page).getByText('第一章的已保存文字。', { exact: true })).toBeVisible();
  await expect(frame(page).locator('.accent')).toHaveCSS('color', 'rgb(12, 34, 180)');
  await expect(frame(page).getByAltText('测试图片')).toHaveAttribute('src', /^data:image\/png;base64,/);
});

test('restores uncommitted visual text without applying it to source', async ({ page }) => {
  await page.goto('/');
  await frame(page).getByText('一本书的修改，可以从一个词开始。', { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('刷新之前尚未提交的中文 🌿');
  await save(page);
  expect((await stored(page)).records[0].snapshot.pending!.text).toContain('尚未提交');
  await page.reload(); await restoreFirst(page);
  await expect(page.getByLabel('编辑段落文字')).toHaveValue('刷新之前尚未提交的中文 🌿');
  await expect(source(page)).toContainText('一本书的修改，可以从一个词开始。');
  await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await expect(frame(page).getByText('刷新之前尚未提交的中文 🌿', { exact: true })).toBeVisible();
});

test('invalid source survives reload and raw source can be backed up', async ({ page }) => {
  await page.goto('/'); const invalid = sample.replace('</body>', '');
  await setSource(page, invalid); await save(page);
  await page.reload(); await restoreFirst(page);
  await expect(page.getByText('源码暂时无法解析')).toBeVisible();
  await expect(source(page)).not.toContainText('</body>');
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: '源码备份', exact: true }).click();
  expect((await downloadEvent).suggestedFilename()).toBe('chapter-01.xhtml');
});

test('different books with identical filenames remain separate drafts', async ({ page }) => {
  await importBook(page); await save(page);
  const first = (await stored(page)).records[0];
  const different = await createFixture({ [paths.two]: '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>不同原书</title></head><body><p>不同原始内容</p></body></html>' });
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'same.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(different) });
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible(); await save(page);
  const result = await stored(page);
  expect(result.records).toHaveLength(2); expect(result.originals).toBe(2);
  expect(result.records.find(record => record.id !== first.id)!.originId).not.toBe(first.originId);
});

test('cross-tab writes pause instead of overwriting; a copy preserves both versions', async ({ page, context }) => {
  await importBook(page); await save(page);
  const other = await context.newPage(); await other.goto('/'); await restoreFirst(other);
  await expect(frame(other).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await setSource(page, chapterOne.replace('原始文字', '页面 A 的文字')); await save(page);
  await setSource(other, chapterOne.replace('原始文字', '页面 B 的文字'));
  await expect(other.getByText('草稿保存已暂停', { exact: true })).toBeVisible();
  await expect(source(other)).toContainText('页面 B 的文字');
  await other.getByRole('button', { name: '另存草稿副本', exact: true }).click();
  await expect(other.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  const result = await stored(other);
  expect(result.records).toHaveLength(2); expect(result.originals).toBe(1);
  expect(result.records.some(record => record.snapshot.source.includes('页面 A 的文字'))).toBe(true);
  expect(result.records.some(record => record.snapshot.source.includes('页面 B 的文字'))).toBe(true);
});

test('deleting the active draft closes it and does not resurrect it', async ({ page }) => {
  await importBook(page); await save(page);
  await page.getByRole('button', { name: '本地草稿', exact: true }).click();
  page.once('dialog', dialog => dialog.accept());
  await panel(page).getByRole('button', { name: '删除草稿', exact: true }).click();
  await expect(panel(page).getByText('还没有草稿。打开文件或修改示例后会自动保存。')).toBeVisible();
  await panel(page).getByRole('button', { name: '关闭草稿', exact: true }).click();
  expect((await stored(page)).records).toHaveLength(0); expect((await stored(page)).originals).toBe(0);
  await page.reload(); await expect(panel(page)).not.toBeVisible();
});

test('deleting a draft with a missing snapshot clears its recovery row across reloads', async ({ page }) => {
  await page.goto('/');
  await setSource(page, sample.replace('一个词', '缺少的草稿内容'));
  await save(page);
  const [{ id }] = (await stored(page)).records;
  await page.evaluate(async id => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('page-between-drafts');
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction('drafts', 'readwrite');
        transaction.oncomplete = () => resolve(); transaction.onabort = () => reject(transaction.error);
        transaction.objectStore('drafts').delete(id);
      });
    } finally { db.close(); }
  }, id);
  await page.reload();
  const row = panel(page).locator(`[data-draft-id="${id}"]`);
  await row.getByRole('button', { name: '恢复草稿', exact: true }).click();
  await expect(row.getByRole('alert')).toContainText('恢复失败：草稿已不存在');
  page.once('dialog', prompt => prompt.accept());
  await row.getByRole('button', { name: '删除草稿', exact: true }).click();
  await expect(row).toHaveCount(0);
  expect(await stored(page)).toEqual({ records: [], originals: 1 });

  await page.reload();
  await page.getByRole('button', { name: '本地草稿', exact: true }).click();
  await expect(panel(page).getByText('还没有草稿。打开文件或修改示例后会自动保存。')).toBeVisible();
  await expect(source(page)).toContainText('一本书的修改，可以从一个词开始。');
});

test('keyboard deletion moves focus to the remaining draft or to Close when the list becomes empty', async ({ page }) => {
  await page.goto('/');
  for (const name of ['first.xhtml', 'second.xhtml']) {
    await page.getByLabel('选择 XHTML 文件').setInputFiles({ name, mimeType: 'application/xhtml+xml', buffer: Buffer.from(sample.replace('一个词', name)) });
    await expect(source(page)).toContainText(name);
    await save(page);
  }
  await page.getByRole('button', { name: '本地草稿', exact: true }).click();
  const first = panel(page).getByRole('article').filter({ has: page.getByRole('heading', { name: 'first.xhtml', exact: true }) });
  const second = panel(page).getByRole('article').filter({ has: page.getByRole('heading', { name: /^second\.xhtml/ }) });
  page.on('dialog', prompt => prompt.accept());
  await first.getByRole('button', { name: '删除草稿', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(first).toHaveCount(0);
  await expect(second.getByRole('button', { name: '恢复草稿', exact: true })).toBeFocused();
  await second.getByRole('button', { name: '删除草稿', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(second).toHaveCount(0);
  await expect(panel(page).getByRole('button', { name: '关闭草稿', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(panel(page)).not.toBeVisible();
});

test('quota failures are visible and retry preserves the latest in-memory text', async ({ page }) => {
  await page.addInitScript(() => {
    (window as Window & { quotaBlocked?: boolean }).quotaBlocked = true;
    for (const method of ['put', 'add'] as const) {
      const original = IDBObjectStore.prototype[method];
      IDBObjectStore.prototype[method] = function(this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
        if ((window as Window & { quotaBlocked?: boolean }).quotaBlocked && this.transaction.db.name === 'page-between-drafts') {
          throw new DOMException('full', 'QuotaExceededError');
        }
        return original.call(this, value, key);
      };
    }
  });
  await page.goto('/'); await setSource(page, sample.replace('一个词', '空间不足时的文字'));
  await expect(page.getByText('草稿未保存', { exact: true })).toBeVisible();
  await expect(page.getByText(/本地存储空间不足/)).toBeVisible();
  await expect(source(page)).toContainText('空间不足时的文字');
  expect((await stored(page)).records).toHaveLength(0);
  await page.evaluate(() => { (window as Window & { quotaBlocked?: boolean }).quotaBlocked = false; });
  await page.getByRole('button', { name: '重试保存', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  expect((await stored(page)).records[0].snapshot.source).toContain('空间不足时的文字');
});

test('drafts can restore and save offline once the app is loaded', async ({ page, context }) => {
  await importBook(page); await save(page); await page.reload();
  await expect(panel(page)).toBeVisible(); await context.setOffline(true);
  await restoreFirst(page); await expect(frame(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await setSource(page, chapterOne.replace('原始文字', '离线修改')); await save(page);
  expect((await stored(page)).records[0].snapshot.source).toContain('离线修改');
});

test('mobile can open and restore drafts without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/'); await page.getByRole('button', { name: '代码', exact: true }).click();
  await setSource(page, sample.replace('一个词', '移动端')); await save(page);
  await page.reload(); await restoreFirst(page);
  await expect(source(page)).toBeVisible(); await expect(source(page)).toContainText('移动端');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('reimporting identical original bytes offers the existing draft rather than replacing it', async ({ page }) => {
  const bytes = await createFixture(); await importBook(page, bytes);
  await setSource(page, chapterOne.replace('原始文字', '之前保存的修改')); await save(page);
  const confirmations: string[] = [];
  page.on('dialog', async dialog => { confirmations.push(dialog.message()); await dialog.accept(); });
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'renamed.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  // The restored text is also in the old preview; wait for import's asynchronous identity check first.
  await expect.poll(() => confirmations.some(message => message.includes('这个原始文件已有本机草稿'))).toBe(true);
  await expect(frame(page).getByText('第一章的之前保存的修改。', { exact: true })).toBeVisible();
  expect((await stored(page)).records).toHaveLength(1);
});

test('storage unavailability does not prevent in-memory editing or source download', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined }); });
  await page.goto('/'); await setSource(page, sample.replace('一个词', '未保存的文字'));
  await expect(source(page)).toContainText('未保存的文字');
  await expect(page.getByText('草稿未保存', { exact: true })).toBeVisible();
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: '源码备份', exact: true }).click();
  expect((await downloadEvent).suggestedFilename()).toBe('chapter-01.xhtml');
});

test('corrupted saved data cannot overwrite the current project', async ({ page }) => {
  await page.goto('/'); await setSource(page, sample.replace('一个词', '当前内存内容')); await save(page);
  const id = (await stored(page)).records[0].id;
  await page.evaluate(async id => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('drafts', 'readwrite'); const table = transaction.objectStore('drafts');
      const request = table.get(id); request.onsuccess = () => { const record = request.result; record.snapshot.source = 123; table.put(record); };
      transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error);
    }); db.close();
  }, id);
  await page.getByRole('button', { name: '本地草稿', exact: true }).click();
  page.once('dialog', dialog => dialog.accept());
  await panel(page).getByRole('button', { name: '恢复草稿', exact: true }).click();
  await expect(panel(page).getByText(/恢复失败：草稿文本类型或大小/)).toBeVisible();
  await panel(page).getByRole('button', { name: '关闭草稿', exact: true }).click();
  await expect(source(page)).toContainText('当前内存内容');
});

test('retries recovery by keyboard on the failed draft row when two drafts have the same name', async ({ page }) => {
  const name = '同名草稿.xhtml';
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name, mimeType: 'application/xhtml+xml', buffer: Buffer.from(sample) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(name);
  await setSource(page, sample.replace('一个词', '待恢复的草稿'));
  await save(page);
  const [first] = (await stored(page)).records;
  await page.getByRole('button', { name: '另存草稿副本', exact: true }).click();
  await expect.poll(async () => (await stored(page)).records.length).toBe(2);
  await setSource(page, sample.replace('一个词', '当前使用的草稿'));
  await save(page);
  const other = (await stored(page)).records.find(record => record.id !== first.id)!;
  expect(other.originId).toBe(first.originId);

  async function setSchema(schema: number) {
    await page.evaluate(async ({ id, schema }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('page-between-drafts');
        request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
      });
      try {
        await new Promise<void>((resolve, reject) => {
          const transaction = db.transaction('drafts', 'readwrite');
          const drafts = transaction.objectStore('drafts');
          const request = drafts.get(id);
          request.onsuccess = () => drafts.put({ ...request.result, schema });
          transaction.oncomplete = () => resolve(); transaction.onabort = () => reject(transaction.error);
        });
      } finally { db.close(); }
    }, { id: first.id, schema });
  }

  await setSchema(999);
  await page.getByRole('button', { name: '本地草稿', exact: true }).click();
  const dialog = panel(page);
  const failedRow = dialog.locator(`[data-draft-id="${first.id}"]`);
  const otherRow = dialog.locator(`[data-draft-id="${other.id}"]`);
  await expect(failedRow).toContainText(name);
  await expect(otherRow).toContainText(name);
  let proceed = true;
  page.on('dialog', dialog => proceed ? dialog.accept() : dialog.dismiss());
  await failedRow.getByRole('button', { name: '恢复草稿', exact: true }).focus();
  await page.keyboard.press('Enter');
  const failure = failedRow.getByRole('alert');
  await expect(failure).toContainText('恢复失败：不支持此草稿格式版本', { timeout: 3000 });
  await expect(dialog.getByRole('button', { name: '重试读取', exact: true })).toHaveCount(0);
  await expect(otherRow.getByRole('alert')).toHaveCount(0);
  await expect(otherRow.getByRole('button', { name: '恢复草稿', exact: true })).toBeEnabled();
  await expect(source(page)).toContainText('当前使用的草稿');

  const retry = failedRow.getByRole('button', { name: '重试恢复', exact: true });
  await expect(retry).toBeFocused();
  proceed = false;
  await page.keyboard.press('Enter');
  await expect(retry).toBeEnabled();
  await expect(retry).toBeFocused();
  await expect(failure).toContainText('不支持此草稿格式版本');
  await expect(source(page)).toContainText('当前使用的草稿');

  await setSchema(1);
  proceed = true;
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(source(page)).toContainText('待恢复的草稿');
  expect((await stored(page)).records.find(record => record.id === other.id)?.snapshot.source).toBe(other.snapshot.source);
});

test('restores reading scroll position after reload', async ({ page }) => {
  await page.goto('/');
  const long = sample.replace('</body>', '<p>滚动测试段落。</p>'.repeat(80) + '</body>');
  await setSource(page, long);
  await expect(frame(page).getByText('滚动测试段落。', { exact: true })).toHaveCount(80);
  // DOM readiness precedes the asynchronous bridge initialization and position restoration.
  await expect(frame(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await frame(page).locator('body').evaluate(() => window.scrollTo(0, 850));
  await expect.poll(() => frame(page).locator('body').evaluate(() => window.scrollY)).toBeGreaterThan(800);
  await save(page);
  await expect.poll(async () => (await stored(page)).records[0]?.snapshot.readingScroll).toBe(850);
  await page.reload(); await restoreFirst(page);
  await expect(frame(page).getByText('滚动测试段落。', { exact: true })).toHaveCount(80);
  await expect(frame(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect.poll(() => frame(page).locator('body').evaluate(() => window.scrollY)).toBeGreaterThan(800);
});

test('shows estimated storage pressure and treats persistence denial as nonfatal', async ({ page }) => {
  await page.addInitScript(() => {
    // WebKit may discard the expando properties of a short-lived navigator.storage wrapper.
    StorageManager.prototype.estimate = async () => ({ usage: 90 * 1024 * 1024, quota: 100 * 1024 * 1024 });
    StorageManager.prototype.persist = async () => false;
  });
  await page.goto('/'); await page.getByRole('button', { name: '本地草稿', exact: true }).click();
  await expect(panel(page).getByText(/本地存储接近配额上限/)).toBeVisible();
  await panel(page).getByRole('button', { name: '申请持久存储', exact: true }).click();
  await expect(panel(page).getByText(/浏览器未允许持久存储，草稿仍可保存/)).toBeVisible();
});

test('an old preview position arriving during draft activation cannot overwrite the restored position', async ({ page }) => {
  await page.addInitScript(() => {
    const state = window as Window & { oldPosition?: MessageEvent; injectOldPosition?: boolean; oldPositionInjected?: boolean };
    state.injectOldPosition = false; state.oldPositionInjected = false;
    window.addEventListener('message', event => {
      if (event.origin === 'null' && event.data?.type === 'position' && event.data.scroll === 0) state.oldPosition = event;
    }, true);
    const previous = Map.prototype.set;
    Map.prototype.set = function(this: Map<unknown, unknown>, key: unknown, value: unknown) {
      const result = previous.call(this, key, value);
      // applyRestored seeds the new reading-position map synchronously, before React's
      // old iframe cleanup. Replay an actual earlier native event at that boundary.
      if (state.injectOldPosition && key === 'chapter-01.xhtml' && value === 850 && state.oldPosition) {
        state.injectOldPosition = false; state.oldPositionInjected = true;
        window.dispatchEvent(state.oldPosition);
      }
      return result;
    };
  });
  await page.goto('/'); const long = sample.replace('</body>', '<p>激活边界段落。</p>'.repeat(80) + '</body>');
  await setSource(page, long); await expect(frame(page).getByText('激活边界段落。', { exact: true })).toHaveCount(80);
  await expect(frame(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await frame(page).locator('body').evaluate(() => window.scrollTo(0, 850));
  await expect.poll(() => frame(page).locator('body').evaluate(() => window.scrollY)).toBe(850); await save(page);
  await expect.poll(async () => (await stored(page)).records[0]?.snapshot.readingScroll).toBe(850);
  await page.reload(); await expect(panel(page)).toBeVisible(); await expect(frame(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect.poll(() => page.evaluate(() => !!(window as Window & { oldPosition?: MessageEvent }).oldPosition)).toBe(true);
  await page.evaluate(() => { (window as Window & { injectOldPosition?: boolean }).injectOldPosition = true; });
  await restoreFirst(page);
  await expect.poll(() => page.evaluate(() => (window as Window & { oldPositionInjected?: boolean }).oldPositionInjected)).toBe(true);
  await expect(frame(page).getByText('激活边界段落。', { exact: true })).toHaveCount(80);
  await expect(frame(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect.poll(() => frame(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
});

test('a previous project parsing task cannot publish a preview during draft activation', async ({ page }) => {
  await page.addInitScript(() => {
    const state = window as Window & { previousParse?: () => void; injectPreviousParse?: boolean; previousParseInjected?: boolean };
    const timeout = window.setTimeout;
    window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) => {
      if (delay === 250 && typeof handler === 'function') state.previousParse = () => handler(...args);
      return timeout(handler, delay, ...args);
    }) as typeof window.setTimeout;
    const set = Map.prototype.set;
    Map.prototype.set = function(this: Map<unknown, unknown>, key: unknown, value: unknown) {
      const result = set.call(this, key, value);
      if (state.injectPreviousParse && key === 'chapter-01.xhtml' && value === 850 && state.previousParse) {
        state.injectPreviousParse = false; state.previousParseInjected = true; state.previousParse();
      }
      return result;
    };
  });
  await page.goto('/'); const long = sample.replace('</body>', '<p>延迟解析边界段落。</p>'.repeat(80) + '</body>');
  await setSource(page, long); await expect(frame(page).getByText('延迟解析边界段落。', { exact: true })).toHaveCount(80);
  await expect(frame(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await frame(page).locator('body').evaluate(() => window.scrollTo(0, 850));
  await expect.poll(() => frame(page).locator('body').evaluate(() => window.scrollY)).toBe(850); await save(page);
  await expect.poll(async () => (await stored(page)).records[0]?.snapshot.readingScroll).toBe(850);
  await page.reload(); await expect(panel(page)).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!(window as Window & { previousParse?: () => void }).previousParse)).toBe(true);
  await page.evaluate(() => { (window as Window & { injectPreviousParse?: boolean }).injectPreviousParse = true; });
  await restoreFirst(page);
  expect(await page.evaluate(() => (window as Window & { previousParseInjected?: boolean }).previousParseInjected)).toBe(true);
  await expect(frame(page).getByText('延迟解析边界段落。', { exact: true })).toHaveCount(80);
  await expect(frame(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect.poll(() => frame(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
});
