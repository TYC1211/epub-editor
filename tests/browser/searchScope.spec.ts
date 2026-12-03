import { expect, test } from '@playwright/test';
import { chapterOne, createFixture, navigation, paths } from '../fixtures/book';

test('narrows identical search text to one chapter and retains scope after navigation', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  await page.getByLabel('搜索内容').fill('跨章节共同标记-EPUB-TEST');
  const hits = page.locator('.search-results button');
  await expect(hits).toHaveCount(2);
  await page.getByLabel('搜索文件范围').selectOption('EPUB/Text/附录 A.xhtml');
  await expect(hits).toHaveCount(1);
  await expect(hits).toContainText('EPUB/Text/附录 A.xhtml');
  await hits.click();
  await expect(page.locator('.cm-content')).toContainText('附录 A · 中文路径与嵌套目录');
  await expect(page.getByLabel('搜索文件范围')).toHaveValue('EPUB/Text/附录 A.xhtml');
  await page.getByLabel('搜索文件范围').selectOption('');
  await expect(hits).toHaveCount(2);
});

test('mobile scope supports navigation source search without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles('public/latest-test.epub');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  await page.getByLabel('搜索文件范围').selectOption('EPUB/nav.xhtml');
  await page.getByLabel('源码模式').check();
  await page.getByLabel('搜索内容').fill('ops:type');
  await expect(page.locator('.search-results button')).toHaveCount(1);
  await expect(page.locator('.search-results button')).toContainText('EPUB/nav.xhtml');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('reports unreadable XHTML in both search modes without hiding searchable invalid XML', async ({ page }) => {
  const query = '范围核对-EPUB';
  const book = await createFixture({
    [paths.one]: chapterOne.replace('第一章的原始文字。', query),
    [paths.two]: new Uint8Array([0xff]),
    [paths.nav]: navigation.replace('>第一章</a>', `>${query}</a>`).replace('</html>', ''),
  });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'read-errors.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(book) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  const panel = page.getByRole('region', { name: '全书搜索结果' });
  const hits = panel.locator('.search-results button');
  const scope = panel.getByLabel('搜索文件范围');
  const raw = panel.getByLabel('源码模式');
  const unreadable = panel.getByText(`跳过 1 个无法读取的文件：${paths.two}`, { exact: true });
  const malformed = panel.getByText(`跳过 1 个无法解析的文件，可切换源码模式：${paths.nav}`, { exact: true });

  await raw.check();
  await panel.getByLabel('搜索内容').fill(query);
  await expect(panel.getByRole('status')).toHaveText('2 个匹配行');
  await expect(hits).toContainText([paths.one, paths.nav]);
  await expect(unreadable).toBeVisible();
  await expect(malformed).toHaveCount(0);

  await raw.uncheck();
  await expect(panel.getByRole('status')).toHaveText('1 个匹配段落');
  await expect(unreadable).toBeVisible();
  await expect(malformed).toBeVisible();

  await scope.selectOption(paths.one);
  await expect(panel.getByRole('status')).toHaveText('1 个匹配段落');
  await expect(panel.locator('.search-warning')).toHaveCount(0);
  await scope.selectOption(paths.two);
  await expect(panel.getByRole('status')).toHaveText('0 个匹配段落');
  await expect(unreadable).toBeVisible();
  await expect(malformed).toHaveCount(0);
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
});
