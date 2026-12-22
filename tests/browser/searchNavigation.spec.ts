import { expect, test, type Page } from '@playwright/test';
import { chapterTwo, createFixture, paths } from '../fixtures/book';

const query = (page: Page) => page.getByLabel('搜索内容');
const hits = (page: Page) => page.locator('.search-results button');
const next = (page: Page) => page.getByRole('button', { name: '下一结果', exact: true });
const previous = (page: Page) => page.getByRole('button', { name: '上一结果', exact: true });
const counter = (page: Page) => page.locator('.search-navigation span');
const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const source = '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>搜索导航</title></head><body>\n<p id="first">共同 Alpha 第一处。</p>\n<p id="second">共同 alpha 第二处。</p>\n</body></html>';
async function open(page: Page, text = source, count = 2) {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'search-navigation.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(text) });
  await expect(reading(page).locator('#first')).toHaveCount(1);
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  await query(page).fill('共同'); await expect(hits(page)).toHaveCount(count);
}

for (const layout of ['desktop', 'narrow'] as const) {
  test(`search result keyboard focus moves without activating matches (${layout})`, async ({ page }) => {
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    const text = source.replace('</body>', `${Array.from({ length: 18 }, (_, index) =>
      `<p id="extra-${index}">共同 第 ${index + 3} 处。</p>`).join('\n')}</body>`);
    await open(page, text, 20);
    const input = query(page);
    const first = hits(page).first();
    const second = hits(page).nth(1);
    const last = hits(page).last();
    const selection = page.getByLabel('源码选区统计', { exact: true });
    const before = await selection.textContent();
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute('aria-keyshortcuts', 'Enter Shift+Enter ArrowDown');
    await page.keyboard.press('Shift+ArrowDown');
    await expect(input).toBeFocused();
    await input.dispatchEvent('compositionstart');
    await page.keyboard.press('ArrowDown');
    await expect(input).toBeFocused();
    await input.dispatchEvent('compositionend');

    await page.keyboard.press('ArrowDown');
    await expect(first).toBeFocused();
    await expect(first).toHaveAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown Home End');
    await page.keyboard.press('ArrowDown');
    await expect(second).toBeFocused();
    await page.keyboard.press('End');
    await expect(last).toBeFocused();
    await expect(last).toBeInViewport({ ratio: 0.95 });
    expect(await last.evaluate(button => button.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Home', bubbles: true, cancelable: true, isComposing: true,
    })))).toBe(true);
    await expect(last).toBeFocused();
    await page.keyboard.press('Home');
    await expect(first).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('共同');
    await expect(counter(page)).toHaveText('0 / 20');
    await expect(reading(page).locator('[data-selected]')).toHaveCount(0);
    await expect(selection).toHaveText(before!);

    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(second).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(counter(page)).toHaveText('2 / 20');
    await expect(second).toHaveAttribute('aria-current', 'true');
    await expect(reading(page).locator('#second')).toHaveAttribute('data-selected', 'true');
    await expect(page.locator('.modified')).toHaveCount(0);
  });
}

