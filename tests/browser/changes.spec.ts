import { expect, test } from '@playwright/test';
import { chapterOne, createFixture, paths } from '../fixtures/book';
import { createZipNameBookFixture, plainCss, plainCssPath, prefixCss, prefixCssEdited, prefixCssPath } from '../fixtures/zipNameIdentity';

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
  const current = list.locator('button[aria-current="true"]');
  await expect(current).toHaveAccessibleName(`打开修改文件 ${paths.css}`);
  await expect(list.locator('li').first()).toContainText(paths.one);
  await list.getByRole('button', { name: `打开修改文件 ${paths.one}`, exact: true }).click();
  await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.one);
  await expect(current).toHaveAccessibleName(`打开修改文件 ${paths.one}`);
  await expect(page.locator('.cm-content')).toBeVisible();
  await expect(page.locator('.cm-content')).toContainText('第一章已修改。');
  await list.getByRole('button', { name: `打开修改文件 ${paths.css}`, exact: true }).click();
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(list).toContainText('修改清单 · 1 个文件');
  await expect(list.getByRole('button', { name: `打开修改文件 ${paths.css}`, exact: true })).toHaveCount(0);
  await expect(current).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('marks the special changed-file path without changing which source opens', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'changes-path.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createZipNameBookFixture()) });
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  const activeFile = page.getByLabel('选择书内文件', { exact: true });
  const code = page.locator('.cm-content');
  const plainCssEdited = plainCss.replace('70', '71');
  for (const [path, original, modified] of [[plainCssPath, plainCss, plainCssEdited], [prefixCssPath, prefixCss, prefixCssEdited]]) {
    await page.locator(`.book-files button[title="${path}"]`).click();
    await expect(activeFile).toHaveValue(path);
    await expect(code).toHaveText(original);
    await code.press('ControlOrMeta+a');
    await page.keyboard.insertText(modified);
    await expect(code).toHaveText(modified);
  }

  await page.getByRole('button', { name: '修改清单', exact: true }).click();
  const list = page.getByRole('region', { name: '修改清单' });
  await expect(list).toContainText('修改清单 · 2 个文件');
  const markedPath = '\\uFEFFnames.css';
  const markedName = `打开修改文件 ${markedPath}`;
  const markedRow = list.getByRole('button', { name: markedName, exact: true });
  await expect(markedRow).toHaveAttribute('aria-label', markedName);
  await expect(markedRow.locator('bdi[dir="ltr"]')).toHaveText(markedPath);

  await list.getByRole('button', { name: `打开修改文件 ${plainCssPath}`, exact: true }).press('Enter');
  await expect(activeFile).toHaveValue(plainCssPath);
  await expect(code).toHaveText(plainCssEdited);
  await markedRow.press('Enter');
  await expect(activeFile).toHaveValue(prefixCssPath);
  await expect(code).toBeFocused();
  await expect(code).toHaveText(prefixCssEdited);
});

for (const layout of ['desktop', 'narrow'] as const) {
  test(`keyboard opening a modified file focuses its source and preserves the session (${layout})`, async ({ page }) => {
    const narrow = layout === 'narrow';
    if (narrow) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'change-keyboard.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
    const file = page.locator('.breadcrumbs strong');
    const code = page.locator('.cm-content');
    const read = page.locator('.mobile-tabs').getByRole('button', { name: '阅读', exact: true });
    const open = async (path: string) => {
      if (narrow) await page.getByLabel('选择书内文件').selectOption(path);
      else await page.locator(`.book-files button[title="${path}"]`).click();
      await expect(file).toHaveText(path);
    };
    await expect(file).toHaveText(paths.one);
    await open(paths.css);
    if (narrow) await page.locator('.mobile-tabs').getByRole('button', { name: '代码', exact: true }).click();
    await code.focus();
    await page.keyboard.press('ControlOrMeta+a');
    const css = '.accent { color: blue; }';
    await page.keyboard.insertText(css);
    await page.keyboard.press('Enter');
    await page.keyboard.insertText('/* temporary */');
    await page.getByRole('button', { name: '撤销', exact: true }).click();
    const redo = page.getByRole('button', { name: '重做', exact: true });
    await expect(redo).toBeEnabled();
    await code.focus();
    await page.keyboard.press('ControlOrMeta+Home');
    await page.keyboard.press('Shift+ArrowRight');
    const selection = page.getByLabel('源码选区统计', { exact: true });
    await expect(selection).toContainText('1 UTF-16');
    const savedSelection = await selection.textContent();
    await open(paths.one);
    if (narrow) await read.click();

    await page.getByRole('button', { name: '修改清单', exact: true }).click();
    const list = page.getByRole('region', { name: '修改清单', exact: true });
    const row = list.getByRole('button', { name: `打开修改文件 ${paths.css}`, exact: true });
    await row.press('Enter');
    await expect(file).toHaveText(paths.css);
    await expect(code).toBeFocused({ timeout: 3000 });
    await expect(code).toContainText(css);
    await expect(selection).toHaveText(savedSelection!);
    await expect(redo).toBeEnabled();

    const existing = (await code.elementHandle())!;
    if (narrow) await read.click();
    await row.press('Space');
    await expect(code).toBeFocused();
    expect(await existing.evaluate(node => node.isConnected)).toBe(true);
    await expect(selection).toHaveText(savedSelection!);
    await expect(redo).toBeEnabled();
  });
}

for (const layout of ['desktop', 'narrow'] as const) {
  test(`closing the modification list with the keyboard returns to its opener (${layout})`, async ({ page }) => {
    const narrow = layout === 'narrow';
    if (narrow) await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'changes-close.epub', mimeType: 'application/epub+zip',
      buffer: Buffer.from(await createFixture()) });
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    if (narrow) await page.locator('.mobile-tabs').getByRole('button', { name: '代码', exact: true }).click();
    const code = page.locator('.cm-content');
    await code.focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText(chapterOne.replace('第一章的原始文字。', '关闭清单前已修改。'));
    const before = await code.innerText();
    const opener = page.getByRole('button', { name: '修改清单', exact: true });
    await opener.press('Enter');
    const list = page.getByRole('region', { name: '修改清单', exact: true });
    const row = list.getByRole('button', { name: `打开修改文件 ${paths.one}`, exact: true });
    await row.press('Shift+Escape');
    await expect(list).toBeVisible();
    await row.dispatchEvent('keydown', { key: 'Escape', isComposing: true });
    await expect(list).toBeVisible();
    await code.press('Escape');
    await expect(list).toBeVisible();
    if (!narrow) {
      const unhandled = await row.evaluate(button => {
        const source = document.activeElement;
        if (!source?.matches('.cm-content')) throw new Error('Expected the source editor to be focused');
        source.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
        return button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      });
      expect(unhandled).toBe(true);
      await expect(list).toBeVisible();
      await expect(code).toBeFocused();
      await code.dispatchEvent('compositionend');
      await expect(row).toBeEnabled();
    }

    await row.press('Escape');
    await expect(list).toHaveCount(0, { timeout: 3000 });
    await expect(opener).toBeFocused();
    await expect(opener).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Enter');
    await list.getByRole('button', { name: '关闭清单', exact: true }).press('Enter');
    await expect(list).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
    expect(await code.innerText()).toBe(before);
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeEnabled();
  });
}
