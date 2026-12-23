import { expect, test } from '@playwright/test';
import { createFixture, chapterOne, paths } from '../fixtures/book';

test('switches the interface in place, retaining edits, undo and the locale preference', async ({ page }) => {
  await page.goto('/');
  const fixture = await createFixture({ [paths.one]: chapterOne.replace('</body>', '<svg xmlns="http://www.w3.org/2000/svg" /></body>') });
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'locale.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(fixture) });
  const original = '第一章的原始文字。';
  const chineseFrame = page.frameLocator('iframe[title="阅读预览"]');
  await chineseFrame.getByText(original).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('A revised paragraph.');
  await page.locator('iframe').evaluate(element => { element.dataset.samePreview = 'yes'; });

  await page.getByRole('combobox', { name: '语言', exact: true }).selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('button', { name: 'Open EPUB', exact: true })).toBeVisible();
  await expect(page.getByLabel('XHTML source', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Edit paragraph text')).toHaveValue('A revised paragraph.');
  const englishFrame = page.frameLocator('iframe[title="Reading preview"]');
  await expect(englishFrame.getByText(original)).toBeVisible();
  await expect(englishFrame.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await expect(englishFrame.getByText(/SVG preview is unavailable/)).toBeVisible();
  await expect(page.locator('iframe')).toHaveAttribute('data-same-preview', 'yes');

  await page.getByRole('button', { name: 'Apply edit', exact: true }).click();
  await expect(englishFrame.getByText('A revised paragraph.')).toBeVisible();
  await page.getByRole('combobox', { name: 'Language', exact: true }).selectOption('zh-CN');
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(chineseFrame.getByText(original)).toBeVisible();
  await page.getByRole('combobox', { name: '语言', exact: true }).selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Language', exact: true })).toHaveValue('en');
  await expect(page.getByRole('button', { name: 'Search book', exact: true })).toBeVisible();
});

test('localizes import failures and check reports without translating book paths', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: '语言', exact: true }).selectOption('en');
  const picker = page.getByLabel('Choose an EPUB file', { exact: true });
  await picker.setInputFiles({ name: '中文书.epub', mimeType: 'application/epub+zip', buffer: Buffer.from('not a zip file') });
  await expect(page.getByText('EPUB import failed', { exact: false })).toBeVisible();
  await expect(page.getByText('中文书.epub', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss notice' }).click();

  const fixture = await createFixture({ [paths.one]: chapterOne.replace('</body>', '<a href="缺失.xhtml">Missing</a></body>') });
  await picker.setInputFiles({ name: 'locale.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(fixture) });
  await expect(page.frameLocator('iframe[title="Reading preview"]').getByText('第一章的原始文字。')).toBeVisible();
  await page.getByRole('button', { name: 'Check book', exact: true }).click();
  await expect(page.getByText(/Referenced resource is missing:.*缺失\.xhtml/)).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download check report', exact: true }).click();
  const report = await (await downloadPromise).createReadStream();
  const bytes: Buffer[] = [];
  for await (const chunk of report) bytes.push(chunk);
  const text = Buffer.concat(bytes).toString('utf8');
  expect(text).toContain('EPUB basic check report');
  expect(text).toMatch(/Referenced resource is missing:.*缺失\.xhtml/);
});

test('describes text matches and source lines in English book search', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'search-locale.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture()) });
  await expect(page.frameLocator('iframe[title="阅读预览"]').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await page.getByRole('combobox', { name: '语言', exact: true }).selectOption('en');
  await page.getByRole('button', { name: 'Search book', exact: true }).click();
  const search = page.getByRole('region', { name: 'Book search results' });
  const status = search.getByRole('status');
  await expect(status).toContainText('headings, paragraphs, list items, table cells');
  await search.getByRole('textbox', { name: 'Search text' }).fill('第一章的原始文字。');
  await expect(status).toHaveText('Text matches: 1');
  await search.getByRole('checkbox', { name: 'Source mode' }).check();
  await expect(status).toHaveText('Matching lines: 1');
});
