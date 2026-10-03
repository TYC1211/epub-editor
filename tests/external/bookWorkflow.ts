import { expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { bookText, type BookProject } from '../../src/core/project';
import type { DraftOrigin, DraftRecord, DraftSummary } from '../../src/core/drafts';
import { searchFiles, searchText } from '../../src/core/search';

export async function expectSourceBackup(page: Page, source: string) {
  const event = page.waitForEvent('download');
  await page.getByRole('button', { name: '源码备份', exact: true }).click();
  expect(await readFile((await (await event).path())!, 'utf8')).toBe(source);
}

export async function verifySearchWorkflow(page: Page, book: BookProject, query: string) {
  const files = searchFiles(book, book.spine[0].path, bookText(book, book.spine[0].path));
  const expected = searchText(files, query, true, true);
  const crossIndex = expected.hits.findIndex(hit => hit.path !== expected.hits[0]?.path);
  expect(crossIndex, '扩展流程的搜索查询须在前 200 项中匹配至少两个不同文件').toBeGreaterThan(0);
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  const results = page.getByRole('region', { name: '全书搜索结果' });
  await results.getByLabel('区分大小写', { exact: true }).check();
  await results.getByLabel('源码模式', { exact: true }).check();
  await results.getByLabel('搜索内容', { exact: true }).fill(query);
  await expect(results.getByLabel('搜索文件范围')).toHaveValue('');
  await expect(results.locator('.search-results button')).toHaveCount(expected.hits.length);
  await expect(results.getByRole('status')).toContainText(`${expected.hits.length} 个匹配行`);
  if (expected.truncated) await expect(results.getByRole('status')).toContainText('结果/扫描大小达到限制');
  else await expect(results.getByRole('status')).not.toContainText('结果/扫描大小达到限制');
  async function located(index: number) {
    const hit = expected.hits[index];
    await expect(page.locator(`.book-files button.file-item.active[title=${JSON.stringify(hit.path)}]`)).toBeVisible();
    await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
    await expect(page.locator('iframe[title="阅读预览"]')).toHaveAttribute('aria-busy', 'false');
    await expect(results.locator('.search-navigation > span')).toHaveText(`${index + 1} / ${expected.hits.length}`);
    await expect(results.locator('.search-results button[aria-current="true"] strong')).toHaveText(hit.path);
    await expectSourceBackup(page, hit.source);
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  }
  await results.locator('.search-results button').nth(crossIndex).click(); await located(crossIndex);
  await results.getByRole('button', { name: '上一结果', exact: true }).click(); await located(crossIndex - 1);
  await results.getByRole('button', { name: '下一结果', exact: true }).click(); await located(crossIndex);
  await results.getByRole('button', { name: '关闭搜索', exact: true }).click();
  return { query, xhtmlFiles: files.length, sourceCharacters: files.reduce((sum, file) => sum + file.source.length, 0),
    largestSourceCharacters: Math.max(...files.map(file => file.source.length)), displayedResults: expected.hits.length,
    truncated: expected.truncated, crossFileIndex: crossIndex, crossFilePath: expected.hits[crossIndex].path, previousFilePath: expected.hits[crossIndex - 1].path };
}

async function storedDraft(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      const transaction = db.transaction(['origins', 'drafts', 'heads'], 'readonly');
      const complete = new Promise<void>((resolve, reject) => { transaction.oncomplete = () => resolve(); transaction.onabort = () => reject(transaction.error); });
      const rows = await Promise.all(['origins', 'drafts', 'heads'].map(name => new Promise<unknown[]>((resolve, reject) => {
        const request = transaction.objectStore(name).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
      })));
      await complete;
      const origins = await Promise.all((rows[0] as DraftOrigin[]).map(async origin => ({ id: origin.id, bytes: origin.bytes.length,
        sha256: [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(origin.bytes)))].map(byte => byte.toString(16).padStart(2, '0')).join('') })));
      return { origins, drafts: rows[1] as DraftRecord[], heads: rows[2] as DraftSummary[] };
    } finally { db.close(); }
  });
}

export async function verifyDraftWorkflow(page: Page, inputSha256: string, inputBytes: number, path: string, source: string) {
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  function verify(rows: Awaited<ReturnType<typeof storedDraft>>) {
    expect(rows.origins).toEqual([{ id: `epub:${inputSha256}`, bytes: inputBytes, sha256: inputSha256 }]);
    expect(rows.drafts).toHaveLength(1); expect(rows.heads).toHaveLength(1);
    expect(rows.drafts[0].snapshot).toMatchObject({ activePath: path, source, changes: [[path, source]], pending: null });
    expect(rows.drafts[0].originId).toBe(rows.origins[0].id);
    expect(rows.heads[0]).toMatchObject({ id: rows.drafts[0].id, version: rows.drafts[0].version, changedFiles: 1, hasPending: false });
  }
  const saved = await storedDraft(page); verify(saved);
  await page.reload();
  const panel = page.getByRole('dialog', { name: '本地草稿', exact: true });
  await expect(panel).toBeVisible();
  const beforeActivation = await storedDraft(page); verify(beforeActivation);
  expect(beforeActivation.drafts[0].id).toBe(saved.drafts[0].id);
  await panel.getByRole('button', { name: '恢复草稿', exact: true }).click();
  await expect(panel).not.toBeVisible();
  await expect(page.locator(`.book-files button.file-item.active[title=${JSON.stringify(path)}]`)).toBeVisible();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect(page.locator('iframe[title="阅读预览"]')).toHaveAttribute('aria-busy', 'false');
  await expectSourceBackup(page, source);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
  return { restored: true, storedOriginalSha256: inputSha256, storedSourceSha256: createHash('sha256').update(source).digest('hex'),
    savedVersion: saved.drafts[0].version, savedRevision: saved.drafts[0].snapshot.revision, beforeActivationVersion: beforeActivation.drafts[0].version };
}
