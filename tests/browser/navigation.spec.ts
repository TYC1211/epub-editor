import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { chapterOne, chapterTwo, createFixture, navigation, paths } from '../fixtures/book';

async function saveReadingScroll(page: Page, position: number) {
  await page.evaluate(scroll => {
    const target = document.querySelector<HTMLIFrameElement>('iframe[title="阅读预览"]')!.contentWindow;
    delete document.documentElement.dataset.readingPositionSaved;
    function reportSavedPosition(event: MessageEvent) {
      if (event.source !== target || event.origin !== 'null' || event.data?.type !== 'position' || event.data.scroll !== scroll) return;
      document.documentElement.dataset.readingPositionSaved = 'true';
      window.removeEventListener('message', reportSavedPosition);
    }
    window.addEventListener('message', reportSavedPosition);
  }, position);
  await page.frameLocator('iframe[title="阅读预览"]').locator('body')
    .evaluate((_, scroll) => window.scrollTo({ top: scroll, behavior: 'instant' }), position);
  await expect(page.locator('html')).toHaveAttribute('data-reading-position-saved', 'true');
}

test('sidebar directory uses an image label to open the target chapter and anchor', async ({ page }) => {
  const imageLabel = navigation.replace('第二章</a>', '<img src="Images/pixel.png" alt="第二章图像目录" /></a>');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'toc.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.nav]: imageLabel })) });
  await page.locator('.sidebar').getByRole('navigation', { name: '书籍目录' }).getByRole('button', { name: '第二章图像目录', exact: true }).click();
  await expect(page.frameLocator('iframe').getByText('第二章的原始文字。', { exact: true })).toBeVisible();
  await expect(page.frameLocator('iframe').locator('[data-selected]')).toHaveText('第二章 · 保留原文');
});

