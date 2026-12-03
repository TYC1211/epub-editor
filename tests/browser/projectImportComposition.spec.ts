import { expect, test, type ElementHandle, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { sample } from '../../src/sample';
import { MAX_SOURCE_LENGTH } from '../../src/core/xhtml';
import { createFixture, paths } from '../fixtures/book';
import { captureRenderWarnings } from './renderWarnings';

interface ImportGate { held: boolean; release: () => void }
type ImportWindow = Window & { importGate?: ImportGate; importConfirms?: string[]; acceptImport?: boolean };
type ClipboardProbe = { writes: string[]; requests: { resolve: () => void; reject: () => void }[] };
type ImportCopyWindow = typeof window & { importCopyProbe: ClipboardProbe };
type GateKind = 'file' | 'fetch' | 'response' | 'digest' | 'matching';
const original = sample.replace('一个词', '待保留异步导入原项目').replace(/\n/g, '\r\n');
const next = sample.replace('一个词', '明确重试后的新项目');
const targetOriginal = sample.replace('一个词', '原始草稿项目');
const targetSaved = targetOriginal.replace('原始草稿项目', '恢复后的草稿内容');
const marked = (text: string) => Buffer.from('\ufeff' + text);
const source = (page: Page) => page.locator('.cm-content');
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const pending = (page: Page) => page.getByLabel('编辑段落文字');
const panel = (page: Page) => page.getByRole('dialog', { name: '本地草稿' });
const history = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).locator('.history-count');
const warnings = new WeakMap<Page, string[]>(), errors = new WeakMap<Page, string[]>();
async function frames(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
async function ready(page: Page) {
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true'); await frames(page);
}
async function save(page: Page) {
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
}
async function backup(page: Page, name = '源码备份') {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name, exact: true }).click()]);
  return readFile((await download.path())!);
}
async function importXhtml(page: Page, text: string, name: string, bom = false) {
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name, mimeType: 'application/xhtml+xml', buffer: bom ? marked(text) : Buffer.from(text) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(name); await ready(page);
}
async function currentWithRedo(page: Page) {
  await importXhtml(page, original, 'keep-async.xhtml', true);
  await source(page).focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(' ');
  await expect(history(page, '撤销')).toHaveText('1'); await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(history(page, '重做')).toHaveText('1'); await ready(page); await save(page);
  await source(page).focus(); await page.keyboard.press('ControlOrMeta+End');
  await page.evaluate(() => { (window as ImportWindow).importConfirms = []; });
}
async function snapshot(page: Page) {
  return { path: await page.locator('.breadcrumbs strong').textContent(), source: await source(page).innerText(),
    cursor: await page.getByRole('button', { name: '源码光标位置' }).textContent(),
    selection: await page.getByLabel('源码选区统计', { exact: true }).textContent(),
    undo: await history(page, '撤销').textContent(), redo: await history(page, '重做').textContent(),
    view: await page.locator('.split-view').getAttribute('class'),
    pending: await pending(page).count() ? await pending(page).inputValue() : null };
}
async function confirmations(page: Page) { return page.evaluate(() => (window as ImportWindow).importConfirms!); }

async function holdImportClipboard(page: Page) {
  await page.evaluate(() => {
    const probe: ClipboardProbe = { writes: [], requests: [] };
    (window as ImportCopyWindow).importCopyProbe = probe;
    const clipboard = { writeText(text: string) {
      if (this !== clipboard) throw new Error('Unbound clipboard writer');
      probe.writes.push(text);
      return new Promise<void>((resolve, reject) => probe.requests.push({ resolve, reject: () => reject(new Error('Controlled denial')) }));
    } };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard });
  });
}

async function clipboardWrites(page: Page) { return page.evaluate(() => (window as ImportCopyWindow).importCopyProbe.writes); }
async function completeImportCopy(page: Page, index: number, outcome: 'resolve' | 'reject') {
  await page.evaluate(({ index, outcome }) => (window as ImportCopyWindow).importCopyProbe.requests[index][outcome](), { index, outcome });
  await frames(page);
}

