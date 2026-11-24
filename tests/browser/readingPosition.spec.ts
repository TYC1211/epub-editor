import { expect, test, type Page } from '@playwright/test';
import { sample } from '../../src/sample';
import { createFixture, paths } from '../fixtures/book';
import { captureRenderWarnings } from './renderWarnings';

const previewWarnings = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  previewWarnings.set(page, await captureRenderWarnings(page));
});
test.afterEach(async ({ page }, testInfo) => {
  const warnings = previewWarnings.get(page)!;
  if (warnings.length) await testInfo.attach('preview-render-warnings', { body: warnings.join('\n'), contentType: 'text/plain' });
  if (testInfo.status !== testInfo.expectedStatus) {
    const diagnostics = await reading(page).locator('body').evaluate(() => ({
      scroll: window.scrollY, viewport: window.innerHeight, documentHeight: document.documentElement.scrollHeight,
      ready: document.documentElement.dataset.previewReady,
      initialization: (window as Window & { previewInitialization?: unknown[] }).previewInitialization ?? [],
    })).catch(() => null);
    await testInfo.attach('preview-position-diagnostics', { body: JSON.stringify(diagnostics, null, 2), contentType: 'application/json' });
    const timeline = await page.evaluate(() => sessionStorage.getItem('reading-position-timeline')).catch(() => null);
    await testInfo.attach('reading-position-timeline', { body: timeline ?? 'unavailable', contentType: 'application/json' });
  }
  expect(warnings, 'Preview lifecycle must not update React state during render').toEqual([]);
});