test('book contents isolate a branch with xml:base and keep other chapter links openable', async ({ page }) => {
  const source = navigation.replace(/<ol>.*<\/ol>/, '<ol><li xml:base="Elsewhere/"><span>另有基准</span><ol>' +
    '<li><a href="Text/two.xhtml#second">第二章备用</a></li></ol></li>' +
    '<li><a href="Text/two.xhtml#second">第二章正文</a></li></ol>');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({
    name: 'toc-branch-base.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.nav]: source })),
  });
  const chapter = page.locator('.breadcrumbs strong');
  await expect(chapter).toHaveText(paths.one);
  const sidebar = page.locator('.sidebar').getByRole('navigation', { name: '书籍目录', exact: true });
  const blockedLabel = '第二章备用（使用 xml:base）';
  await expect(sidebar.getByText(blockedLabel, { exact: true })).toBeVisible();
  await expect(sidebar.getByRole('button', { name: '第二章正文', exact: true })).toBeEnabled();

  await page.getByRole('button', { name: '书籍目录', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '书籍目录', exact: true });
  const filter = dialog.getByRole('textbox', { name: '筛选书籍目录标题', exact: true });
  await filter.fill('第二章');
  await expect(dialog.getByText(blockedLabel, { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: /第二章备用/ })).toHaveCount(0);
  await filter.press('ArrowDown');
  await expect(dialog.getByRole('button', { name: '第二章正文', exact: true })).toBeFocused();
  await expect(chapter).toHaveText(paths.one);

  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(chapter).toHaveText(paths.two);
  await expect(page.frameLocator('iframe[title="阅读预览"]').locator('#second')).toHaveAttribute('data-selected', 'true');
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('an unreadable contents target keeps the dialog query, focus and current project until successful navigation', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'toc-read-failure.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.two]: new Uint8Array([0xff]) })) });
  const contents = page.getByRole('button', { name: '书籍目录', exact: true });
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  const source = page.locator('.cm-content');
  const redo = page.getByRole('button', { name: '重做', exact: true });
  await expect(frame.getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await source.focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(chapterOne.replace('原始文字', '目录关闭后仍可重做'));
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(redo).toBeEnabled();
  const editor = (await source.elementHandle())!;
  const before = await source.innerText();

  await contents.click();
  const dialog = page.getByRole('dialog', { name: '书籍目录' });
  const filter = dialog.getByLabel('筛选书籍目录标题', { exact: true });
  const badChapter = dialog.getByRole('button', { name: '第二章', exact: true });
  const failure = `EPUB 文件 ${paths.two} 不是有效的 UTF-8。`;
  await filter.fill('章');
  await badChapter.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('alert')).toHaveText(failure);
  await expect(filter).toHaveValue('章');
  await expect(badChapter).toBeFocused();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  expect(await editor.evaluate(node => node.isConnected)).toBe(true);

  await dialog.getByRole('button', { name: '第一章', exact: true }).press('Enter');
  await expect(dialog).not.toBeVisible();
  await expect(frame.locator('#start')).toHaveAttribute('data-selected', 'true');
  await expect(page.locator('.workspace-footer').getByRole('status')).not.toContainText(failure);
  await expect(redo).toBeEnabled();
  expect(await source.innerText()).toBe(before);
  await redo.click();
  await expect(frame.getByText('第一章的目录关闭后仍可重做。', { exact: true })).toBeVisible();

  await contents.click();
  await expect(dialog.getByText(failure, { exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: '关闭目录', exact: true }).click();
  await page.locator('.sidebar').getByRole('navigation', { name: '书籍目录' })
    .getByRole('button', { name: '第二章', exact: true }).click();
  await expect(page.locator('.workspace-footer').getByRole('status')).toHaveText(failure);
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
});

test('multiline directory and outline labels keep words separate and locate the original heading', async ({ page }) => {
  const heading = '<h1 id="second">Chapter Two<br />The Arrival</h1>';
  const toc = navigation.replace('第二章</a>', 'Chapter Two<br />The Arrival</a>');
  const chapter = chapterTwo.replace('<h1 id="second">第二章 · 保留原文</h1>', heading);
  const fixture = await createFixture({ [paths.nav]: toc, [paths.two]: chapter });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({
    name: 'multiline-headings.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(fixture),
  });
  const directory = page.locator('.sidebar').getByRole('navigation', { name: '书籍目录' });
  const entry = directory.getByRole('button', { name: 'Chapter Two The Arrival', exact: true });
  await expect(entry).toBeVisible();
  await entry.click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);

  const frame = page.frameLocator('iframe[title="阅读预览"]');
  const target = frame.locator('h1#second');
  await expect(target).toHaveAttribute('data-selected', 'true');
  expect(await target.innerText()).toBe('Chapter Two\nThe Arrival');
  await page.getByRole('button', { name: '章节大纲', exact: true }).click();
  const outline = page.getByRole('region', { name: '当前章节大纲' });
  await outline.getByRole('button', { name: 'H1 Chapter Two The Arrival', exact: true }).click();
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${heading.length} UTF-16 · 1 行`);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: '源码备份', exact: true }).click(),
  ]);
  expect(await readFile((await download.path())!, 'utf8')).toBe(chapter);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('keyboard navigation tabs between book links and opens the selected chapter', async ({ page }) => {
  const firstLinks = '<p><a href="#start">回到本章标题</a></p><p><a href="https://example.invalid/">外部链接占位</a></p>';
  const chapter = chapterOne.replace('<p><a href="two.xhtml#second">', `${firstLinks}<p><a href="two.xhtml#second">`);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'keyboard-book-links.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: chapter })) });
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  const first = frame.getByRole('link', { name: '回到本章标题', exact: true });
  const next = frame.getByRole('link', { name: '前往第二章', exact: true });
  for (const link of [first, next]) {
    await expect(link).toHaveAttribute('tabindex', '0');
    expect(await link.getAttribute('href')).toBeNull();
  }
  const external = frame.getByText('外部链接占位', { exact: true });
  await expect(external).toBeVisible();
  expect(await external.getAttribute('tabindex')).toBeNull();
  expect(await external.getAttribute('href')).toBeNull();
  await expect(frame.getByRole('link', { name: '外部链接占位', exact: true })).toHaveCount(0);

  const applicationUrl = page.url();
  await first.focus();
  await expect(first).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(next).toBeFocused();
  await expect(next).toHaveCSS('outline-style', 'solid');
  await expect(next).toHaveCSS('outline-width', '2px');
  expect(await next.evaluate(element => [
    { key: ' ' }, { key: 'Enter', shiftKey: true }, { key: 'Enter', repeat: true }, { key: 'Enter', isComposing: true },
  ].every(init => element.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }))))).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
  await expect(frame.locator('h1#second')).toHaveAttribute('data-selected', 'true');
  await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page).toHaveURL(applicationUrl);
});

test('keyboard navigation continues after an anchor in the destination chapter', async ({ page }) => {
  const heading = '<h1 id="second">第二章 · 保留原文</h1>';
  const chapter = chapterTwo.replace('<body>', '<body><p><a href="#second">目标之前的链接</a></p>')
    .replace(heading, `${'<p>跳转之前的正文。</p>'.repeat(55)}${heading}<p><a href="one.xhtml#start">目标之后的链接</a></p>`);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({
    name: 'keyboard-cross-chapter.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.two]: chapter })),
  });
  const iframe = page.locator('iframe[title="阅读预览"]');
  const frame = iframe.contentFrame();
  const jump = frame.getByRole('link', { name: '前往第二章', exact: true });
  await expect(jump).toBeVisible();
  await expect(iframe).toHaveAttribute('aria-busy', 'false');
  await jump.focus();
  await expect(jump).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
  const target = frame.locator('h1#second');
  await expect(target).toHaveAttribute('data-selected', 'true');
  await expect(target).toBeInViewport();
  await expect(iframe).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(frame.getByRole('link', { name: '目标之后的链接', exact: true })).toBeFocused();
  await expect(target).not.toHaveAttribute('tabindex');
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${heading.length} UTF-16 · 1 行`);
  await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();

  await page.getByRole('button', { name: '上一章', exact: true }).click();
  await jump.click();
  await expect(target).toHaveAttribute('data-selected', 'true');
  await expect(target).toBeInViewport();
  await expect(target).not.toBeFocused();
});