async function gate(page: Page, kind: GateKind, digestNumber = 1) {
  await page.evaluate(({ kind, digestNumber }) => {
    let deliver: (() => void) | undefined;
    const gate: ImportGate = { held: false, release: () => { const complete = deliver; deliver = undefined; complete?.(); } };
    (window as ImportWindow).importGate = gate;
    const hold = () => new Promise<void>(resolve => { gate.held = true; deliver = resolve; });
    if (kind === 'file') {
      const original = File.prototype.arrayBuffer;
      File.prototype.arrayBuffer = async function () {
        if (!this.name.startsWith('next-async.')) return original.call(this);
        File.prototype.arrayBuffer = original;
        const bytes = await original.call(this); await hold(); return bytes;
      };
    } else if (kind === 'fetch') {
      const original = window.fetch;
      window.fetch = async (input, init) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (!url.endsWith('/demo.epub')) return original.call(window, input, init);
        window.fetch = original;
        const response = await original.call(window, input, init); await hold(); return response;
      };
    } else if (kind === 'response') {
      const original = Response.prototype.arrayBuffer;
      Response.prototype.arrayBuffer = async function () {
        if (!this.url.endsWith('/demo.epub')) return original.call(this);
        Response.prototype.arrayBuffer = original;
        const bytes = await original.call(this); await hold(); return bytes;
      };
    } else if (kind === 'digest') {
      const original = SubtleCrypto.prototype.digest;
      SubtleCrypto.prototype.digest = async function (algorithm, bytes) {
        if (--digestNumber !== 0) return original.call(this, algorithm, bytes);
        SubtleCrypto.prototype.digest = original;
        const digest = await original.call(this, algorithm, bytes); await hold(); return digest;
      };
    } else {
      const success = Object.getOwnPropertyDescriptor(IDBRequest.prototype, 'onsuccess')!;
      Object.defineProperty(IDBRequest.prototype, 'onsuccess', {
        ...success, get: function (this: IDBRequest) { return success.get!.call(this); },
        set: function (this: IDBRequest, handler: ((this: IDBRequest, event: Event) => unknown) | null) {
          const index = this.source;
          if (!(index instanceof IDBIndex) || index.name !== 'originId' || index.objectStore.name !== 'heads' ||
            index.objectStore.transaction.db.name !== 'page-between-drafts' || typeof handler !== 'function') {
            success.set!.call(this, handler); return;
          }
          Object.defineProperty(IDBRequest.prototype, 'onsuccess', success);
          // The real getAll result is read normally; only its success callback is held.
          success.set!.call(this, function (this: IDBRequest, event: Event) {
            gate.held = true; deliver = () => { handler.call(this, event); };
          });
        },
      });
    }
  }, { kind, digestNumber });
}
async function held(page: Page) {
  await expect.poll(() => page.evaluate(() => (window as ImportWindow).importGate!.held)).toBe(true);
  await expect(page.locator('.prototype-label')).toHaveText('正在处理文件…');
}
async function rejectLate(page: Page, before: Awaited<ReturnType<typeof snapshot>>, editor: ElementHandle<HTMLElement | SVGElement>, target: Locator = source(page)) {
  const beforeConfirms = await confirmations(page), textEditor = await pending(page).count() ? await pending(page).elementHandle() : null;
  const modalWasOpen = await panel(page).isVisible();
  // Controlled late events on busy controls exercise the race; they are not real IME coverage.
  await target.dispatchEvent('compositionstart');
  await page.evaluate(() => (window as ImportWindow).importGate!.release());
  await expect(page.locator('.prototype-label')).toHaveText('阶段 C · 本地草稿');
  await expect(page.getByText('请先完成输入法输入，再切换项目。', { exact: true })).toBeVisible();
  expect(await editor.evaluate(node => node.isConnected)).toBe(true);
  if (textEditor) expect(await textEditor.evaluate(node => node.isConnected)).toBe(true);
  expect(await snapshot(page)).toEqual(before); expect(await confirmations(page)).toEqual(beforeConfirms);
  await target.dispatchEvent('compositionend'); await frames(page);
  expect(await snapshot(page)).toEqual(before); expect(await confirmations(page)).toEqual(beforeConfirms);
  expect(await editor.evaluate(node => node.isConnected)).toBe(true);
  if (modalWasOpen) await expect(panel(page)).toBeVisible();
  if (await panel(page).isVisible()) await panel(page).getByRole('button', { name: '关闭草稿', exact: true }).click();
  expect(await backup(page)).toEqual(marked(original));
  if (before.pending !== null) {
    expect(await backup(page, '备份文字')).toEqual(Buffer.from(before.pending));
    await page.getByRole('button', { name: '取消', exact: true }).click();
  }
  await page.getByRole('button', { name: '重做', exact: true }).click(); expect(await backup(page)).toEqual(marked(original + ' '));
  await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toEqual(marked(original));
}
async function replaced(page: Page, editor: ElementHandle<HTMLElement | SVGElement>, path: string) {
  await expect(page.locator('.breadcrumbs strong')).toHaveText(path);
  await expect.poll(() => editor.evaluate(node => node.isConnected)).toBe(false); await ready(page);
  await expect(history(page, '撤销')).toHaveText('0'); await expect(history(page, '重做')).toHaveText('0');
}

