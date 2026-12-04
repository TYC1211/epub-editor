import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { sample } from '../../src/sample';
import { chapterOne, createFixture, paths } from '../fixtures/book';
import { captureRenderWarnings } from './renderWarnings';

interface Probe { messages: string[]; proceed: boolean; composeOnFallback: boolean }
interface Gate { held: boolean; release: () => void }
type RecoveryWindow = typeof window & { recoveryProbe: Probe; recoveryGate?: Gate };
interface StoredDraft { id: string; originId: string; filename: string; version: number; snapshot: { source: string } }
interface Target { name: string; label: string; mimeType: string; buffer: Buffer; path: string; original: string; saved: string }
const source = (page: Page) => page.locator('.cm-content');
const pending = (page: Page) => page.getByLabel('编辑段落文字');
const current = sample.replace('一个词', '当前保留项目');
const warnings = new WeakMap<Page, string[]>(), errors = new WeakMap<Page, string[]>();
const history = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).locator('.history-count');
async function frames(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
async function ready(page: Page) {
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await expect(page.frameLocator('iframe').locator('html')).toHaveAttribute('data-preview-ready', 'true');
}
async function save(page: Page) {
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
}
async function upload(page: Page, target: Target) {
  await page.getByLabel(target.label).setInputFiles({ name: target.name, mimeType: target.mimeType, buffer: target.buffer });
}
async function sourceBackup(page: Page) {
  const [backup] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  return readFile((await backup.path())!, 'utf8');
}
async function stored(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      const tx = db.transaction(['drafts', 'origins']);
      const records = new Promise<StoredDraft[]>((resolve, reject) => {
        const request = tx.objectStore('drafts').getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
      });
      const origins = new Promise<string[]>((resolve, reject) => {
        const request = tx.objectStore('origins').getAllKeys(); request.onsuccess = () => resolve(request.result as string[]); request.onerror = () => reject(request.error);
      });
      return { records: await records, origins: await origins };
    } finally { db.close(); }
  });
}
async function loseOriginal(page: Page, originId: string, corrupt = false) {
  await page.evaluate(async ({ originId, corrupt }) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('origins', 'readwrite'), table = tx.objectStore('origins');
        if (corrupt) {
          const request = table.get(originId);
          request.onsuccess = () => { table.put({ ...request.result, bytes: new TextEncoder().encode('本机原始副本已损坏') }); };
        } else table.delete(originId);
        tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error); tx.onerror = () => reject(tx.error);
      });
    } finally { db.close(); }
  }, { originId, corrupt });
}
async function setup(page: Page, format: 'EPUB' | 'XHTML') {
  const original = format === 'EPUB' ? chapterOne : sample.replace('一个词', '原文件恢复目标');
  const target: Target = { name: format === 'EPUB' ? 'recovery-target.epub' : 'recovery-target.xhtml',
    label: `选择 ${format} 文件`, mimeType: format === 'EPUB' ? 'application/epub+zip' : 'application/xhtml+xml',
    buffer: Buffer.from(format === 'EPUB' ? await createFixture() : original), path: format === 'EPUB' ? paths.one : 'recovery-target.xhtml',
    original, saved: original.replace(format === 'EPUB' ? '原始文字' : '原文件恢复目标', '草稿内已保存修改') };
  await upload(page, target); await ready(page);
  await source(page).focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(target.saved); await ready(page); await save(page);
  const record = (await stored(page)).records.find(record => record.filename === target.name)!;
  expect(record.snapshot.source).toBe(target.saved);
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'keep-recovery.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(current) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('keep-recovery.xhtml'); await ready(page);
  await source(page).focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(' ');
  await expect(history(page, '撤销')).toHaveText('1'); await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(history(page, '重做')).toHaveText('1'); await ready(page); await save(page);
  await source(page).focus(); await page.keyboard.press('ControlOrMeta+End');
  return { target, record };
}
async function state(page: Page) {
  return { path: await page.locator('.breadcrumbs strong').textContent(), text: await source(page).innerText(),
    cursor: await page.getByRole('button', { name: '源码光标位置' }).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    undo: await history(page, '撤销').textContent(), redo: await history(page, '重做').textContent(),
    view: await page.locator('.split-view').getAttribute('class'), pending: await pending(page).count() ? await pending(page).inputValue() : null };
}
async function configure(page: Page, proceed: boolean, composeOnFallback = false) {
  await page.evaluate(({ proceed, composeOnFallback }) => {
    (window as RecoveryWindow).recoveryProbe = { messages: [], proceed, composeOnFallback };
  }, { proceed, composeOnFallback });
}
async function messages(page: Page) { return page.evaluate(() => (window as RecoveryWindow).recoveryProbe.messages); }