for (const content of ['paragraph', 'table', 'list'] as const) {
  test(`keyboard navigation continues from the saved position of a chapter link without a fragment (${content})`, async ({ page }) => {
    const nextLink = '<a href="one.xhtml#start">当前位置之后的链接</a>';
    const resumedContent = {
      paragraph: `${'<p>恢复位置前的正文。</p>'.repeat(50)}<p id="resume-reading">从这里接着读</p><p>${nextLink}</p>${'<p>后续正文。</p>'.repeat(20)}`,
      table: `<table><tbody>${'<tr><td>恢复位置前的表格行。</td></tr>'.repeat(50)}` +
        `<tr><td id="resume-reading">从这里接着读 ${nextLink}</td></tr>${'<tr><td>后续表格行。</td></tr>'.repeat(20)}</tbody></table>`,
      list: `<ol>${'<li>恢复位置前的列表项。</li>'.repeat(50)}<li id="resume-reading">从这里接着读 ${nextLink}</li>${'<li>后续列表项。</li>'.repeat(20)}</ol>`,
    }[content];
    const chapter = chapterTwo.replace('</body>', `${resumedContent}<p><a href="one.xhtml#start">后面的链接</a></p></body>`);
    const origin = chapterOne.replace('two.xhtml#second', 'two.xhtml');
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'keyboard-resume-chapter.epub', mimeType: 'application/epub+zip',
      buffer: Buffer.from(await createFixture({ [paths.one]: origin, [paths.two]: chapter })) });
    const iframe = page.locator('iframe[title="阅读预览"]');
    const frame = iframe.contentFrame();
    const opened = page.locator('.breadcrumbs strong');
    const marker = frame.locator('#resume-reading');
    const jump = frame.getByRole('link', { name: '前往第二章', exact: true });
    await expect(iframe).toHaveAttribute('aria-busy', 'false');
    await jump.focus();
    await page.keyboard.press('Enter');
    await expect(opened).toHaveText(paths.two);
    await expect(iframe).toHaveAttribute('aria-busy', 'false');
    await expect(iframe).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(frame.getByRole('link', { name: '返回第一章', exact: true })).toBeFocused();
    const savedScroll = await marker.evaluate(element => Math.round(element.getBoundingClientRect().top + window.scrollY));
    expect(savedScroll).toBeGreaterThan(1000);
    await saveReadingScroll(page, savedScroll);

    await page.locator(`.book-files button[title="${paths.one}"]`).click();
    await expect(opened).toHaveText(paths.one);
    await expect(iframe).toHaveAttribute('aria-busy', 'false');
    await jump.focus();
    await expect(jump).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(opened).toHaveText(paths.two);
    await expect(iframe).toHaveAttribute('aria-busy', 'false');
    const scroll = () => marker.evaluate(() => Math.round(window.scrollY));
    await expect.poll(scroll).toBe(savedScroll);
    await expect(iframe).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(frame.getByRole('link', { name: '当前位置之后的链接', exact: true })).toBeFocused();
    await expect.poll(scroll).toBe(savedScroll);
    await expect(frame.locator('[data-selected]')).toHaveCount(0);
    await expect(marker).not.toHaveAttribute('tabindex');
    await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText('未选择源码');
    await expect(page.locator('.modified')).toHaveCount(0);
  });
}