test('preview retains the visible paragraph when preceding content grows', async ({ page }) => {
  await page.goto('/');
  const source = page.locator('.cm-content');
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  const paragraphs = Array.from({ length: 60 }, (_, index) => `<p id="para-${index}">位置测试段落 ${index}。</p>`).join('');
  const original = sample.replace('</body>', paragraphs + '</body>');
  async function replace(text: string, focus = true) {
    if (focus) await source.click();
    await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(text);
  }
  await replace(original);
  await expect(frame.locator('#para-30')).toHaveCount(1);
  await expect(frame.locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await frame.locator('#para-30').evaluate(element => {
    window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY + 8);
  });
  // Engines round fractional CSS scroll positions differently; compare the actual retained position.
  await expect.poll(() => frame.locator('#para-30').evaluate(element => Math.abs(element.getBoundingClientRect().top + 8))).toBeLessThan(2);
  const before = await frame.locator('#para-30').evaluate(element => element.getBoundingClientRect().top);
  await replace(original.replace('<h1>在文字之间</h1>', '<h1>在文字之间</h1>' + '<p>前文新增加的段落。</p>'.repeat(4)), false);
  await expect(frame.getByText('前文新增加的段落。', { exact: true })).toHaveCount(4);
  await expect(frame.locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect.poll(() => frame.locator('#para-30').evaluate((element, previous) => Math.abs(element.getBoundingClientRect().top - previous), before)).toBeLessThan(2);
});

const locateReading = (page: Page) => page.getByRole('button', { name: '定位阅读', exact: true });
type LocationButton = HTMLButtonElement & { clickFocus?: Element | null };
async function locateKey(page: Page, change: Record<string, unknown> = {}) {
  return page.evaluate(change => {
    const event = new KeyboardEvent('keydown', { key: 'l', code: 'KeyL', ctrlKey: true, altKey: true, bubbles: true, cancelable: true, ...change });
    if (change.altGraph) Object.defineProperty(event, 'getModifierState', { value: (key: string) => key === 'AltGraph' });
    if (change.consumed) event.preventDefault();
    // Dispatch at window to measure only the application's global shortcut,
    // not CodeMirror's independent Ctrl+L/select-line handling.
    window.dispatchEvent(event); return event.defaultPrevented;
  }, change);
}

test('reading location shortcut works repeatedly on PC and Option layouts without changing source history or focus', async ({ page }) => {
  await importLong(page); await reading(page).locator('#first').click(); await page.locator('.cm-content').focus();
  await expect(locateReading(page)).toBeEnabled();
  await expect(locateReading(page)).toHaveAttribute('aria-keyshortcuts', 'Control+Alt+L Meta+Alt+L');
  const cursor = await page.getByRole('button', { name: '源码光标位置' }).textContent();
  await manualScroll(page); await page.keyboard.press('ControlOrMeta+Alt+l');
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBeLessThan(850);
  await manualScroll(page); expect(await locateKey(page, { ctrlKey: false, metaKey: true, key: '¬' })).toBe(true);
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBeLessThan(850);
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(cursor!);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
});

test('reading location shortcut rejects modified, repeated, consumed and composing keys without scrolling', async ({ page }) => {
  await importLong(page); await reading(page).locator('#first').click(); await page.locator('.cm-content').focus(); await manualScroll(page);
  for (const change of [{ repeat: true }, { shiftKey: true }, { isComposing: true }, { altGraph: true }, { altKey: false }, { ctrlKey: false }, { key: 'x', code: 'KeyX' }]) {
    expect(await locateKey(page, change)).toBe(false);
  }
  expect(await locateKey(page, { consumed: true })).toBe(true);
  await page.locator('.cm-content').dispatchEvent('compositionstart'); expect(await locateKey(page)).toBe(false);
  await page.locator('.cm-content').dispatchEvent('compositionend');
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
});

test('reading location shortcut leaves pending text, modal dialogs and opaque iframe keys untouched', async ({ page }) => {
  await importLong(page); await reading(page).locator('#first').click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click(); await page.getByLabel('编辑段落文字').fill('快捷键不得提交文字');
  await manualScroll(page); expect(await locateKey(page)).toBe(false);
  await expect(page.getByLabel('编辑段落文字')).toHaveValue('快捷键不得提交文字');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await page.getByRole('button', { name: '跳转行', exact: true }).click(); expect(await locateKey(page)).toBe(false);
  await expect(page.getByRole('dialog', { name: '跳转到源码行' })).toBeVisible(); await page.keyboard.press('Escape');
  await reading(page).locator('body').dispatchEvent('keydown', { key: 'l', code: 'KeyL', ctrlKey: true, altKey: true });
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
  await expect(page.locator('.cm-content')).toContainText('第一段可编辑文字。');
});

test('reading location shortcut does not consume keys for unmapped, stale, CSS or busy states', async ({ page }) => {
  await importLong(page); expect(await locateKey(page)).toBe(false);
  await reading(page).locator('#first').click();
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(longSource.replace('</html>', ''));
  expect(await locateKey(page)).toBe(false);
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible(); expect(await locateKey(page)).toBe(false);
  page.on('dialog', prompt => prompt.accept());
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'shortcut-css.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); expect(await locateKey(page)).toBe(false);
  await page.locator(`.book-files button[title="${paths.one}"]`).click();
  await reading(page).getByText('第一章的原始文字。', { exact: true }).click();
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/latest-test.epub', async route => { await gate; await route.fulfill({ status: 500, body: 'fixture unavailable' }); });
  try {
    const requested = page.waitForRequest(request => request.url().endsWith('/latest-test.epub'));
    await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click(); await requested;
    await expect(locateReading(page)).toBeDisabled(); expect(await locateKey(page)).toBe(false);
  } finally { release(); }
  await expect(locateReading(page)).toBeEnabled();
  await expect(page.locator('.modified')).toHaveCount(0);
});
async function manualScroll(page: Page) {
  await reading(page).locator('body').evaluate(() => window.scrollTo(0, 850));
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
}
async function jumpToParagraph(page: Page, text: string) {
  await page.getByRole('button', { name: '跳转行', exact: true }).click();
  await page.getByLabel('行号或行号:列号').fill(`1:${longSource.indexOf(text) + 1}`);
  await page.getByRole('button', { name: '跳转', exact: true }).click();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
async function holdReadingPositions(page: Page) {
  await page.addInitScript(() => {
    const state = window as Window & { holdPositions?: boolean; positions?: Array<{ data: unknown; source: MessageEventSource | null; origin: string }> };
    state.holdPositions = true; state.positions = [];
    window.addEventListener('message', event => {
      if (state.holdPositions && event.data?.type === 'position' && event.origin === 'null') {
        state.positions!.push({ data: event.data, source: event.source, origin: event.origin }); event.stopImmediatePropagation();
      }
    }, true);
  });
}
async function releaseReadingPositions(page: Page) {
  const positions = await page.evaluate(() => {
    const state = window as Window & { holdPositions?: boolean; positions?: Array<{ data: unknown; source: MessageEventSource | null; origin: string }> };
    state.holdPositions = false;
    const target = document.querySelector<HTMLIFrameElement>('iframe[title="阅读预览"]')!.contentWindow;
    const current = state.positions!.filter(position => position.source === target).map(position => position.data);
    state.positions = [];
    return current;
  });
  // Detached WindowProxy objects cannot be used in synthetic MessageEvent constructors
  // on Firefox/WebKit. Replay only the current frame's data through native postMessage.
  await reading(page).locator('body').evaluate((_, positions) => {
    for (const position of positions) window.parent.postMessage(position, '*');
  }, positions);
}

test('explicit reading location repeats for the same source paragraph without changing cursor or the redo branch', async ({ page }) => {
  await importLong(page); await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(longSource.replace('第一段可编辑文字', '修改验证文字'));
  await expect(reading(page).locator('#first')).toHaveText('修改验证文字。');
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await expect(reading(page).locator('#first')).toHaveText('第一段可编辑文字。');
  await reading(page).locator('#first').click(); await expect(locateReading(page)).toBeEnabled();
  const cursor = await page.getByRole('button', { name: '源码光标位置' }).textContent();
  for (let index = 0; index < 2; index++) {
    await manualScroll(page);
    // macOS WebKit does not focus buttons on mouse clicks. Record native click
    // focus before React handles it, then verify async positioning preserves it.
    await locateReading(page).evaluate((button: LocationButton) => {
      button.addEventListener('click', () => { button.clickFocus = document.activeElement; }, { capture: true, once: true });
    });
    await locateReading(page).click();
    await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBeLessThan(850);
    await expect(reading(page).locator('#first')).toHaveAttribute('data-selected', 'true');
    await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(cursor!);
    await expect(page.getByRole('button', { name: '重做', exact: true }).locator('.history-count')).toHaveText('1');
    await expect.poll(() => locateReading(page).evaluate((button: LocationButton) => document.activeElement === button.clickFocus)).toBe(true);
  }
  await manualScroll(page); await locateReading(page).focus(); await locateReading(page).press('Enter');
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBeLessThan(850);
  await expect(locateReading(page)).toBeFocused();
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(cursor!);
  await expect(page.getByRole('button', { name: '重做', exact: true }).locator('.history-count')).toHaveText('1');
  await page.getByRole('button', { name: '重做', exact: true }).click(); await expect(reading(page).locator('#first')).toHaveText('修改验证文字。');
});

test('reading location rejects source composition, pending text and invalid source, including synthetic clicks', async ({ page }) => {
  await importLong(page); await reading(page).locator('#first').click(); await manualScroll(page);
  await page.locator('.cm-content').dispatchEvent('compositionstart'); await expect(locateReading(page)).toBeDisabled();
  await locateReading(page).dispatchEvent('click'); await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
  await page.locator('.cm-content').dispatchEvent('compositionend');
  await page.getByRole('button', { name: '编辑文字', exact: true }).click(); const pending = page.getByLabel('编辑段落文字');
  await pending.fill('未提交的定位文字'); await expect(locateReading(page)).toBeDisabled(); await locateReading(page).dispatchEvent('click');
  await expect(pending).toHaveValue('未提交的定位文字'); await page.getByRole('button', { name: '取消', exact: true }).click();
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(longSource.replace('</html>', ''));
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible(); await expect(locateReading(page)).toBeDisabled();
  await locateReading(page).dispatchEvent('click'); await expect(reading(page).locator('p')).toHaveCount(81);
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
});

test('reading location requires one mapped source selection and is unavailable for CSS, then works after a chapter switch', async ({ page }) => {
  await importLong(page); await expect(locateReading(page)).toBeDisabled();
  await jumpToParagraph(page, '阅读位置段落'); await expect(locateReading(page)).toBeEnabled();
  for (const _character of Array.from('阅读位置段落')) await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('ControlOrMeta+d'); await expect(locateReading(page)).toBeDisabled();
  expect(await locateKey(page)).toBe(false);
  await locateReading(page).dispatchEvent('click'); await expect(page.locator('.modified')).toHaveCount(0);
  const bytes = Buffer.from(await createFixture({ [paths.one]: longSource }));
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'locate.epub', mimeType: 'application/epub+zip', buffer: bytes });
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); await expect(locateReading(page)).toBeDisabled();
  await locateReading(page).dispatchEvent('click'); await page.locator(`.book-files button[title="${paths.one}"]`).click();
  await reading(page).locator('#first').click(); await manualScroll(page); await locateReading(page).click();
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBeLessThan(850);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('a source-bound location awaiting preview readiness is cancelled when the source changes', async ({ page }) => {
  await holdReadingPositions(page);
  await importLong(page); await jumpToParagraph(page, '第一段可编辑文字'); await manualScroll(page);
  await locateReading(page).click(); await expect(page.locator('iframe')).toHaveAttribute('aria-busy', 'true');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(longSource.replace('</html>', ''));
  await expect(locateReading(page)).toBeDisabled();
  await releaseReadingPositions(page);
  await expect(page.locator('iframe')).toHaveAttribute('aria-busy', 'false');
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
});

test('a current source-bound request locates once after preview readiness, without replaying on later scroll reports', async ({ page }) => {
  await holdReadingPositions(page); await importLong(page); await jumpToParagraph(page, '第一段可编辑文字'); await manualScroll(page);
  await locateReading(page).click(); await expect(page.locator('iframe')).toHaveAttribute('aria-busy', 'true');
  await releaseReadingPositions(page); await expect(page.locator('iframe')).toHaveAttribute('aria-busy', 'false');
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBeLessThan(850);
  await manualScroll(page); const id = await reading(page).locator('#first').getAttribute('data-source-node');
  expect(await command(page, { type: 'select', id })).toBe(850);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
});

test('a newer outline selection supersedes a repeated heading before preview readiness', async ({ page }) => {
  await holdReadingPositions(page);
  const chapter = '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>大纲就绪</title></head><body>' +
    '<h2 id="early-heading">早期标题</h2>' + '<p>章节正文。</p>'.repeat(60) +
    '<h2 id="latest-heading">最终标题</h2>' + '<p>结尾正文。</p>'.repeat(20) + '</body></html>';
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({
    name: 'outline-pending.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(chapter),
  });
  const iframe = page.locator('iframe[title="阅读预览"]');
  await expect(reading(page).locator('#latest-heading')).toHaveText('最终标题');
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(iframe).toHaveAttribute('aria-busy', 'true');

  await page.getByRole('button', { name: '章节大纲', exact: true }).click();
  const outline = page.getByRole('region', { name: '当前章节大纲' });
  const early = outline.getByRole('button', { name: 'H2 早期标题', exact: true });
  const latest = outline.getByRole('button', { name: 'H2 最终标题', exact: true });
  await early.click();
  await expect(early).toHaveAttribute('aria-current', 'location');
  await early.click();
  await latest.click();
  await expect(latest).toHaveAttribute('aria-current', 'location');
  await releaseReadingPositions(page);
  await expect(iframe).toHaveAttribute('aria-busy', 'false');
  // Allow both the ordinary selection and any queued explicit request to settle.
  await reading(page).locator('body').evaluate(() => new Promise<void>(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
  await expect(reading(page).locator('[data-selected]')).toHaveAttribute('id', 'latest-heading');
  await expect(reading(page).locator('#latest-heading')).toBeInViewport();
});

const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
test('a newly embedded viewport is laid out before its saved reading position is initialized', async ({ page }) => {
  await page.addInitScript(() => {
    if (window === parent) {
      const rectangle = Element.prototype.getBoundingClientRect;
      Element.prototype.getBoundingClientRect = function(this: Element) {
        const result = rectangle.call(this);
        if (this instanceof HTMLIFrameElement) this.contentWindow?.postMessage({ type: 'test-viewport-layout' }, '*');
        return result;
      };
    } else {
      // Model Firefox's deferred embedded viewport: the first restore clamps
      // to zero if initialization precedes layout. A later init is idempotent.
      let measured = false, deferred = false;
      window.addEventListener('message', event => {
        if (event.source !== parent) return;
        if (event.data?.type === 'test-viewport-layout') { measured = true; deferred = false; }
        if (event.data?.type === 'init' && event.data.settings?.scroll > 0 && !measured) deferred = true;
      });
      const rectangles = Element.prototype.getClientRects, scroll = window.scrollTo;
      Element.prototype.getClientRects = function(this: Element) {
        return rectangles.call(deferred ? document.createElement('i') : this);
      };
      window.scrollTo = function(...args: [number, number] | [ScrollToOptions?]) {
        if (!deferred) Reflect.apply(scroll, window, args);
      } as typeof window.scrollTo;
    }
  });
  await importLong(page);
  await reading(page).locator('#row-30').evaluate(element => window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY + 8));
  await expect.poll(() => reading(page).locator('#row-30').evaluate(element => Math.abs(element.getBoundingClientRect().top + 8))).toBeLessThan(2);
  const before = await reading(page).locator('#row-30').evaluate(element => element.getBoundingClientRect().top);
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(longSource.replace('<p id="first">', '<p>前文增长。</p>'.repeat(4) + '<p id="first">'));
  await expect(reading(page).getByText('前文增长。', { exact: true })).toHaveCount(4);
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect.poll(() => reading(page).locator('#row-30').evaluate((element, top) => Math.abs(element.getBoundingClientRect().top - top), before)).toBeLessThan(2);
});

test('preview document preparation tolerates a reentrant previous-frame message without render-phase updates', async ({ page }) => {
  await page.goto('/'); await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await page.evaluate(() => {
    const state = window as Window & { previewPosition?: MessageEvent; injectPreviewPosition?: boolean; previewPositionInjected?: boolean };
    window.addEventListener('message', event => {
      if (event.origin === 'null' && event.data?.type === 'position') state.previewPosition = event;
    });
    const parse = DOMParser.prototype.parseFromString;
    DOMParser.prototype.parseFromString = function(...args) {
      const result = parse.apply(this, args);
      if (state.injectPreviewPosition && state.previewPosition && String(args[0]).includes('data-source-node=')) {
        state.injectPreviewPosition = false; state.previewPositionInjected = true;
        window.dispatchEvent(state.previewPosition);
      }
      return result;
    };
  });
  await command(page, { type: 'select', id: null });
  await page.evaluate(() => { (window as Window & { injectPreviewPosition?: boolean }).injectPreviewPosition = true; });
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(sample.replace('一个词', '重入验证'));
  await expect(reading(page).getByText('一本书的修改，可以从重入验证开始。', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as Window & { previewPositionInjected?: boolean }).previewPositionInjected)).toBe(true);
});
const longSource = '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>位置恢复</title></head><body>' +
  '<p id="first">第一段可编辑文字。</p>' + Array.from({ length: 80 }, (_, index) => `<p id="row-${index}">阅读位置段落 ${index}。</p>`).join('') + '</body></html>';
async function importLong(page: Page) {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'position.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(longSource) });
  await expect(reading(page).locator('p')).toHaveCount(81); await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
}
test('a delayed accepted preview click does not scroll back after the reader has moved', async ({ page }) => {
  // Register before the application so the native click can be held before
  // any application listener sees it.
  await page.addInitScript(() => {
    if (window !== window.parent) return;
    const state = window as Window & { holdPreviewClickId?: string; heldPreviewClick?: MessageEvent; releasePreviewClick?: () => unknown };
    const receive = (event: MessageEvent) => {
      if (!state.holdPreviewClickId || event.data?.type !== 'select' || event.data.id !== state.holdPreviewClickId) return;
      const frame = document.querySelector<HTMLIFrameElement>('iframe[title="阅读预览"]');
      if (!frame || event.source !== frame.contentWindow || event.origin !== 'null') return;
      const channel = new DOMParser().parseFromString(frame.srcdoc, 'text/html').querySelector('script[data-preview-bridge]')!.getAttribute('nonce');
      if (event.data.channel !== channel) return;
      event.stopImmediatePropagation(); state.heldPreviewClick = event;
    };
    window.addEventListener('message', receive, true);
    state.releasePreviewClick = () => {
      window.removeEventListener('message', receive, true);
      return state.heldPreviewClick?.data;
    };
  });
  await importLong(page);
  await jumpToParagraph(page, '阅读位置段落 60');
  await expect(reading(page).locator('#row-60')).toHaveAttribute('data-selected', 'true');
  const id = await reading(page).locator('#first').getAttribute('data-source-node');
  await page.evaluate(id => { (window as Window & { holdPreviewClickId?: string }).holdPreviewClickId = id!; }, id);
  await reading(page).locator('#first').click();
  await expect.poll(() => page.evaluate(() => !!(window as Window & { heldPreviewClick?: MessageEvent }).heldPreviewClick)).toBe(true);
  await expect(reading(page).locator('#row-60')).toHaveAttribute('data-selected', 'true');
  await manualScroll(page);
  const held = await page.evaluate(() => (window as Window & { releasePreviewClick?: () => unknown }).releasePreviewClick!());
  // Replay through the same current frame's native transport, keeping its
  // opaque origin and WindowProxy instead of synthesizing a MessageEvent.
  await reading(page).locator('body').evaluate((_, held) => window.parent.postMessage(held, '*'), held);
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(`第 1 行 · 第 ${longSource.indexOf('</p>') + 5} 列`);
  // Wait through an authenticated command and queued frame work, including the
  // parent's selection echo, rather than passing before that echo arrives.
  expect(await command(page, { type: 'select', id })).toBe(850);
  await expect(reading(page).locator('#first')).toHaveAttribute('data-selected', 'true');
  await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
});

test('a preview click refused during pending editing cannot change the highlighted paragraph', async ({ page }) => {
  await importLong(page); await reading(page).locator('#first').click();
  await expect(reading(page).locator('#first')).toHaveAttribute('data-selected', 'true');
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('保留未提交的文字😀');
  await reading(page).locator('#row-30').click();
  await expect(page.locator('.workspace-footer [role="status"]')).toContainText('请先完成或取消当前文字编辑');
  await expect(reading(page).locator('#first')).toHaveAttribute('data-selected', 'true');
  await expect(reading(page).locator('#row-30')).not.toHaveAttribute('data-selected', 'true');
  await expect(page.getByLabel('编辑段落文字')).toHaveValue('保留未提交的文字😀');
  await expect(page.locator('.cm-content')).toContainText('第一段可编辑文字。');
  await expect(page.locator('.modified')).toHaveCount(0);
});
async function command(page: Page, command: object) {
  await page.locator('iframe').evaluate(async (element, command) => {
    const iframe = element as HTMLIFrameElement;
    const doc = new DOMParser().parseFromString(iframe.srcdoc, 'text/html');
    const channel = doc.querySelector('script[data-preview-bridge]')!.getAttribute('nonce')!;
    return new Promise<number>(resolve => {
      const receive = (event: MessageEvent) => {
        if (event.source !== iframe.contentWindow || event.origin !== 'null' || event.data?.channel !== channel || event.data.type !== 'position') return;
        window.removeEventListener('message', receive); resolve(event.data.scroll);
      };
      window.addEventListener('message', receive); iframe.contentWindow!.postMessage({ ...command, channel }, '*');
    });
  }, command);
  // A scroll report already in flight is not an acknowledgement of this command.
  // Read the actual frame position after queued command/scroll work has settled.
  return reading(page).locator('body').evaluate(() => new Promise<number>(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve(Math.round(window.scrollY))));
  }));
}
async function scrollAndSave(page: Page) {
  await reading(page).locator('body').evaluate(() => window.scrollTo(0, 850));
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
  // Wait for the bridge report to reach the draft before explicitly flushing it.
  const savedPosition = () => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); });
    try {
      return await new Promise<number>(resolve => {
        const request = db.transaction('drafts').objectStore('drafts').getAll(); request.onsuccess = () => resolve(request.result[0]?.snapshot.readingScroll);
      });
    } finally { db.close(); }
  });
  await expect.poll(savedPosition).toBe(850);
  await page.getByRole('button', { name: '保存草稿', exact: true }).click(); await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  await expect.poll(savedPosition).toBe(850);
}

