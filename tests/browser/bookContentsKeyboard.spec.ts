import { expect, test } from '@playwright/test';
import { createFixture, navigation, paths } from '../fixtures/book';

const early = Array.from({ length: 499 }, (_, index) => `<li><a href="Text/one.xhtml#start">检索 前段 ${index + 1}</a></li>`).join('');
const later = '<li><a href="Text/missing.xhtml">检索 末页缺失</a></li><li><span>末页分组</span><ol>' +
  '<li><a href="Text/two.xhtml#second">检索 末页首个链接</a></li><li><a href="Text/two.xhtml#">检索 末页另一链接</a></li></ol></li>';
const toc = navigation.replace(/<ol>.*<\/ol>/, `<ol><li><span>卷内目录</span><ol><li><a href="Text/missing.xhtml">检索 前段缺失</a></li>${early}${later}</ol></li></ol>`);
const browsingToc = navigation.replace(/<ol>.*<\/ol>/, '<ol><li><a href="Text/one.xhtml#start">可用甲</a></li>' +
  '<li><span>折叠分组</span><ol><li><a href="Text/two.xhtml#second">组内条目</a></li></ol></li>' +
  '<li><a href="Text/missing.xhtml">失效条目</a></li><li><a href="Text/two.xhtml#second">可用乙</a></li>' +
  '<li><a href="Text/two.xhtml#">可用丙</a></li></ol>');
const missingPageToc = navigation.replace(/<ol>.*<\/ol>/, `<ol>${early}<li><a href="Text/one.xhtml#start">检索 前段 500</a></li>
  <li><a href="Text/missing.xhtml">检索 末页缺失</a></li></ol>`);