for (const anchor of [true, false]) {
  test(`a pending destination chapter does not take back focus from the toolbar (${anchor ? 'anchor' : 'saved position'})`, async ({ page }) => {
    await page.addInitScript(destination => {
      if (window !== window.parent) return;
      const state = window as Window & { holdChapterPositions?: boolean; chapterPositions?: unknown[] };
      state.chapterPositions = [];
      window.addEventListener('message', event => {
        if (!state.holdChapterPositions || event.origin !== 'null' || event.data?.type !== 'position' ||
          document.querySelector('.breadcrumbs strong')?.textContent !== destination) return;
        const frame = document.querySelector<HTMLIFrameElement>('iframe[title="阅读预览"]');
        if (!frame || event.source !== frame.contentWindow) return;
        event.stopImmediatePropagation();
        state.chapterPositions!.push(event.data);
      }, true);
    }, paths.two);
    const chapter = chapterTwo.replace('<body>', `<body>${'<p>定位前的正文。</p>'.repeat(55)}`);
    const origin = anchor ? chapterOne : chapterOne.replace('two.xhtml#second', 'two.xhtml');
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'keyboard-cross-chapter-delayed.epub', mimeType: 'application/epub+zip',
      buffer: Buffer.from(await createFixture({ [paths.one]: origin, [paths.two]: chapter })) });
    const iframe = page.locator('iframe[title="阅读预览"]');
    const frame = iframe.contentFrame();
    const opened = page.locator('.breadcrumbs strong');
    const savedScroll = 850;
    if (!anchor) {
      await page.locator(`.book-files button[title="${paths.two}"]`).click();
      await expect(opened).toHaveText(paths.two);
      await expect(iframe).toHaveAttribute('aria-busy', 'false');
      await saveReadingScroll(page, savedScroll);
      await page.locator(`.book-files button[title="${paths.one}"]`).click();
      await expect(opened).toHaveText(paths.one);
    }
    await expect(iframe).toHaveAttribute('aria-busy', 'false');
    const jump = frame.getByRole('link', { name: '前往第二章', exact: true });
    await jump.focus();
    await page.evaluate(() => { (window as Window & { holdChapterPositions?: boolean }).holdChapterPositions = true; });
    await page.keyboard.press('Enter');
    await expect(opened).toHaveText(paths.two);
    await expect(page.getByRole('heading', { name: '阅读视图', exact: true })).toBeFocused();
    await expect.poll(() => page.evaluate(() => (window as Window & { chapterPositions?: unknown[] }).chapterPositions!.length)).toBeGreaterThan(0);
    await expect(iframe).toHaveAttribute('aria-busy', 'true');

    const outline = page.getByRole('button', { name: '章节大纲', exact: true });
    await outline.focus();
    const positions = await page.evaluate(() => {
      const state = window as Window & { holdChapterPositions?: boolean; chapterPositions?: unknown[] };
      state.holdChapterPositions = false;
      return state.chapterPositions!;
    });
    await frame.locator('body').evaluate((_, messages) => {
      for (const message of messages) window.parent.postMessage(message, '*');
    }, positions);
    await expect(iframe).toHaveAttribute('aria-busy', 'false');
    const target = frame.locator('#second');
    if (anchor) {
      await expect(target).toHaveAttribute('data-selected', 'true');
      await expect(target).toBeInViewport();
    } else {
      await expect.poll(() => target.evaluate(() => Math.round(window.scrollY))).toBe(savedScroll);
      await expect(frame.locator('[data-selected]')).toHaveCount(0);
    }
    await expect(outline).toBeFocused();
    await expect(target).not.toHaveAttribute('tabindex');
  });
}