test.beforeEach(async ({ page }) => {
  warnings.set(page, await captureRenderWarnings(page)); const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
  await page.addInitScript(() => {
    const state = window as RecoveryWindow;
    state.recoveryProbe = { messages: [], proceed: true, composeOnFallback: false };
    window.confirm = message => {
      const text = message ?? '', probe = state.recoveryProbe;
      probe.messages.push(text);
      if (!text.includes('恢复本机草稿失败')) return true;
      if (probe.composeOnFallback) document.querySelector('.cm-content')?.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      return probe.proceed;
    };
  });
  await page.goto('/'); await ready(page);
});
test.afterEach(async ({ page }) => { expect(warnings.get(page)).toEqual([]); expect(errors.get(page)).toEqual([]); });

for (const format of ['EPUB', 'XHTML'] as const) {
  for (const proceed of [true, false]) {
    test(`matching draft recovery failure can ${proceed ? 'continue opening original' : 'cancel and retain current'} ${format}`, async ({ page }) => {
      const { target, record } = await setup(page, format);
      await loseOriginal(page, record.originId);
      if (!proceed) {
        await page.frameLocator('iframe').getByText('一本书的修改，可以从当前保留项目开始。', { exact: true }).click();
        await page.getByRole('button', { name: '编辑文字', exact: true }).click();
        await pending(page).fill('恢复失败取消后仍保留的未提交文字😀');
      }
      const before = await state(page), editor = (await source(page).elementHandle())!;
      const textEditor = await pending(page).count() ? await pending(page).elementHandle() : null;
      await configure(page, proceed); await upload(page, target);
      const notice = page.locator('.workspace-footer').getByRole('status');
      await expect(notice).toContainText('恢复本机草稿失败');
      await expect(notice).toContainText('草稿缺少原始文件');
      await expect(page.locator('.prototype-label')).toHaveText('阶段 C · 本地草稿');
      await expect(page.locator('.workspace-footer')).not.toHaveClass(/import-failure/);
      expect((await messages(page)).filter(message => message.includes('这个原始文件已有本机草稿'))).toHaveLength(1);
      expect((await messages(page)).filter(message => message.includes('是否继续打开原文件并新建草稿？'))).toHaveLength(1);
      if (proceed) {
        await expect(notice).toContainText('已打开原文件');
        await expect(page.locator('.breadcrumbs strong')).toHaveText(target.path); await ready(page);
        expect(await sourceBackup(page)).toBe(target.original);
        expect(await editor.evaluate(node => node.isConnected)).toBe(false);
        await expect.poll(async () => (await stored(page)).records.filter(item => item.originId === record.originId).length).toBe(2);
        const after = await stored(page), fresh = after.records.find(item => item.originId === record.originId && item.id !== record.id)!;
        expect(fresh.snapshot.source).toBe(target.original);
        expect(after.origins).toContain(record.originId);
      } else {
        await expect(notice).toContainText('已取消打开原文件');
        expect(await state(page)).toEqual(before); expect(await editor.evaluate(node => node.isConnected)).toBe(true);
        if (textEditor) expect(await textEditor.evaluate(node => node.isConnected)).toBe(true);
        const after = await stored(page);
        expect(after.origins).not.toContain(record.originId);
        expect(after.records.filter(item => item.originId === record.originId)).toHaveLength(1);
      }
      expect((await stored(page)).records.find(item => item.id === record.id)).toEqual(record);
    });
  }
}

