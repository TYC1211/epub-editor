import { expect, test } from '@playwright/test';
import { createFixture, navigation, paths } from '../fixtures/book';

const common = '<li><a href="Text/one.xhtml#start">共同标题</a></li>'.repeat(505);
const late = '<li><a href="Text/two.xhtml#second">独有 <em>Index</em> &amp; 校读</a></li>';
const toc = navigation.replace(/<ol>.*<\/ol>/, `<ol><li><a href="Text/one.xhtml#start">原目录分组</a><ol>${common}${late}</ol></li></ol>`);
const decomposedTitle = 'Cafe\u0301 校读';
const unicodeToc = navigation.replace('第二章</a>', `${decomposedTitle}</a>`).replace('第一章</a>', 'Cafe 校读</a>');
const whitespaceToc = navigation.replace('第二章</a>', '附录&#160; <strong>第二章</strong><br />校读</a>');

for (const layout of ['desktop sidebar', 'narrow dialog']) {
  test(`directory filtering matches pasted whitespace in a multiline title (${layout})`, async ({ page }) => {
    const narrow = layout === 'narrow dialog';
    if (narrow) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({
      name: 'whitespace-toc.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.nav]: whitespaceToc })),
    });
    const chapter = page.locator('.breadcrumbs strong');
    await expect(chapter).toHaveText(paths.one);
    const dialog = page.getByRole('dialog', { name: '书籍目录', exact: true });
    if (narrow) await page.getByRole('button', { name: '书籍目录', exact: true }).click();
    const contents = (narrow ? dialog : page.locator('.sidebar')).getByRole('navigation', { name: '书籍目录', exact: true });
    const filter = contents.getByRole('textbox', { name: '筛选书籍目录标题', exact: true });
    const match = contents.getByRole('button', { name: '附录 第二章 校读', exact: true });
    await expect(match).toBeVisible();

    const query = '  附录\u00a0 第二章\u3000  校读  ';
    await filter.fill(query);
    await expect(contents.getByText('1 / 2 个目录项', { exact: true })).toBeVisible();
    await expect(filter).toHaveValue(query);
    await expect(match).toBeVisible();
    await expect(chapter).toHaveText(paths.one);
    await match.click();
    await expect(chapter).toHaveText(paths.two);
    await expect(page.frameLocator('iframe[title="阅读预览"]').locator('#second')).toHaveAttribute('data-selected', 'true');
  });

  test(`directory filtering matches equivalent Unicode titles (${layout})`, async ({ page }) => {
    const narrow = layout === 'narrow dialog';
    if (narrow) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({
      name: 'unicode-toc.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.nav]: unicodeToc })),
    });
    const chapter = page.locator('.breadcrumbs strong');
    await expect(chapter).toHaveText(paths.one);
    const dialog = page.getByRole('dialog', { name: '书籍目录', exact: true });
    if (narrow) await page.getByRole('button', { name: '书籍目录', exact: true }).click();
    const contents = (narrow ? dialog : page.locator('.sidebar')).getByRole('navigation', { name: '书籍目录', exact: true });
    const filter = contents.getByRole('textbox', { name: '筛选书籍目录标题', exact: true });
    const match = contents.getByRole('button', { name: decomposedTitle, exact: true });
    for (const query of ['  CAFÉ  ', 'Cafe\u0301']) {
      await filter.fill(query);
      await expect(contents.getByText('1 / 2 个目录项', { exact: true })).toBeVisible();
      await expect(match).toBeVisible();
      expect(await match.textContent()).toBe(decomposedTitle);
      await expect(filter).toHaveValue(query);
    }
    await match.click();
    await expect(chapter).toHaveText(paths.two);
    await expect(page.frameLocator('iframe[title="阅读预览"]').locator('#second')).toHaveAttribute('data-selected', 'true');
  });

  test(`directory title filtering finds entries beyond the first 500 (${layout})`, async ({ page }) => {
    const narrow = layout === 'narrow dialog';
    if (narrow) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({
      name: 'toc-filter.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.nav]: toc })),
    });
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    const dialog = page.getByRole('dialog', { name: '书籍目录', exact: true });
    const opener = page.getByRole('button', { name: '书籍目录', exact: true });
    if (narrow) await opener.click();
    const contents = (narrow ? dialog : page.locator('.sidebar')).getByRole('navigation', { name: '书籍目录', exact: true });
    const filter = contents.getByRole('textbox', { name: '筛选书籍目录标题', exact: true });
    const result = contents.getByRole('button', { name: '独有 Index & 校读', exact: true });
    const locate = contents.getByRole('button', { name: '定位当前章节', exact: true });
    const clearAndLocate = contents.getByRole('button', { name: '清空筛选并定位', exact: true });
    await expect(contents.locator('ol li')).toHaveCount(500);
    await expect(result).toHaveCount(0);
    await filter.fill('  INDEX &  ');
    await expect(contents.getByText('1 / 507 个目录项', { exact: true })).toBeVisible();
    await expect(contents.locator('ol li')).toHaveCount(2);
    await expect(contents.getByText('原目录分组', { exact: true })).toBeVisible();
    await expect(contents.getByRole('button', { name: '原目录分组', exact: true })).toHaveCount(0);
    await expect(clearAndLocate).toBeEnabled();
    await clearAndLocate.press('Enter');
    await expect(filter).toHaveValue('');
    await expect(contents.getByRole('button', { name: '原目录分组', exact: true })).toBeFocused();
    await expect(contents.getByText('第 1–500 项，共 507 项', { exact: true })).toBeVisible();
    await expect(result).toHaveCount(0);
    await filter.fill('  INDEX &  ');
    await expect(result).toHaveAttribute('title', `${paths.two}#second`);
    await result.press('Enter');
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
    await expect(page.frameLocator('iframe[title="阅读预览"]').locator('#second')).toHaveAttribute('data-selected', 'true');
    if (narrow) await opener.click();
    await expect(filter).toHaveValue('  INDEX &  ');
    await locate.press('Enter');
    await expect(result).toBeFocused();
    await expect(filter).toHaveValue('  INDEX &  ');
    const sourceSelection = page.getByLabel('源码选区统计', { exact: true });
    const selection = await sourceSelection.textContent();

    await filter.fill('仅正文中出现');
    await expect(contents.getByText('没有匹配的目录项。', { exact: true })).toBeVisible();
    await expect(contents.locator('ol li')).toHaveCount(0);
    await expect(clearAndLocate).toBeEnabled();
    await clearAndLocate.press('Enter');
    await expect(filter).toHaveValue('');
    await expect(contents.getByText('第 501–507 项，共 507 项', { exact: true })).toBeVisible();
    await expect(result).toBeFocused();
    await expect(result).toBeInViewport({ ratio: 0.95 });
    await expect(sourceSelection).toHaveText(selection!);
    await expect(page.frameLocator('iframe[title="阅读预览"]').locator('#second')).toHaveAttribute('data-selected', 'true');
    await filter.fill('共同标题');
    await expect(contents.getByText('505 / 507 个目录项', { exact: true })).toBeVisible();
    await expect(contents.locator('ol li')).toHaveCount(501);
    await contents.getByRole('button', { name: '下一页', exact: true }).press('Enter');
    await expect(contents.getByText('第 501–505 项，共 505 项', { exact: true })).toBeVisible();
    await expect(contents.locator('ol li')).toHaveCount(6);
    await filter.click();
    await page.keyboard.press('Escape');
    await expect(filter).toBeFocused();
    await expect(filter).toHaveValue('');
    await expect(contents.locator('ol li')).toHaveCount(500);
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
    await expect(page.locator('.modified')).toHaveCount(0);
    if (narrow) {
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    }
  });
}