test('keyboard navigation continues from a same-chapter anchor destination', async ({ page }) => {
  const heading = '<h2 id="destination">跳转目标</h2>';
  const chapter = chapterOne.replace('</h1>', '</h1><p><a href="#destination">跳到远处</a></p>')
    .replace('</body>', `${'<p>中间正文。</p>'.repeat(60)}${heading}<p><a href="#start">继续阅读链接</a></p></body>`);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'keyboard-same-chapter.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: chapter })) });
  const iframe = page.locator('iframe[title="阅读预览"]');
  const frame = iframe.contentFrame();
  const jump = frame.getByRole('link', { name: '跳到远处', exact: true });
  const headingTarget = frame.locator('#destination');
  const following = frame.getByRole('link', { name: '继续阅读链接', exact: true });
  await expect(jump).toBeVisible();
  await expect(iframe).toHaveAttribute('aria-busy', 'false');
  await expect(headingTarget).not.toBeInViewport();

  await jump.focus();
  await expect(jump).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(headingTarget).toBeInViewport();
  await expect(headingTarget).toHaveAttribute('data-selected', 'true');
  await page.keyboard.press('Tab');
  await expect(following).toBeFocused();
  await expect(headingTarget).not.toHaveAttribute('tabindex');
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${heading.length} UTF-16 · 1 行`);

  await jump.click();
  await expect(headingTarget).toBeInViewport();
  await expect(headingTarget).not.toBeFocused();
  await expect(headingTarget).not.toHaveAttribute('tabindex');
  await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
});

test('a delayed chapter link leaves focus where the reader moved it', async ({ page }) => {
  await page.addInitScript(() => {
    if (window !== window.parent) return;
    function holdNavigation(event: MessageEvent) {
      const frame = document.querySelector<HTMLIFrameElement>('iframe[title="阅读预览"]');
      if (!frame || event.source !== frame.contentWindow || event.origin !== 'null' ||
        event.data?.type !== 'navigate' || event.data.href !== '#delayed-destination') return;
      window.removeEventListener('message', holdNavigation, true);
      event.stopImmediatePropagation();
      (window as Window & { heldChapterNavigation?: unknown }).heldChapterNavigation = event.data;
      document.documentElement.dataset.navigationHeld = 'true';
    }
    window.addEventListener('message', holdNavigation, true);
  });
  const chapter = chapterOne.replace('two.xhtml#second">前往第二章', '#delayed-destination">跳到本章末尾')
    .replace('</body>', `${'<p>中间正文。</p>'.repeat(60)}<h2 id="delayed-destination">本章末尾</h2></body>`);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'keyboard-delayed.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: chapter })) });
  const iframe = page.locator('iframe[title="阅读预览"]');
  const frame = iframe.contentFrame();
  const link = frame.getByRole('link', { name: '跳到本章末尾', exact: true });
  await expect(link).toBeVisible();
  await expect(iframe).toHaveAttribute('aria-busy', 'false');
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-navigation-held', 'true');
  const outline = page.getByRole('button', { name: '章节大纲', exact: true });
  await outline.focus();
  await expect(outline).toBeFocused();
  const held = await page.evaluate(() => (window as Window & { heldChapterNavigation?: unknown }).heldChapterNavigation);
  // Use the current frame's native transport to preserve the opaque origin and source.
  await frame.locator('body').evaluate((_, message) => window.parent.postMessage(message, '*'), held);
  const heading = frame.locator('#delayed-destination');
  await expect(heading).toHaveAttribute('data-selected', 'true');
  await expect(heading).toBeInViewport();
  await expect(heading).not.toHaveAttribute('tabindex');
  await expect(outline).toBeFocused();
});

test('an accepted xml:id link scrolls to and selects its offscreen chapter target', async ({ page }) => {
  const padding = '<p>目标前的正文。</p>'.repeat(40);
  const destination = chapterTwo.replace('<body>', `<body>${padding}`).replace('id="second"', 'xml:id="second"');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'xml-id-link.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.two]: destination })) });
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  const link = frame.getByText('前往第二章', { exact: true });
  await expect(link).toBeVisible();
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  await expect(page.locator('.check-title')).toContainText('基础检查通过（不代替 EPUBCheck）');
  await page.getByRole('button', { name: '关闭检查', exact: true }).click();

  const applicationUrl = page.url();
  await link.click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
  const target = frame.getByRole('heading', { name: '第二章 · 保留原文', exact: true });
  await expect(target).toBeVisible();
  expect(await target.evaluate(element => element.getBoundingClientRect().top + window.scrollY > window.innerHeight)).toBe(true);
  await expect.poll(() => target.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect.poll(() => target.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= window.innerHeight;
  })).toBe(true);
  await expect(target).toHaveAttribute('data-selected', 'true');
  await expect(page.locator('.cm-content')).toContainText('xml:id="second"');
  await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page).toHaveURL(applicationUrl);
});

test('chapter links reveal literal CDATA text and locate its original XHTML', async ({ page }) => {
  const literal = '<strong id="literal-example">甲 & 乙😀</strong> &amp;';
  const paragraph = `<p id="literal"><![CDATA[${literal}]]></p>`;
  const destination = chapterTwo.replace('第二章的原始文字。', '文字<![CDATA[<注>]]><!--注释-->之后')
    .replace('</body>', `${'<p>引用之前的正文。</p>'.repeat(40)}\n${paragraph}\n</body>`)
    .replaceAll('\n', '\r\n');
  const origin = chapterOne.replace('two.xhtml#second', 'two.xhtml#literal');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'cdata-anchor.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: origin, [paths.two]: destination })) });
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  const applicationUrl = page.url();
  await frame.getByRole('link', { name: '前往第二章', exact: true }).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
  const target = frame.locator('p#literal');
  await expect(target).toHaveText(literal);
  await expect(frame.getByText('文字<注>之后', { exact: true })).toHaveCount(1);
  await expect(frame.locator('#literal-example')).toHaveCount(0);
  await expect(target).toHaveAttribute('data-selected', 'true');
  await expect.poll(() => target.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return window.scrollY > 0 && rect.top >= 0 && rect.bottom <= window.innerHeight;
  })).toBe(true);
  await page.getByRole('button', { name: '在代码中编辑', exact: true }).click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${paragraph.length} UTF-16 · 1 行`);
  await expect(page).toHaveURL(applicationUrl);

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '导出 EPUB', exact: true }).click()]);
  const exported = await JSZip.loadAsync(await readFile((await download.path())!));
  expect(await exported.file(paths.two)!.async('uint8array')).toEqual(new TextEncoder().encode(destination));

  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'cdata.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(destination) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('cdata.xhtml');
  await expect(target).toHaveText(literal);
  await expect(frame.locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(frame.locator('#literal-example')).toHaveCount(0);
  const [backup] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  expect(await readFile((await backup.path())!, 'utf8')).toBe(destination);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('internal navigation renders and locates an anchor inside main', async ({ page }) => {
  const padding = '<p>标题前的正文。</p>'.repeat(40);
  const chapter = chapterTwo.replace('<body>', `<body><main id="chapter-main">${padding}`).replace('</body>', '</main></body>');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'main-link.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.two]: chapter })) });
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  const applicationUrl = page.url();
  await frame.getByText('前往第二章', { exact: true }).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
  await expect(page.locator('.cm-content')).toContainText('<main id="chapter-main">');
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
  const main = frame.locator('main#chapter-main');
  await expect(main).toBeVisible();
  await expect(main.getByText('第二章的原始文字。', { exact: true })).toBeVisible();
  const target = main.locator('h1#second');
  await expect(target).toHaveText('第二章 · 保留原文');
  expect(await target.evaluate(element => element.getBoundingClientRect().top + window.scrollY > window.innerHeight)).toBe(true);
  await expect.poll(() => target.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return window.scrollY > 0 && rect.top >= 0 && rect.bottom <= window.innerHeight;
  })).toBe(true);
  await expect(target).toHaveAttribute('data-selected', 'true');
  await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page).toHaveURL(applicationUrl);
});

