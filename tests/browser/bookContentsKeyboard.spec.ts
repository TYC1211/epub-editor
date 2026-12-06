import { expect, test } from '@playwright/test';
import { createFixture, navigation, paths } from '../fixtures/book';

const early = Array.from({ length: 499 }, (_, index) => `<li><a href="Text/one.xhtml#start">检索 前段 ${index + 1}</a></li>`).join('');
const later = '<li><a href="Text/missing.xhtml">检索 末页缺失</a></li><li><span>末页分组</span><ol>' +
  '<li><a href="Text/two.xhtml#second">检索 末页首个链接</a></li><li><a href="Text/two.xhtml#">检索 末页另一链接</a></li></ol></li>';
const toc = navigation.replace(/<ol>.*<\/ol>/, `<ol><li><span>卷内目录</span><ol><li><a href="Text/missing.xhtml">检索 前段缺失</a></li>${early}${later}</ol></li></ol>`);
const browsingToc = navigation.replace(/<ol>.*<\/ol>/, '<ol><li><a href="Text/one.xhtml#start">可用甲</a>' +
  '<ol><li><a href="Text/missing.xhtml">起始项失效</a></li></ol></li>' +
  '<li><span>折叠分组</span><ol><li><a href="Text/two.xhtml#second">组内条目</a></li></ol></li>' +
  '<li><a href="Text/missing.xhtml">失效条目</a></li><li><a href="Text/two.xhtml#second">可用乙</a></li>' +
  '<li><a href="Text/two.xhtml#">可用丙</a></li></ol>');
const groupingToc = navigation.replace(/<ol>.*<\/ol>/, '<ol><li><span>检索 外层分组</span><ol>' +
  '<li><a href="Text/two.xhtml#second">检索 内层分组</a><ol><li><a href="Text/two.xhtml#second">检索 子章节</a></li></ol></li>' +
  '</ol></li><li><a href="Text/one.xhtml#start">检索 顶层条目</a></li></ol>');
