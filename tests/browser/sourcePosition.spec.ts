import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { createFixture, paths } from '../fixtures/book';

const prefix = '  <p id="target">';
const source = [
  '<html xmlns="http://www.w3.org/1999/xhtml">', '<head><title>源码定位</title></head>', '<body>',
  `${prefix}甲😀乙</p>`, '</body>', '</html>',
].join('\r\n');
const dialog = (page: Page) => page.getByRole('dialog', { name: '跳转到源码行' });
async function importSource(page: Page, text = source) {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'position.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(text) });
}
async function jump(page: Page, input: string) {
  await page.getByRole('button', { name: '跳转行', exact: true }).click();
  await dialog(page).getByLabel('行号或行号:列号').fill(input);
  await dialog(page).getByRole('button', { name: '跳转', exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator('.cm-content')).toBeFocused();
}

test('desktop line jump locates reading content, preserves CRLF, and leaves shared undo/redo intact', async ({ page }) => {
  await importSource(page);
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+Alt+g');
  await expect(dialog(page).getByLabel('行号或行号:列号')).toBeFocused();
  await dialog(page).getByLabel('行号或行号:列号').fill(`4:${prefix.length + 2}`);
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(`第 4 行 · 第 ${prefix.length + 2} 列`);
  await expect(page.frameLocator('iframe').locator('#target')).toHaveAttribute('data-selected', 'true');
  await expect(page.locator('.pane-footer')).toContainText('v0');
  await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page.locator('.cm-content')).toBeFocused(); await page.keyboard.insertText('增');
  await expect(page.frameLocator('iframe').locator('#target')).toHaveText('甲增😀乙');
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('#target')).toHaveText('甲😀乙');
  await expect(page.locator('.modified')).toHaveCount(0);
  await jump(page, '2');
  await page.getByRole('button', { name: '重做', exact: true }).click();
  await expect(page.frameLocator('iframe').locator('#target')).toHaveText('甲增😀乙');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '下载 XHTML', exact: true }).click();
  expect(await readFile((await (await download).path())!, 'utf8')).toBe(source.replace('甲😀乙', '甲增😀乙'));
});

test('invalid source can be located while invalid line, column and surrogate targets leave the cursor unchanged', async ({ page }) => {
  const invalid = source.replace('</body>', ''); await importSource(page, invalid);
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  const position = page.getByRole('button', { name: '源码光标位置' }), before = await position.textContent();
  await page.getByRole('button', { name: '跳转行', exact: true }).click();
  const field = dialog(page).getByLabel('行号或行号:列号');
  for (const [input, message] of [['4:', '请输入行号'], ['999', '行号范围'], ['4:999', '列号范围'], [`4:${prefix.length + 3}`, 'Unicode 字符内部']]) {
    await field.fill(input); await page.keyboard.press('Enter');
    await expect(dialog(page).getByRole('alert')).toContainText(message);
    await expect(position).toHaveText(before!);
    await expect(page.locator('.modified')).toHaveCount(0);
  }
  await page.keyboard.press('Escape'); await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator('.cm-content')).toBeFocused();
  await jump(page, `4:${prefix.length + 4}`);
  await expect(position).toHaveText(`第 4 行 · 第 ${prefix.length + 4} 列`);
  await expect(page.getByRole('button', { name: '编辑文字', exact: true })).toBeDisabled();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '源码备份', exact: true }).click();
  expect(await readFile((await (await download).path())!, 'utf8')).toBe(invalid);
});

test('line jump accepts fullwidth coordinates and restores focus without modifying source', async ({ page }) => {
  await importSource(page);
  await jump(page, '　４：１９　');
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 4 行 · 第 19 列');
  await expect(page.frameLocator('iframe').locator('#target')).toHaveAttribute('data-selected', 'true');
  await expect(page.locator('.pane-footer')).toContainText('v0');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '源码备份', exact: true }).click()]);
  expect(await readFile((await download.path())!, 'utf8')).toBe(source);
});

