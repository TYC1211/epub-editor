import { expect, test } from '@playwright/test';

const longHeadings = Array.from({ length: 60 }, (_, index) => `<h2 id="section-${index + 1}">第 ${index + 1} 节</h2>\n<p>本节正文。</p>`).join('\n');
const longOutlineSource = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>长章节大纲</title></head><body>\n${longHeadings}\n</body></html>`;

for (const layout of ['desktop', 'narrow'] as const) {
  test(`direction keys browse outline headings before Enter locates them (${layout})`, async ({ page }) => {
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByLabel('选择 XHTML 文件').setInputFiles({
      name: 'keyboard-outline.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(longOutlineSource),
    });
    const iframe = page.locator('iframe[title="阅读预览"]');
    const frame = iframe.contentFrame();
    await expect(page.locator('.breadcrumbs strong')).toHaveText('keyboard-outline.xhtml');
    await expect(iframe).toHaveAttribute('aria-busy', 'false');
    const selected = frame.locator('[data-selected]');
    await frame.locator('#section-45').click();
    await expect(selected).toHaveText('第 45 节');
    const opener = page.getByRole('button', { name: '章节大纲', exact: true });
    await opener.click();
    const outline = page.getByRole('region', { name: '当前章节大纲' });
    const entry = (number: number) => outline.getByRole('button', { name: `H2 第 ${number} 节`, exact: true });
    const selection = page.getByLabel('源码选区统计', { exact: true });
    await expect(selection).toContainText('UTF-16');
    const originalSelection = await selection.textContent();
    await outline.getByRole('button', { name: '关闭大纲', exact: true }).focus();
    await page.keyboard.press('Tab');
    await expect(entry(45)).toBeFocused();
    const readingScroll = () => frame.locator('body').evaluate(() => Math.round(window.scrollY));
    const sourceScroll = () => page.locator('.cm-scroller').evaluate(element => Math.round(element.scrollTop));
    const originalReadingScroll = await readingScroll();
    const originalSourceScroll = await sourceScroll();

    await page.keyboard.press('ArrowDown');
    await expect(entry(46)).toBeFocused();
    await expect(entry(46)).toBeInViewport({ ratio: 0.95 });
    await expect(outline.locator('ol button[tabindex="0"]')).toHaveCount(1);
    await expect(entry(46)).toHaveAttribute('tabindex', '0');
    await expect(entry(45)).toHaveAttribute('aria-current', 'location');
    await page.keyboard.press('ArrowLeft');
    await expect(entry(46)).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(entry(45)).toBeFocused();
    await page.keyboard.press('Home');
    await expect(entry(1)).toBeFocused();
    await outline.locator('ol').evaluate(list => { list.scrollTop = list.scrollHeight; });
    await expect(entry(1)).not.toBeInViewport();
    await page.keyboard.press('Home');
    await expect(entry(1)).toBeInViewport({ ratio: 0.95 });
    await page.keyboard.press('ArrowUp');
    await expect(entry(1)).toBeFocused();
    await page.keyboard.press('End');
    await expect(entry(60)).toBeFocused();
    await expect(entry(60)).toBeInViewport({ ratio: 0.95 });
    await page.keyboard.press('ArrowDown');
    await expect(entry(60)).toBeFocused();
    expect(await entry(60).evaluate(element => [
      { isComposing: true }, { altKey: true }, { ctrlKey: true }, { shiftKey: true }, { metaKey: true },
    ].every(init => element.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true, ...init }))))).toBe(true);
    await expect(entry(60)).toBeFocused();
    await expect(selected).toHaveText('第 45 节');
    await expect(selection).toHaveText(originalSelection!);
    await expect.poll(readingScroll).toBe(originalReadingScroll);
    await expect.poll(sourceScroll).toBe(originalSourceScroll);

    await page.keyboard.press('Tab');
    await expect.poll(() => outline.locator('ol').evaluate(list => list.contains(document.activeElement))).toBe(false);
    await expect(entry(45)).toHaveAttribute('tabindex', '0');
    await expect(entry(60)).toHaveAttribute('tabindex', '-1');
    await entry(45).focus();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await expect(entry(60)).toHaveAttribute('aria-current', 'location');
    await expect(selected).toHaveText('第 60 节');
    await page.keyboard.press('Escape');
    await expect(outline).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect(page.locator('.modified')).toHaveCount(0);
  });
}

test('arrow keys cross outline page boundaries without locating headings', async ({ page }) => {
  const headings = Array.from({ length: 503 }, (_, index) => `<h2 id="paged-${index + 1}">共同 第 ${index + 1} 节</h2>`).join('\n');
  const source = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>键盘分页</title></head><body>
    <h1>不匹配的引言</h1>${headings}</body></html>`;
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({
    name: 'keyboard-pagination.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source),
  });
  const iframe = page.locator('iframe[title="阅读预览"]');
  const frame = iframe.contentFrame();
  await expect(page.locator('.breadcrumbs strong')).toHaveText('keyboard-pagination.xhtml');
  await expect(iframe).toHaveAttribute('aria-busy', 'false');
  const selected = frame.locator('[data-selected]');
  await frame.locator('#paged-1').click();
  await expect(selected).toHaveText('共同 第 1 节');
  const selection = page.getByLabel('源码选区统计', { exact: true });
  await expect(selection).toContainText('UTF-16');
  const originalSelection = (await selection.textContent())!;

  await page.getByRole('button', { name: '章节大纲', exact: true }).click();
  const outline = page.getByRole('region', { name: '当前章节大纲' });
  const firstPage = outline.getByText('第 1–500 项，共 503 项', { exact: true });
  const secondPage = outline.getByText('第 501–503 项，共 503 项', { exact: true });
  const entry = (index: number) => outline.getByRole('button', { name: `H2 共同 第 ${index} 节`, exact: true });
  await outline.getByRole('textbox', { name: '筛选章节标题' }).fill('共同');
  await expect(firstPage).toBeVisible();
  await entry(1).focus();
  await page.keyboard.press('End');
  await expect(entry(500)).toBeFocused();
  const readingScroll = () => frame.locator('body').evaluate(() => Math.round(window.scrollY));
  const originalReadingScroll = await readingScroll();

  await page.keyboard.press('ArrowDown');
  await expect(secondPage).toBeVisible();
  await expect(entry(501)).toBeFocused();
  await expect(entry(501)).toBeInViewport({ ratio: 0.95 });
  await expect(entry(501)).toHaveAttribute('tabindex', '0');
  await expect(outline.locator('ol button[tabindex="0"]')).toHaveCount(1);
  await expect(selected).toHaveText('共同 第 1 节');
  await expect(selection).toHaveText(originalSelection);
  await expect.poll(readingScroll).toBe(originalReadingScroll);

  await page.keyboard.press('ArrowUp');
  await expect(firstPage).toBeVisible();
  await expect(entry(500)).toBeFocused();
  await expect(entry(500)).toBeInViewport({ ratio: 0.95 });
  await expect(entry(1)).toHaveAttribute('aria-current', 'location');
  await expect(selected).toHaveText('共同 第 1 节');
  await expect(selection).toHaveText(originalSelection);
  await expect.poll(readingScroll).toBe(originalReadingScroll);

  await page.keyboard.press('ArrowDown');
  await expect(entry(501)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(entry(501)).toHaveAttribute('aria-current', 'location');
  await expect(selected).toHaveText('共同 第 501 节');
  await expect(page.locator('.modified')).toHaveCount(0);
});