for (const surface of ['sidebar', 'dialog']) {
  test(`directory title filtering preserves composition and rejects immediate actions (${surface})`, async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({
      name: 'toc-composition.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.nav]: toc })),
    });
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    await page.getByRole('button', { name: '下一章', exact: true }).click();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
    const dialog = page.getByRole('dialog', { name: '书籍目录', exact: true });
    if (surface === 'dialog') await page.getByRole('button', { name: '书籍目录', exact: true }).click();
    const contents = (surface === 'dialog' ? dialog : page.locator('.sidebar')).getByRole('navigation', { name: '书籍目录', exact: true });
    const filter = contents.getByRole('textbox', { name: '筛选书籍目录标题', exact: true });
    await filter.fill('共同');
    await expect(contents.getByText('505 / 507 个目录项', { exact: true })).toBeVisible();
    const blocked = await filter.evaluate((element: HTMLInputElement) => {
      const scope = element.closest('nav')!;
      element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(element, '独有');
      element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText', data: '独有', isComposing: true }));
      const search = new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true });
      element.dispatchEvent(search);
      const down = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
      element.dispatchEvent(down);
      scope.querySelector<HTMLButtonElement>('[aria-label="清空书籍目录筛选"]')!.click();
      [...scope.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === '下一页')!.click();
      [...scope.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === '清空筛选并定位')!.click();
      const close = element.closest('dialog');
      const cancel = new Event('cancel', { cancelable: true });
      close?.dispatchEvent(cancel);
      [...(close?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(button => button.textContent === '关闭目录')?.click();
      element.closest('.sidebar-contents')?.querySelector('summary')?.click();
      return { search: search.defaultPrevented, down: down.defaultPrevented, cancel: cancel.defaultPrevented };
    });
    expect(blocked).toEqual({ search: false, down: false, cancel: surface === 'dialog' });
    await expect(page.getByLabel('搜索内容')).toHaveCount(0);
    await expect(filter).toBeFocused();
    await expect(filter).toHaveValue('独有');
    await expect(contents.getByRole('button', { name: '清空筛选并定位', exact: true })).toBeDisabled();
    if (surface === 'sidebar') await expect(page.locator('.sidebar-contents')).toHaveJSProperty('open', true);
    await expect(contents.getByText('第 1–500 项，共 505 项', { exact: true })).toBeVisible();
    await filter.dispatchEvent('compositionend');
    await expect(filter).toBeFocused();
    await expect(filter).toHaveValue('独有');
    await expect(contents.getByText('1 / 507 个目录项', { exact: true })).toBeVisible();
    await expect(contents.getByRole('button', { name: '独有 Index & 校读', exact: true })).toBeEnabled();
  });
}