test('CSS line jump and its cursor survive local draft recovery without modifying the original file', async ({ page }) => {
  const css = '.a {\r\n  color: red;\r\n}\r\n.b {\r\n  color: blue;\r\n}';
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'position.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.css]: css })) });
  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  await expect(page.getByLabel('CSS 源码')).toBeVisible();
  await page.getByRole('button', { name: '源码光标位置' }).click();
  await dialog(page).getByLabel('行号或行号:列号').fill('5:3'); await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 5 行 · 第 3 列');
  await expect(page.locator('.modified')).toHaveCount(0);
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('dialog', { name: '本地草稿' }).getByRole('button', { name: '恢复草稿', exact: true }).first().click();
  await expect(page.getByLabel('CSS 源码')).toBeVisible();
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 5 行 · 第 3 列');
  await page.locator('.cm-content').focus(); await page.keyboard.insertText('/*光标*/');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '源码备份', exact: true }).click();
  expect(await readFile((await (await download).path())!, 'utf8')).toBe(css.replace('  color: blue;', '  /*光标*/color: blue;'));
});

for (const mode of ['selection', 'caret'] as const) {
  test(`canceling a reopened CSS line jump preserves the editor ${mode}`, async ({ page }) => {
    const css = '.a {\r\n  color: red;\r\n}\r\n.b {\r\n  color: blue;\r\n}';
    await page.goto('/');
    await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'position.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.css]: css })) });
    await page.locator(`.book-files button[title="${paths.css}"]`).click();
    await jump(page, mode === 'selection' ? '5:14' : '5:10');
    if (mode === 'selection') {
      for (let index = 0; index < 4; index++) await page.keyboard.press('Shift+ArrowLeft');
    }
    const selectedText = () => page.evaluate(() => getSelection()?.toString());
    await expect.poll(selectedText).toBe(mode === 'selection' ? 'blue' : '');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: '源码备份', exact: true }).click();
    expect(await readFile((await (await download).path())!, 'utf8')).toBe(css);
    await page.getByRole('button', { name: '跳转行', exact: true }).click();
    await expect(dialog(page).getByLabel('行号或行号:列号')).toHaveValue('5:10');
    await page.keyboard.press('Escape');
    await expect(page.locator('.cm-content')).toBeFocused();
    await expect.poll(selectedText).toBe(mode === 'selection' ? 'blue' : '');
    await page.keyboard.insertText('teal');
    await expect(page.locator('.cm-line').filter({ hasText: mode === 'selection' ? 'color: teal;' : 'color: tealblue;' })).toBeVisible();
  });
}

test('source jump shortcut respects dialogs, pending reading edits and composition', async ({ page }) => {
  await importSource(page);
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '原文对照', exact: true }).click(); await page.keyboard.press('ControlOrMeta+Alt+g');
  await expect(dialog(page)).toHaveCount(0);
  await page.getByRole('button', { name: '关闭对照', exact: true }).click();
  await page.frameLocator('iframe').locator('#target').click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('尚未提交'); await page.keyboard.press('ControlOrMeta+Alt+g');
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: '跳转行', exact: true })).toBeDisabled();
  await expect(page.getByLabel('编辑段落文字')).toHaveValue('尚未提交');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await page.locator('.cm-content').focus(); await page.locator('.cm-content').dispatchEvent('compositionstart');
  await page.keyboard.press('ControlOrMeta+Alt+g'); await expect(dialog(page)).toHaveCount(0);
  await page.locator('.cm-content').dispatchEvent('compositionend');
  await page.keyboard.press('ControlOrMeta+Alt+g');
  const field = dialog(page).getByLabel('行号或行号:列号'); await field.fill('4:1');
  await field.dispatchEvent('compositionstart'); await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeVisible(); await expect(dialog(page).getByRole('button', { name: '跳转', exact: true })).toBeDisabled();
  await field.dispatchEvent('compositionend'); await page.keyboard.press('Enter');
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 4 行 · 第 1 列');
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('desktop jump scrolls a long source into view and pre-fills the current line and column', async ({ page }) => {
  const paragraphs = Array.from({ length: 500 }, (_, index) => `  <p id="row-${index + 1}">PC 行列定位测试 ${index + 1}</p>`);
  const long = [source.split('\r\n')[0], '<head><title>长文档</title></head>', '<body>', ...paragraphs, '</body>', '</html>'].join('\n');
  await importSource(page, long);
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await jump(page, '403:3');
  await expect(page.locator('.cm-activeLine')).toContainText('id="row-400"');
  await expect(page.locator('.cm-activeLine')).toBeVisible();
  await expect(page.frameLocator('iframe').locator('#row-400')).toHaveAttribute('data-selected', 'true');
  await expect(page.frameLocator('iframe').locator('#row-400')).toBeInViewport();
  await page.getByRole('button', { name: '源码光标位置' }).click();
  await expect(dialog(page).getByLabel('行号或行号:列号')).toHaveValue('403:3');
  await expect(dialog(page)).toContainText('当前共 505 行');
  await page.keyboard.press('Escape');
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.locator('.modified')).toHaveCount(0);
});