async function holdRestoreDigest(page: Page) {
  await page.evaluate(() => {
    let release: (() => void) | undefined, calls = 0;
    const gate: Gate = { held: false, release: () => { release?.(); } };
    (window as RecoveryWindow).recoveryGate = gate;
    const original = SubtleCrypto.prototype.digest;
    SubtleCrypto.prototype.digest = async function (algorithm, bytes) {
      if (++calls !== 2) return original.call(this, algorithm, bytes);
      SubtleCrypto.prototype.digest = original;
      const value = await original.call(this, algorithm, bytes);
      await new Promise<void>(resolve => { gate.held = true; release = resolve; });
      return value;
    };
  });
}

test('opening an original after a corrupt draft keeps failed new saves visible', async ({ page }) => {
  const { target, record } = await setup(page, 'EPUB');
  await loseOriginal(page, record.originId, true);
  await configure(page, true);
  await upload(page, target);
  await expect(page.locator('.workspace-footer').getByRole('status')).toContainText('已打开原文件');
  await expect(page.locator('.breadcrumbs strong')).toHaveText(target.path);
  await ready(page);
  await expect(page.locator('.draft-status')).toHaveText('草稿未保存');
  await expect(page.locator('.workspace-draft-alert')).toContainText('保存新草稿所需的原始文件校验失败');
  expect((await stored(page)).records.filter(item => item.originId === record.originId)).toEqual([record]);
  expect(await sourceBackup(page)).toBe(target.original);
});

test('late source composition during failed matching recovery prevents fallback confirmation', async ({ page }) => {
  const { target, record } = await setup(page, 'XHTML');
  await loseOriginal(page, record.originId, true);
  await configure(page, true); const before = await state(page), editor = (await source(page).elementHandle())!;
  await holdRestoreDigest(page); await upload(page, target);
  await expect.poll(() => page.evaluate(() => (window as RecoveryWindow).recoveryGate!.held)).toBe(true);
  // This controlled event on the busy editor checks admission timing, not a real IME.
  await source(page).dispatchEvent('compositionstart');
  await page.evaluate(() => (window as RecoveryWindow).recoveryGate!.release());
  await expect(page.locator('.prototype-label')).toHaveText('阶段 C · 本地草稿');
  await expect(page.locator('.workspace-footer').getByRole('status')).toHaveText('请先完成输入法输入，再切换项目。');
  expect((await messages(page)).filter(message => message.includes('恢复本机草稿失败'))).toEqual([]);
  expect(await state(page)).toEqual(before); expect(await editor.evaluate(node => node.isConnected)).toBe(true);
  await source(page).dispatchEvent('compositionend'); await frames(page);
  expect(await state(page)).toEqual(before); expect((await messages(page)).filter(message => message.includes('恢复本机草稿失败'))).toEqual([]);
  expect((await stored(page)).records.find(item => item.id === record.id)).toEqual(record);
});

test('source composition started by fallback confirmation prevents activation until explicit retry', async ({ page }) => {
  const { target, record } = await setup(page, 'XHTML');
  await loseOriginal(page, record.originId); await configure(page, true, true);
  const before = await state(page), editor = (await source(page).elementHandle())!;
  await upload(page, target);
  await expect(page.locator('.workspace-footer').getByRole('status')).toHaveText('请先完成输入法输入，再切换项目。');
  await expect(page.locator('.prototype-label')).toHaveText('阶段 C · 本地草稿');
  expect((await messages(page)).filter(message => message.includes('恢复本机草稿失败'))).toHaveLength(1);
  expect(await state(page)).toEqual(before); expect(await editor.evaluate(node => node.isConnected)).toBe(true);
  await source(page).dispatchEvent('compositionend'); await frames(page);
  expect(await state(page)).toEqual(before); expect(await editor.evaluate(node => node.isConnected)).toBe(true);
  await configure(page, true); await upload(page, target);
  await expect(page.locator('.breadcrumbs strong')).toHaveText(target.path); await ready(page);
  expect(await sourceBackup(page)).toBe(target.original);
  expect((await stored(page)).records.find(item => item.id === record.id)).toEqual(record);
});