test.beforeEach(async ({ page }) => {
  warnings.set(page, await captureRenderWarnings(page)); const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
  page.on('console', message => { if (message.text().includes('update listener:')) failures.push(message.text()); });
  await page.addInitScript(() => {
    (window as ImportWindow).importConfirms = [];
    window.confirm = message => {
      const state = window as ImportWindow;
      state.importConfirms!.push(message ?? '');
      return state.acceptImport ?? true;
    };
  });
  await page.goto('/'); await ready(page);
});
test.afterEach(async ({ page }, info) => {
  const captured = warnings.get(page)!;
  if (captured.length) await info.attach('preview-render-warnings', { body: captured.join('\n'), contentType: 'text/plain' });
  expect(captured).toEqual([]); expect(errors.get(page)).toEqual([]);
});

for (const format of ['XHTML', 'EPUB'] as const)
test(`late source composition during ${format} file read preserves the BOM CRLF project and redo`, async ({ page }) => {
  await currentWithRedo(page);
  const bytes = format === 'EPUB' ? Buffer.from(await createFixture()) : Buffer.from(next);
  const upload = () => page.getByLabel(`选择 ${format} 文件`).setInputFiles({ name: `next-async.${format.toLowerCase()}`,
    mimeType: format === 'EPUB' ? 'application/epub+zip' : 'application/xhtml+xml', buffer: bytes });
  const before = await snapshot(page), editor = (await source(page).elementHandle())!;
  await gate(page, 'file'); await upload(); await held(page); await rejectLate(page, before, editor);
  await upload(); await replaced(page, editor, format === 'EPUB' ? paths.one : 'next-async.xhtml');
  if (format === 'XHTML') expect(await backup(page)).toEqual(Buffer.from(next));
  else await expect(reading(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
});

for (const stage of ['fetch', 'response'] as const)
test(`late source composition during demo ${stage} preserves the current project until explicit retry`, async ({ page }) => {
  await currentWithRedo(page); const bytes = Buffer.from(await createFixture()); let requests = 0;
  await page.route('**/demo.epub', route => { requests++; return route.fulfill({ contentType: 'application/epub+zip', body: bytes }); });
  const before = await snapshot(page), editor = (await source(page).elementHandle())!;
  await gate(page, stage); await page.getByRole('button', { name: '载入示例 EPUB ↗', exact: true }).click();
  await held(page); await rejectLate(page, before, editor); expect(requests).toBe(1);
  await page.getByRole('button', { name: '载入示例 EPUB ↗', exact: true }).click();
  await replaced(page, editor, paths.one); expect(requests).toBe(2);
});

for (const mode of ['selected EPUB', 'demo EPUB'] as const) {
  test(`validates ${mode} before asking to replace a modified project`, async ({ page }) => {
    await importXhtml(page, original, 'keep-before-import.xhtml', true);
    await source(page).focus();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.insertText(' ');
    await expect(history(page, '撤销')).toHaveText('1');
    await ready(page);
    await save(page);
    const before = await snapshot(page), editor = (await source(page).elementHandle())!;
    const selected = mode === 'selected EPUB';
    let bytes = Buffer.from(await createFixture(selected
      ? { [paths.one]: new Uint8Array([0xff]) }
      : { 'META-INF/container.xml': '<unclosed>' }));
    await page.route('**/demo.epub', route => route.fulfill({ contentType: 'application/epub+zip', body: bytes }));
    const attempt = () => selected
      ? page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'preflight.epub', mimeType: 'application/epub+zip', buffer: bytes })
      : page.getByRole('button', { name: '载入示例 EPUB ↗', exact: true }).click();

    await attempt();
    await expect(page.locator('.workspace-footer').getByRole('status')).toContainText(selected
      ? `EPUB 文件 ${paths.one} 不是有效的 UTF-8。` : 'EPUB 无法解析 META-INF/container.xml');
    expect(await confirmations(page)).toEqual([]);
    expect(await snapshot(page)).toEqual(before);
    expect(await editor.evaluate(node => node.isConnected)).toBe(true);

    bytes = Buffer.from(await createFixture());
    await page.evaluate(() => { (window as ImportWindow).acceptImport = false; });
    await attempt();
    await expect.poll(() => confirmations(page)).toHaveLength(1);
    await expect(page.locator('.prototype-label')).toHaveText('阶段 C · 本地草稿');
    expect((await confirmations(page))[0]).toContain('是否切换项目');
    expect(await snapshot(page)).toEqual(before);
    expect(await editor.evaluate(node => node.isConnected)).toBe(true);
    expect(await backup(page)).toEqual(marked(original + ' '));

    await page.evaluate(() => { (window as ImportWindow).acceptImport = true; });
    await attempt();
    await replaced(page, editor, paths.one);
    expect(await confirmations(page)).toHaveLength(2);
  });
}