for (const action of ['submit', 'submit-button', 'enter', 'cancel-button', 'escape', 'invalid-submit'] as const) {
  test(`same-task line-jump composition blocks ${action} and preserves cursor, source and redo`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (/Cannot update a component|update listener:/.test(message.text())) errors.push(message.text()); });
    const history = (name: string) => page.getByRole('button', { name, exact: true }).locator('.history-count');
    const position = page.getByRole('button', { name: '源码光标位置' });
    await importSource(page); await expect(page.frameLocator('iframe').locator('#target')).toHaveText('甲😀乙');
    await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(' ');
    await expect(history('撤销')).toHaveText('1'); await page.getByRole('button', { name: '撤销', exact: true }).click();
    await expect(history('重做')).toHaveText('1'); await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
    const before = await position.textContent(), selection = await page.getByLabel('源码选区统计').textContent();
    await page.getByRole('button', { name: '跳转行', exact: true }).click();
    const field = dialog(page).getByLabel('行号或行号:列号');
    const target = `4:${prefix.length + (action === 'invalid-submit' ? 3 : 2)}`;
    await field.fill(target);
    const prevented = await field.evaluate((element, action) => {
      const modal = element.closest('dialog')!;
      element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      if (action === 'escape') {
        const event = new Event('cancel', { cancelable: true }); modal.dispatchEvent(event); return event.defaultPrevented;
      }
      if (action === 'enter') {
        const event = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', isComposing: false, bubbles: true, cancelable: true });
        element.dispatchEvent(event); return event.defaultPrevented;
      }
      if (action === 'cancel-button') modal.querySelector<HTMLButtonElement>('.draft-header button')!.click();
      else if (action === 'submit-button') modal.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
      else modal.querySelector('form')!.requestSubmit();
      return false;
    }, action);
    expect(prevented).toBe(action === 'enter' || action === 'escape');
    await expect(field).toHaveValue(target); await expect(dialog(page).getByRole('alert')).toHaveCount(0);
    await expect(position).toHaveText(before!); await expect(page.getByLabel('源码选区统计')).toHaveText(selection!);
    await expect(history('撤销')).toHaveText('0'); await expect(history('重做')).toHaveText('1');
    await expect(page.locator('.modified')).toHaveCount(0);
    await field.dispatchEvent('compositionend'); await expect(dialog(page).getByRole('button', { name: '跳转', exact: true })).toBeEnabled();
    if (action === 'cancel-button' || action === 'escape') {
      if (action === 'cancel-button') await dialog(page).getByRole('button', { name: '取消跳转', exact: true }).click();
      else await field.press('Escape');
      await expect(position).toHaveText(before!);
    } else {
      if (action === 'invalid-submit') {
        await field.press('Enter'); await expect(dialog(page).getByRole('alert')).toContainText('Unicode 字符内部');
        await expect(position).toHaveText(before!); await field.fill(`4:${prefix.length + 2}`);
      }
      if (action === 'submit-button') await dialog(page).getByRole('button', { name: '跳转', exact: true }).click();
      else await field.press('Enter');
      await expect(position).toHaveText(`第 4 行 · 第 ${prefix.length + 2} 列`);
    }
    await expect(dialog(page)).toHaveCount(0); await expect(page.locator('.cm-content')).toBeFocused();
    await expect(history('重做')).toHaveText('1'); await expect(history('撤销')).toHaveText('0');
    for (const [name, expected] of [['重做', source + ' '], ['撤销', source]]) {
      await page.getByRole('button', { name, exact: true }).click();
      const download = page.waitForEvent('download'); await page.getByRole('button', { name: '源码备份', exact: true }).click();
      expect(await readFile((await (await download).path())!, 'utf8')).toBe(expected);
    }
    expect(errors).toEqual([]);
  });
}
