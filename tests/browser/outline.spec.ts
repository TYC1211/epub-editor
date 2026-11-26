import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { chapterOne, createFixture, paths } from '../fixtures/book';

for (const layout of ['desktop', 'narrow'] as const) {
  test(`closing the chapter outline returns focus to its opener (${layout})`, async ({ page }) => {
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
    const opener = page.getByRole('button', { name: '章节大纲', exact: true });
    const outline = page.getByRole('region', { name: '当前章节大纲' });
    const close = outline.getByRole('button', { name: '关闭大纲', exact: true });
    const entry = outline.getByRole('button', { name: 'H2 慢一点，更可靠', exact: true });

    await opener.focus();
    await page.keyboard.press('Enter');
    await expect(opener).toHaveAttribute('aria-expanded', 'true');
    await expect(opener).toHaveAttribute('aria-controls', (await outline.getAttribute('id'))!);
    await close.focus();
    await expect(close).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(outline).toHaveCount(0);
    await expect(opener).toHaveAttribute('aria-expanded', 'false');
    await expect(opener).toBeFocused();

    await page.keyboard.press('Enter');
    await entry.focus();
    await page.keyboard.press('Enter');
    await expect(entry).toHaveAttribute('aria-current', 'location');
    const selected = page.frameLocator('iframe[title="阅读预览"]').locator('[data-selected]');
    await expect(selected).toHaveText('慢一点，更可靠');
    const selection = page.getByLabel('源码选区统计', { exact: true });
    const selectedSource = await selection.textContent();
    await page.keyboard.press('Escape');
    await expect(outline).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect(selected).toHaveText('慢一点，更可靠');
    await expect(selection).toHaveText(selectedSource!);

    await page.keyboard.press('Enter');
    await expect(entry).toHaveAttribute('aria-current', 'location');
    await page.keyboard.press('Escape');
    await expect(outline).toHaveCount(0);
    await expect(opener).toBeFocused();

    await page.keyboard.press('Enter');
    await close.click();
    await expect(outline).toHaveCount(0);
    await expect(opener).toBeFocused();
    if (layout === 'narrow') await page.getByRole('button', { name: '代码', exact: true }).click();
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
    await expect(page.locator('.modified')).toHaveCount(0);
  });
}

test('outline Escape is local and closing during source composition keeps editor focus', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  const opener = page.getByRole('button', { name: '章节大纲', exact: true });
  await opener.click();
  const outline = page.getByRole('region', { name: '当前章节大纲' });
  const entry = outline.getByRole('button', { name: 'H2 慢一点，更可靠', exact: true });
  await entry.focus();
  expect(await entry.evaluate(element => [
    { isComposing: true }, { repeat: true }, { altKey: true }, { ctrlKey: true }, { shiftKey: true },
  ].every(init => element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...init }))))).toBe(true);
  await expect(outline).toBeVisible();
  await expect(entry).toBeFocused();

  const source = page.locator('.cm-content');
  await source.focus();
  await page.keyboard.press('Escape');
  await expect(outline).toBeVisible();
  await expect(source).toBeFocused();
  const cursor = page.getByRole('button', { name: '源码光标位置' });
  const before = await cursor.textContent();
  const close = outline.getByRole('button', { name: '关闭大纲', exact: true });
  await close.evaluate(button => {
    document.querySelector('.cm-content')!.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
  await expect(outline).toHaveCount(0);
  await expect(source).toBeFocused();
  await expect(cursor).toHaveText(before!);
  await source.dispatchEvent('compositionend');

  await opener.click();
  await close.click();
  await expect(opener).toBeFocused();
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('chapter outline locates headings and updates after heading text changes', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '章节大纲', exact: true }).click();
  const outline = page.getByRole('region', { name: '当前章节大纲' });
  await expect(outline.locator('li')).toHaveCount(3);
  await outline.getByRole('button', { name: 'H2 慢一点，更可靠', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('[data-selected]')).toHaveText('慢一点，更可靠');
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await expect(outline.getByRole('button', { name: 'H1 在文字之间', exact: true })).toBeDisabled();
  await page.getByLabel('编辑段落文字').fill('修改后的标题');
  await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await expect(outline.getByRole('button', { name: 'H2 修改后的标题', exact: true })).toBeEnabled();
});