const missing = Array.from({ length: 500 }, (_, index) => `<li><a href="Text/missing.xhtml">检索 缺失 ${index + 1}</a></li>`).join('');
const missingPageToc = navigation.replace(/<ol>.*<\/ol>/, `<ol>${early}<li><a href="Text/one.xhtml#start">检索 前段 500</a></li>
  ${missing}<li><span>末页分组</span><ol><li><a href="Text/two.xhtml#second">检索 末页可用</a></li></ol></li></ol>`);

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
    const onlyMissing = contents.getByText('检索 前段缺失（目标文件不存在）', { exact: true });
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
    const groupTitle = branch.locator('summary');
    const firstGroupTitle = contents.locator('summary').filter({ hasText: '可用甲' });
    const filter = contents.getByRole('textbox', { name: '筛选书籍目录标题', exact: true });
    await groupTitle.click();
    await expect(branch).toHaveJSProperty('open', false);
    await firstGroupTitle.focus();
    await expect(firstGroupTitle).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(filter).toBeFocused();
    await firstGroupTitle.focus();
    await page.keyboard.press('Enter');
    await expect(firstGroupTitle.locator('..')).toHaveJSProperty('open', false);
    await page.keyboard.press('ArrowDown');
    await expect(link('可用甲')).toBeFocused();
    await expect(firstGroupTitle.locator('..')).toHaveJSProperty('open', false);

    await groupTitle.focus();
    await page.keyboard.press('Shift+ArrowDown');
    await expect(groupTitle).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(link('可用乙')).toBeFocused();
    await expect(branch).toHaveJSProperty('open', false);
    await groupTitle.focus();
    await page.keyboard.press('ArrowUp');
    await expect(link('可用甲')).toBeFocused();
    await groupTitle.focus();
    await page.keyboard.press('End');
    await expect(link('可用丙')).toBeFocused();
    await groupTitle.focus();
    await page.keyboard.press('Home');
    await expect(link('可用甲')).toBeFocused();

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

    await groupTitle.click();
    await expect(branch).toHaveJSProperty('open', true);
    await link('可用甲').focus();
    await page.keyboard.press('ArrowDown');
    await expect(link('组内条目')).toBeFocused();
    await groupTitle.focus();
    await page.keyboard.press('ArrowDown');
    await expect(link('组内条目')).toBeFocused();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    await page.keyboard.press('Enter');
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
    await expect(page.frameLocator('iframe[title="阅读预览"]').locator('#second')).toHaveAttribute('data-selected', 'true');
  });

  test(`directory left and right keys manage nested groups and return to headings (${layout})`, async ({ page }) => {
    const narrow = layout === 'narrow dialog';
    if (narrow) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({
      name: 'directory-keyboard-groups.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.nav]: groupingToc })),
    });
    const chapter = page.locator('.breadcrumbs strong');
    await expect(chapter).toHaveText(paths.one);
    const dialog = page.getByRole('dialog', { name: '书籍目录', exact: true });
    if (narrow) await page.getByRole('button', { name: '书籍目录', exact: true }).click();
    const contents = (narrow ? dialog : page.locator('.sidebar')).getByRole('navigation', { name: '书籍目录', exact: true });
    const filter = contents.getByRole('textbox', { name: '筛选书籍目录标题', exact: true });
    const outerTitle = contents.locator('summary').filter({ hasText: '检索 外层分组' });
    const innerTitle = contents.locator('summary').filter({ hasText: '检索 内层分组' });
    const outer = outerTitle.locator('..');
    const inner = innerTitle.locator('..');
    const innerLink = contents.getByRole('button', { name: '检索 内层分组', exact: true });
    const child = contents.getByRole('button', { name: '检索 子章节', exact: true });
    const rootLink = contents.getByRole('button', { name: '检索 顶层条目', exact: true });
    const sourceSelection = page.getByLabel('源码选区统计', { exact: true });
    const before = await sourceSelection.textContent();

    await filter.fill('检索');
    await innerTitle.focus();
    await expect(innerTitle).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(inner).toHaveJSProperty('open', false);
    await expect(innerTitle).toBeFocused();
    expect(await innerTitle.evaluate(element => {
      const input = element.closest('nav')!.querySelector('input')!;
      input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      const unhandled = element.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
      input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
      return unhandled;
    })).toBe(true);
    await page.keyboard.press('Shift+ArrowRight');
    await expect(inner).toHaveJSProperty('open', false);
    await page.keyboard.press('ArrowRight');
    await expect(inner).toHaveJSProperty('open', true);
    await expect(innerTitle).toBeFocused();
    expect(await innerTitle.evaluate(element => element.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })))).toBe(true);
    await expect(innerTitle).toBeFocused();

    await child.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(innerTitle).toBeFocused();
    await expect(innerTitle).toBeInViewport({ ratio: 0.95 });
    await expect(inner).toHaveJSProperty('open', true);
    await innerLink.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(innerTitle).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(inner).toHaveJSProperty('open', false);
    await page.keyboard.press('ArrowLeft');
    await expect(outerTitle).toBeFocused();
    await expect(outer).toHaveJSProperty('open', true);
    await page.keyboard.press('ArrowLeft');
    await expect(outer).toHaveJSProperty('open', false);
    expect(await outerTitle.evaluate(element => element.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true })))).toBe(true);
    await expect(outerTitle).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(outer).toHaveJSProperty('open', true);
    await expect(inner).toHaveJSProperty('open', false);
    await rootLink.focus();
    expect(await rootLink.evaluate(element => element.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true })))).toBe(true);
    await expect(rootLink).toBeFocused();
    if (!narrow) await expect(page.locator('.sidebar-contents')).toHaveJSProperty('open', true);
    await expect(filter).toHaveValue('检索');
    await expect(chapter).toHaveText(paths.one);
    await expect(sourceSelection).toHaveText(before!);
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
    await expect(contents.getByRole('combobox', { name: '跳到书籍目录页' })).toHaveCount(0);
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

    const group = contents.locator('summary').filter({ hasText: '卷内目录' });
    await group.focus();
    await expect(group).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(group.locator('..')).toHaveJSProperty('open', false);
    await page.keyboard.press('Space');
    await expect(group.locator('..')).toHaveJSProperty('open', true);
    await page.keyboard.press('Space');
    await expect(group.locator('..')).toHaveJSProperty('open', false);
    await page.keyboard.press('Shift+PageDown');
    await expect(firstRange).toBeVisible();
    await expect(group).toBeFocused();
    await page.keyboard.press('PageDown');
    await expect(lastRange).toBeVisible();
    await expect(lastPageFirst).toBeFocused();

    await group.focus();
    await expect(group).toBeFocused();
    await page.keyboard.press('PageUp');
    await expect(firstRange).toBeVisible();
    await expect(first).toBeFocused();
    await expect(filter).toHaveValue('检索');
    await expect(chapter).toHaveText(paths.one);
    await expect(sourceSelection).toHaveText(before!);

    await page.keyboard.press('PageDown');
    await expect(lastPageFirst).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(chapter).toHaveText(paths.two);
    await expect(page.frameLocator('iframe[title="阅读预览"]').locator('#second')).toHaveAttribute('data-selected', 'true');
  });

  test(`directory page picker jumps directly and preserves the current query (${layout})`, async ({ page }) => {
    const narrow = layout === 'narrow dialog';
    if (narrow) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({
      name: 'directory-page-picker.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.nav]: missingPageToc })),
    });
    const chapter = page.locator('.breadcrumbs strong');
    await expect(chapter).toHaveText(paths.one);
    const opener = page.getByRole('button', { name: '书籍目录', exact: true });
    const dialog = page.getByRole('dialog', { name: '书籍目录', exact: true });
    if (narrow) await opener.click();
    const contents = (narrow ? dialog : page.locator('.sidebar')).getByRole('navigation', { name: '书籍目录', exact: true });
    const filter = contents.getByRole('textbox', { name: '筛选书籍目录标题', exact: true });
    const picker = contents.getByRole('combobox', { name: '跳到书籍目录页' });
    const sourceSelection = page.getByLabel('源码选区统计', { exact: true });
    const before = await sourceSelection.textContent();
    await filter.fill('检索');
    await expect(picker.locator('option')).toHaveText(['第 1 页', '第 2 页', '第 3 页']);
    await expect(picker).toHaveValue('0');
    await picker.focus();
    await picker.selectOption({ label: '第 3 页' });
    await expect(contents.getByText('第 1001–1001 项，共 1001 项', { exact: true })).toBeVisible();
    await expect(picker).toBeFocused();
    await expect(filter).toHaveValue('检索');
    await expect(chapter).toHaveText(paths.one);
    await expect(sourceSelection).toHaveText(before!);

    await picker.evaluate(element => {
      const input = element.closest('nav')!.querySelector('input')!;
      input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      (element as HTMLSelectElement).selectedIndex = 1;
      element.dispatchEvent(new Event('change', { bubbles: true }));
      input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    });
    await expect(picker).toHaveValue('2');
    await expect(picker).toBeFocused();
    await expect(contents.getByText('第 1001–1001 项，共 1001 项', { exact: true })).toBeVisible();

    if (narrow) {
      await dialog.getByRole('button', { name: '关闭目录', exact: true }).click();
      await opener.click();
      await expect(picker).toHaveValue('2');
    } else {
      await opener.click();
      const dialogPicker = dialog.getByRole('combobox', { name: '跳到书籍目录页' });
      await expect(dialogPicker).toHaveValue('0');
      await dialogPicker.selectOption('1');
      await expect(dialogPicker).toHaveValue('1');
      await dialog.getByRole('button', { name: '关闭目录', exact: true }).click();
      await expect(picker).toHaveValue('2');
    }

    await picker.selectOption({ label: '第 2 页' });
    await expect(contents.getByText('第 501–1000 项，共 1001 项', { exact: true })).toBeVisible();
    await expect(contents.getByText('检索 缺失 1（目标文件不存在）', { exact: true })).toBeVisible();
    await filter.fill('前段');
    await expect(picker).toHaveCount(0);
    await filter.fill('检索');
    await expect(picker).toHaveValue('0');
    await expect(contents.getByText('第 1–500 项，共 1001 项', { exact: true })).toBeVisible();
  });

  test(`directory keyboard continues from a page with no openable links (${layout})`, async ({ page }) => {
    const narrow = layout === 'narrow dialog';
    if (narrow) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({
      name: 'directory-keyboard-missing-page.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.nav]: missingPageToc })),
    });
    const chapter = page.locator('.breadcrumbs strong');
    await expect(chapter).toHaveText(paths.one);
    const dialog = page.getByRole('dialog', { name: '书籍目录', exact: true });
    if (narrow) await page.getByRole('button', { name: '书籍目录', exact: true }).click();
    const contents = (narrow ? dialog : page.locator('.sidebar')).getByRole('navigation', { name: '书籍目录', exact: true });
    const filter = contents.getByRole('textbox', { name: '筛选书籍目录标题', exact: true });
    const first = contents.getByRole('button', { name: '检索 前段 1', exact: true });
    const last = contents.getByRole('button', { name: '检索 末页可用', exact: true });
    const firstRange = contents.getByText('第 1–500 项，共 1001 项', { exact: true });
    const missingRange = contents.getByText('第 501–1000 项，共 1001 项', { exact: true });
    const lastRange = contents.getByText('第 1001–1001 项，共 1001 项', { exact: true });
    const sourceSelection = page.getByLabel('源码选区统计', { exact: true });
    const before = await sourceSelection.textContent();

    await filter.fill('检索');
    await expect(firstRange).toBeVisible();
    expect(await filter.evaluate(input => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true })))).toBe(true);
    await expect(firstRange).toBeVisible();
    await filter.press('ArrowDown');
    await expect(first).toBeFocused();
    const unhandledFromLink = await first.evaluate(element => {
      const input = element.closest('nav')!.querySelector('input')!;
      input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      const unhandled = element.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }));
      input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
      return unhandled;
    });
    expect(unhandledFromLink).toBe(true);
    await expect(first).toBeFocused();
    await expect(firstRange).toBeVisible();

    await page.keyboard.press('PageDown');
    await expect(missingRange).toBeVisible();
    await expect(contents.getByText('检索 缺失 1（目标文件不存在）', { exact: true })).toBeVisible();
    await expect(filter).toBeFocused();
    await expect(filter).toBeInViewport({ ratio: 0.95 });
    expect(await filter.evaluate(input => {
      input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      const unhandled = input.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }));
      input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
      return unhandled;
    })).toBe(true);
    await page.keyboard.press('Shift+PageDown');
    await expect(missingRange).toBeVisible();
    await expect(filter).toBeFocused();
    await page.keyboard.press('PageDown');
    await expect(lastRange).toBeVisible();
    await expect(last).toBeFocused();
    await expect(last).toBeInViewport({ ratio: 0.95 });

    const branch = contents.locator('details').filter({ hasText: '末页分组' });
    await branch.locator('summary').click();
    await expect(branch).toHaveJSProperty('open', false);
    await filter.focus();
    expect(await filter.evaluate(input => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true, cancelable: true })))).toBe(true);
    await expect(lastRange).toBeVisible();
    await expect(branch).toHaveJSProperty('open', false);
    await filter.press('ArrowDown');
    await expect(last).toBeFocused();

    await page.keyboard.press('PageUp');
    await expect(missingRange).toBeVisible();
    await expect(filter).toBeFocused();
    await page.keyboard.press('PageUp');
    await expect(firstRange).toBeVisible();
    await expect(first).toBeFocused();
    await expect(first).toBeInViewport({ ratio: 0.95 });
    await expect(filter).toHaveValue('检索');
    await expect(chapter).toHaveText(paths.one);
    await expect(sourceSelection).toHaveText(before!);
  });
}
