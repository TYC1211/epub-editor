import { expect, test } from '@playwright/test';
import JSZip from 'jszip';
import { chapterOne, chapterTwo, createFixture, navigation, paths } from '../fixtures/book';
import { createVisibilityGroupsFixture, visibilityNote, visibilityPaths } from '../fixtures/filePathVisibility';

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

test('clearing the query preserves scope and options and restores input focus', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'clear.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  const input = page.getByLabel('搜索内容');
  const scope = page.getByLabel('搜索文件范围');
  const clear = page.getByRole('button', { name: '清空搜索词' });
  const panel = page.getByRole('region', { name: '全书搜索结果' });
  const results = page.locator('.search-results button');
  await scope.selectOption(paths.two);
  await page.getByLabel('区分大小写').check();
  await page.getByLabel('源码模式').check();
  await input.fill('第二章的原始文字');
  await expect(results).toHaveCount(1);
  await input.dispatchEvent('compositionstart');
  await expect(clear).toBeDisabled();
  await clear.dispatchEvent('click');
  await expect(input).toHaveValue('第二章的原始文字');
  await input.dispatchEvent('compositionend');
  await clear.click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('');
  await expect(results).toHaveCount(0);
  await expect(clear).toBeDisabled();
  await expect(panel.getByRole('status')).toContainText('文字模式查找标题');
  await expect(scope).toHaveValue(paths.two);
  await expect(page.getByLabel('区分大小写')).toBeChecked();
  await expect(page.getByLabel('源码模式')).toBeChecked();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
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
  await expect(panel.getByRole('status')).toHaveText('1 个文字匹配结果');
  await expect(unreadable).toBeVisible();
  await expect(malformed).toBeVisible();

  await scope.selectOption(paths.one);
  await expect(panel.getByRole('status')).toHaveText('1 个文字匹配结果');
  await expect(panel.locator('.search-warning')).toHaveCount(0);
  await scope.selectOption(paths.two);
  await expect(panel.getByRole('status')).toHaveText('0 个文字匹配结果');
  await expect(unreadable).toBeVisible();
  await expect(malformed).toHaveCount(0);
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
});

const markedSecond = 'OPS/Text/\\u200Ftwo.xhtml';
const markedNote = 'Ghost/\\uFEFFnote.xhtml';
async function visibilityBook(overrides: Record<string, string | Uint8Array>, manifest = '') {
  const zip = await JSZip.loadAsync(await createVisibilityGroupsFixture());
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE', createFolders: false });
  for (const [path, contents] of Object.entries(overrides)) zip.file(path, contents, { createFolders: false });
  if (manifest) {
    const opf = await zip.file('OPS/book.opf')!.async('string');
    zip.file('OPS/book.opf', opf.replace('</manifest>', `${manifest}</manifest>`), { createFolders: false });
  }
  return Buffer.from(await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }));
}

test('marks visually identical search paths without changing scope values or search targets', async ({ page }) => {
  const plainText = '普通路径的原始文字。';
  const book = await visibilityBook({ [paths.two]: chapterTwo.replace('第二章的原始文字。', plainText) },
    '<item id="plain-two" href="Text/two.xhtml" media-type="application/xhtml+xml"/>');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'search-paths.epub', mimeType: 'application/epub+zip', buffer: book });
  const openFile = page.getByLabel('选择书内文件', { exact: true });
  await expect(openFile).toHaveValue(paths.one);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  const panel = page.getByRole('region', { name: '全书搜索结果' });
  const hits = panel.locator('.search-results button');
  const scope = panel.getByLabel('搜索文件范围');
  const frame = page.frameLocator('iframe[title="阅读预览"]');

  await panel.getByLabel('搜索内容').fill('原始文字');
  await expect(hits.locator('strong')).toHaveText([markedSecond, paths.two]);
  await expect(hits.first().locator('bdi')).toHaveAttribute('dir', 'ltr');
  for (const [label, path, text] of [[paths.two, paths.two, plainText], [markedSecond, visibilityPaths.second, '第二章的原始文字。']]) {
    await scope.selectOption({ label });
    await expect(scope).toHaveValue(path);
    await expect(hits).toHaveCount(1);
    await expect(hits.locator('strong')).toHaveText(label);
    await hits.click();
    await expect(openFile).toHaveValue(path);
    await expect(frame.getByText(text, { exact: true })).toHaveAttribute('data-selected', 'true');
    await expect(scope).toHaveValue(path);
  }
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('marks unreadable and malformed EPUB search paths on narrow screens', async ({ page }) => {
  const book = await visibilityBook({ [visibilityPaths.second]: new Uint8Array([0xff]), [visibilityPaths.note]: visibilityNote.replace('</html>', '') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'search-path-warnings.epub', mimeType: 'application/epub+zip', buffer: book });
  const openFile = page.getByLabel('选择书内文件', { exact: true });
  await expect(openFile).toHaveValue(paths.one);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  const panel = page.getByRole('region', { name: '全书搜索结果' });
  const hits = panel.locator('.search-results button');
  const scope = panel.getByLabel('搜索文件范围');
  const unreadable = panel.getByText(`跳过 1 个无法读取的文件：${markedSecond}`, { exact: true });
  const malformed = panel.getByText(`跳过 1 个无法解析的文件，可切换源码模式：${markedNote}`, { exact: true });

  await panel.getByLabel('搜索内容').fill('仅测试路径显示。');
  await expect(panel.getByRole('status')).toHaveText('0 个文字匹配结果');
  await expect(unreadable).toBeVisible();
  await expect(malformed).toBeVisible();
  await panel.getByLabel('源码模式').check();
  await expect(panel.getByRole('status')).toHaveText('1 个匹配行');
  await expect(hits.locator('strong')).toHaveText(markedNote);
  await expect(unreadable).toBeVisible();
  await expect(malformed).toHaveCount(0);

  await scope.selectOption({ label: markedNote });
  await expect(scope).toHaveValue(visibilityPaths.note);
  await expect(hits.locator('strong')).toHaveText(markedNote);
  await expect(panel.locator('.search-warning')).toHaveCount(0);
  await scope.selectOption({ label: markedSecond });
  await expect(scope).toHaveValue(visibilityPaths.second);
  await expect(panel.getByRole('status')).toHaveText('0 个匹配行');
  await expect(unreadable).toBeVisible();
  await expect(openFile).toHaveValue(paths.one);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('standalone XHTML search keeps the original filename label', async ({ page }) => {
  const name = '独立\u200F章节.xhtml';
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name, mimeType: 'application/xhtml+xml', buffer: Buffer.from(chapterOne) });
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(page.locator('.breadcrumbs strong')).toHaveText(name);
  await page.getByRole('button', { name: '全书搜索', exact: true }).click();
  const panel = page.getByRole('region', { name: '全书搜索结果' });
  const scope = panel.getByLabel('搜索文件范围');
  await expect(scope.locator('option').nth(1)).toHaveText(name);
  await scope.selectOption({ value: name });
  await expect(scope).toHaveValue(name);
  await panel.getByLabel('搜索内容').fill('第一章的原始文字。');
  await expect(panel.locator('.search-results strong')).toHaveText(name);
});