test('activating the selected outline heading returns to it after manual scrolling', async ({ page }) => {
  const heading = '<h2 id="outline-target">回到这一节</h2>';
  const source = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>大纲定位</title></head><body>${heading}${'<p>章节正文。</p>'.repeat(70)}</body></html>`;
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({
    name: 'outline-repeat.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source),
  });
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  const target = frame.locator('#outline-target');
  await expect(target).toBeVisible();
  await page.getByRole('button', { name: '章节大纲', exact: true }).click();
  const entry = page.getByRole('region', { name: '当前章节大纲' })
    .getByRole('button', { name: 'H2 回到这一节', exact: true });
  await entry.click();
  await expect(entry).toHaveAttribute('aria-current', 'location');
  await expect(target).toHaveAttribute('data-selected', 'true');
  await expect(target).toBeInViewport();

  for (const activation of ['mouse', 'keyboard'] as const) {
    await frame.locator('body').evaluate(() => window.scrollTo({ top: 1500, behavior: 'instant' }));
    await expect(target).not.toBeInViewport();
    await expect(entry).toHaveAttribute('aria-current', 'location');
    if (activation === 'mouse') await entry.click();
    else await entry.press('Enter');
    await expect(target).toBeInViewport();
    await expect(target).toHaveAttribute('data-selected', 'true');
  }
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${heading.length} UTF-16 · 1 行`);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await expect(page.locator('.modified')).toHaveCount(0);
});

