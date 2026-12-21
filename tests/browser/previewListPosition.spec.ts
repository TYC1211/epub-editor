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

test('reading zoom retains the visible caption in an illustrated chapter without paragraphs', async ({ page }) => {
  const figures = Array.from({ length: 150 }, (_, index) =>
    `<figure><figcaption id="caption-${index}">Illustration ${index}: catalogue caption</figcaption></figure>`,
  ).join('');
  const chapter = chapterOne.replace(/<body>.*<\/body>/, `<body>${figures}</body>`);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'illustrations.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: chapter })) });
  const iframe = page.locator('iframe[title="阅读预览"]');
  await expect(iframe).toHaveAttribute('aria-busy', 'false');
  const frame = iframe.contentFrame();
  const caption = frame.locator('#caption-105');
  // The first visible block is the scroll anchor. Put this caption at the
  // viewport top so text reflow further down cannot change which block we test.
  await caption.evaluate(element => window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY + 2));
  await expect(caption).toBeInViewport();
  const zoom = page.getByRole('combobox', { name: '阅读缩放' });
  await zoom.selectOption({ label: '150%' });
  await expect(frame.locator('html')).toHaveCSS('zoom', '1.5');
  await expect(caption).toBeInViewport();
  await zoom.selectOption({ label: '100%' });
  await expect(frame.locator('html')).toHaveCSS('zoom', '1');
  await expect(caption).toBeInViewport();
});

test('reading zoom preserves the table caption at the viewport top', async ({ page }) => {
  const tables = Array.from({ length: 100 }, (_, index) =>
    `<table><caption id="table-caption-${index}">Table ${index}: annual catalogue</caption><tbody hidden="hidden"><tr><td>Value ${index}</td></tr></tbody></table>`,
  ).join('');
  const chapter = chapterOne.replace(/<body>.*<\/body>/, `<body>${tables}</body>`);
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'tables.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: chapter })) });
  const frame = page.locator('iframe[title="阅读预览"]').contentFrame();
  await expect(frame.locator('html')).toHaveAttribute('data-preview-ready', 'true');
  const caption = frame.locator('#table-caption-70');
  await caption.evaluate(element => window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY + 2));
  const top = () => caption.evaluate(element => element.getBoundingClientRect().top);
  await expect.poll(top).toBeGreaterThanOrEqual(-3);
  await expect.poll(top).toBeLessThan(0);
  const zoom = page.getByRole('combobox', { name: '阅读缩放' });
  await zoom.selectOption({ label: '150%' });
  await expect(frame.locator('html')).toHaveCSS('zoom', '1.5');
  await expect.poll(top).toBeGreaterThanOrEqual(-5);
  await expect.poll(top).toBeLessThanOrEqual(1);
});
