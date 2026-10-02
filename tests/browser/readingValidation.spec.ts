import { expect, test, type Page } from '@playwright/test';
import { sample } from '../../src/sample';

const original = '一本书的修改，可以从一个词开始。';
const input = (page: Page) => page.getByLabel('编辑段落文字');
const problem = (page: Page) => page.locator('#reading-edit-problem');
const source = (page: Page) => page.locator('.cm-content');
async function open(page: Page) {
  await page.goto('/');
  await page.frameLocator('iframe').getByText(original, { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
}

test('reading format feedback is immediate, accessible and does not clean up or modify pending text', async ({ page }) => {
  await open(page);
  await expect(input(page)).toHaveAttribute('aria-invalid', 'false');
  for (const [text, reason] of [['', '文字不能为空'], ['甲\n乙', '多行文字'], ['甲\t乙', '制表符'], [' 甲', '首尾空白'], ['甲 ', '首尾空白'], ['甲  乙', '连续空格']]) {
    await input(page).fill(text);
    await expect(problem(page)).toContainText(reason); await expect(input(page)).toHaveValue(text);
    await expect(input(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(input(page)).toHaveAttribute('aria-describedby', 'reading-edit-help reading-edit-problem');
    await expect(page.getByRole('button', { name: '备份文字', exact: true })).toBeEnabled();
    await expect(page.getByRole('button', { name: '取消', exact: true })).toBeEnabled();
    await expect(source(page)).toContainText(original);
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  }
  const invalid = '甲  乙';
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '备份文字', exact: true }).click();
  const stream = await (await download).createReadStream();
  const chunks: Buffer[] = []; for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  expect(Buffer.concat(chunks).toString('utf8')).toBe(invalid);
  await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await expect(input(page)).toHaveValue(invalid); await expect(source(page)).toContainText(original);
  await input(page).fill('合法的中文😀 & 月');
  await expect(problem(page)).toBeEmpty(); await expect(input(page)).toHaveAttribute('aria-invalid', 'false');
  await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await expect(source(page)).toContainText('合法的中文😀 &amp; 月');
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
});

test('composition hides format warnings until the input ends without rewriting intermediate text', async ({ page }) => {
  await open(page); await input(page).fill('甲  乙'); await expect(problem(page)).toContainText('连续空格');
  await input(page).dispatchEvent('compositionstart');
  await input(page).evaluate((element: HTMLTextAreaElement) => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(element, ' 组合中的文字😀');
    element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText', isComposing: true }));
  });
  await expect(input(page)).toHaveValue(' 组合中的文字😀'); await expect(problem(page)).toBeEmpty();
  await expect(input(page)).toHaveAttribute('aria-invalid', 'false');
  await expect(page.getByRole('button', { name: '完成编辑', exact: true })).toBeDisabled();
  await input(page).dispatchEvent('compositionend');
  await expect(problem(page)).toContainText('首尾空白'); await expect(input(page)).toHaveValue(' 组合中的文字😀');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(input(page)).toHaveCount(0); await expect(source(page)).toContainText(original);
});

test('invalid pending reading text and its feedback recover from a local draft without changing source', async ({ page }) => {
  await open(page); const text = '待恢复\n第二行😀';
  await input(page).fill(text); await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  await page.reload(); await expect(page.getByRole('dialog', { name: '本地草稿' })).toBeVisible();
  await page.getByRole('button', { name: '恢复草稿', exact: true }).first().click();
  await expect(input(page)).toHaveValue(text); await expect(problem(page)).toContainText('多行文字');
  await expect(source(page)).toContainText(original);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
});

test('reading edits announce stale source immediately and stay stale after undo restores identical source', async ({ page }) => {
  await open(page); const pending = '需要保留的旧编辑😀';
  await input(page).fill(pending);
  const warning = page.locator('#reading-edit-stale');
  await expect(warning).toBeEmpty();
  await page.clock.install(); await page.clock.pauseAt(new Date(Date.now() + 1000));
  await source(page).focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(' ');
  // Check before the 250ms parsing task, not just after the preview catches up.
  await expect(warning).toContainText('编辑基准已过期');
  await expect(input(page)).toHaveAttribute('aria-describedby', 'reading-edit-help reading-edit-stale');
  await expect(input(page)).toHaveValue(pending);
  await expect(page.getByRole('button', { name: '备份文字', exact: true })).toBeEnabled();
  await input(page).fill('旧编辑\n仍需保留');
  await expect(problem(page)).toContainText('多行文字'); await expect(warning).toContainText('编辑基准已过期');
  await expect(input(page)).toHaveAttribute('aria-describedby', 'reading-edit-help reading-edit-problem reading-edit-stale');
  await input(page).fill(pending); await expect(problem(page)).toBeEmpty();
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '源码备份', exact: true }).click();
  const stream = await (await download).createReadStream();
  const chunks: Buffer[] = []; for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  expect(Buffer.concat(chunks).toString('utf8')).toBe(sample);
  await expect(warning).toContainText('撤销回原文也不会重新激活旧编辑');
  await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: '源码已变化，无法提交到旧版本' })).toBeVisible();
  await expect(input(page)).toHaveValue(pending); await expect(source(page)).not.toContainText(pending);
  await expect(page.getByRole('button', { name: '重做', exact: true }).locator('.history-count')).toHaveText('1');
  await page.getByRole('button', { name: '取消', exact: true }).click(); await expect(input(page)).toHaveCount(0);
  await page.clock.runFor(300);
  await page.frameLocator('iframe').getByText(original, { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await expect(warning).toBeEmpty(); await input(page).fill('重新选择后的合法文字');
  await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await expect(source(page)).toContainText('重新选择后的合法文字');
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
});

