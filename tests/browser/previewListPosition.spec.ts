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