test('footnote links reveal an offscreen EPUB aside and return to the reference', async ({ page }) => {
  const referenceMarkup = '<p>正文引用<a id="note-ref" epub:type="noteref" href="#note-1">脚注一</a>。</p>';
  const noteMarkup = '<aside epub:type="footnote" id="note-1"><p>脚注一的说明。</p><p><a href="#note-ref">返回正文引用</a></p></aside>';
  const chapter = chapterOne.replace('</h1>', `</h1>${referenceMarkup}`)
    .replace('</body>', `${'<p>脚注之前的正文。</p>'.repeat(45)}${noteMarkup}</body>`);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'footnote-backlink.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: chapter })) });
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  await expect(frame.locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  await expect(page.locator('.check-title')).toContainText('基础检查通过（不代替 EPUBCheck）');
  await page.getByRole('button', { name: '关闭检查', exact: true }).click();

  const applicationUrl = page.url();
  const reference = frame.getByRole('link', { name: '脚注一', exact: true });
  await reference.click();
  const note = frame.locator('aside#note-1');
  await expect(note.getByText('脚注一的说明。', { exact: true })).toBeVisible();
  await expect.poll(() => note.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return window.scrollY > 1000 && rect.top >= 0 && rect.bottom <= window.innerHeight;
  })).toBe(true);
  await expect(note).toHaveAttribute('data-selected', 'true');

  const back = note.getByRole('link', { name: '返回正文引用', exact: true });
  await back.focus();
  await page.keyboard.press('Enter');
  await expect(reference).toHaveAttribute('data-selected', 'true');
  await expect(reference).toBeFocused();
  await expect(reference).toHaveAttribute('tabindex', '0');
  await expect.poll(() => reference.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return window.scrollY < 1000 && rect.top >= 0 && rect.bottom <= window.innerHeight;
  })).toBe(true);
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page).toHaveURL(applicationUrl);
  const [backup] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  expect(await readFile((await backup.path())!, 'utf8')).toBe(chapter);
});