test('validates standalone XHTML before asking to replace a modified project', async ({ page }) => {
  await importXhtml(page, original, 'keep-before-xhtml.xhtml', true);
  await source(page).focus();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.insertText(' ');
  await expect(history(page, '撤销')).toHaveText('1');
  await ready(page);
  await save(page);
  const before = await snapshot(page), editor = (await source(page).elementHandle())!;
  const upload = (name: string, buffer: Buffer) => page.getByLabel('选择 XHTML 文件')
    .setInputFiles({ name, mimeType: 'application/xhtml+xml', buffer });
  const status = page.locator('.workspace-footer').getByRole('status');
  for (const { name, buffer, message } of [
    { name: 'invalid-bytes.xhtml', buffer: Buffer.from([0xff]), message: '不是有效的 UTF-8' },
    { name: 'invalid-declaration.xhtml', buffer: Buffer.from(next.replace('UTF-8', 'GBK')), message: '仅支持 UTF-8 编码的 XHTML' },
    { name: 'long-source.xhtml', buffer: Buffer.alloc(MAX_SOURCE_LENGTH + 1, 'x'), message: '超过 100 万字符' },
    { name: 'large-file.xhtml', buffer: Buffer.alloc(MAX_SOURCE_LENGTH * 4 + 1, 'x'), message: '超过原型的单章大小限制' },
  ]) {
    await upload(name, buffer);
    await expect(page.getByRole('button', { name: '打开 XHTML', exact: true })).toBeEnabled();
    expect(await confirmations(page)).toEqual([]);
    await expect(status.locator('strong')).toHaveText(`XHTML 导入失败 ${name}`);
    await expect(status).toContainText(message);
    await expect(status).toContainText('当前项目已保留。');
    expect(await snapshot(page)).toEqual(before);
    expect(await editor.evaluate(node => node.isConnected)).toBe(true);
  }
  const bar = page.locator('.document-bar');
  expect((await status.boundingBox())!.y).toBeLessThan((await bar.boundingBox())!.y);
  await expect(status).toBeInViewport();

  await page.evaluate(() => { (window as ImportWindow).acceptImport = false; });
  await upload('valid-candidate.xhtml', Buffer.from(next));
  await expect.poll(() => confirmations(page)).toHaveLength(1);
  await expect(page.getByRole('button', { name: '打开 XHTML', exact: true })).toBeEnabled();
  expect((await confirmations(page))[0]).toContain('是否切换项目');
  expect(await snapshot(page)).toEqual(before);
  expect(await editor.evaluate(node => node.isConnected)).toBe(true);
  await expect(status).not.toContainText('导入失败');
  expect((await status.boundingBox())!.y).toBeGreaterThan((await bar.boundingBox())!.y);

  await page.evaluate(() => { (window as ImportWindow).acceptImport = true; });
  await upload('valid-candidate.xhtml', Buffer.from(next));
  await replaced(page, editor, 'valid-candidate.xhtml');
  expect(await confirmations(page)).toHaveLength(2);
  expect(await backup(page)).toEqual(Buffer.from(next));
});