for (const layout of ['desktop', 'narrow'] as const) {
  test(`a long chapter outline reveals the current heading within its list (${layout})`, async ({ page }) => {
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    const headings = Array.from({ length: 60 }, (_, index) => `<h2 id="section-${index + 1}">第 ${index + 1} 节</h2>\n<p>本节正文。</p>`).join('\n');
    const source = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>长章节大纲</title></head><body>\n${headings}\n</body></html>`;
    await page.goto('/');
    await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'long-outline.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
    const iframe = page.locator('iframe[title="阅读预览"]');
    const frame = iframe.contentFrame();
    const chapter = page.locator('.breadcrumbs strong');
    await expect(chapter).toHaveText('long-outline.xhtml');
    await expect(iframe).toHaveAttribute('aria-busy', 'false');
    const firstTarget = frame.locator('#section-45');
    await firstTarget.click();
    await expect(firstTarget).toHaveAttribute('data-selected', 'true');
    const readingScroll = () => frame.locator('body').evaluate(() => Math.round(window.scrollY));
    await frame.locator('body').evaluate(() => window.scrollTo({ top: 850, behavior: 'instant' }));
    await expect.poll(readingScroll).toBe(850);
    const sourceScroll = () => page.locator('.cm-scroller').evaluate(element => Math.round(element.scrollTop));
    if (layout === 'desktop') await expect.poll(sourceScroll).toBeGreaterThan(0);
    const previousSourceScroll = await sourceScroll();

    const opener = page.getByRole('button', { name: '章节大纲', exact: true });
    await opener.focus();
    await page.keyboard.press('Enter');
    const outline = page.getByRole('region', { name: '当前章节大纲' });
    const headingsList = outline.locator('ol');
    const close = outline.getByRole('button', { name: '关闭大纲', exact: true });
    const first = outline.getByRole('button', { name: 'H2 第 45 节', exact: true });
    await expect(first).toHaveAttribute('aria-current', 'location');
    await expect(first).toBeInViewport({ ratio: 0.95 });
    await expect(close).toBeInViewport({ ratio: 0.95 });
    await expect(opener).toBeFocused();
    await expect.poll(readingScroll).toBe(850);
    await expect.poll(sourceScroll).toBe(previousSourceScroll);

    await headingsList.evaluate(element => { element.scrollTop = 0; });
    await expect(first).not.toBeInViewport();
    await page.getByLabel('阅读缩放').selectOption('110');
    await expect(frame.locator('html')).toHaveCSS('zoom', '1.1');
    await firstTarget.click();
    await expect(first).toHaveAttribute('aria-current', 'location');
    await expect(first).not.toBeInViewport();
    expect(await headingsList.evaluate(element => element.scrollTop)).toBe(0);

    const finalTarget = frame.locator('#section-54');
    await finalTarget.click();
    await expect(finalTarget).toHaveAttribute('data-selected', 'true');
    const final = outline.getByRole('button', { name: 'H2 第 54 节', exact: true });
    await expect(final).toHaveAttribute('aria-current', 'location');
    await expect(final).toBeInViewport({ ratio: 0.95 });
    await expect(close).toBeInViewport({ ratio: 0.95 });
    await expect(final).not.toBeFocused();
    await expect(page.locator('.modified')).toHaveCount(0);
  });
}

for (const layout of ['desktop', 'narrow'] as const) {
  test(`a paginated outline follows a new reading selection without overriding manual paging (${layout})`, async ({ page }) => {
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    const headings = Array.from({ length: 1006 }, (_, index) => `<h2 id="paged-${index + 2}">共同 第 ${index + 2} 节</h2>`).join('\n');
    const source = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>分页大纲</title></head><body>\n<h2>引言</h2>\n${headings}\n<h2 id="appendix">补遗</h2>\n</body></html>`;
    await page.goto('/');
    await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'paged-outline.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
    const frame = page.frameLocator('iframe[title="阅读预览"]');
    const firstTarget = frame.locator('#paged-1007');
    const selection = page.getByLabel('源码选区统计', { exact: true });
    await firstTarget.click();
    await expect(firstTarget).toHaveAttribute('data-selected', 'true');
    const originalSelection = await selection.textContent();
    const readingScroll = () => frame.locator('body').evaluate(() => Math.round(window.scrollY));
    const sourceScroll = () => page.locator('.cm-scroller').evaluate(element => Math.round(element.scrollTop));
    await frame.locator('body').evaluate(() => window.scrollTo({ top: 850, behavior: 'instant' }));
    await expect.poll(readingScroll).toBe(850);
    const originalSourceScroll = await sourceScroll();

    const opener = page.getByRole('button', { name: '章节大纲', exact: true });
    await opener.press('Enter');
    const outline = page.getByRole('region', { name: '当前章节大纲' });
    const previous = outline.getByRole('button', { name: '上一页', exact: true });
    const filter = outline.getByRole('textbox', { name: '筛选章节标题', exact: true });
    const current = outline.locator('ol button[aria-current="location"]');
    await expect(outline.getByText('第 1001–1008 项，共 1008 项', { exact: true })).toBeVisible();
    await expect(current).toHaveAccessibleName('H2 共同 第 1007 节');
    await expect(current).toBeInViewport({ ratio: 0.95 });
    await expect(current).toHaveAttribute('tabindex', '0');
    await expect(opener).toBeFocused();
    await expect(selection).toHaveText(originalSelection!);
    await expect.poll(readingScroll).toBe(850);
    await expect.poll(sourceScroll).toBe(originalSourceScroll);

    await previous.click();
    const middle = outline.getByText('第 501–1000 项，共 1008 项', { exact: true });
    await expect(middle).toBeVisible();
    await firstTarget.click();
    await expect(middle).toBeVisible();
    await expect(current).toHaveCount(0);

    await frame.locator('#paged-42').click();
    await expect(outline.getByText('第 1–500 项，共 1008 项', { exact: true })).toBeVisible();
    await expect(current).toHaveAccessibleName('H2 共同 第 42 节');
    await expect(current).toBeInViewport({ ratio: 0.95 });
    await expect(current).not.toBeFocused();

    await filter.fill('共同');
    const firstFiltered = outline.getByText('第 1–500 项，共 1006 项', { exact: true });
    const middleFiltered = outline.getByText('第 501–1000 项，共 1006 项', { exact: true });
    const filteredTarget = frame.locator('#paged-1001');
    await filter.dispatchEvent('compositionstart');
    await filteredTarget.evaluate(element => (element as HTMLElement).click());
    await expect(filteredTarget).toHaveAttribute('data-selected', 'true');
    await expect(firstFiltered).toBeVisible();
    await expect(filter).toBeFocused();
    await filter.dispatchEvent('compositionend');
    await expect(middleFiltered).toBeVisible();
    await expect(current).toHaveAccessibleName('H2 共同 第 1001 节');
    await expect(current).toBeInViewport({ ratio: 0.95 });
    const excluded = frame.locator('#appendix');
    await excluded.click();
    await expect(excluded).toHaveAttribute('data-selected', 'true');
    await expect(middleFiltered).toBeVisible();
    await expect(current).toHaveCount(0);
    await expect(filter).toHaveValue('共同');
    await filter.click();
    await expect(filter).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(outline.getByText('第 1–500 项，共 1008 项', { exact: true })).toBeVisible();
    await expect(filter).toBeFocused();

    if (layout === 'narrow') await page.getByRole('button', { name: '代码', exact: true }).click();
    await page.getByRole('button', { name: '源码光标位置', exact: true }).click();
    const jump = page.getByRole('dialog', { name: '跳转到源码行' });
    const lines = source.split('\n');
    const targetLine = lines.findIndex(line => line.includes('id="paged-1007"'));
    await jump.getByLabel('行号或行号:列号').fill(`${targetLine + 1}:${lines[targetLine].indexOf('共同') + 1}`);
    await jump.getByRole('button', { name: '跳转', exact: true }).click();
    await expect(outline.getByText('第 1001–1008 项，共 1008 项', { exact: true })).toBeVisible();
    await expect(current).toHaveAccessibleName('H2 共同 第 1007 节');
    await expect(page.locator('.cm-content')).toBeFocused();
    await expect(page.locator('.modified')).toHaveCount(0);
  });
}

