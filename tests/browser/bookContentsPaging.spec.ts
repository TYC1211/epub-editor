import { expect, test, type Page } from '@playwright/test';
import { createFixture, navigation, paths } from '../fixtures/book';

const children = Array.from({ length: 503 }, (_, index) => {
  const target = index === 499 ? 'Text/two.xhtml#second' : index === 501 ? 'Text/missing.xhtml' : 'Text/one.xhtml#start';
  return `<li><a href="${target}">第 ${index + 1} 小节</a></li>`;
}).join('');
const tree = `<li><span>第一部 · 分组</span><ol>${children}</ol></li><li><a href="Text/one.xhtml#start">附录</a></li>`;
const longNavigation = navigation.replace(/<ol>.*<\/ol>/, `<ol>${tree}</ol>`);
const nestedGroups = `<li><a href="Text/one.xhtml#start">外层分组</a><ol><li><span>内层分组</span><ol>${children}</ol></li></ol></li>`;
const nestedNavigation = navigation.replace(/<ol>.*<\/ol>/, `<ol>${nestedGroups}</ol>`);
const batchNavigation = navigation.replace(/<ol>.*<\/ol>/,
  `<ol>${nestedGroups}<li><span>末页分组</span><ol><li><a href="Text/two.xhtml#second">独立小节</a></li></ol></li></ol>`);

async function importBook(page: Page, name: string, toc: string) {
  await page.getByLabel('选择 EPUB 文件').setInputFiles({
    name, mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.nav]: toc })),
  });
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
}

