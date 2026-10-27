import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { sample } from '../../src/sample';

const original = '一本书的修改，可以从一个词开始。';
const pending = '即时保护的中文😀文字';
const input = (page: Page) => page.getByLabel('编辑段落文字');
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const failures = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = []; failures.set(page, errors);
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  page.on('console', message => { if (/Cannot update a component|update listener:/.test(message.text())) errors.push(message.text()); });
});
test.afterEach(({ page }) => { expect(failures.get(page)).toEqual([]); });

async function open(page: Page, text = pending) {
  await page.goto('/');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(sample.replace('一个词', '保留原重做'));
  await expect(reading(page).getByText('一本书的修改，可以从保留原重做开始。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(reading(page).getByText(original, { exact: true })).toBeVisible();
  await reading(page).getByText(original, { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await input(page).fill(text);
}

async function records(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<Array<{ id: string; version: number; snapshot: { source: string; pending: { text: string } | null } }>>((resolve, reject) => {
        const request = db.transaction('drafts').objectStore('drafts').getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
      });
    } finally { db.close(); }
  });
}

for (const action of ['Escape', 'ControlEnter', 'MetaEnter', 'cancel', 'commit', 'backup', 'reset'] as const) {
  test(`same-task reading composition blocks ${action} without losing text, source or redo`, async ({ page }) => {
    await open(page); page.on('dialog', prompt => prompt.accept());
    const cursor = await page.getByRole('button', { name: '源码光标位置' }).textContent();
    const result = await input(page).evaluate((element, action) => {
      let downloads = 0;
      const create = URL.createObjectURL;
      URL.createObjectURL = object => { downloads++; return create.call(URL, object); };
      try {
        element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
        if (action === 'Escape' || action === 'ControlEnter' || action === 'MetaEnter') {
          const key = new KeyboardEvent('keydown', { key: action === 'Escape' ? 'Escape' : 'Enter', ctrlKey: action === 'ControlEnter',
            metaKey: action === 'MetaEnter', isComposing: false, bubbles: true, cancelable: true });
          element.dispatchEvent(key); return { prevented: key.defaultPrevented, downloads };
        }
        const label = action === 'cancel' ? '取消' : action === 'commit' ? '完成编辑' : action === 'backup' ? '备份文字' : '重新载入 XHTML 示例 ↗';
        const scope = document.querySelector(action === 'reset' ? '.sidebar' : '.inline-editor')!;
        [...scope.querySelectorAll('button')].find(button => button.textContent?.trim() === label)!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        return { prevented: false, downloads };
      } finally { URL.createObjectURL = create; }
    }, action);
    expect(result).toEqual({ prevented: false, downloads: 0 });
    await expect(input(page)).toHaveValue(pending);
    await expect(page.locator('.cm-content')).toContainText(original);
    await expect(page.locator('.cm-content')).not.toContainText(pending);
    await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(cursor!);
    await expect(page.getByRole('button', { name: '重做', exact: true }).locator('.history-count')).toHaveText('1');
    await input(page).dispatchEvent('compositionend');
    await expect(page.getByRole('button', { name: '完成编辑', exact: true })).toBeEnabled();
    if (action === 'backup') {
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '备份文字', exact: true }).click()]);
      expect(await readFile((await download.path())!, 'utf8')).toBe(pending);
    }
    if (action === 'commit' || action === 'ControlEnter' || action === 'MetaEnter') {
      await input(page).press('ControlOrMeta+Enter'); await expect(input(page)).toHaveCount(0);
      await expect(reading(page).getByText(pending, { exact: true })).toBeVisible();
      await page.getByRole('button', { name: '撤销', exact: true }).click();
      await expect(reading(page).getByText(original, { exact: true })).toBeVisible();
    } else {
      await input(page).press('Escape'); await expect(input(page)).toHaveCount(0);
      await page.getByRole('button', { name: '重做', exact: true }).click();
      await expect(reading(page).getByText('一本书的修改，可以从保留原重做开始。', { exact: true })).toBeVisible();
    }
  });
}

for (const action of ['save-button', 'save-shortcut', 'copy', 'visibility-hidden', 'source-visibility-hidden', 'source-copy'] as const) {
  test(`same-task ${action === 'source-copy' ? 'source' : 'reading'} composition pauses ${action} without writing a pending snapshot or creating a copy`, async ({ page }) => {
    await open(page, '已保存的文字');
    await page.getByRole('button', { name: '保存草稿', exact: true }).click();
    await expect(page.locator('.draft-status-bar .draft-status')).toHaveText('草稿已保存到本机');
    const before = await records(page); expect(before).toHaveLength(1);
    await page.clock.install(); await page.clock.pauseAt(new Date(Date.now() + 1000));
    await input(page).fill(pending);
    const target = action === 'source-visibility-hidden' || action === 'source-copy' ? page.locator('.cm-content') : input(page);
    await target.focus();
    await target.evaluate((element, action) => {
      element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      if (action === 'visibility-hidden' || action === 'source-visibility-hidden') {
        const descriptor = Object.getOwnPropertyDescriptor(document, 'visibilityState');
        try {
          Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
          document.dispatchEvent(new Event('visibilitychange'));
        } finally {
          if (descriptor) Object.defineProperty(document, 'visibilityState', descriptor);
          else Reflect.deleteProperty(document, 'visibilityState');
        }
      } else if (action === 'save-shortcut') element.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, isComposing: false, bubbles: true, cancelable: true }));
      else {
        const label = action === 'copy' || action === 'source-copy' ? '另存草稿副本' : '保存草稿';
        [...document.querySelectorAll<HTMLButtonElement>('.draft-status-bar button')].find(button => button.textContent === label)!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      }
    }, action);
    await expect(input(page)).toHaveValue(pending);
    expect(await records(page)).toEqual(before);
    await expect(page.locator('.draft-status-bar .draft-status')).toHaveText('草稿待保存');
    await target.dispatchEvent('compositionend');
    await page.getByRole('button', { name: '保存草稿', exact: true }).click();
    await expect(page.locator('.draft-status-bar .draft-status')).toHaveText('草稿已保存到本机');
    const after = await records(page); expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ id: before[0].id, version: before[0].version + 1, snapshot: { source: sample, pending: { text: pending } } });
    if (action === 'copy' || action === 'source-copy') {
      await page.getByRole('button', { name: '另存草稿副本', exact: true }).click();
      await expect(page.locator('.draft-status-bar .draft-status')).toHaveText('草稿已保存到本机');
      await expect.poll(async () => (await records(page)).length).toBe(2);
      const copies = await records(page);
      expect(copies.find(record => record.id === before[0].id)).toEqual(after[0]);
      expect(copies.find(record => record.id !== before[0].id)).toMatchObject({ version: 1, snapshot: { source: sample, pending: { text: pending } } });
    }
  });
}