test('the outline shows ruby base text and locates the annotated heading', async ({ page }) => {
  const heading = '<h2 id="ruby-outline">前<ruby>日<rp>（</rp><rt>に</rt><rp>）</rp>本<rt>ほん</rt></ruby>後</h2>';
  const source = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>注音大纲</title></head><body>\n<h1>普通标题</h1>\n${heading}\n</body></html>`;
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'ruby-outline.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('ruby-outline.xhtml');
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  await expect(frame.locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await page.getByRole('button', { name: '章节大纲', exact: true }).click();
  const outline = page.getByRole('region', { name: '当前章节大纲' });
  const item = outline.getByRole('button', { name: 'H2 前日本後', exact: true });
  await item.click();
  await expect(item).toHaveAttribute('aria-current', 'location');
  const target = frame.locator('#ruby-outline');
  await expect(target).toHaveAttribute('data-selected', 'true');
  await expect(target.locator('rt')).toHaveText(['に', 'ほん']);
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${heading.length} UTF-16 · 1 行`);
});

test('image-only headings use alternative text and locate the original XHTML', async ({ page }) => {
  const heading = '<h2 id="image-heading"><img src="../Images/pixel.png" alt="图版 &amp; 导读" width="24" height="24" /></h2>';
  const source = chapterOne.replace('</body>', `${heading}</body>`).replaceAll('\n', '\r\n');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({
    name: 'image-heading.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: source })),
  });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await page.getByRole('button', { name: '章节大纲', exact: true }).click();
  const outline = page.getByRole('region', { name: '当前章节大纲' });
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  const target = frame.locator('h2#image-heading');
  const entry = outline.getByRole('button', { name: 'H2 图版 & 导读', exact: true });
  await expect(entry).toBeEnabled();
  await entry.click();
  await expect(target).toHaveAttribute('data-selected', 'true');
  await expect(target.getByRole('img', { name: '图版 & 导读', exact: true })).toBeVisible();
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${heading.length} UTF-16 · 1 行`);

  const standalone = source.replace('导读', '索引');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({
    name: 'image-heading.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(standalone),
  });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('image-heading.xhtml');
  await outline.getByRole('button', { name: 'H2 图版 & 索引', exact: true }).click();
  await expect(target).toHaveAttribute('data-selected', 'true');
  await expect(target.locator('img')).toHaveCount(0);
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${heading.length} UTF-16 · 1 行`);
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click(),
  ]);
  expect(await readFile((await download.path())!, 'utf8')).toBe(standalone);
});

test('mobile outline supports standalone XHTML and disables stale preview navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '章节大纲', exact: true }).click();
  const outline = page.getByRole('region', { name: '当前章节大纲' });
  await outline.getByRole('button', { name: 'H2 慢一点，更可靠', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('[data-selected]')).toHaveText('慢一点，更可靠');
  await page.getByRole('button', { name: '代码', exact: true }).click();
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText('<html');
  await expect(page.getByText('预览未同步', { exact: true })).toBeVisible();
  await expect(outline.getByRole('button', { name: 'H2 慢一点，更可靠', exact: true })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
