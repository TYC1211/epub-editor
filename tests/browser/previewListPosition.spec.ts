import { expect, test } from '@playwright/test';
import { chapterOne, createFixture, paths } from '../fixtures/book';

test('reading zoom keeps the same list item in view in a chapter without paragraphs', async ({ page }) => {
  const rows = Array.from({ length: 170 }, (_, index) => `<li id="item-${index}">列表内容 ${index}</li>`).join('');
  const chapter = chapterOne.replace(/<body>.*<\/body>/, `<body><ol>${rows}</ol></body>`);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({
    name: 'list-reading-position.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: chapter })),
  });
  const iframe = page.locator('iframe[title="阅读预览"]');
  const frame = iframe.contentFrame();
  const item = frame.locator('#item-110');
  await expect(item).toBeVisible({ timeout: 15_000 });
  await expect(iframe).toHaveAttribute('aria-busy', 'false');
  await item.evaluate(element => element.scrollIntoView({ block: 'center' }));
  await expect(item).toBeInViewport();
  await page.getByRole('combobox', { name: '阅读缩放' }).selectOption({ label: '125%' });
  await expect(frame.locator('html')).toHaveCSS('zoom', '1.25');
  await expect(item).toBeInViewport();
});

test('reading zoom keeps the same table row in view in a chapter without paragraphs', async ({ page }) => {
  const rows = Array.from({ length: 170 }, (_, index) => `<tr id="row-${index}"><th scope="row">行 ${index}</th><td>表格内容 ${index}</td></tr>`).join('');
  const chapter = chapterOne.replace(/<body>.*<\/body>/, `<body><table><tbody>${rows}</tbody></table></body>`);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({
    name: 'table-reading-position.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: chapter })),
  });
  const iframe = page.locator('iframe[title="阅读预览"]');
  const frame = iframe.contentFrame();
  const row = frame.locator('#row-110');
  await expect(iframe).toHaveAttribute('aria-busy', 'false');
  await row.evaluate(element => element.scrollIntoView({ block: 'center' }));
  await expect(row).toBeInViewport();
  const zoom = page.getByRole('combobox', { name: '阅读缩放' });
  await zoom.selectOption({ label: '150%' });
  await expect(frame.locator('html')).toHaveCSS('zoom', '1.5');
  await expect(row).toBeInViewport();
  await zoom.selectOption({ label: '100%' });
  await expect(frame.locator('html')).toHaveCSS('zoom', '1');
  await expect(row).toBeInViewport();
});

test('reading zoom keeps the same glossary definition in view', async ({ page }) => {
  const entries = Array.from({ length: 170 }, (_, index) =>
    `<dt>词条 ${index}</dt><dd id="definition-${index}">词条释义 ${index}</dd>`,
  ).join('');
  const chapter = chapterOne.replace(/<body>.*<\/body>/, `<body><dl>${entries}</dl></body>`);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({
    name: 'glossary-reading-position.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: chapter })),
  });
  const iframe = page.locator('iframe[title="阅读预览"]');
  const frame = iframe.contentFrame();
  const definition = frame.locator('#definition-110');
  await expect(definition).toBeVisible();
  await expect(iframe).toHaveAttribute('aria-busy', 'false');
  await definition.evaluate(element => element.scrollIntoView({ block: 'center' }));
  await expect(definition).toBeInViewport();
  const zoom = page.getByRole('combobox', { name: '阅读缩放' });
  await zoom.selectOption({ label: '150%' });
  await expect(frame.locator('html')).toHaveCSS('zoom', '1.5');
  await expect(definition).toBeInViewport();
  await zoom.selectOption({ label: '100%' });
  await expect(frame.locator('html')).toHaveCSS('zoom', '1');
  await expect(definition).toBeInViewport();
});

test('reading zoom keeps the same preformatted block in view', async ({ page }) => {
  const blocks = Array.from({ length: 120 }, (_, index) =>
    `<pre id="example-${index}">Example ${index}\n  indented text</pre>`,
  ).join('');
  const chapter = chapterOne.replace(/<body>.*<\/body>/, `<body>${blocks}</body>`);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({
    name: 'preformatted-reading-position.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: chapter })),
  });
  const iframe = page.locator('iframe[title="阅读预览"]');
  const frame = iframe.contentFrame();
  const example = frame.locator('#example-90');
  await expect(iframe).toHaveAttribute('aria-busy', 'false');
  await example.evaluate(element => element.scrollIntoView({ block: 'center' }));
  await expect(example).toBeInViewport();
  const zoom = page.getByRole('combobox', { name: '阅读缩放' });
  await zoom.selectOption({ label: '150%' });
  await expect(frame.locator('html')).toHaveCSS('zoom', '1.5');
  await expect(example).toBeInViewport();
  await zoom.selectOption({ label: '100%' });
  await expect(frame.locator('html')).toHaveCSS('zoom', '1');
  await expect(example).toBeInViewport();
});