test('text search locates the exact table cell source without editing it', async ({ page }) => {
  const cell = '<td><strong>Price</strong><br/>today</td>';
  await open(page, source.replace('</body>', `<table><tr>${cell}<td>Elsewhere</td></tr></table></body>`));
  await query(page).fill('Price today');
  await expect(hits(page)).toHaveCount(1);
  await query(page).press('Enter');
  await expect(counter(page)).toHaveText('1 / 1');
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${cell.length} UTF-16 · 1 行`);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('search navigation wraps across chapters, follows clicked results and preserves source history', async ({ page }) => {
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'navigation.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await expect(reading(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '全书搜索', exact: true }).click(); await query(page).fill('原始文字');
  await expect(hits(page)).toHaveCount(2); await expect(counter(page)).toHaveText('0 / 2');
  for (const [key, index, path] of [['Enter', 1, paths.one], ['Enter', 2, paths.two], ['Enter', 1, paths.one], ['Shift+Enter', 2, paths.two]] as const) {
    await query(page).press(key); await expect(counter(page)).toHaveText(`${index} / 2`);
    await expect(page.locator('.search-results button[aria-current="true"]')).toContainText(path);
    const text = path === paths.one ? '第一章的原始文字。' : '第二章的原始文字。';
    await expect(page.locator('.cm-content')).toContainText(text);
    await expect(reading(page).getByText(text, { exact: true })).toHaveAttribute('data-selected', 'true');
    await expect(query(page)).toBeFocused(); await expect(query(page)).toHaveValue('原始文字');
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  }
  await hits(page).first().click(); await expect(counter(page)).toHaveText('1 / 2');
  await next(page).click(); await expect(counter(page)).toHaveText('2 / 2');
  await previous(page).click(); await expect(counter(page)).toHaveText('1 / 2');
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('a delayed cross-chapter search preview preserves the newer source caret', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'search-caret.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await expect(reading(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  await query(page).fill('原始文字');
  await expect(hits(page)).toHaveCount(2);
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1000));

  const chapterHit = hits(page).filter({ hasText: paths.two });
  const cursor = page.getByRole('button', { name: '源码光标位置' });
  const selection = page.getByLabel('源码选区统计', { exact: true });
  const hitSource = '<p>第二章的原始文字。</p>';
  const cursorAt = (offset: number) => {
    const lines = chapterTwo.slice(0, offset).split('\n');
    return `第 ${lines.length} 行 · 第 ${lines.at(-1)!.length + 1} 列`;
  };
  const hitCursor = cursorAt(chapterTwo.indexOf(hitSource) + hitSource.length);
  const endCursor = cursorAt(chapterTwo.length);
  await chapterHit.click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
  await expect(page.locator('.sync-badge')).toHaveText('等待同步');
  await expect(page.locator('.reading-frame')).toHaveCount(0);
  await expect(cursor).toHaveText(hitCursor);
  await expect(selection).toHaveText(`选区 ${hitSource.length} UTF-16 · 1 行`);

  await page.locator('.cm-content').press('ControlOrMeta+End');
  await expect(cursor).toHaveText(endCursor);
  await expect(selection).toHaveText('未选择源码');
  await page.clock.runFor(300);
  const paragraph = reading(page).getByText('第二章的原始文字。', { exact: true });
  await expect(paragraph).toBeVisible();
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  await expect(cursor).toHaveText(endCursor);
  await expect(selection).toHaveText('未选择源码');
  // The newer caret is after </html>, so it has no corresponding reading block.
  await expect(reading(page).locator('[data-selected]')).toHaveCount(0);

  await chapterHit.click();
  await expect(cursor).toHaveText(hitCursor);
  await expect(selection).toHaveText(`选区 ${hitSource.length} UTF-16 · 1 行`);
  await expect(paragraph).toHaveAttribute('data-selected', 'true');
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('query, options, scope and source changes invalidate old navigation before the delayed search runs', async ({ page }) => {
  await open(page); await next(page).click(); await expect(counter(page)).toHaveText('1 / 2');
  await expect(reading(page).locator('#first')).toHaveAttribute('data-selected', 'true');
  await page.clock.install(); await page.clock.pauseAt(new Date(Date.now() + 1000));
  const cursor = await page.getByRole('button', { name: '源码光标位置' }).textContent();
  await query(page).fill('共同!'); await expect(next(page)).toBeDisabled();
  await query(page).fill('共同'); await expect(counter(page)).toHaveText('0 / 2');
  await query(page).fill('Alpha'); await expect(hits(page)).toHaveCount(0); await expect(next(page)).toBeDisabled();
  await next(page).dispatchEvent('click'); await query(page).press('Enter');
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(cursor!);
  await page.clock.runFor(250); await expect(hits(page)).toHaveCount(2); await expect(counter(page)).toHaveText('0 / 2');
  await page.getByLabel('区分大小写').check(); await expect(hits(page)).toHaveCount(0); await page.clock.runFor(250);
  await expect(hits(page)).toHaveCount(1); await previous(page).click(); await expect(counter(page)).toHaveText('1 / 1');
  await page.getByLabel('搜索文件范围').selectOption('search-navigation.xhtml'); await expect(next(page)).toBeDisabled();
  await page.clock.runFor(250); await expect(counter(page)).toHaveText('0 / 1');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(source.replace('Alpha', 'Beta'));
  await expect(hits(page)).toHaveCount(0); await expect(next(page)).toBeDisabled(); await next(page).dispatchEvent('click');
  await page.clock.runFor(300); await expect(counter(page)).toHaveText('0 / 0'); await expect(next(page)).toBeDisabled();
  await query(page).fill('   '); await page.clock.runFor(250); await expect(hits(page)).toHaveCount(0);
});

test('composition, modified Enter, modal dialogs and uncommitted reading text cannot navigate search results', async ({ page }) => {
  await open(page); await next(page).click(); await expect(counter(page)).toHaveText('1 / 2');
  for (const change of [{ repeat: true }, { isComposing: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
    await query(page).dispatchEvent('keydown', { key: 'Enter', bubbles: true, ...change });
  }
  await query(page).evaluate(element => {
    for (const consumed of [false, true]) {
      const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      if (consumed) event.preventDefault();
      else Object.defineProperty(event, 'getModifierState', { value: (key: string) => key === 'AltGraph' });
      element.dispatchEvent(event);
    }
  });
  await expect(counter(page)).toHaveText('1 / 2');
  await query(page).dispatchEvent('compositionstart'); await expect(next(page)).toBeDisabled();
  await query(page).dispatchEvent('keydown', { key: 'Enter' }); await next(page).dispatchEvent('click'); await expect(counter(page)).toHaveText('1 / 2');
  await query(page).dispatchEvent('compositionend');
  await query(page).press('Shift+Enter'); await expect(counter(page)).toHaveText('2 / 2');
  await page.getByRole('button', { name: '跳转行', exact: true }).click(); await expect(next(page)).toBeDisabled(); await next(page).dispatchEvent('click');
  await expect(counter(page)).toHaveText('2 / 2'); await page.keyboard.press('Escape');
  await expect(reading(page).locator('#second')).toHaveAttribute('data-selected', 'true');
  await page.getByRole('button', { name: '编辑文字', exact: true }).click(); await page.getByLabel('编辑段落文字').fill('搜索不可提交的文字');
  await expect(next(page)).toBeDisabled(); await next(page).dispatchEvent('click'); await query(page).dispatchEvent('keydown', { key: 'Enter' });
  await expect(page.getByLabel('编辑段落文字')).toHaveValue('搜索不可提交的文字'); await expect(counter(page)).toHaveText('2 / 2');
  await expect(page.locator('.cm-content')).not.toContainText('搜索不可提交的文字');
});

for (const action of ['Enter', 'Escape', 'click'] as const) {
  test(`same-task composition start rejects search ${action} before disabled state commits`, async ({ page }) => {
    await open(page);
    await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText(source.replace('第一处', '输入法保留重做'));
    await expect(reading(page).locator('#first')).toHaveText('共同 Alpha 输入法保留重做。');
    await page.getByRole('button', { name: '撤销', exact: true }).click();
    await expect(reading(page).locator('#first')).toHaveText('共同 Alpha 第一处。');
    await expect(hits(page)).toHaveCount(2); await expect(counter(page)).toHaveText('0 / 2');
    const cursor = await page.getByRole('button', { name: '源码光标位置' }).textContent();
    await query(page).focus();
    const prevented = await query(page).evaluate((element, action) => {
      element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      if (action === 'click') {
        document.querySelector<HTMLButtonElement>('.search-navigation button:last-of-type')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        return false;
      }
      const event = new KeyboardEvent('keydown', { key: action, bubbles: true, cancelable: true, isComposing: false });
      element.dispatchEvent(event); return event.defaultPrevented;
    }, action);
    expect(prevented).toBe(false);
    await expect(query(page)).toBeVisible(); await expect(query(page)).toHaveValue('共同');
    await expect(counter(page)).toHaveText('0 / 2'); await expect(next(page)).toBeDisabled();
    await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(cursor!);
    await expect(page.getByRole('button', { name: '重做', exact: true }).locator('.history-count')).toHaveText('1');
    await query(page).dispatchEvent('compositionend'); await expect(next(page)).toBeEnabled();
    await next(page).click(); await expect(counter(page)).toHaveText('1 / 2');
    await query(page).press('Escape'); await expect(query(page)).toHaveCount(0);
    await page.getByRole('button', { name: '重做', exact: true }).click();
    await expect(reading(page).locator('#first')).toHaveText('共同 Alpha 输入法保留重做。');
  });
}

test('bounded search cycles only through the displayed results and source mode still supports invalid XML', async ({ page }) => {
  const long = source.replace('<p id="second">共同 alpha 第二处。</p>', Array.from({ length: 205 }, (_, index) => `<p id="budget-${index}">预算共同 ${index}。</p>`).join('\n'));
  await open(page, long, 200); await expect(hits(page)).toHaveCount(200);
  await previous(page).click(); await expect(counter(page)).toHaveText('200 / 200');
  await expect(reading(page).locator('#budget-198')).toHaveAttribute('data-selected', 'true');
  await next(page).click(); await expect(counter(page)).toHaveText('1 / 200');
  await page.getByLabel('源码模式').check(); await expect(hits(page)).toHaveCount(200); await expect(counter(page)).toHaveText('0 / 200');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(long.replace('</html>', ''));
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible(); await expect(hits(page)).toHaveCount(200);
  await query(page).press('Shift+Enter'); await expect(counter(page)).toHaveText('200 / 200');
  await expect(page.locator('.cm-activeLine')).toContainText('预算共同 198');
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
});

test('busy loading pauses search navigation and failed loading keeps the current result and redo branch', async ({ page }) => {
  await open(page);
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(source.replace('第一处', '临时修改'));
  await expect(reading(page).locator('#first')).toHaveText('共同 Alpha 临时修改。');
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await expect(reading(page).locator('#first')).toHaveText('共同 Alpha 第一处。');
  await expect(hits(page)).toHaveCount(2); await next(page).click(); await expect(counter(page)).toHaveText('1 / 2');
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/latest-test.epub', async route => { await gate; await route.fulfill({ status: 500, body: 'fixture unavailable' }); });
  try {
    const requested = page.waitForRequest(request => request.url().endsWith('/latest-test.epub'));
    await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click(); await requested;
    await expect(next(page)).toBeDisabled(); await next(page).dispatchEvent('click'); await query(page).dispatchEvent('keydown', { key: 'Enter' });
    await expect(counter(page)).toHaveText('1 / 2');
  } finally { release(); }
  await expect(next(page)).toBeEnabled(); await next(page).click(); await expect(counter(page)).toHaveText('2 / 2');
  await expect(page.getByRole('button', { name: '重做', exact: true }).locator('.history-count')).toHaveText('1');
  await page.getByRole('button', { name: '重做', exact: true }).click(); await expect(reading(page).locator('#first')).toHaveText('共同 Alpha 临时修改。');
});
