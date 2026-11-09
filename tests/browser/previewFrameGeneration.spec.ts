import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { sample } from '../../src/sample';
import { chapterOne, chapterTwo, createFixture, paths } from '../fixtures/book';

type ProbeWindow = typeof window & { previousFrame?: HTMLIFrameElement; retiredSelect?: MessageEvent; heldCapture?: MessageEvent; reportedScroll?: number };
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const failures = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = []; failures.set(page, errors);
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  page.on('console', message => { if (/update listener:|Cannot update a component.*while rendering/.test(message.text())) errors.push(message.text()); });
});
test.afterEach(({ page }) => { expect(failures.get(page)).toEqual([]); });
async function ready(page: Page) {
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
}
async function remember(page: Page) {
  await page.locator('.reading-frame').evaluate(element => { (window as ProbeWindow).previousFrame = element as HTMLIFrameElement; });
}
async function sameFrame(page: Page) {
  return page.locator('.reading-frame').evaluate(element => ({ same: element === (window as ProbeWindow).previousFrame,
    previousConnected: (window as ProbeWindow).previousFrame!.isConnected }));
}
async function backup(page: Page) {
  const [item] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  return readFile((await item.path())!, 'utf8');
}

test('complete display generations retire their frame, but selection and zoom do not restart it', async ({ page }) => {
  await page.goto('/'); await ready(page); await remember(page);
  await reading(page).getByText('一本书的修改，可以从一个词开始。', { exact: true }).click();
  await expect(reading(page).locator('[data-selected]')).toHaveText('一本书的修改，可以从一个词开始。');
  await page.getByLabel('阅读缩放', { exact: true }).selectOption('125');
  await expect(reading(page).locator('html')).toHaveCSS('zoom', '1.25');
  expect(await sameFrame(page)).toEqual({ same: true, previousConnected: true });
  expect(await backup(page)).toBe(sample);
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('本轮完整正文😀');
  await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  for (const [action, source, text] of [
    [null, sample.replace('一本书的修改，可以从一个词开始。', '本轮完整正文😀'), '本轮完整正文😀'],
    ['撤销', sample, '一本书的修改，可以从一个词开始。'],
    ['重做', sample.replace('一本书的修改，可以从一个词开始。', '本轮完整正文😀'), '本轮完整正文😀'],
  ] as const) {
    if (action) await page.getByRole('button', { name: action, exact: true }).click();
    await expect(reading(page).getByText(text, { exact: true })).toBeVisible(); await ready(page);
    expect(await sameFrame(page)).toEqual({ same: false, previousConnected: false });
    await expect(page.locator('.reading-frame')).toHaveAttribute('sandbox', 'allow-scripts');
    expect(await reading(page).locator('body').evaluate(() => window.origin)).toBe('null');
    await expect(reading(page).locator('html')).toHaveCSS('zoom', '1.25');
    expect(await backup(page)).toBe(source); await remember(page);
  }
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
});