test('same-chapter root and body anchors return to the start of the preview', async ({ page }) => {
  const rootId = '本章首页', bodyId = 'chapter-body';
  const links = [
    { href: `#${encodeURIComponent(rootId)}`, label: '返回文档开头' },
    { href: `#${bodyId}`, label: '返回正文开头' },
  ];
  const ending = '<p>章节正文。</p>'.repeat(60) + links.map(({ href, label }) => `<p><a href="${href}">${label}</a></p>`).join('');
  const chapter = chapterOne.replace('<html ', `<html xml:id="${rootId}" `)
    .replace('<body>', `<body id="${bodyId}">`).replace('</body>', `${ending}</body>`);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'chapter-start-links.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: chapter })) });
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  await expect(frame.locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  await expect(page.locator('.check-title')).toContainText('基础检查通过（不代替 EPUBCheck）');
  await page.getByRole('button', { name: '关闭检查', exact: true }).click();

  const applicationUrl = page.url();
  const heading = frame.locator('h1#start');
  const firstLink = frame.getByRole('link', { name: '前往第二章', exact: true });
  await heading.click();
  await expect(heading).toHaveAttribute('data-selected', 'true');
  const scroll = () => frame.locator('body').evaluate(() => window.scrollY);
  const soft = expect.configure({ soft: true });
  for (const { label } of links) {
    const link = frame.getByText(label, { exact: true });
    await link.scrollIntoViewIfNeeded();
    await expect.poll(scroll).toBeGreaterThan(1000);
    await link.click();
    await soft.poll(scroll, { message: `${label}应将阅读预览滚回章首` }).toBe(0);
    await expect(heading).toHaveAttribute('data-selected', 'true');
    await link.scrollIntoViewIfNeeded();
    await link.focus();
    await expect.poll(scroll).toBeGreaterThan(1000);
    await page.keyboard.press('Enter');
    await expect.poll(scroll).toBe(0);
    await page.keyboard.press('Tab');
    await expect(firstLink).toBeFocused();
    await expect(heading).toHaveAttribute('data-selected', 'true');
  }
  expect(await frame.locator('html').getAttribute('id')).toBe(rootId);
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await expect(page.locator('.cm-content')).toContainText(`xml:id="${rootId}"`);
  await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page).toHaveURL(applicationUrl);
});