test('duplicate selection cannot override a restored pending-text draft reading position', async ({ page }) => {
  await page.addInitScript(() => {
    const state = window as Window & { previewInitialization?: unknown[] };
    state.previewInitialization = [];
    if (window === window.parent) {
      const record = (entry: object) => {
        const entries = JSON.parse(sessionStorage.getItem('reading-position-timeline') ?? '[]') as unknown[];
        entries.push({ time: Date.now(), ...entry });
        sessionStorage.setItem('reading-position-timeline', JSON.stringify(entries.slice(-100)));
      };
      record({ type: 'page-start' });
      window.addEventListener('message', event => {
        if (event.origin === 'null' && event.data?.type === 'position') record({ type: 'position', scroll: event.data.scroll, channel: event.data.channel });
      });
      window.addEventListener('pagehide', () => record({ type: 'pagehide' }));
    }
    window.addEventListener('message', event => {
      if (event.source === window.parent && event.data?.type === 'init') state.previewInitialization!.push({
        scroll: event.data.settings?.scroll, anchor: event.data.settings?.anchor, viewport: window.innerHeight,
      });
    });
  });
  await importLong(page); await reading(page).locator('#first').click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click(); await page.getByLabel('编辑段落文字').fill('尚未提交的恢复文字');
  await scrollAndSave(page); await page.reload();
  const savedBeforeRestore = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); });
    try {
      return await new Promise<number>(resolve => {
        const request = db.transaction('drafts').objectStore('drafts').getAll(); request.onsuccess = () => resolve(request.result[0]?.snapshot.readingScroll);
      });
    } finally { db.close(); }
  });
  await page.evaluate(scroll => {
    const entries = JSON.parse(sessionStorage.getItem('reading-position-timeline') ?? '[]');
    entries.push({ type: 'saved-before-restore', scroll }); sessionStorage.setItem('reading-position-timeline', JSON.stringify(entries));
  }, savedBeforeRestore);
  expect(savedBeforeRestore, 'The persisted draft must still contain 850 before activation').toBe(850);
  await page.getByRole('dialog', { name: '本地草稿' }).getByRole('button', { name: '恢复草稿', exact: true }).first().click();
  await expect(page.getByLabel('编辑段落文字')).toHaveValue('尚未提交的恢复文字');
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
  const id = await reading(page).locator('#first').getAttribute('data-source-node');
  expect(await command(page, { type: 'select', id })).toBe(850);
  await expect(page.locator('.cm-content')).toContainText('第一段可编辑文字。');
  await expect(reading(page).locator('#first')).toHaveAttribute('data-selected', 'true');
});