for (const [failed, retried] of [['EPUB', 'XHTML'], ['XHTML', 'EPUB']] as const) {
  test(`clears failed ${failed} feedback while attempting ${retried} before cancelling`, async ({ page }) => {
    await importXhtml(page, original, 'keep-before-format-retry.xhtml', true);
    await source(page).focus();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.insertText(' ');
    await expect(history(page, '撤销')).toHaveText('1');
    await ready(page);
    await save(page);
    const before = await snapshot(page), editor = (await source(page).elementHandle())!;
    const status = page.locator('.workspace-footer').getByRole('status');
    const upload = (format: 'EPUB' | 'XHTML', name: string, buffer: Buffer) =>
      page.getByLabel(`选择 ${format} 文件`).setInputFiles({ name, buffer,
        mimeType: format === 'EPUB' ? 'application/epub+zip' : 'application/xhtml+xml' });
    const failedName = `bad.${failed.toLowerCase()}`;
    await upload(failed, failedName, Buffer.from([0xff]));
    await expect(status.locator('strong')).toHaveText(`${failed} 导入失败 ${failedName}`);
    await expect(page.locator('.prototype-label')).toHaveText('阶段 C · 本地草稿');

    await page.evaluate(() => { (window as ImportWindow).acceptImport = false; });
    await gate(page, 'file');
    const candidate = retried === 'EPUB' ? Buffer.from(await createFixture()) : Buffer.from(next);
    await upload(retried, `next-async.${retried.toLowerCase()}`, candidate);
    await held(page);
    await expect(status).not.toContainText('导入失败');
    expect(await confirmations(page)).toEqual([]);
    await page.evaluate(() => (window as ImportWindow).importGate!.release());
    await expect.poll(() => confirmations(page)).toHaveLength(1);
    await expect(page.locator('.prototype-label')).toHaveText('阶段 C · 本地草稿');
    await expect(status).not.toContainText(failedName);
    expect(await snapshot(page)).toEqual(before);
    expect(await editor.evaluate(node => node.isConnected)).toBe(true);
  });
}

test('opens decodable XHTML with invalid markup for source repair', async ({ page }) => {
  const broken = next.replace('</html>', '');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'repairable.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(broken) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('repairable.xhtml');
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  await expect(page.locator('.workspace-footer').getByRole('status')).not.toContainText('导入失败');
  await source(page).click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(next);
  await ready(page);
  await expect(reading(page).getByText('明确重试后的新项目', { exact: false })).toBeVisible();
});