for (const layout of ['desktop sidebar', 'narrow dialog']) {
  test(`directory keyboard moves from the filter to the first openable result on the page (${layout})`, async ({ page }) => {
    const narrow = layout === 'narrow dialog';
    if (narrow) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({
      name: 'directory-keyboard.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.nav]: toc })),
    });
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    const dialog = page.getByRole('dialog', { name: '书籍目录', exact: true });
    if (narrow) await page.getByRole('button', { name: '书籍目录', exact: true }).click();
    const contents = (narrow ? dialog : page.locator('.sidebar')).getByRole('navigation', { name: '书籍目录', exact: true });
    const filter = contents.getByRole('textbox', { name: '筛选书籍目录标题', exact: true });
    const onlyMissing = contents.getByText('检索 前段缺失（链接不可用）', { exact: true });
    await filter.fill('前段缺失');
    await expect(onlyMissing).toBeVisible();
    expect(await filter.evaluate(element => element.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })))).toBe(true);
    await expect(filter).toBeFocused();

    await filter.fill('检索');
    await expect(contents.getByText('第 1–500 项，共 503 项', { exact: true })).toBeVisible();
    const first = contents.getByRole('button', { name: '检索 前段 1', exact: true });
    await filter.press('Shift+ArrowDown');
    await expect(filter).toBeFocused();
    await filter.press('ArrowDown');
    await expect(first).toBeFocused();
    await expect(first).toBeInViewport({ ratio: 0.95 });
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    await page.keyboard.press('Shift+ArrowUp');
    await expect(first).toBeFocused();
    const directoryScroll = narrow ? dialog : page.locator('.sidebar .book-files');
    await directoryScroll.evaluate(element => { element.scrollTop = element.scrollHeight; });
    await expect(filter).not.toBeInViewport();
    await page.keyboard.press('ArrowUp');
    await expect(filter).toBeFocused();
    await expect(filter).toBeInViewport({ ratio: 0.95 });
    await expect(filter).toHaveValue('检索');
    await expect(contents.getByText('第 1–500 项，共 503 项', { exact: true })).toBeVisible();

    await contents.getByRole('button', { name: '下一页', exact: true }).press('Enter');
    await expect(contents.getByText('第 501–503 项，共 503 项', { exact: true })).toBeVisible();
    const branch = contents.locator('details').filter({ hasText: '末页分组' }).last();
    await branch.locator(':scope > summary').click();
    await expect(branch).toHaveJSProperty('open', false);
    await filter.click();
    const sourceSelection = page.getByLabel('源码选区统计', { exact: true });
    const before = await sourceSelection.textContent();
    const target = contents.getByRole('button', { name: '检索 末页首个链接', exact: true });
    await expect(target).toBeHidden();
    await page.keyboard.press('ArrowDown');
    await expect(branch).toHaveJSProperty('open', true);
    await expect(target).toBeFocused();
    await expect(target).toBeInViewport({ ratio: 0.95 });
    await expect(filter).toHaveValue('检索');
    await expect(sourceSelection).toHaveText(before!);
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);

    await page.keyboard.press('ArrowUp');
    await expect(filter).toBeFocused();
    await expect(filter).toHaveValue('检索');
    await expect(contents.getByText('第 501–503 项，共 503 项', { exact: true })).toBeVisible();
    await expect(branch).toHaveJSProperty('open', true);
    await expect(sourceSelection).toHaveText(before!);
    await page.keyboard.press('ArrowDown');
    await expect(target).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
    await expect(page.frameLocator('iframe[title="阅读预览"]').locator('#second')).toHaveAttribute('data-selected', 'true');
    await expect(page.locator('.modified')).toHaveCount(0);
  });

  test(`directory keyboard browses openable entries without opening collapsed groups (${layout})`, async ({ page }) => {
    const narrow = layout === 'narrow dialog';
    if (narrow) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({
      name: 'directory-browsing.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.nav]: browsingToc })),
    });
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    const dialog = page.getByRole('dialog', { name: '书籍目录', exact: true });
    if (narrow) await page.getByRole('button', { name: '书籍目录', exact: true }).click();
    const contents = (narrow ? dialog : page.locator('.sidebar')).getByRole('navigation', { name: '书籍目录', exact: true });
    const link = (name: string) => contents.getByRole('button', { name, exact: true });
    const branch = contents.locator('details').filter({ hasText: '折叠分组' });
    await branch.locator('summary').click();
    await expect(branch).toHaveJSProperty('open', false);
    await link('可用甲').focus();
    await page.keyboard.press('ArrowDown');
    await expect(link('可用乙')).toBeFocused();
    await expect(branch).toHaveJSProperty('open', false);
    await page.keyboard.press('Shift+ArrowDown');
    await expect(link('可用乙')).toBeFocused();
    await page.keyboard.press('End');
    await expect(link('可用丙')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(link('可用丙')).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(link('可用乙')).toBeFocused();
    await page.keyboard.press('Home');
    await expect(link('可用甲')).toBeFocused();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);

    await branch.locator('summary').click();
    await expect(branch).toHaveJSProperty('open', true);
    await link('可用甲').focus();
    await page.keyboard.press('ArrowDown');
    await expect(link('组内条目')).toBeFocused();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    await page.keyboard.press('Enter');
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
    await expect(page.frameLocator('iframe[title="阅读预览"]').locator('#second')).toHaveAttribute('data-selected', 'true');
  });

  test(`directory keyboard turns pages and focuses the first openable result (${layout})`, async ({ page }) => {
    const narrow = layout === 'narrow dialog';
    if (narrow) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({
      name: 'directory-keyboard-paging.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.nav]: toc })),
    });
    const chapter = page.locator('.breadcrumbs strong');
    await expect(chapter).toHaveText(paths.one);
    const dialog = page.getByRole('dialog', { name: '书籍目录', exact: true });
    if (narrow) await page.getByRole('button', { name: '书籍目录', exact: true }).click();
    const contents = (narrow ? dialog : page.locator('.sidebar')).getByRole('navigation', { name: '书籍目录', exact: true });
    const filter = contents.getByRole('textbox', { name: '筛选书籍目录标题', exact: true });
    const firstRange = contents.getByText('第 1–500 项，共 503 项', { exact: true });
    const lastRange = contents.getByText('第 501–503 项，共 503 项', { exact: true });
    const first = contents.getByRole('button', { name: '检索 前段 1', exact: true });
    const second = contents.getByRole('button', { name: '检索 前段 2', exact: true });
    const lastPageFirst = contents.getByRole('button', { name: '检索 末页首个链接', exact: true });
    const sourceSelection = page.getByLabel('源码选区统计', { exact: true });
    const before = await sourceSelection.textContent();

    await filter.fill('检索');
    await filter.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(second).toBeFocused();
    await page.keyboard.press('Shift+PageDown');
    await expect(second).toBeFocused();
    await expect(firstRange).toBeVisible();
    await page.keyboard.press('PageDown');
    await expect(lastRange).toBeVisible();
    await expect(lastPageFirst).toBeFocused();
    await expect(lastPageFirst).toBeInViewport({ ratio: 0.95 });
    await expect(filter).toHaveValue('检索');
    await expect(chapter).toHaveText(paths.one);
    await expect(sourceSelection).toHaveText(before!);

    expect(await lastPageFirst.evaluate(element => element.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true })))).toBe(true);
    await expect(lastPageFirst).toBeFocused();
    await expect(lastRange).toBeVisible();
    await page.keyboard.press('PageUp');
    await expect(firstRange).toBeVisible();
    await expect(first).toBeFocused();
    await expect(first).toBeInViewport({ ratio: 0.95 });
    expect(await first.evaluate(element => element.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true, cancelable: true })))).toBe(true);
    await expect(firstRange).toBeVisible();
    await expect(first).toBeFocused();

    await page.keyboard.press('PageDown');
    await expect(lastPageFirst).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(chapter).toHaveText(paths.two);
    await expect(page.frameLocator('iframe[title="阅读预览"]').locator('#second')).toHaveAttribute('data-selected', 'true');
  });
}

test('directory keyboard keeps the new page when every link there is unavailable', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({
    name: 'directory-keyboard-missing-page.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.nav]: missingPageToc })),
  });
  const chapter = page.locator('.breadcrumbs strong');
  await expect(chapter).toHaveText(paths.one);
  const contents = page.locator('.sidebar').getByRole('navigation', { name: '书籍目录', exact: true });
  const filter = contents.getByRole('textbox', { name: '筛选书籍目录标题', exact: true });
  const first = contents.getByRole('button', { name: '检索 前段 1', exact: true });
  await filter.fill('检索');
  await filter.press('ArrowDown');
  await expect(first).toBeFocused();
  const unhandled = await first.evaluate(element => {
    const input = element.closest('nav')!.querySelector('input')!;
    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    const unhandled = element.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }));
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    return unhandled;
  });
  expect(unhandled).toBe(true);
  await expect(first).toBeFocused();
  await expect(contents.getByText('第 1–500 项，共 501 项', { exact: true })).toBeVisible();

  await page.keyboard.press('PageDown');
  await expect(contents.getByText('第 501–501 项，共 501 项', { exact: true })).toBeVisible();
  await expect(contents.getByText('检索 末页缺失（链接不可用）', { exact: true })).toBeVisible();
  await expect(filter).toBeFocused();
  await expect(filter).toBeInViewport({ ratio: 0.95 });
  await expect(filter).toHaveValue('检索');
  await expect(chapter).toHaveText(paths.one);
});