test('changed source selection locates while repeating the current selection preserves manual reading scroll', async ({ page }) => {
  await importLong(page); await reading(page).locator('#first').click();
  const first = await reading(page).locator('#first').getAttribute('data-source-node'), last = await reading(page).locator('#row-79').getAttribute('data-source-node');
  await reading(page).locator('body').evaluate(() => window.scrollTo(0, 850));
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
  expect(await command(page, { type: 'select', id: first })).toBe(850);
  expect(await command(page, { type: 'select', id: last })).toBeGreaterThan(1000);
  await reading(page).locator('body').evaluate(() => window.scrollTo(0, 850));
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
  expect(await command(page, { type: 'select', id: last })).toBe(850);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
});

test('repeated initialization preserves reading scroll and explicit anchor navigation remains active', async ({ page }) => {
  await importLong(page); await reading(page).locator('#first').click();
  const selected = await reading(page).locator('#first').getAttribute('data-source-node');
  await reading(page).locator('body').evaluate(() => window.scrollTo(0, 850));
  await expect.poll(() => reading(page).locator('body').evaluate(() => window.scrollY)).toBe(850);
  // init does not report again once initialized; a following duplicate select provides the acknowledgement.
  await page.locator('iframe').evaluate((element, selected) => {
    const iframe = element as HTMLIFrameElement, doc = new DOMParser().parseFromString(iframe.srcdoc, 'text/html');
    const channel = doc.querySelector('script[data-preview-bridge]')!.getAttribute('nonce')!;
    iframe.contentWindow!.postMessage({ type: 'init', channel, settings: { selected, scroll: 0, anchor: null, zoom: 100, navigation: '0:', appliedNavigation: null } }, '*');
  }, selected);
  expect(await command(page, { type: 'select', id: selected })).toBe(850);
  expect(await command(page, { type: 'locate', fragment: 'first', navigation: 'test:first' })).toBeLessThan(850);
  await expect(reading(page).locator('#first')).toHaveAttribute('data-selected', 'true');
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
});