test('explicit empty fragments return to chapter start while ordinary switches restore position', async ({ page }) => {
  const padding = '<p>章节正文。</p>'.repeat(60);
  const links = '<p><a href="#">回到本章章首</a></p><p><a href="two.xhtml">普通打开第二章</a></p>'
    + '<p><a href="two.xhtml#">从章首打开第二章</a></p>';
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'empty-fragment.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({
      [paths.one]: chapterOne.replace('</body>', `${padding}${links}</body>`),
      [paths.two]: chapterTwo.replace('</body>', `${padding}</body>`),
    })) });
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  const scroll = () => frame.locator('body').evaluate(() => window.scrollY);
  async function waitForChapter(path: string) {
    await expect(page.locator('.breadcrumbs strong')).toHaveText(path);
    await expect(frame.locator('html')).toHaveAttribute('data-preview-ready', 'true');
  }
  async function openFromSidebar(path: string) {
    await page.locator(`.book-files button[title="${path}"]`).click();
    await waitForChapter(path);
  }

  await waitForChapter(paths.one);
  const applicationUrl = page.url();
  const localLink = frame.getByRole('link', { name: '回到本章章首', exact: true });
  await localLink.scrollIntoViewIfNeeded();
  await expect.poll(scroll).toBeGreaterThan(1000);
  await localLink.click();
  const soft = expect.configure({ soft: true });
  await soft.poll(scroll, { message: 'href="#" 应滚回本章章首' }).toBe(0);
  await localLink.scrollIntoViewIfNeeded();
  await localLink.focus();
  await expect.poll(scroll).toBeGreaterThan(1000);
  await page.keyboard.press('Enter');
  await expect.poll(scroll).toBe(0);
  await page.keyboard.press('Tab');
  await expect(frame.getByRole('link', { name: '前往第二章', exact: true })).toBeFocused();

  await openFromSidebar(paths.two);
  const savedScroll = 850;
  await saveReadingScroll(page, savedScroll);

  await openFromSidebar(paths.one);
  await frame.getByRole('link', { name: '普通打开第二章', exact: true }).click();
  await waitForChapter(paths.two);
  await expect.poll(scroll).toBe(savedScroll);
  await openFromSidebar(paths.one);
  await frame.getByRole('link', { name: '普通打开第二章', exact: true }).focus();
  await page.keyboard.press('Enter');
  await waitForChapter(paths.two);
  await expect.poll(scroll).toBe(savedScroll);
  await expect(page.locator('iframe[title="阅读预览"]')).toBeFocused();
  await openFromSidebar(paths.one);
  const chapterStart = frame.getByRole('link', { name: '从章首打开第二章', exact: true });
  await chapterStart.click();
  await waitForChapter(paths.two);
  await soft.poll(scroll, { message: 'href="two.xhtml#" 应从第二章章首打开' }).toBe(0);
  await openFromSidebar(paths.one);
  await chapterStart.focus();
  await page.keyboard.press('Enter');
  await waitForChapter(paths.two);
  await expect.poll(scroll).toBe(0);
  await expect(page.locator('iframe[title="阅读预览"]')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(frame.getByRole('link', { name: '返回第一章', exact: true })).toBeFocused();
  await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page).toHaveURL(applicationUrl);
});

test('mobile directory uses ruby base labels and jumps without changing the book', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/');
  const nested = navigation.replace('<li><a href="Text/one.xhtml#start">第一章</a></li>', '<li><span>第一<ruby>部<rt>ぶ</rt></ruby></span><ol><li><a href="Text/one.xhtml#start">第一章</a></li></ol></li>')
    .replace('第二章</a>', '第二<ruby><rb>章</rb><rtc><rt>zhāng</rt></rtc><rtc>chapter</rtc></ruby></a>');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'toc.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.nav]: nested })) });
  await expect(page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '书籍目录', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '书籍目录' });
  await expect(dialog.getByText('第一部', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: '第二章', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.frameLocator('iframe').getByText('第二章的原始文字。', { exact: true })).toBeVisible();
  await expect(page.locator('.modified')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('EPUB chapter links reach a header heading and retain footer text', async ({ page }) => {
  const title = '<h1 id="second">第二章 · 保留原文</h1>';
  const header = `<header id="chapter-header"><hgroup>${title}<p>第二章的附属标题。</p></hgroup></header>`;
  const footer = '<footer id="chapter-footer"><p>第二章的页脚文字。</p></footer>';
  const source = chapterTwo.replace(title, `${header}<p id="batch-edit">章节页眉和页脚原文😀</p>`)
    .replace('</body>', `${footer}</body>`).replaceAll('\n', '\r\n');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'preview-landmarks.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.two]: source })) });
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  const applicationUrl = page.url();
  await frame.getByRole('link', { name: '前往第二章', exact: true }).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
  await expect(frame.locator('#batch-edit')).toHaveText('章节页眉和页脚原文😀');
  await expect(frame.locator('html')).toHaveAttribute('data-preview-ready', 'true');
  const heading = frame.locator('header#chapter-header hgroup h1#second');
  await expect(heading).toHaveText('第二章 · 保留原文');
  await expect(heading).toHaveAttribute('data-selected', 'true');
  await expect(heading).toBeInViewport();
  await expect(frame.locator('header#chapter-header hgroup').getByText('第二章的附属标题。', { exact: true })).toBeVisible();
  await expect(frame.locator('footer#chapter-footer').getByText('第二章的页脚文字。', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(applicationUrl);
  await expect(page.locator('.modified')).toHaveCount(0);

  const [backup] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  expect(await readFile((await backup.path())!, 'utf8')).toBe(source);
});
