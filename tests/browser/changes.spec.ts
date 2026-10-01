import { expect, test } from '@playwright/test';
import { createFixture, paths } from '../fixtures/book';

test('modification list excludes view settings and original content', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'changes.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '修改清单', exact: true }).click();
  const list = page.getByRole('region', { name: '修改清单' });
  await expect(list).toContainText('暂无修改');
  await page.getByLabel('阅读缩放').selectOption('125');
  await expect(list).toContainText('修改清单 · 0 个文件');
});

test('mobile changes list navigates to modified chapters and removes reverted CSS', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'changes.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await page.getByRole('button', { name: '阅读', exact: true }).click();
  await page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('第一章已修改。');
  await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await page.getByRole('button', { name: '修改清单', exact: true }).click();
  const list = page.getByRole('region', { name: '修改清单' });
  await expect(list).toContainText('修改清单 · 1 个文件');
  await page.getByLabel('选择书内文件').selectOption(paths.css);
  await page.getByRole('button', { name: '代码', exact: true }).click();
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText('.accent { color: blue; }');
  await expect(list).toContainText('修改清单 · 2 个文件');
  await expect(list.locator('li').first()).toContainText(paths.one);
  await list.getByRole('button', { name: `打开修改文件 ${paths.one}`, exact: true }).click();
  await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.one);
  await expect(page.locator('.cm-content')).toBeVisible();
  await expect(page.locator('.cm-content')).toContainText('第一章已修改。');
  await list.getByRole('button', { name: `打开修改文件 ${paths.css}`, exact: true }).click();
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(list).toContainText('修改清单 · 1 个文件');
  await expect(list.getByRole('button', { name: `打开修改文件 ${paths.css}`, exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
