import { expect, test } from '@playwright/test';
import { chapterOne, createFixture, paths } from '../fixtures/book';

test('warning review keeps a complete report after cancellation and allows an explicit retry', async ({ page }) => {
  const source = chapterOne.replace('href="../Styles/book.css"', 'href="https://example.com/book.css"');
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'warning-review.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: source })) });
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  const editor = page.locator('.cm-content');
  const before = await editor.innerText();
  const element = (await editor.elementHandle())!;
  const messages: string[] = [], saved: string[] = [];
  let accept = false;
  page.on('dialog', async dialog => {
    messages.push(dialog.message());
    if (accept) await dialog.accept(); else await dialog.dismiss();
  });
  page.on('download', download => saved.push(download.suggestedFilename()));
  const output = page.getByRole('button', { name: '导出 EPUB', exact: true });
  const report = page.getByRole('region', { name: '检查结果', exact: true });
  const warning = '书籍检查有警告。基础检查不代替 EPUBCheck，仍要导出吗？';
  await output.click();
  await expect.poll(() => messages).toEqual([warning]);
  await expect(output).toBeEnabled();
  await expect(report.getByText('基础检查：0 个错误，1 个警告', { exact: true })).toBeVisible();
  await expect(report.locator('.issue-warning')).toContainText('外部样式不会在预览中加载');
  expect(saved).toEqual([]);
  expect(await editor.innerText()).toBe(before);
  expect(await element.evaluate(node => node.isConnected)).toBe(true);
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);

  accept = true;
  const [download] = await Promise.all([page.waitForEvent('download'), output.click()]);
  expect(download.suggestedFilename()).toBe('warning-review-edited.epub');
  expect(messages).toEqual([warning, warning]);
  await expect(report.locator('.issue-warning')).toContainText('外部样式不会在预览中加载');
});