test('dismisses an XHTML import failure from the keyboard and retains redo', async ({ page, browserName }) => {
  await currentWithRedo(page);
  const before = await snapshot(page), editor = (await source(page).elementHandle())!;
  const footer = page.locator('.workspace-footer');
  const status = footer.getByRole('status');
  const dismiss = footer.getByRole('button', { name: '关闭提示', exact: true });
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'cannot-read.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from([0xff]) });
  await expect(status).toContainText('XHTML 导入失败 cannot-read.xhtml');
  await expect(source(page)).toBeFocused();
  await expect(dismiss).toBeVisible();

  await page.getByRole('button', { name: '重新载入 XHTML 示例 ↗', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(footer).toBeFocused();
  // The default macOS WebKit tab order skips buttons unless Option is held.
  await page.keyboard.press(browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
  await expect(dismiss).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(dismiss).toHaveCount(0);
  await expect(status).toContainText('草稿仅保存在当前浏览器');
  await expect(page.getByRole('button', { name: '打开 XHTML', exact: true })).toBeFocused();
  expect(await confirmations(page)).toEqual([]);
  expect(await snapshot(page)).toEqual(before);
  expect(await editor.evaluate(node => node.isConnected)).toBe(true);
  await page.getByRole('button', { name: '重做', exact: true }).click();
  expect(await backup(page)).toEqual(marked(original + ' '));
});

test('copies import error details on demand and leaves them available after a denied write', async ({ page }) => {
  await currentWithRedo(page);
  const before = await snapshot(page), editor = (await source(page).elementHandle())!;
  const footer = page.locator('.workspace-footer'), status = footer.getByRole('status');
  const copy = footer.getByRole('button', { name: '复制详情', exact: true });
  const manual = footer.getByRole('textbox', { name: '手动复制的错误详情', exact: true });
  const name = '无法打开 的章节.xhtml';
  const reason = '文件不是有效的 UTF-8。';
  const expected = `XHTML 导入失败\n文件：${name}\n原因：${reason}`;
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }));
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name, mimeType: 'application/xhtml+xml', buffer: Buffer.from([0xff]) });
  await expect(status).toContainText(name);
  await expect(copy).toBeVisible();
  await expect(manual).toHaveCount(0);
  await copy.click();
  await expect(manual).toHaveValue(expected);
  await expect(manual).toHaveJSProperty('readOnly', true);
  await expect(status).toContainText('请在下方手动复制错误详情');

  await holdImportClipboard(page);
  expect(await clipboardWrites(page)).toEqual([]);
  await copy.focus();
  await page.keyboard.press('Enter');
  await expect(copy).toBeDisabled();
  await expect(copy).toBeFocused();
  await copy.dispatchEvent('click');
  expect(await clipboardWrites(page)).toEqual([expected]);

  await completeImportCopy(page, 0, 'reject');
  await expect(status).toContainText('请在下方手动复制错误详情');
  await expect(status).toContainText(name);
  await expect(status).toContainText(reason);
  await expect(copy).toBeFocused();
  await expect(manual).toHaveValue(expected);
  await manual.focus();
  await page.keyboard.press('ControlOrMeta+a');
  expect(await manual.evaluate((input: HTMLTextAreaElement) => [input.selectionStart, input.selectionEnd])).toEqual([0, expected.length]);
  await copy.click();
  expect(await clipboardWrites(page)).toEqual([expected, expected]);
  await completeImportCopy(page, 1, 'resolve');
  await expect(status).toContainText('已复制错误详情。');
  await expect(manual).toHaveCount(0);
  await expect(status).toContainText('当前项目已保留。');
  expect(await snapshot(page)).toEqual(before);
  expect(await editor.evaluate(node => node.isConnected)).toBe(true);
});

