import { expect, test, type Page } from '@playwright/test';
import { readFile, readdir } from 'node:fs/promises';
import JSZip from 'jszip';
import { sample } from '../../src/sample';
import { chapterOne, createFixture, paths } from '../fixtures/book';

const frame = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
async function channel(page: Page) {
  return page.locator('iframe').evaluate(element => {
    const doc = new DOMParser().parseFromString((element as HTMLIFrameElement).srcdoc, 'text/html');
    return doc.querySelector('script[data-preview-bridge]')!.getAttribute('nonce')!;
  });
}

test('preview has an opaque origin, blocks unauthorized scripts, and still accepts native clicks', async ({ page }) => {
  await page.goto('/');
  await expect(frame(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('iframe')).toHaveAttribute('sandbox', 'allow-scripts');
  expect(await page.locator('iframe').evaluate((element: HTMLIFrameElement) => element.contentDocument)).toBeNull();
  expect(await frame(page).locator('body').evaluate(() => {
    const blocked: string[] = [];
    for (const [name, read] of [
      ['parent', () => window.parent.document.title], ['localStorage', () => localStorage.length], ['indexedDB', () => indexedDB.open('forbidden')],
    ] as const) {
      try { read(); } catch (error) { if ((error as Error).name === 'SecurityError') blocked.push(name); }
    }
    return blocked;
  })).toEqual(['parent', 'localStorage', 'indexedDB']);
  await frame(page).locator('body').evaluate(element => {
    document.addEventListener('securitypolicyviolation', event => { element.dataset.cspViolation = event.effectiveDirective; });
    const script = document.createElement('script'); script.textContent = 'document.body.dataset.bookScriptExecuted = "yes"';
    element.append(script);
  });
  await expect(frame(page).locator('body')).toHaveAttribute('data-csp-violation', /script-src/);
  await expect(frame(page).locator('body')).not.toHaveAttribute('data-book-script-executed');
  await frame(page).getByText('一本书的修改，可以从一个词开始。', { exact: true }).click();
  await expect(page.getByRole('button', { name: '编辑文字', exact: true })).toBeEnabled();
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('lookalike senders, stale load channels and invented edit commands cannot affect the editor', async ({ page }) => {
  await page.goto('/');
  await expect(frame(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  const firstChannel = await channel(page);
  const id = await frame(page).getByText('一本书的修改，可以从一个词开始。', { exact: true }).getAttribute('data-source-node');
  await page.evaluate(({ channel, id }) => {
    const state = window as Window & { spoofsReceived?: number };
    state.spoofsReceived = 0;
    window.addEventListener('message', event => { if (event.data?.testSpoof) state.spoofsReceived = (state.spoofsReceived ?? 0) + 1; });
    window.postMessage({ type: 'select', channel, id, testSpoof: true }, '*');
    const other = document.createElement('iframe'); other.id = 'lookalike-preview'; other.sandbox = 'allow-scripts';
    other.srcdoc = `<script>parent.postMessage(${JSON.stringify({ type: 'select', channel, id, testSpoof: true })}, '*')</script>`;
    document.body.append(other);
  }, { channel: firstChannel, id });
  await expect.poll(() => page.evaluate(() => (window as Window & { spoofsReceived?: number }).spoofsReceived)).toBe(2);
  await page.locator('#lookalike-preview').evaluate(element => element.remove());
  await expect(page.getByRole('button', { name: '编辑文字', exact: true })).toBeDisabled();
  const source = sample.replace('一个词', '一个字');
  await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(source);
  await expect.poll(() => channel(page)).not.toBe(firstChannel);
  await expect(frame(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  const currentChannel = await channel(page);
  const selected = await frame(page).locator('[data-selected]').allTextContents();
  await frame(page).locator('body').evaluate((_, { previous, current, id }) => {
    for (const event of [
      { type: 'select', channel: previous, id }, { type: 'select', channel: current, id: 'node-invented' },
      { type: 'navigate', channel: current, href: 'https://example.com' }, { type: 'edit', channel: current, source: 'overwrite' },
      { type: 'position', channel: current, scroll: -1, anchor: null },
    ]) window.parent.postMessage({ ...event, testSpoof: true }, '*');
  }, { previous: firstChannel, current: currentChannel, id });
  await expect.poll(() => page.evaluate(() => (window as Window & { spoofsReceived?: number }).spoofsReceived)).toBe(7);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '下载 XHTML', exact: true }).click();
  expect(await readFile((await (await download).path())!, 'utf8')).toBe(source);
  await expect(frame(page).locator('[data-selected]')).toHaveText(selected);
  await frame(page).getByText('一本书的修改，可以从一个字开始。', { exact: true }).click();
  await expect(page.getByRole('button', { name: '编辑文字', exact: true })).toBeEnabled();
});

test('opaque preview loads local fonts and images while exported resource bytes remain unchanged', async ({ page }) => {
  // Use the valid font already shipped with Playwright, not an OS-dependent font or a remote download.
  const directory = new URL('./lib/vite/traceViewer/', import.meta.resolve('playwright-core/package.json'));
  const name = (await readdir(directory)).find(name => /^codicon\..+\.ttf$/.test(name));
  expect(name).toBeTruthy();
  const font = new Uint8Array(await readFile(new URL(name!, directory)));
  const original = await JSZip.loadAsync(await createFixture());
  const packageSource = (await original.file('OPS/book.opf')!.async('string')).replace('</manifest>', '<item id="font" href="Fonts/fixture.ttf" media-type="font/ttf"/></manifest>');
  const css = '@font-face { font-family: PreviewFixture; src: url("../Fonts/fixture.ttf") format("truetype"); } .font-sample { font-family: PreviewFixture; }';
  const bytes = await createFixture({ 'OPS/book.opf': packageSource, 'OPS/Fonts/fixture.ttf': font, [paths.css]: css,
    [paths.one]: chapterOne.replace('</body>', '<p class="font-sample">&#xea60;</p></body>') });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'font.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await expect(frame(page).locator('.font-sample')).toBeVisible();
  const loaded = await frame(page).locator('body').evaluate(async () => (await document.fonts.load('18px PreviewFixture')).map(font => font.status));
  expect(loaded).toEqual(['loaded']);
  await expect.poll(() => frame(page).getByAltText('测试图片').evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(1);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  const exported = await JSZip.loadAsync(await readFile((await (await download).path())!));
  expect(await exported.file('OPS/Fonts/fixture.ttf')!.async('uint8array')).toEqual(font);
  expect(await exported.file(paths.css)!.async('string')).toBe(css);
  expect(await exported.file(paths.one)!.async('string')).toBe(chapterOne.replace('</body>', '<p class="font-sample">&#xea60;</p></body>'));
});

test('repeated large image references stop preview expansion without changing or losing the book', async ({ page }) => {
  const original = await JSZip.loadAsync(await createFixture());
  const image = new Uint8Array(4096); image.set(await original.file(paths.image)!.async('uint8array'));
  const source = chapterOne.replace('</body>', '<img src="../Images/pixel.png" alt="重复图片" />'.repeat(3000) + '</body>');
  const bytes = await createFixture({ [paths.image]: image, [paths.one]: source });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'budget.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await expect(page.getByText('预览资源展开超过安全限制；仅停止预览，原书资源仍保留。', { exact: true })).toBeVisible();
  await expect(page.getByText('阅读预览暂不可用', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '定位解析错误', exact: true })).toHaveCount(0);
  await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '导出 EPUB', exact: true })).toBeDisabled();
  // Preserve the existing export sync guard; a valid chapter can still export the untouched whole book.
  await page.getByRole('button', { name: '下一章', exact: true }).click();
  await expect(frame(page).getByText('第二章的原始文字。', { exact: true })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  const exported = await JSZip.loadAsync(await readFile((await (await download).path())!));
  expect(await exported.file(paths.image)!.async('uint8array')).toEqual(image);
  expect(await exported.file(paths.one)!.async('string')).toBe(source);
});