test('locating the current chapter does not move focus during same-task source composition', async ({ page }) => {
  await page.goto('/');
  await importBook(page, 'directory-composition.epub', navigation);
  const contents = page.locator('.sidebar').getByRole('navigation', { name: '书籍目录', exact: true });
  const locate = contents.getByRole('button', { name: '定位当前章节', exact: true });
  const target = contents.getByRole('button', { name: '第一章', exact: true });
  const source = page.locator('.cm-content');
  await source.focus();
  await expect(locate).toBeEnabled();
  const compositionKeepsFocus = await source.evaluate(element => {
    const button = [...document.querySelectorAll<HTMLButtonElement>('.sidebar .contents-tree button')]
      .find(item => item.textContent === '定位当前章节');
    if (!button || button.disabled) throw new Error('Directory locator was not enabled');
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    return document.activeElement === element;
  });
  expect(compositionKeepsFocus).toBe(true);
  await expect(source).toBeFocused();
  await expect(locate).toBeDisabled();
  await source.dispatchEvent('compositionend');
  await expect(locate).toBeEnabled();
  await expect(source).toBeFocused();
  await locate.press('Enter');
  await expect(target).toBeFocused();
  await expect(page.locator('.modified')).toHaveCount(0);
});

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
    const marked = contents.locator('button[aria-current="page"]');
    const highlighted = contents.locator('button.current');
    const hint = contents.getByText('含当前章节', { exact: true });
    const pageHint = (number: number) => contents.getByText(`当前章节在第 ${number} 页`, { exact: true });
    const locate = contents.getByRole('button', { name: '定位当前章节', exact: true });
    const late = contents.getByRole('button', { name: '第 500 小节', exact: true });
    await expect(rows).toHaveCount(500);
    await expect(late).toHaveCount(0);
    await expect(contents.getByText('第 1–500 项，共 505 项', { exact: true })).toBeVisible();
    await expect(highlighted).toHaveCount(1);
    await expect(highlighted).toHaveText('第 1 小节');
    await expect(marked).toHaveText('第 1 小节');
    const nextButton = (await next.boundingBox())!;
    const previousButton = (await previous.boundingBox())!;
    expect(Math.abs(nextButton.y - previousButton.y)).toBeLessThan(1);
    const group = contents.locator('details').filter({ hasText: '第一部 · 分组' });
    await group.locator('summary').click();
    await expect(group).toHaveJSProperty('open', false);
    await expect(marked).toBeHidden();
    await expect(hint).toBeVisible();
    await expect(pageHint(1)).toHaveCount(0);
    await next.press('Enter');
    await expect(next).toBeFocused();
    await expect(next).toBeDisabled();
    await expect(contents.getByText('第 501–505 项，共 505 项', { exact: true })).toBeVisible();
    await expect(rows).toHaveCount(6);
    await expect(marked).toHaveCount(0);
    await expect(highlighted).toHaveCount(0);
    await expect(hint).toHaveCount(0);
    await expect(pageHint(1)).toBeVisible();
    await expect(locate).toHaveAccessibleDescription('当前章节在第 1 页');
    await expect(group).toHaveJSProperty('open', false);
    await group.locator('summary').click();
    await expect(group.getByRole('button', { name: '第 500 小节', exact: true })).toBeVisible();
    await expect(contents.getByText('第 502 小节（目标文件不存在）', { exact: true })).toHaveAttribute('title', '目录目标文件不存在：OPS/Text/missing.xhtml');
    await expect(late).toHaveAttribute('title', `${paths.two}#second`);
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    await late.click();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
    await expect(page.frameLocator('iframe[title="阅读预览"]').locator('#second')).toHaveAttribute('data-selected', 'true');
    if (narrow) {
      await expect(dialog).toBeHidden();
      await opener.click();
    }
    await expect(marked).toHaveText('第 500 小节');
    await expect(highlighted).toHaveText('第 500 小节');
    await expect(pageHint(2)).toHaveCount(0);
    await expect(contents.getByText('第 501–505 项，共 505 项', { exact: true })).toBeVisible();
    await previous.press('Enter');
    await expect(previous).toBeFocused();
    await expect(previous).toBeDisabled();
    await expect(rows).toHaveCount(500);
    await expect(group).toHaveJSProperty('open', true);
    await expect(marked).toHaveCount(0);
    await expect(highlighted).toHaveCount(0);
    await expect(pageHint(2)).toBeVisible();
    await expect(locate).toHaveAccessibleDescription('当前章节在第 2 页');
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
    await expect(page.locator('.modified')).toHaveCount(0);

    await next.press('Enter');
    await group.locator('summary').click();
    await expect(group).toHaveJSProperty('open', false);
    await expect(hint).toBeVisible();
    if (narrow) await dialog.getByRole('button', { name: '关闭目录', exact: true }).click();
    await importBook(page, 'another-directory.epub', longNavigation.replace('第一部 · 分组', '另一部 · 分组'));
    if (narrow) await opener.click();
    await expect(contents.getByText('第 1–500 项，共 505 项', { exact: true })).toBeVisible();
    await expect(contents.getByText('另一部 · 分组', { exact: true })).toBeVisible();
    await expect(contents.locator('details').filter({ hasText: '另一部 · 分组' })).toHaveJSProperty('open', true);
  });

  test(`filtered directory remembers each nested group when paging (${layout})`, async ({ page }) => {
    const narrow = layout === 'narrow dialog';
    if (narrow) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await importBook(page, 'nested-directory.epub', nestedNavigation);
    const dialog = page.getByRole('dialog', { name: '书籍目录', exact: true });
    if (narrow) await page.getByRole('button', { name: '书籍目录', exact: true }).click();
    const contents = (narrow ? dialog : page.locator('.sidebar')).getByRole('navigation', { name: '书籍目录', exact: true });
    const filter = contents.getByRole('textbox', { name: '筛选书籍目录标题', exact: true });
    const outerTitle = contents.locator('summary').filter({ hasText: '外层分组' });
    const outer = outerTitle.locator('..');
    const innerTitle = contents.locator('summary').filter({ hasText: '内层分组' });
    const inner = innerTitle.locator('..');
    const next = contents.getByRole('button', { name: '下一页', exact: true });
    const outerHint = outerTitle.getByText('含当前章节', { exact: true });
    const innerHint = innerTitle.getByText('含当前章节', { exact: true });
    const marked = contents.locator('button[aria-current="page"]');

    await outerTitle.press('ArrowLeft');
    await expect(outer).toHaveJSProperty('open', false);
    await expect(marked).toHaveText('外层分组');
    await expect(marked).toBeVisible();
    await expect(outerHint).toHaveCount(0);

    await filter.fill('小节');
    await expect(contents.getByText('第 1–500 项，共 503 项', { exact: true })).toBeVisible();
    await innerTitle.click();
    await expect(inner).toHaveJSProperty('open', false);
    await expect(innerHint).toBeVisible();
    await expect(outerHint).toBeHidden();
    await outerTitle.press('ArrowLeft');
    await expect(outerHint).toBeVisible();
    await expect(innerHint).toBeHidden();
    await outerTitle.press('ArrowRight');
    await expect(innerHint).toBeVisible();
    await next.press('Enter');
    await expect(contents.getByText('第 501–503 项，共 503 项', { exact: true })).toBeVisible();
    await expect(outer).toHaveJSProperty('open', true);
    await expect(inner).toHaveJSProperty('open', false);
    await expect(innerHint).toHaveCount(0);
    await contents.getByRole('button', { name: '上一页', exact: true }).press('Enter');
    await expect(inner).toHaveJSProperty('open', false);
    await expect(innerHint).toBeVisible();

    await filter.press('ArrowDown');
    await expect(contents.getByRole('button', { name: '第 1 小节', exact: true })).toBeFocused();
    await expect(innerHint).toBeHidden();
    await next.press('Enter');
    await expect(inner).toHaveJSProperty('open', true);
    await innerTitle.click();
    await expect(inner).toHaveJSProperty('open', false);
    await filter.fill('第 1 小节');
    await expect(inner).toHaveJSProperty('open', true);
    await expect(outer).toHaveJSProperty('open', true);
    await expect(contents.getByRole('button', { name: '第 1 小节', exact: true })).toBeVisible();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  });

  test(`directory bulk group controls stay on the current page (${layout})`, async ({ page }) => {
    const narrow = layout === 'narrow dialog';
    if (narrow) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await importBook(page, 'batch-directory.epub', batchNavigation);
    const dialog = page.getByRole('dialog', { name: '书籍目录', exact: true });
    if (narrow) await page.getByRole('button', { name: '书籍目录', exact: true }).click();
    const contents = (narrow ? dialog : page.locator('.sidebar')).getByRole('navigation', { name: '书籍目录', exact: true });
    const filter = contents.getByRole('textbox', { name: '筛选书籍目录标题', exact: true });
    const collapse = contents.getByRole('button', { name: '折叠本页分组', exact: true });
    const expand = contents.getByRole('button', { name: '展开本页分组', exact: true });
    const groupStates = () => contents.locator('details').evaluateAll(groups => groups.map(group => (group as HTMLDetailsElement).open));
    const hint = contents.locator('summary').filter({ hasText: '外层分组' }).getByText('含当前章节', { exact: true });
    const sourceSelection = page.getByLabel('源码选区统计', { exact: true });
    const before = await sourceSelection.textContent();

    await filter.fill('小节');
    await expect(contents.getByText('第 1–500 项，共 504 项', { exact: true })).toBeVisible();
    await expect(collapse).toBeEnabled();
    await collapse.click();
    await expect(collapse).toBeFocused();
    await expect.poll(groupStates).toEqual([false, false]);
    await expect(hint).toBeVisible();
    if (!narrow) await expect(page.locator('.sidebar-contents')).toHaveJSProperty('open', true);

    await contents.getByRole('button', { name: '下一页', exact: true }).press('Enter');
    await expect(contents.getByText('第 501–504 项，共 504 项', { exact: true })).toBeVisible();
    await expect.poll(groupStates).toEqual([false, false, true]);
    await expand.click();
    await expect(expand).toBeFocused();
    await expect.poll(groupStates).toEqual([true, true, true]);
    await contents.getByRole('button', { name: '上一页', exact: true }).press('Enter');
    await expect.poll(groupStates).toEqual([true, true]);

    await filter.focus();
    await filter.evaluate(element => {
      const button = [...element.closest('nav')!.querySelectorAll('button')].find(item => item.textContent === '折叠本页分组')!;
      element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      button.click();
      element.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    });
    await expect(filter).toBeFocused();
    await expect.poll(groupStates).toEqual([true, true]);
    await expect(filter).toHaveValue('小节');
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    await expect(sourceSelection).toHaveText(before!);

    await filter.fill('外层分组');
    await expect(contents.getByRole('button', { name: '外层分组', exact: true })).toBeVisible();
    await expect(expand).toHaveCount(0);
    await expect(collapse).toHaveCount(0);
  });

  test(`locating the current chapter reveals its first directory link (${layout})`, async ({ page }) => {
    const narrow = layout === 'narrow dialog';
    if (narrow) await page.setViewportSize({ width: 390, height: 844 });
    const earlier = '<li><a href="nav.xhtml">前段</a></li>'.repeat(680);
    const current = '<li><span>后段分组</span><ol><li><a href="Text/two.xhtml#second">当前章首条链接</a></li>' +
      '<li><a href="Text/two.xhtml#">同章另一链接</a></li></ol></li>';
    const other = '<li><span>末尾分组</span><ol><li><a href="nav.xhtml">末尾</a></li></ol></li>';
    const toc = navigation.replace(/<ol>.*<\/ol>/, `<ol><li><span>卷内分组</span><ol>${earlier}${current}${other}</ol></li></ol>`);
    await page.goto('/');
    await importBook(page, 'locate-directory.epub', toc);
    await page.getByRole('button', { name: '下一章', exact: true }).click();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
    const reading = page.frameLocator('iframe[title="阅读预览"]');
    await reading.getByText('第二章的原始文字。', { exact: true }).click();
    await expect(reading.locator('[data-selected]')).toHaveText('第二章的原始文字。');
    const sourceSelection = page.getByLabel('源码选区统计', { exact: true });
    const selected = await sourceSelection.textContent();
    const readingScroll = () => reading.locator('body').evaluate(() => window.scrollY);
    const sourceScroll = () => page.locator('.cm-scroller').evaluate(element => element.scrollTop);
    const priorReadingScroll = await readingScroll();
    const priorSourceScroll = await sourceScroll();

    const dialog = page.getByRole('dialog', { name: '书籍目录', exact: true });
    if (narrow) await page.getByRole('button', { name: '书籍目录', exact: true }).click();
    const contents = (narrow ? dialog : page.locator('.sidebar')).getByRole('navigation', { name: '书籍目录', exact: true });
    const locate = contents.getByRole('button', { name: '定位当前章节', exact: true });
    const filter = contents.getByRole('textbox', { name: '筛选书籍目录标题', exact: true });
    const marked = contents.locator('button[aria-current="page"]');
    const highlighted = contents.locator('button.current');
    const target = contents.getByRole('button', { name: '当前章首条链接', exact: true });
    const alternate = contents.getByRole('button', { name: '同章另一链接', exact: true });
    const currentPageHint = contents.getByText('当前章节在第 2 页', { exact: true });
    await expect(contents.getByText('第 1–500 项，共 686 项', { exact: true })).toBeVisible();
    await expect(locate).toBeEnabled();
    await expect(currentPageHint).toBeVisible();
    await locate.press('Enter');
    await expect(contents.getByText('第 501–686 项，共 686 项', { exact: true })).toBeAttached();
    await expect(target).toBeFocused();
    await expect(target).toBeInViewport({ ratio: 0.95 });
    await expect(target).toHaveAttribute('title', `${paths.two}#second`);
    await expect(currentPageHint).toHaveCount(0);
    await expect(marked).toHaveText('当前章首条链接');
    await expect(highlighted).toHaveText('当前章首条链接');
    await expect(alternate).toBeEnabled();

    await filter.fill('同章另一链接');
    await expect(marked).toHaveText('同章另一链接');
    await expect(highlighted).toHaveText('同章另一链接');
    await locate.press('Enter');
    await expect(alternate).toBeFocused();
    await filter.fill('前段');
    await expect(marked).toHaveCount(0);
    await expect(highlighted).toHaveCount(0);
    const clearAndLocate = contents.getByRole('button', { name: '清空筛选并定位', exact: true });
    await expect(currentPageHint).toHaveCount(0);
    await expect(clearAndLocate).not.toHaveAttribute('aria-describedby');
    await clearAndLocate.press('Enter');
    await expect(filter).toHaveValue('');
    await expect(target).toBeFocused();
    await expect(marked).toHaveText('当前章首条链接');

    const subgroup = contents.locator('details').filter({ hasText: '后段分组' }).last();
    const otherGroup = contents.locator('details').filter({ hasText: '末尾分组' }).last();
    await subgroup.locator(':scope > summary').click();
    await otherGroup.locator(':scope > summary').click();
    await expect(subgroup).toHaveJSProperty('open', false);
    await expect(otherGroup).toHaveJSProperty('open', false);
    const hint = subgroup.getByText('含当前章节', { exact: true });
    await expect(hint).toBeVisible();
    await expect(otherGroup.getByText('含当前章节', { exact: true })).toHaveCount(0);
    await locate.click();
    await expect(subgroup).toHaveJSProperty('open', true);
    await expect(otherGroup).toHaveJSProperty('open', false);
    await expect(hint).toBeHidden();
    await expect(target).toBeFocused();
    await expect(target).toBeInViewport({ ratio: 0.95 });
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
    await expect(reading.locator('[data-selected]')).toHaveText('第二章的原始文字。');
    await expect(sourceSelection).toHaveText(selected!);
    await expect.poll(readingScroll).toBe(priorReadingScroll);
    await expect.poll(sourceScroll).toBe(priorSourceScroll);
    await expect(page.locator('.modified')).toHaveCount(0);

    if (narrow) await dialog.getByRole('button', { name: '关闭目录', exact: true }).click();
    await page.getByRole('button', { name: '上一章', exact: true }).click();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    if (narrow) await page.getByRole('button', { name: '书籍目录', exact: true }).click();
    await expect(locate).toBeDisabled();
    await expect(locate).toHaveAttribute('title', '当前章节不在书籍目录中');
    await expect(contents.getByText('第 501–686 项，共 686 项', { exact: true })).toBeAttached();
    await expect(marked).toHaveCount(0);
    await expect(currentPageHint).toHaveCount(0);
  });
}