test('retires late copy feedback after a new import failure or dismissal', async ({ page }) => {
  await holdImportClipboard(page);
  const footer = page.locator('.workspace-footer'), status = footer.getByRole('status');
  const copy = footer.getByRole('button', { name: '复制详情', exact: true });
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'old.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from([0xff]) });
  await copy.click();
  await expect(status).toContainText('正在复制错误详情');

  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'new.epub', mimeType: 'application/epub+zip', buffer: Buffer.from([0xff]) });
  await expect(status).toContainText('EPUB 导入失败 new.epub');
  await expect(copy).toBeEnabled();
  await copy.click();
  expect(await clipboardWrites(page)).toEqual([
    'XHTML 导入失败\n文件：old.xhtml\n原因：文件不是有效的 UTF-8。',
    'EPUB 导入失败\n文件：new.epub\n原因：不是有效的 ZIP/EPUB 文件。',
  ]);
  await completeImportCopy(page, 0, 'resolve');
  await expect(status).toContainText('正在复制错误详情');
  await expect(status).not.toContainText('已复制错误详情');

  await footer.getByRole('button', { name: '关闭提示', exact: true }).click();
  await expect(copy).toHaveCount(0);
  await completeImportCopy(page, 1, 'reject');
  await expect(status).toContainText('草稿仅保存在当前浏览器');
  await expect(status).not.toContainText('手动复制');

  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'same-turn.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from([0xff]) });
  await expect(status).toContainText('same-turn.xhtml');
  await footer.evaluate(node => {
    const buttons = Array.from(node.querySelectorAll('button'));
    buttons.find(button => button.textContent === '复制详情')!.click();
    buttons.find(button => button.textContent === '关闭提示')!.click();
  });
  await expect(copy).toHaveCount(0);
  await completeImportCopy(page, 2, 'resolve');
  await expect(status).toContainText('草稿仅保存在当前浏览器');
});

for (const { button, label } of [
  { button: '全书搜索', label: '搜索内容' },
  { button: '章节大纲', label: '筛选章节标题' },
]) {
  test(`late query composition in ${button} preserves the project and candidate during demo import`, async ({ page }) => {
    await currentWithRedo(page);
    await page.getByRole('button', { name: button, exact: true }).click();
    const query = page.getByLabel(label, { exact: true });
    await query.fill('原查询');
    const before = await snapshot(page), editor = (await source(page).elementHandle())!;
    const demo = page.getByRole('button', { name: '载入示例 EPUB ↗', exact: true });
    const bytes = Buffer.from(await createFixture());
    let requests = 0;
    await page.route('**/demo.epub', route => { requests++; return route.fulfill({ contentType: 'application/epub+zip', body: bytes }); });
    await gate(page, 'fetch');
    await demo.click();
    await held(page);
    await expect(query).toBeEnabled();
    await query.focus();
    await query.evaluate(element => {
      element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, '待确认中文候选');
      element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText', isComposing: true }));
    });
    await expect(query).toHaveValue('待确认中文候选');
    await page.evaluate(() => (window as ImportWindow).importGate!.release());
    await expect(page.locator('.prototype-label')).toHaveText('阶段 C · 本地草稿');
    await expect(page.locator('.breadcrumbs strong')).toHaveText('keep-async.xhtml');
    await expect(page.getByText('请先完成输入法输入，再切换项目。', { exact: true })).toBeVisible();
    await expect(query).toBeFocused();
    await expect(query).toHaveValue('待确认中文候选');
    expect(await snapshot(page)).toEqual(before);
    expect(await editor.evaluate(node => node.isConnected)).toBe(true);
    await query.dispatchEvent('compositionend');
    await frames(page);
    await expect(query).toHaveValue('待确认中文候选');
    expect(await snapshot(page)).toEqual(before);
    expect(requests).toBe(1);
    expect(await backup(page)).toEqual(marked(original));
    await demo.click();
    await replaced(page, editor, paths.one);
    expect(requests).toBe(2);
  });
}

test('directory filter composition rejects same-task demo import before starting a request', async ({ page }) => {
  const bytes = Buffer.from(await createFixture());
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'keep-directory.epub', mimeType: 'application/epub+zip', buffer: bytes });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await ready(page);
  let requests = 0;
  await page.route('**/demo.epub', route => { requests++; return route.fulfill({ contentType: 'application/epub+zip', body: bytes }); });
  const query = page.locator('.sidebar').getByLabel('筛选书籍目录标题', { exact: true });
  const demo = page.getByRole('button', { name: '载入示例 EPUB ↗', exact: true });
  const editor = (await source(page).elementHandle())!;
  await query.fill('第一章');
  await query.focus();
  await query.evaluate((element, button) => {
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    (button as HTMLButtonElement).click();
  }, (await demo.elementHandle())!);
  await expect(page.getByText('请先完成输入法输入，再切换项目。', { exact: true })).toBeVisible();
  await expect(query).toBeFocused();
  await expect(query).toHaveValue('第一章');
  await query.dispatchEvent('compositionend');
  await frames(page);
  expect(requests).toBe(0);
  expect(await editor.evaluate(node => node.isConnected)).toBe(true);
  await demo.click();
  await replaced(page, editor, paths.one);
  expect(requests).toBe(1);
});

