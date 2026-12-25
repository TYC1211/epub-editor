import { expect, test } from '@playwright/test';
import { chapterTwo, createFixture, paths } from '../fixtures/book';
test('searches current book content and navigates to another chapter source', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'search.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await expect(page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  await page.getByLabel('搜索内容').fill('原始文字');
  const results = page.getByRole('region', { name: '全书搜索结果' });
  await expect(results.locator('.search-results button')).toHaveCount(2);
  await results.locator('.search-results button').filter({ hasText: paths.two }).click();
  await expect(page.frameLocator('iframe').getByText('第二章的原始文字。', { exact: true })).toBeVisible();
  await expect(page.locator('.cm-content')).toContainText('第二章的原始文字');
  await expect(page.frameLocator('iframe').locator('[data-selected]')).toHaveText('第二章的原始文字。');
});
test('search decodes entities and updates results after source changes', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  await page.getByLabel('搜索内容').fill('风 & 月');
  await expect(page.locator('.search-results button')).toHaveCount(1);
  await page.locator('.search-results button').click();
  await expect(page.frameLocator('iframe').locator('[data-selected]')).toContainText('风 & 月');
  await page.getByLabel('搜索内容').fill('不存在');
  await expect(page.locator('.search-results button')).toHaveCount(0);
});

test('a search excerpt never splits an emoji at the display limit', async ({ page }) => {
  const paragraph = `<p>${'甲'.repeat(179)}😀匹配</p>`;
  const source = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>摘要</title></head><body>${paragraph}</body></html>`;
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'excerpt.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('excerpt.xhtml');
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  await page.getByLabel('搜索内容').fill('匹配');
  const hit = page.locator('.search-results button');
  await expect(hit.locator('span')).toHaveText(`${'甲'.repeat(179)}…`);
  await hit.click();
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${paragraph.length} UTF-16 · 1 行`);
});

test('text search finds adjacent ruby bases and selects the full annotated paragraph', async ({ page }) => {
  const paragraph = '<p id="ruby-search">前文<ruby>日<rp>（</rp><rt>に</rt><rp>）</rp>本<rp>（</rp><rt>ほん</rt><rp>）</rp></ruby>後文。</p>';
  const chapter = chapterTwo.replace('<p>第二章的原始文字。</p>', `\n${paragraph}\n`);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'ruby-search.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.two]: chapter })) });
  const frame = page.frameLocator('iframe[title="阅读预览"]');
  await expect(frame.getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  const query = page.getByLabel('搜索内容');
  const results = page.getByRole('region', { name: '全书搜索结果' });
  const hit = results.locator('.search-results button');

  await query.fill('日本');
  await expect(results.getByRole('status')).toHaveText('1 个文字匹配结果');
  await expect(hit.locator('span')).toHaveText('前文日本後文。');
  await hit.click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
  await expect(frame.locator('#ruby-search')).toHaveAttribute('data-selected', 'true');
  const line = chapter.slice(0, chapter.indexOf(paragraph)).split('\n').length;
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${paragraph.length} UTF-16 · 1 行`);
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(`第 ${line} 行 · 第 ${paragraph.length + 1} 列`);
  await expect(results.locator('.search-navigation span')).toHaveText('1 / 1');

  await query.fill('ほん');
  await expect(results.locator('.search-navigation span')).toHaveText('0 / 1');
  await expect(results.getByRole('status')).toHaveText('1 个文字匹配结果');
  await expect(hit.locator('strong')).toHaveText(paths.two);
  await page.getByLabel('源码模式').check();
  await expect(results.getByRole('status')).toHaveText('1 个匹配行');
  await expect(hit.locator('span')).toHaveText(paragraph);
  await expect(page.locator('.modified')).toHaveCount(0);
});
