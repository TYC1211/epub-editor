import { expect, test } from '@playwright/test';
import { chapterOne, createFixture, paths } from '../fixtures/book';

const secondHeading = '<h3 id="second">补充 alpha</h3>';
const source = '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>标题筛选</title></head><body>' +
  '<h1 id="start">章首</h1><h2 id="first">Café<br/><em>Alpha</em> &amp; 导读</h2><p>仅在正文里出现的词。</p>' +
  `${secondHeading}<h4>另一个标题</h4></body></html>`;

for (const layout of ['desktop', 'narrow'] as const) {
  test(`title filtering preserves heading order and keyboard location (${layout})`, async ({ page }) => {
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByLabel('选择 XHTML 文件').setInputFiles({
      name: 'outline-filter.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source),
    });
    const frame = page.frameLocator('iframe[title="阅读预览"]');
    const chosen = frame.locator('[data-selected]');
    await frame.locator('#start').click();
    await expect(chosen).toHaveText('章首');
    const opener = page.getByRole('button', { name: '章节大纲', exact: true });
    await opener.click();
    const outline = page.getByRole('region', { name: '当前章节大纲' });
    const filter = outline.getByRole('textbox', { name: '筛选章节标题', exact: true });
    const clear = outline.getByRole('button', { name: '清空标题筛选', exact: true });
    const rows = outline.locator('ol li button');
    await expect(rows).toHaveCount(4);
    await filter.fill('仅在正文里出现的词');
    await expect(rows).toHaveCount(0);
    await expect(outline.getByText('没有匹配的标题。', { exact: true })).toBeVisible();
    await expect(chosen).toHaveText('章首');
    await clear.click();
    await expect(filter).toHaveValue('');
    await expect(filter).toBeFocused();
    await expect(rows).toHaveCount(4);

    const rawQuery = '  CAFE\u0301\u00a0   ALPHA  ';
    const selection = page.getByLabel('源码选区统计', { exact: true });
    const originalSelection = await selection.textContent();
    await filter.fill(rawQuery);
    await expect(filter).toHaveValue(rawQuery);
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toHaveAttribute('aria-label', 'H2 Café Alpha & 导读');
    await filter.press('Enter');
    await expect(filter).toBeFocused();
    await expect(chosen).toHaveText('章首');
    await expect(selection).toHaveText(originalSelection!);

    const whitespaceQuery = ' \u00a0\u3000 ';
    await filter.fill(whitespaceQuery);
    await expect(filter).toHaveValue(whitespaceQuery);
    await expect(rows).toHaveCount(4);
    await expect(outline.getByText('当前章节大纲 · 4 个标题', { exact: true })).toBeVisible();

    await filter.fill('  ALPHA  ');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toHaveAttribute('aria-label', 'H2 Café Alpha & 导读');
    await expect(rows.nth(1)).toHaveAttribute('aria-label', 'H3 补充 alpha');
    await expect(rows.nth(0)).toHaveAttribute('tabindex', '0');
    await expect(outline.getByRole('button', { name: '关闭大纲', exact: true })).toBeInViewport({ ratio: 0.95 });
    await expect(rows.nth(0)).toBeInViewport({ ratio: 0.95 });
    await rows.nth(0).focus();
    await page.keyboard.press('ArrowDown');
    await expect(rows.nth(1)).toBeFocused();
    await expect(chosen).toHaveText('章首');
    await page.keyboard.press('Enter');
    await expect(frame.locator('#second')).toHaveAttribute('data-selected', 'true');
    await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${secondHeading.length} UTF-16 · 1 行`);

    await filter.press('Escape');
    await expect(filter).toHaveValue('');
    await expect(filter).toBeFocused();
    await expect(rows).toHaveCount(4);
    await expect(outline.getByRole('button', { name: 'H3 补充 alpha', exact: true })).toHaveAttribute('aria-current', 'location');
    await page.keyboard.press('Escape');
    await expect(outline).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect(page.locator('.modified')).toHaveCount(0);
  });
}

test('outline filtering waits for composition and clears when the chapter changes', async ({ page }) => {
  const chapter = chapterOne.replace('</body>', '<h2>Alpha 节</h2><h2>候选标题</h2></body>');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({
    name: 'outline-filter.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.one]: chapter })),
  });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await page.getByRole('button', { name: '章节大纲', exact: true }).click();
  const outline = page.getByRole('region', { name: '当前章节大纲' });
  const filter = outline.getByRole('textbox', { name: '筛选章节标题', exact: true });
  const rows = outline.locator('ol li button');
  await filter.fill('alpha');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveText('H2Alpha 节');
  const prevented = await filter.evaluate((element: HTMLInputElement) => {
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, '候选');
    element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText', data: '候选', isComposing: true }));
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    const search = new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true });
    element.dispatchEvent(escape);
    element.dispatchEvent(search);
    element.closest('section')!.querySelector<HTMLButtonElement>('button[aria-label="清空标题筛选"]')!.click();
    document.querySelector<HTMLButtonElement>('button[aria-controls="chapter-outline"]')!.click();
    return { escape: escape.defaultPrevented, search: search.defaultPrevented };
  });
  expect(prevented).toEqual({ escape: false, search: false });
  await expect(page.getByLabel('搜索内容')).toHaveCount(0);
  await expect(filter).toHaveValue('候选');
  await expect(filter).toBeFocused();
  await expect(rows.first()).toHaveText('H2Alpha 节');
  await expect(rows.first()).toBeDisabled();
  await expect(page.getByRole('button', { name: '全书搜索', exact: true })).toBeDisabled();
  await filter.dispatchEvent('compositionend');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveText('H2候选标题');

  await page.getByRole('button', { name: '下一章', exact: true }).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
  await expect(filter).toHaveValue('');
  await expect(outline.getByRole('button', { name: 'H1 第二章 · 保留原文', exact: true })).toBeEnabled();
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('outline filtering can locate a heading beyond the initial 500 and still caps the displayed matches', async ({ page }) => {
  const extra = '<h3 id="late-heading">附录 <em>Index</em> &amp; 说明</h3>';
  const earlier = Array.from({ length: 505 }, (_, index) => `<h2>共同 第 ${index + 1} 节</h2>`).join('\n');
  const longChapter = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>完整标题筛选</title></head><body>\n${earlier}\n${extra}\n</body></html>`;
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({
    name: 'outline-filter-beyond-limit.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(longChapter),
  });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('outline-filter-beyond-limit.xhtml');
  await page.getByRole('button', { name: '章节大纲', exact: true }).click();
  const outline = page.getByRole('region', { name: '当前章节大纲' });
  const filter = outline.getByRole('textbox', { name: '筛选章节标题', exact: true });
  const rows = outline.locator('ol li button');
  await expect(rows).toHaveCount(500);
  const late = outline.getByRole('button', { name: 'H3 附录 Index & 说明', exact: true });
  await expect(late).toHaveCount(0);
  await filter.fill('  INDEX &  ');
  await expect(rows).toHaveCount(1);
  await expect(late).toBeEnabled();
  await expect(outline.getByText('当前章节大纲 · 1 / 506 个标题', { exact: true })).toBeVisible();
  await expect(outline.getByRole('button', { name: '下一页' })).toHaveCount(0);
  await late.focus();
  await page.keyboard.press('Enter');
  const target = page.frameLocator('iframe[title="阅读预览"]').locator('#late-heading');
  await expect(target).toHaveAttribute('data-selected', 'true');
  await expect(target).toBeInViewport();
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${extra.length} UTF-16 · 1 行`);

  await filter.fill('共同');
  await expect(outline.getByText('当前章节大纲 · 505 / 506 个标题', { exact: true })).toBeVisible();
  await expect(outline.getByText('第 1–500 项，共 505 项', { exact: true })).toBeVisible();
  await expect(rows).toHaveCount(500);
  await expect(rows.last()).toHaveAttribute('aria-label', 'H2 共同 第 500 节');
  await filter.press('Escape');
  await expect(filter).toHaveValue('');
  await expect(rows).toHaveCount(500);
  await expect(target).toHaveAttribute('data-selected', 'true');
  await expect(late).toHaveCount(0);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await expect(page.locator('.modified')).toHaveCount(0);
});

for (const layout of ['desktop', 'narrow'] as const) {
  test(`outline pagination reaches identical headings beyond the first page (${layout})`, async ({ page }) => {
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    const heading = (index: number) => `<h2 id="repeated-${index}">共同<em>标题</em></h2>`;
    const headings = Array.from({ length: 505 }, (_, index) => heading(index + 1)).join('\n');
    const chapter = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>相同标题</title></head><body>\n${headings}\n</body></html>`;
    await page.goto('/');
    await page.getByLabel('选择 XHTML 文件').setInputFiles({
      name: 'outline-pagination.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(chapter),
    });
    const frame = page.frameLocator('iframe[title="阅读预览"]');
    const initial = frame.locator('#repeated-1');
    const target = frame.locator('#repeated-501');
    const selection = page.getByLabel('源码选区统计', { exact: true });
    await initial.click();
    await expect(initial).toHaveAttribute('data-selected', 'true');
    const originalSelection = await selection.textContent();
    await page.getByRole('button', { name: '章节大纲', exact: true }).click();
    const outline = page.getByRole('region', { name: '当前章节大纲' });
    const rows = outline.locator('ol li button');
    const filter = outline.getByRole('textbox', { name: '筛选章节标题', exact: true });
    const previous = outline.getByRole('button', { name: '上一页', exact: true });
    const next = outline.getByRole('button', { name: '下一页', exact: true });
    await filter.fill('共同标题');
    await expect(rows).toHaveCount(500);
    await expect(outline.getByText('当前章节大纲 · 505 / 505 个标题', { exact: true })).toBeVisible();
    await expect(next).toBeInViewport({ ratio: 0.95 });
    await expect(previous).toBeDisabled();
    await filter.evaluate(element => {
      element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      element.closest('section')!.querySelectorAll<HTMLButtonElement>('nav button')[1].click();
    });
    await expect(next).toBeDisabled();
    await expect(rows).toHaveCount(500);
    await expect(filter).toBeFocused();
    await filter.dispatchEvent('compositionend');
    await expect(next).toBeEnabled();
    await next.press('Enter');
    await expect(rows).toHaveCount(5);
    await expect(outline.getByText('第 501–505 项，共 505 项', { exact: true })).toBeVisible();
    await expect(next).toBeFocused();
    await expect(next).toBeDisabled();
    await expect(initial).toHaveAttribute('data-selected', 'true');
    await expect(selection).toHaveText(originalSelection!);

    await page.keyboard.press('Tab');
    await expect(rows.first()).toBeFocused();
    await page.keyboard.press('End');
    await expect(rows.last()).toBeFocused();
    await page.keyboard.press('Home');
    await expect(rows.first()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(target).toHaveAttribute('data-selected', 'true');
    await expect(target).toBeInViewport();
    await expect(selection).toHaveText(`选区 ${heading(501).length} UTF-16 · 1 行`);

    await previous.click();
    await expect(rows).toHaveCount(500);
    await next.click();
    await expect(rows.first()).toHaveAttribute('aria-current', 'location');
    await filter.fill(' 共同标题 ');
    await expect(rows).toHaveCount(5);
    await filter.fill('共同');
    await expect(rows).toHaveCount(500);
    await next.click();
    await expect(rows).toHaveCount(5);
    await filter.press('Escape');
    await expect(filter).toBeFocused();
    await expect(filter).toHaveValue('');
    await expect(rows).toHaveCount(500);
    await expect(previous).toBeDisabled();
    await expect(target).toHaveAttribute('data-selected', 'true');
    await next.press('Enter');
    await expect(rows).toHaveCount(5);
    await expect(rows.first()).toHaveAttribute('aria-current', 'location');
    if (layout === 'narrow') await page.getByRole('button', { name: '代码', exact: true }).click();
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
    await expect(page.locator('.modified')).toHaveCount(0);
  });
}