test('late reading composition during origin fingerprint preserves the disabled textarea and pending backup', async ({ page }) => {
  await currentWithRedo(page);
  await reading(page).getByText('一本书的修改，可以从待保留异步导入原项目开始。', { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click(); await pending(page).fill('保留未提交的中文😀');
  const before = await snapshot(page), editor = (await source(page).elementHandle())!;
  await gate(page, 'digest');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'next-async.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(next) });
  await held(page); await expect(pending(page)).toBeDisabled(); await rejectLate(page, before, editor, pending(page));
  await importXhtml(page, next, 'next-async.xhtml'); await replaced(page, editor, 'next-async.xhtml');
  expect(await backup(page)).toEqual(Buffer.from(next));
});

test('late source composition during IndexedDB origin matching prevents draft confirmation and activation', async ({ page }) => {
  await savedTargetThenCurrent(page); const before = await snapshot(page), editor = (await source(page).elementHandle())!;
  await gate(page, 'matching');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'saved-target.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(targetOriginal) });
  await held(page); await rejectLate(page, before, editor);
  await importXhtml(page, targetOriginal, 'saved-target.xhtml'); await replaced(page, editor, 'saved-target.xhtml');
  expect((await confirmations(page)).some(message => message.includes('这个原始文件已有本机草稿'))).toBe(true);
  expect(await backup(page)).toEqual(Buffer.from(targetSaved));
});

async function savedTargetThenCurrent(page: Page) {
  await importXhtml(page, targetOriginal, 'saved-target.xhtml');
  await source(page).focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(targetSaved); await ready(page); await save(page);
  const id = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      const records = await new Promise<Array<{ id: string; filename: string }>>((resolve, reject) => {
        const request = db.transaction('drafts').objectStore('drafts').getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
      });
      return records.find(record => record.filename === 'saved-target.xhtml')!.id;
    } finally { db.close(); }
  });
  await currentWithRedo(page); return id;
}

test('late source composition after matching-draft confirmation blocks the restored snapshot until retry', async ({ page }) => {
  await savedTargetThenCurrent(page); const before = await snapshot(page), editor = (await source(page).elementHandle())!;
  await gate(page, 'digest', 2);
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'saved-target.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(targetOriginal) });
  await held(page); expect((await confirmations(page)).some(message => message.includes('这个原始文件已有本机草稿'))).toBe(true);
  await rejectLate(page, before, editor);
  await importXhtml(page, targetOriginal, 'saved-target.xhtml'); await replaced(page, editor, 'saved-target.xhtml');
  expect(await backup(page)).toEqual(Buffer.from(targetSaved));
});

test('late source composition during direct draft restore retains its modal and current editor until retry', async ({ page }) => {
  const id = await savedTargetThenCurrent(page);
  await page.getByRole('button', { name: '本地草稿', exact: true }).click();
  const restore = () => panel(page).locator(`.draft-row[data-draft-id="${id}"]`).getByRole('button', { name: '恢复草稿', exact: true }).click();
  const before = await snapshot(page), editor = (await source(page).elementHandle())!;
  await gate(page, 'digest'); await restore(); await held(page);
  // Check the retained modal before rejectLate closes it for byte-backup assertions.
  await rejectLate(page, before, editor); await page.getByRole('button', { name: '本地草稿', exact: true }).click();
  await restore(); await expect(panel(page)).not.toBeVisible(); await replaced(page, editor, 'saved-target.xhtml');
  expect(await backup(page)).toEqual(Buffer.from(targetSaved));
});
