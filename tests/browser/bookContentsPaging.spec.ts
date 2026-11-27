import { expect, test, type Page } from '@playwright/test';
import { createFixture, navigation, paths } from '../fixtures/book';

const children = Array.from({ length: 503 }, (_, index) => {
  const target = index === 499 ? 'Text/two.xhtml#second' : index === 501 ? 'Text/missing.xhtml' : 'Text/one.xhtml#start';
  return `<li><a href="${target}">第 ${index + 1} 小节</a></li>`;
}).join('');
const tree = `<li><span>第一部 · 分组</span><ol>${children}</ol></li><li><a href="Text/one.xhtml#start">附录</a></li>`;
const longNavigation = navigation.replace(/<ol>.*<\/ol>/, `<ol>${tree}</ol>`);

async function importBook(page: Page, name: string, toc: string) {
  await page.getByLabel('选择 EPUB 文件').setInputFiles({
    name, mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.nav]: toc })),
  });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
}

for (const layout of ['desktop sidebar', 'narrow dialog']) {
  test(`book contents pages keep ancestors and reach entries after 500 (${layout})`, async ({ page }) => {
    const narrow = layout === 'narrow dialog';
    if (narrow) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await importBook(page, 'large-directory.epub', longNavigation);
    const opener = page.getByRole('button', { name: '书籍目录', exact: true });
    const dialog = page.getByRole('dialog', { name: '书籍目录', exact: true });
    if (narrow) await opener.click();
    const contents = (narrow ? dialog : page.locator('.sidebar')).getByRole('navigation', { name: '书籍目录', exact: true });
    const rows = contents.locator('ol li');
    const next = contents.getByRole('button', { name: '下一页', exact: true });
    const previous = contents.getByRole('button', { name: '上一页', exact: true });
    const late = contents.getByRole('button', { name: '第 500 小节', exact: true });
    await expect(rows).toHaveCount(500);
    await expect(late).toHaveCount(0);
    await expect(contents.getByText('第 1–500 项，共 505 项', { exact: true })).toBeVisible();
    const nextButton = (await next.boundingBox())!;
    const previousButton = (await previous.boundingBox())!;
    expect(Math.abs(nextButton.y - previousButton.y)).toBeLessThan(1);
    const group = contents.locator('details').filter({ hasText: '第一部 · 分组' });
    await group.locator('summary').click();
    await expect(group).toHaveJSProperty('open', false);
    await next.press('Enter');
    await expect(next).toBeFocused();
    await expect(next).toBeDisabled();
    await expect(contents.getByText('第 501–505 项，共 505 项', { exact: true })).toBeVisible();
    await expect(rows).toHaveCount(6);
    await expect(group.getByRole('button', { name: '第 500 小节', exact: true })).toBeVisible();
    await expect(contents.getByText('第 502 小节（链接不可用）', { exact: true })).toHaveAttribute('title', '目标不是可打开的书内 XHTML 文件。');
    await expect(late).toHaveAttribute('title', `${paths.two}#second`);
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    await late.click();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
    await expect(page.frameLocator('iframe[title="阅读预览"]').locator('#second')).toHaveAttribute('data-selected', 'true');
    if (narrow) {
      await expect(dialog).toBeHidden();
      await opener.click();
    }
    await expect(contents.getByText('第 501–505 项，共 505 项', { exact: true })).toBeVisible();
    await previous.press('Enter');
    await expect(previous).toBeFocused();
    await expect(previous).toBeDisabled();
    await expect(rows).toHaveCount(500);
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
    await expect(page.locator('.modified')).toHaveCount(0);

    await next.press('Enter');
    if (narrow) await dialog.getByRole('button', { name: '关闭目录', exact: true }).click();
    await importBook(page, 'another-directory.epub', longNavigation.replace('第一部 · 分组', '另一部 · 分组'));
    if (narrow) await opener.click();
    await expect(contents.getByText('第 1–500 项，共 505 项', { exact: true })).toBeVisible();
    await expect(contents.getByText('另一部 · 分组', { exact: true })).toBeVisible();
  });
}