test('a retired native frame event cannot select in the new display even if its recorded channel is replaced', async ({ page }) => {
  await page.goto('/'); await ready(page);
  await page.evaluate(() => {
    window.addEventListener('message', event => {
      const state = window as ProbeWindow;
      if (!state.retiredSelect && event.origin === 'null' && event.data?.type === 'select') state.retiredSelect = event;
    });
  });
  await reading(page).getByRole('heading', { name: '在文字之间', exact: true }).click();
  await expect.poll(() => page.evaluate(() => !!(window as ProbeWindow).retiredSelect)).toBe(true);
  const source = sample.replace('一个词', '不同文字😀');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(source);
  await expect(reading(page).getByText('一本书的修改，可以从不同文字😀开始。', { exact: true })).toBeVisible(); await ready(page);
  await reading(page).getByText('一本书的修改，可以从不同文字😀开始。', { exact: true }).click();
  await expect(reading(page).locator('[data-selected]')).toHaveText('一本书的修改，可以从不同文字😀开始。');
  const cursor = await page.getByRole('button', { name: '源码光标位置' }).textContent();
  await page.evaluate(async () => {
    const state = window as ProbeWindow;
    const document = new DOMParser().parseFromString(window.document.querySelector<HTMLIFrameElement>('.reading-frame')!.srcdoc, 'text/html');
    // Replay the original native event, not a synthetic constructor with a
    // detached WindowProxy (which itself is unsupported in Firefox/WebKit).
    state.retiredSelect!.data.channel = document.querySelector('script[data-preview-bridge]')!.getAttribute('nonce');
    window.dispatchEvent(state.retiredSelect!);
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  await expect(reading(page).locator('[data-selected]')).toHaveText('一本书的修改，可以从不同文字😀开始。');
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(cursor!);
  expect(await backup(page)).toBe(source);
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
});

test('the current reading position survives frame retirement even when its ordinary scroll report has not reached the parent', async ({ page }) => {
  await page.goto('/'); const editor = page.locator('.cm-content');
  const paragraphs = Array.from({ length: 60 }, (_, index) => `<p id="para-${index}">位置测试段落 ${index}。</p>`).join('');
  const original = sample.replace('</body>', paragraphs + '</body>');
  await editor.focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(original); await ready(page);
  await page.evaluate(() => {
    const previous = document.querySelector<HTMLIFrameElement>('.reading-frame')!.contentWindow;
    window.addEventListener('message', event => {
      if (event.source === previous && event.origin === 'null' && event.data?.type === 'position') event.stopImmediatePropagation();
    }, true);
  });
  await reading(page).locator('#para-30').evaluate(element => { window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY + 8); });
  await expect.poll(() => reading(page).locator('#para-30').evaluate(element => Math.abs(element.getBoundingClientRect().top + 8))).toBeLessThan(2);
  const before = await reading(page).locator('#para-30').evaluate(element => element.getBoundingClientRect().top);
  const source = original.replace('<h1>在文字之间</h1>', '<h1>在文字之间</h1>' + '<p>前文新增加的段落。</p>'.repeat(4));
  await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(source);
  await expect(reading(page).getByText('前文新增加的段落。', { exact: true })).toHaveCount(4); await ready(page);
  await expect.poll(() => reading(page).locator('#para-30').evaluate((element, previous) => Math.abs(element.getBoundingClientRect().top - previous), before)).toBeLessThan(2);
  expect(await backup(page)).toBe(source);
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('2');
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
});

async function holdFirstCapture(page: Page) {
  await page.evaluate(() => {
    window.addEventListener('message', event => {
      const state = window as ProbeWindow;
      if (!state.heldCapture && event.origin === 'null' && event.data?.type === 'captured-position') {
        state.heldCapture = event; event.stopImmediatePropagation();
      }
    }, true);
  });
}
async function replaceSource(page: Page, source: string) {
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(source);
}
async function replayCapture(page: Page) {
  await page.evaluate(async () => {
    const event = (window as ProbeWindow).heldCapture!;
    event.data.position = { scroll: 10_000_000, anchor: null, appliedNavigation: null };
    window.dispatchEvent(event);
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
}

test('a delayed solicited snapshot is cancelled when a newer source input is prepared', async ({ page }) => {
  await page.goto('/'); await ready(page); await holdFirstCapture(page);
  await replaceSource(page, sample.replace('一个词', '旧准备文字'));
  await expect.poll(() => page.evaluate(() => !!(window as ProbeWindow).heldCapture)).toBe(true);
  const source = sample.replace('一个词', '最新准备文字😀'); await replaceSource(page, source);
  await expect(reading(page).getByText('一本书的修改，可以从最新准备文字😀开始。', { exact: true })).toBeVisible(); await ready(page);
  await replayCapture(page);
  await expect(reading(page).getByText('一本书的修改，可以从最新准备文字😀开始。', { exact: true })).toBeVisible(); await ready(page);
  await expect(reading(page).getByText('一本书的修改，可以从旧准备文字开始。', { exact: true })).toHaveCount(0);
  expect(await backup(page)).toBe(source);
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('2');
});

test('a missing snapshot has one bounded metadata fallback and a later reply cannot republish a retired document', async ({ page }) => {
  await page.goto('/'); await ready(page); await holdFirstCapture(page);
  const source = sample.replace('一个词', '等待快照后文字😀'); await replaceSource(page, source);
  await expect.poll(() => page.evaluate(() => !!(window as ProbeWindow).heldCapture)).toBe(true);
  // Keep the original 5s checks; the fallback is not a test retry or timeout extension.
  await expect(reading(page).getByText('一本书的修改，可以从等待快照后文字😀开始。', { exact: true })).toBeVisible(); await ready(page);
  const before = await reading(page).locator('body').evaluate(() => scrollY);
  await replayCapture(page); await ready(page);
  expect(await reading(page).locator('body').evaluate(() => scrollY)).toBe(before);
  expect(await backup(page)).toBe(source);
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
});

test('a completed body anchor stays applied when a preview rebuild falls back to its last ordinary position', async ({ page }) => {
  const rows = Array.from({ length: 60 }, (_, index) => `<p id="fallback-row-${index}">回退位置段落 ${index}。</p>`);
  const link = '<p><a href="#chapter-body">回到章节顶部</a></p>';
  const content = [...rows.slice(0, 24), link, ...rows.slice(24)].join('');
  const original = chapterOne.replace('<body>', '<body id="chapter-body">').replace('</body>', content + '</body>');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'body-anchor-fallback.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: original })) });
  const jump = reading(page).getByText('回到章节顶部', { exact: true });
  const body = reading(page).locator('body');
  await expect(jump).toBeVisible(); await ready(page);
  await jump.evaluate(element => element.scrollIntoView({ block: 'center' }));
  await expect.poll(() => body.evaluate(() => window.scrollY)).toBeGreaterThan(500);
  await jump.click();
  await expect.poll(() => body.evaluate(() => window.scrollY)).toBe(0);

  await page.evaluate(() => {
    const frame = document.querySelector<HTMLIFrameElement>('.reading-frame')!;
    const source = frame.contentWindow;
    const channel = frame.srcdoc.match(/nonce="([a-f0-9]{48})"/)?.[1];
    if (!source || !channel) throw new Error('Current preview identity unavailable');
    // Observe the ordinary message after the already registered App listener.
    window.addEventListener('message', event => {
      if (event.source !== source || event.origin !== 'null' || event.data?.channel !== channel || event.data.type !== 'position') return;
      if (event.data.anchor?.block.id === 'fallback-row-35' && Number.isSafeInteger(event.data.scroll))
        (window as ProbeWindow).reportedScroll = event.data.scroll;
    });
  });
  const marker = reading(page).locator('#fallback-row-35');
  const scroll = await marker.evaluate(element => {
    window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY + 8);
    return Math.round(window.scrollY);
  });
  expect(scroll).toBeGreaterThan(500);
  await expect.poll(() => page.evaluate(() => (window as ProbeWindow).reportedScroll)).toBe(scroll);
  const top = await marker.evaluate(element => element.getBoundingClientRect().top);
  await remember(page); await holdFirstCapture(page);
  const source = original.replace('第一章的原始文字', '第一章的刷新文字');
  await replaceSource(page, source);
  await expect.poll(() => page.evaluate(() => !!(window as ProbeWindow).heldCapture)).toBe(true);
  await expect(reading(page).getByText('第一章的刷新文字。', { exact: true })).toBeVisible(); await ready(page);
  expect(await sameFrame(page)).toEqual({ same: false, previousConnected: false });
  await expect.poll(() => marker.evaluate((element, previous) => Math.abs(element.getBoundingClientRect().top - previous), top)).toBeLessThan(2);
});

test('a chapter activation cancels a held old snapshot without losing the edited chapter or leaking its scroll into the next', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'captured-chapters.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await expect(reading(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible(); await ready(page);
  await holdFirstCapture(page);
  await reading(page).getByText('第一章的原始文字。', { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('取消准备测试😀');
  await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await expect.poll(() => page.evaluate(() => !!(window as ProbeWindow).heldCapture)).toBe(true);
  await page.getByRole('button', { name: '下一章', exact: true }).click();
  await expect(reading(page).getByText('第二章的原始文字。', { exact: true })).toBeVisible(); await ready(page);
  const before = await reading(page).locator('body').evaluate(() => scrollY);
  await replayCapture(page);
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two); await ready(page);
  expect(await reading(page).locator('body').evaluate(() => scrollY)).toBe(before);
  expect(await backup(page)).toBe(chapterTwo);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '上一章', exact: true }).click();
  await expect(reading(page).getByText('取消准备测试😀', { exact: true })).toBeVisible(); await ready(page);
  expect(await backup(page)).toBe(chapterOne.replace('第一章的原始文字。', '取消准备测试😀'));
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
});