for (const restoreOriginal of [false, true]) {
  test(`stale pending reading drafts retain their baseline after reload with ${restoreOriginal ? 'identical' : 'changed'} source`, async ({ page }) => {
    await open(page); const pending = '刷新也不能提交的旧文字😀';
    await input(page).fill(pending);
    await source(page).focus(); await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText(sample.replace('一个词', '一个字'));
    if (restoreOriginal) await page.getByRole('button', { name: '撤销', exact: true }).click();
    const current = restoreOriginal ? sample : sample.replace('一个词', '一个字');
    await expect(page.locator('#reading-edit-stale')).toContainText('编辑基准已过期');
    await page.getByRole('button', { name: '保存草稿', exact: true }).click();
    await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
    const saved = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('page-between-drafts');
        request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
      });
      try {
        return await new Promise<{ snapshot: { source: string; revision: number; pending: { text: string; baseSource: string; baseRevision: number } } }>((resolve, reject) => {
          const request = db.transaction('drafts').objectStore('drafts').getAll();
          request.onsuccess = () => {
            if (request.result.length !== 1) reject(new Error('Expected exactly one isolated draft.'));
            else resolve(request.result[0]);
          };
          request.onerror = () => reject(request.error);
        });
      } finally { db.close(); }
    });
    expect(saved.snapshot.source).toBe(current);
    expect(saved.snapshot.pending.text).toBe(pending); expect(saved.snapshot.pending.baseSource).toBe(sample);
    expect(saved.snapshot.pending.baseRevision).toBeLessThan(saved.snapshot.revision);
    await page.reload(); await expect(page.getByRole('dialog', { name: '本地草稿' })).toBeVisible();
    await expect(page.locator('.draft-row')).toContainText('文字基准已过期');
    await page.getByRole('button', { name: '恢复草稿', exact: true }).first().click();
    await expect(input(page)).toHaveValue(pending);
    await expect(page.locator('#reading-edit-stale')).toContainText('编辑基准已过期');
    await expect(input(page)).toHaveAttribute('aria-describedby', 'reading-edit-help reading-edit-stale');
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: '备份文字', exact: true }).click();
    const stream = await (await download).createReadStream();
    const chunks: Buffer[] = []; for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
    expect(Buffer.concat(chunks).toString('utf8')).toBe(pending);
    await input(page).press('ControlOrMeta+Enter');
    await expect(page.getByRole('status').filter({ hasText: '源码已变化，无法提交到旧版本' })).toBeVisible();
    await expect(input(page)).toHaveValue(pending); await expect(source(page)).not.toContainText(pending);
    const backup = page.waitForEvent('download');
    await page.getByRole('button', { name: '源码备份', exact: true }).click();
    const sourceStream = await (await backup).createReadStream();
    const sourceChunks: Buffer[] = []; for await (const chunk of sourceStream!) sourceChunks.push(Buffer.from(chunk));
    expect(Buffer.concat(sourceChunks).toString('utf8')).toBe(current);
    await page.getByRole('button', { name: '取消', exact: true }).click();
    await expect(input(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  });
}

test('draft list distinguishes current pending baselines from legacy unknown metadata without changing restoration', async ({ page }) => {
  await open(page); const text = '旧摘要也应保留的文字😀';
  await input(page).fill(text); await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '本地草稿', exact: true }).click();
  await expect(page.locator('.draft-row')).toContainText('文字基准与已存源码版本一致');
  await page.getByRole('button', { name: '关闭草稿', exact: true }).click();
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction('heads', 'readwrite'), store = transaction.objectStore('heads');
        const request = store.getAll();
        request.onsuccess = () => { for (const head of request.result) { delete head.pendingStale; store.put(head); } };
        transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error); transaction.onabort = () => reject(transaction.error);
      });
    } finally { db.close(); }
  });
  await page.reload(); await expect(page.getByRole('dialog', { name: '本地草稿' })).toBeVisible();
  await expect(page.locator('.draft-row')).toContainText('文字基准状态未记录');
  await expect(page.locator('.draft-row')).not.toContainText('文字基准与已存源码版本一致');
  await page.getByRole('button', { name: '恢复草稿', exact: true }).first().click();
  await expect(input(page)).toHaveValue(text); await expect(page.locator('#reading-edit-stale')).toBeEmpty();
  await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await expect(source(page)).toContainText(text);
});
