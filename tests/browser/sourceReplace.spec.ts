import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { chapterOne, createFixture, paths } from '../fixtures/book';

const marker = '重复😀甲', replacement = '替换😀乙';
const source = ['<html xmlns="http://www.w3.org/1999/xhtml">', '<head><title>源码替换</title></head>', '<body>',
  `<p id="one">${marker} .*$&amp;</p>`, `<p id="two">${marker} .*$&amp;</p>`,
  '<p id="other">Alpha alpha &amp; 😀</p>', '<p id="pending">可编辑纯文本</p>', '</body>', '</html>'].join('\r\n');
const dialog = (page: Page) => page.getByRole('dialog', { name: '当前文件源码替换', exact: true });
const open = (page: Page) => page.getByRole('button', { name: '源码替换', exact: true });
const query = (page: Page) => dialog(page).getByLabel('查找源码（区分大小写）', { exact: true });
const value = (page: Page) => dialog(page).getByLabel('替换为（留空则删除）', { exact: true });
const preview = (page: Page) => dialog(page).getByRole('button', { name: '预览此处替换', exact: true });
const confirm = (page: Page) => dialog(page).getByRole('button', { name: '确认替换此处', exact: true });
const scope = (page: Page) => dialog(page).getByRole('checkbox', { name: '仅在打开窗口时的源码选区内查找', exact: true });
const history = (page: Page, label: string) => page.getByRole('button', { name: label, exact: true }).locator('.history-count');
async function importSource(page: Page, text = source) {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'replace.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(text) });
  if (page.viewportSize()!.width <= 650) await page.getByRole('button', { name: '代码', exact: true }).click();
  await expect(open(page)).toBeEnabled();
}
async function backup(page: Page) {
  const pending = page.waitForEvent('download'); await page.getByRole('button', { name: '源码备份', exact: true }).click();
  return readFile((await (await pending).path())!, 'utf8');
}
async function replace(page: Page, find: string, text: string) {
  await open(page).click(); await query(page).fill(find); await value(page).fill(text);
  await preview(page).click(); await confirm(page).click(); await expect(dialog(page)).toHaveCount(0);
}
async function jump(page: Page, position: string) {
  await page.getByRole('button', { name: '跳转行', exact: true }).click();
  await page.getByLabel('行号或行号:列号').fill(position); await page.getByRole('button', { name: '跳转', exact: true }).click();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
async function selectRows(page: Page, start: number, end: number) {
  const wrapping = page.getByRole('button', { name: '自动换行', exact: true });
  if (await wrapping.getAttribute('aria-pressed') === 'true') await wrapping.click();
  await jump(page, `${start}:1`);
  for (let i = 0; i < Math.abs(end - start); i++) await page.keyboard.press(end > start ? 'Shift+ArrowDown' : 'Shift+ArrowUp');
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(`第 ${end} 行 · 第 1 列`);
}
async function save(page: Page) {
  await page.getByRole('button', { name: '保存草稿', exact: true }).click(); await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
}

test('only the reviewed duplicate is replaced; confirmation defaults to returning and CRLF/history/selection survive', async ({ page }) => {
  await importSource(page); await open(page).click(); await query(page).fill(marker); await value(page).fill(replacement);
  await expect(dialog(page).getByRole('status')).toContainText('第 1 / 2 处');
  await dialog(page).getByRole('button', { name: '下一处匹配', exact: true }).click();
  await expect(dialog(page).getByRole('status')).toContainText('第 2 / 2 处 · 第 5 行');
  await preview(page).click(); await expect(dialog(page).getByLabel('替换前源码')).toHaveText(marker);
  await expect(dialog(page).getByLabel('替换后源码')).toHaveText(replacement);
  await expect(dialog(page).getByRole('button', { name: '返回查找', exact: true })).toBeFocused();
  await page.keyboard.press('Enter'); await expect(query(page)).toHaveValue(marker); await expect(value(page)).toHaveValue(replacement);
  await expect(history(page, '撤销')).toHaveText('0');
  await preview(page).click(); await confirm(page).click(); await expect(page.locator('.cm-content')).toBeFocused();
  const changed = source.replace(`<p id="two">${marker}`, `<p id="two">${replacement}`);
  expect(await backup(page)).toBe(changed); await expect(history(page, '撤销')).toHaveText('1');
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(replacement);
  await expect(page.frameLocator('iframe').locator('#one')).toContainText(marker);
  await expect(page.frameLocator('iframe').locator('#two')).toContainText(replacement);
  await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toBe(source);
  await expect(history(page, '撤销')).toHaveText('0'); await expect(history(page, '重做')).toHaveText('1');
  await page.getByRole('button', { name: '重做', exact: true }).click(); expect(await backup(page)).toBe(changed);
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(replacement);
});

test('single source selection seeds the query, and locate/cancel preserve source and the redo branch', async ({ page }) => {
  await importSource(page); await replace(page, 'Alpha', 'Beta');
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  const column = source.split('\r\n')[5].indexOf('Alpha') + 1;
  await jump(page, `6:${column}`);
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe('Alpha');
  await open(page).click(); await expect(query(page)).toHaveValue('Alpha');
  await expect(dialog(page).getByRole('status')).toContainText(`第 6 行 · 第 ${column} 列`);
  await dialog(page).getByRole('button', { name: '定位此处（不替换）', exact: true }).click();
  await expect(dialog(page)).toHaveCount(0); await expect(page.locator('.cm-content')).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe('Alpha');
  await expect(history(page, '重做')).toHaveText('1'); expect(await backup(page)).toBe(source);
  await open(page).click(); await value(page).fill('未确认'); await preview(page).click(); await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0); expect(await backup(page)).toBe(source);
  await expect(history(page, '重做')).toHaveText('1');
  await page.getByRole('button', { name: '重做', exact: true }).click(); expect(await backup(page)).toBe(source.replace('Alpha', 'Beta'));
});

test('matching starts at the current cursor and wraps in both directions without moving source selection until locate', async ({ page }) => {
  await importSource(page); await jump(page, '5:1'); await open(page).click(); await query(page).fill(marker);
  await expect(dialog(page).getByRole('status')).toContainText('第 2 / 2 处');
  await dialog(page).getByRole('button', { name: '下一处匹配', exact: true }).click(); await expect(dialog(page).getByRole('status')).toContainText('第 1 / 2 处');
  await dialog(page).getByRole('button', { name: '上一处匹配', exact: true }).click(); await expect(dialog(page).getByRole('status')).toContainText('第 2 / 2 处');
  await page.keyboard.press('Escape'); await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 5 行 · 第 1 列');
  await jump(page, '9:8'); await open(page).click(); await query(page).fill(marker);
  await expect(dialog(page).getByRole('status')).toContainText('第 1 / 2 处'); await page.keyboard.press('Escape');
  expect(await backup(page)).toBe(source); await expect(history(page, '撤销')).toHaveText('0');
});

test('a caret inside a duplicate starts at that match, but a caret at its end advances', async ({ page }) => {
  await importSource(page);
  const column = source.split('\r\n')[3].indexOf(marker) + 1;
  await jump(page, `4:${column + marker.length}`);
  await open(page).click(); await query(page).fill(marker);
  await expect(dialog(page).getByRole('status')).toContainText('第 2 / 2 处 · 第 5 行');
  await page.keyboard.press('Escape');

  await jump(page, `4:${column + 1}`);
  await open(page).click(); await query(page).fill(marker); await value(page).fill(replacement);
  await expect(dialog(page).getByRole('status')).toHaveText(`第 1 / 2 处 · 第 4 行 · 第 ${column} 列（UTF-16）`);
  await preview(page).click(); await confirm(page).click();
  expect(await backup(page)).toBe(source.replace(`<p id="one">${marker}`, `<p id="one">${replacement}`));
  await expect(history(page, '撤销')).toHaveText('1');
});

test('raw literal source replacement does not interpret regex or XML escapes and can produce invalid source', async ({ page }) => {
  await importSource(page); await expect(page.frameLocator('iframe').locator('#one')).toBeVisible();
  const find = ' .*$&amp;', text = "$& $` $' <bad>&";
  await replace(page, find, text); const changed = source.replace(find, () => text);
  expect(await backup(page)).toBe(changed); await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '编辑文字', exact: true })).toBeDisabled();
  await expect(page.frameLocator('iframe').locator('#one')).toContainText('.*$&');
  await replace(page, text, find); expect(await backup(page)).toBe(source);
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible(); await expect(history(page, '撤销')).toHaveText('2');
  await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toBe(changed);
});

test('empty replacement deletes exactly one range, but empty query, absent matches and identical text do not edit', async ({ page }) => {
  await importSource(page); await open(page).click(); await expect(preview(page)).toBeDisabled();
  await query(page).fill('不存在'); await expect(dialog(page).getByRole('status')).toContainText('没有匹配'); await expect(preview(page)).toBeDisabled();
  await query(page).fill('Alpha'); await value(page).fill('Alpha'); await expect(preview(page)).toBeDisabled();
  await value(page).fill(''); await preview(page).click(); await expect(dialog(page).getByLabel('替换后源码')).toHaveText('（删除此片段）');
  await confirm(page).click(); expect(await backup(page)).toBe(source.replace('Alpha', ''));
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe('');
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(`第 6 行 · 第 ${source.split('\r\n')[5].indexOf('Alpha') + 1} 列`);
  await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toBe(source);
});

test('a newer source and undo back to identical text both invalidate the old confirmation', async ({ page }) => {
  await importSource(page, '<broken'); await open(page).click(); await query(page).fill('broken'); await value(page).fill('fixed'); await preview(page).click();
  const before = (await page.locator('.pane-footer').textContent())!;
  await page.locator('.cm-line').first().evaluate(el => { el.textContent = '<newer'; });
  await expect(page.locator('.pane-footer')).not.toHaveText(before); await expect(confirm(page)).toBeDisabled();
  await expect(dialog(page).getByRole('alert')).toContainText('源码版本已变化'); await confirm(page).dispatchEvent('click');
  await page.getByRole('button', { name: '撤销', exact: true }).dispatchEvent('click');
  await expect(page.locator('.cm-content')).toContainText('<broken'); await expect(confirm(page)).toBeDisabled();
  await confirm(page).dispatchEvent('click'); await dialog(page).getByRole('button', { name: '取消替换', exact: true }).click();
  expect(await backup(page)).toBe('<broken'); await replace(page, 'broken', 'fixed'); expect(await backup(page)).toBe('<fixed');
});

test('reading/source/dialog composition blocks commands, Escape does not end composition and global shortcuts stay outside', async ({ page }) => {
  await importSource(page); await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.frameLocator('iframe').locator('#pending').click(); await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  const pending = page.getByLabel('编辑段落文字'); await pending.fill('尚未提交'); await expect(open(page)).toBeDisabled();
  await open(page).dispatchEvent('click'); await expect(dialog(page)).toHaveCount(0); await expect(pending).toHaveValue('尚未提交');
  await pending.dispatchEvent('compositionstart'); await expect(open(page)).toBeDisabled(); await pending.dispatchEvent('compositionend');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await page.locator('.cm-content').dispatchEvent('compositionstart'); await expect(open(page)).toBeDisabled();
  await open(page).dispatchEvent('click'); await expect(dialog(page)).toHaveCount(0); await page.locator('.cm-content').dispatchEvent('compositionend');
  await open(page).click(); await query(page).fill(marker); await value(page).fill(replacement); await query(page).focus();
  await query(page).dispatchEvent('compositionstart'); await expect(preview(page)).toBeDisabled();
  await preview(page).dispatchEvent('click'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeVisible(); await expect(confirm(page)).toHaveCount(0);
  await query(page).dispatchEvent('compositionend'); await expect(preview(page)).toBeEnabled();
  await page.keyboard.press('ControlOrMeta+Alt+g'); await page.keyboard.press('ControlOrMeta+Shift+f');
  await expect(page.getByRole('dialog', { name: '跳转到源码行' })).toHaveCount(0); await expect(page.getByLabel('全书搜索结果')).toHaveCount(0);
  await preview(page).click(); await page.locator('.cm-content').dispatchEvent('compositionstart'); await expect(confirm(page)).toBeDisabled();
  await confirm(page).dispatchEvent('click'); await page.locator('.cm-content').dispatchEvent('compositionend');
  await expect(confirm(page)).toBeEnabled(); await confirm(page).click(); expect(await backup(page)).toBe(source.replace(marker, replacement));
});

test('XHTML/CSS replacements have per-file history and exported EPUB retains all unrelated resource bytes', async ({ page }) => {
  const bytes = Buffer.from(await createFixture()), original = await JSZip.loadAsync(bytes);
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'replace.epub', mimeType: 'application/epub+zip', buffer: bytes });
  await expect(page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  const chapter = chapterOne.replace('原始文字', '源码替换文字'); await replace(page, '原始文字', '源码替换文字');
  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  const css = await original.file(paths.css)!.async('string'), changedCss = css.replace('rgb(45, 110, 70)', 'rgb(20, 40, 180)');
  await replace(page, 'rgb(45, 110, 70)', 'rgb(20, 40, 180)'); expect(await backup(page)).toBe(changedCss); await expect(history(page, '撤销')).toHaveText('1');
  await expect(page.frameLocator('iframe').locator('.accent')).toHaveCSS('color', 'rgb(20, 40, 180)');
  await page.locator(`.book-files button[title="${paths.one}"]`).click(); expect(await backup(page)).toBe(chapter); await expect(history(page, '撤销')).toHaveText('1');
  await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toBe(chapterOne);
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); expect(await backup(page)).toBe(changedCss);
  await page.locator(`.book-files button[title="${paths.one}"]`).click(); await page.getByRole('button', { name: '重做', exact: true }).click();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  const pending = page.waitForEvent('download'); await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  const exported = await JSZip.loadAsync(await readFile((await (await pending).path())!));
  for (const [path, entry] of Object.entries(original.files)) {
    if (!entry.dir) expect(await exported.file(path)!.async('uint8array')).toEqual(path === paths.one ? new TextEncoder().encode(chapter) :
      path === paths.css ? new TextEncoder().encode(changedCss) : await entry.async('uint8array'));
  }
});

test('changing files or replacing the editor instance cannot apply an old replacement request', async ({ page }) => {
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'instance.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await expect(page.frameLocator('iframe').getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a');
  await open(page).click(); await scope(page).check(); await query(page).fill('原始文字'); await value(page).fill('不应写入'); await preview(page).click();
  // Sidebar filtering now explicitly pauses file buttons behind a modal. Still exercise
  // the independent stale-session check by forcing the existing hidden select's change event.
  const nextFile = page.locator(`.book-files button[title="${paths.two}"]`);
  await expect(nextFile).toBeDisabled(); await nextFile.dispatchEvent('click'); await expect(confirm(page)).toBeEnabled();
  await page.getByLabel('选择书内文件').evaluate((element: HTMLSelectElement, path) => {
    element.value = path; element.dispatchEvent(new Event('change', { bubbles: true }));
  }, paths.two);
  await expect(confirm(page)).toBeDisabled();
  await confirm(page).dispatchEvent('click');
  await page.getByLabel('选择书内文件').evaluate((element: HTMLSelectElement, path) => {
    element.value = path; element.dispatchEvent(new Event('change', { bubbles: true }));
  }, paths.one);
  await expect(confirm(page)).toBeDisabled(); await dialog(page).getByRole('button', { name: '取消替换', exact: true }).click();
  expect(await backup(page)).toBe(chapterOne); await expect(page.locator('.modified')).toHaveCount(0);
});

test('confirmed replacements autosave and restore without history; unconfirmed query text is not book content', async ({ page }) => {
  await importSource(page); await replace(page, 'Alpha', '草稿替换'); const changed = source.replace('Alpha', '草稿替换'); await save(page);
  await open(page).click(); await query(page).fill(marker); await value(page).fill('未确认'); await preview(page).click();
  await dialog(page).getByRole('button', { name: '取消替换', exact: true }).click(); await save(page); await page.reload();
  await page.getByRole('dialog', { name: '本地草稿' }).getByRole('button', { name: '恢复草稿', exact: true }).first().click();
  expect(await backup(page)).toBe(changed); await expect(history(page, '撤销')).toHaveText('0'); await expect(history(page, '重做')).toHaveText('0');
  await expect(dialog(page)).toHaveCount(0); await replace(page, '草稿替换', '恢复后替换'); expect(await backup(page)).toBe(source.replace('Alpha', '恢复后替换'));
});

test('a pending project load blocks a reviewed replacement, and failed loading keeps the request and original source', async ({ page }) => {
  await importSource(page); await open(page).click(); await query(page).fill(marker); await value(page).fill(replacement); await preview(page).click();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/latest-test.epub', async route => { await gate; await route.fulfill({ status: 500, body: 'fixture unavailable' }); });
  page.on('dialog', prompt => prompt.accept());
  try {
    const requested = page.waitForRequest(request => request.url().endsWith('/latest-test.epub'));
    await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).dispatchEvent('click'); await requested;
    await expect(confirm(page)).toBeDisabled(); await confirm(page).dispatchEvent('click'); await expect(history(page, '撤销')).toHaveText('0');
  } finally { release(); }
  await expect(confirm(page)).toBeEnabled(); await confirm(page).click(); expect(await backup(page)).toBe(source.replace(marker, replacement));
  await expect(history(page, '撤销')).toHaveText('1');
});

test('match budget and existing narrow layout remain bounded without offering replace-all', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const text = '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>预算</title></head><body><p>' + '甲'.repeat(1001) + '</p></body></html>';
  await importSource(page, text); await page.getByRole('button', { name: '代码', exact: true }).click();
  await open(page).click(); await query(page).fill('甲'); await value(page).fill('乙');
  await expect(dialog(page).getByRole('status')).toContainText('第 1 / 1000 处'); await expect(dialog(page).getByRole('status')).toContainText('仅显示前 1000 处');
  await expect(dialog(page).getByRole('button', { name: /替换全部/ })).toHaveCount(0);
  expect(await dialog(page).evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await preview(page).click(); await confirm(page).click(); expect(await backup(page)).toBe(text.replace('甲', '乙'));
});

test('a multiline scope filters duplicate matches and confirms one range, preserving CRLF and undo/redo selection', async ({ page }) => {
  await importSource(page); await selectRows(page, 5, 7); await open(page).click();
  await expect(query(page)).toHaveValue(''); await expect(scope(page)).toBeEnabled(); await expect(scope(page)).not.toBeChecked();
  await query(page).fill(marker); await value(page).fill(replacement); await expect(dialog(page).getByRole('status')).toContainText('第 1 / 2 处');
  await scope(page).check(); await expect(dialog(page).getByRole('status')).toContainText('第 1 / 1 处 · 第 5 行');
  await expect(dialog(page).getByRole('button', { name: '下一处匹配', exact: true })).toBeDisabled();
  await preview(page).click(); await expect(dialog(page).getByText(/查找范围：打开窗口时的源码选区/)).toContainText('第 5 行 · 第 1 列 → 第 7 行 · 第 1 列');
  await expect(dialog(page).getByRole('button', { name: '返回查找', exact: true })).toBeFocused(); await confirm(page).click();
  const changed = source.replace(`<p id="two">${marker}`, `<p id="two">${replacement}`);
  expect(await backup(page)).toBe(changed); await expect(history(page, '撤销')).toHaveText('1');
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(replacement);
  await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toBe(source);
  await page.getByRole('button', { name: '重做', exact: true }).click(); expect(await backup(page)).toBe(changed);
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(replacement);
});

test('scope switching resets match navigation, keeps query/replacement, and locate does not clear redo', async ({ page }) => {
  await importSource(page); await replace(page, 'Alpha', 'Beta'); await page.getByRole('button', { name: '撤销', exact: true }).click();
  await selectRows(page, 4, 6); await open(page).click(); await query(page).fill(marker); await value(page).fill(replacement);
  await dialog(page).getByRole('button', { name: '下一处匹配', exact: true }).click();
  await expect(dialog(page).getByRole('status')).toContainText('第 2 / 2 处');
  await scope(page).check(); await expect(dialog(page).getByRole('status')).toContainText('第 1 / 2 处 · 第 4 行');
  await preview(page).click(); await page.keyboard.press('Enter'); await expect(scope(page)).toBeChecked();
  await expect(query(page)).toHaveValue(marker); await expect(value(page)).toHaveValue(replacement);
  await scope(page).uncheck(); await expect(dialog(page).getByRole('status')).toContainText('第 1 / 2 处');
  await preview(page).click(); await expect(dialog(page).getByText('查找范围：整个当前文件。', { exact: true })).toBeVisible();
  await page.keyboard.press('Enter'); await scope(page).check();
  await dialog(page).getByRole('button', { name: '下一处匹配', exact: true }).click();
  await dialog(page).getByRole('button', { name: '定位此处（不替换）', exact: true }).click();
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(`第 5 行 · 第 ${source.split('\r\n')[4].indexOf(marker) + marker.length + 1} 列`);
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(marker);
  expect(await backup(page)).toBe(source); await expect(history(page, '重做')).toHaveText('1');
});

test('empty and multiple selections cannot enable a scope or seed a query', async ({ page }) => {
  await importSource(page); await open(page).click(); await expect(scope(page)).toBeDisabled(); await expect(scope(page)).not.toBeChecked();
  await expect(dialog(page).getByText('没有可用的单一非空源码选区；不能启用选区范围。', { exact: true })).toBeVisible();
  await query(page).fill(marker); await expect(dialog(page).getByRole('status')).toContainText('第 1 / 2 处'); await page.keyboard.press('Escape');
  await jump(page, `4:${source.split('\r\n')[3].indexOf(marker) + 1}`);
  for (const _character of Array.from(marker)) await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(marker);
  await page.keyboard.press('ControlOrMeta+d'); await expect(page.locator('.cm-selectionBackground')).toHaveCount(2);
  await open(page).click(); await expect(scope(page)).toBeDisabled(); await expect(query(page)).toHaveValue('');
  await page.keyboard.press('Escape'); expect(await backup(page)).toBe(source); await expect(history(page, '撤销')).toHaveText('0');
});

test('a match crossing the frozen selection boundary does not silently fall back to whole-file search', async ({ page }) => {
  await importSource(page); const column = source.split('\r\n')[4].indexOf(marker) + 1;
  await jump(page, `5:${column}`); await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe('重复');
  await open(page).click(); await expect(query(page)).toHaveValue('重复'); await scope(page).check();
  await query(page).fill(marker); await value(page).fill(replacement);
  await expect(dialog(page).getByRole('status')).toHaveText('冻结的源码选区内没有匹配。'); await expect(preview(page)).toBeDisabled();
  await preview(page).dispatchEvent('click'); await expect(confirm(page)).toHaveCount(0);
  await scope(page).uncheck(); await expect(dialog(page).getByRole('status')).toContainText('第 2 / 2 处');
  await scope(page).check(); await query(page).fill('重复'); await preview(page).click(); await confirm(page).click();
  expect(await backup(page)).toBe(source.replace(`<p id="two">重复`, `<p id="two">${replacement}`));
});

test('a backward large multiline selection is a frozen scope independent of cursor-only changes', async ({ page }) => {
  const text = source.replace('<p id="other">', '<p id="long">' + '长'.repeat(300) + '</p>\r\n<p id="other">');
  await importSource(page, text); await selectRows(page, 8, 5); await open(page).click(); await expect(query(page)).toHaveValue('');
  await scope(page).check(); await query(page).fill(marker); await value(page).fill('短');
  await expect(dialog(page).getByRole('status')).toContainText('第 1 / 1 处 · 第 5 行');
  const mac = await page.evaluate(() => /Mac/.test(navigator.platform));
  await page.locator('.cm-content').dispatchEvent('keydown', { key: 'End', code: 'End', ctrlKey: !mac, metaKey: mac });
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 10 行 · 第 8 列');
  await expect(scope(page)).toBeChecked(); await expect(dialog(page).getByRole('status')).toContainText('第 1 / 1 处 · 第 5 行');
  await preview(page).click(); await expect(dialog(page).getByText(/查找范围：打开窗口时的源码选区/)).toContainText('第 5 行 · 第 1 列 → 第 8 行 · 第 1 列');
  await confirm(page).click(); expect(await backup(page)).toBe(text.replace(`<p id="two">${marker}`, '<p id="two">短'));
});

test('scope controls obey composition and a reviewed scoped replacement stays invalid after source change and undo', async ({ page }) => {
  await importSource(page); await selectRows(page, 5, 6); await open(page).click(); await query(page).fill(marker); await value(page).fill(replacement);
  await scope(page).check(); await query(page).focus(); await query(page).dispatchEvent('compositionstart');
  await expect(scope(page)).toBeDisabled(); await expect(preview(page)).toBeDisabled();
  await scope(page).dispatchEvent('click'); await expect(scope(page)).toBeChecked(); await preview(page).dispatchEvent('click');
  await expect(confirm(page)).toHaveCount(0); await query(page).dispatchEvent('compositionend'); await preview(page).click();
  await page.locator('.cm-line').first().evaluate(el => { el.textContent = '<changed'; });
  await expect(confirm(page)).toBeDisabled(); await confirm(page).dispatchEvent('click');
  await page.getByRole('button', { name: '撤销', exact: true }).dispatchEvent('click');
  await expect(page.locator('.cm-line').first()).toContainText('<html'); await expect(confirm(page)).toBeDisabled();
  await dialog(page).getByRole('button', { name: '返回查找', exact: true }).click(); await expect(scope(page)).toBeChecked(); await expect(scope(page)).toBeDisabled();
  await page.keyboard.press('Escape'); expect(await backup(page)).toBe(source);
});

test('scoped CSS replacement updates preview/export and no other rule or resource; reopening and draft recovery do not keep the scope option', async ({ page }) => {
  const oldColor = 'rgb(45, 110, 70)', newColor = 'rgb(20, 40, 180)';
  const css = ['@import "parts/type.css";', `.outside { color: ${oldColor}; }`, `.accent { color: ${oldColor}; }`, 'body { background-repeat: no-repeat; }'].join('\r\n');
  const bytes = Buffer.from(await createFixture({ [paths.css]: css })), original = await JSZip.loadAsync(bytes);
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'scope.epub', mimeType: 'application/epub+zip', buffer: bytes });
  await expect(page.frameLocator('iframe').locator('.accent')).toHaveCSS('color', oldColor);
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); await selectRows(page, 3, 4); await open(page).click();
  await scope(page).check(); await query(page).fill(oldColor); await value(page).fill(newColor); await expect(dialog(page).getByRole('status')).toContainText('第 1 / 1 处 · 第 3 行');
  await preview(page).click(); await confirm(page).click(); const changed = css.replace(`.accent { color: ${oldColor}`, `.accent { color: ${newColor}`);
  expect(await backup(page)).toBe(changed); await expect(page.frameLocator('iframe').locator('.accent')).toHaveCSS('color', newColor);
  await open(page).click(); await expect(scope(page)).not.toBeChecked(); await expect(query(page)).toHaveValue(newColor);
  await page.keyboard.press('Escape'); await expect(page.locator('.cm-content')).toBeFocused();
  await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe(newColor);
  await expect(page.getByLabel('源码选区统计')).toHaveText(`选区 ${newColor.length} UTF-16 · 1 行`); await save(page);
  const savedSelection = await page.evaluate(async changed => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('page-between-drafts'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise<{ anchor: number; head: number }>((resolve, reject) => {
        const request = db.transaction('drafts').objectStore('drafts').getAll();
        request.onsuccess = () => resolve(request.result.find(record => record.snapshot.source === changed)?.snapshot.codeSelection);
        request.onerror = () => reject(request.error);
      });
    } finally { db.close(); }
  }, changed);
  expect(savedSelection).toEqual({ anchor: changed.indexOf(newColor), head: changed.indexOf(newColor) + newColor.length });
  const pending = page.waitForEvent('download'); await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  const exported = await JSZip.loadAsync(await readFile((await (await pending).path())!));
  for (const [path, entry] of Object.entries(original.files)) {
    if (!entry.dir) expect(await exported.file(path)!.async('uint8array')).toEqual(path === paths.css ? new TextEncoder().encode(changed) : await entry.async('uint8array'));
  }
  await page.reload(); await page.getByRole('dialog', { name: '本地草稿' }).getByRole('button', { name: '恢复草稿', exact: true }).first().click();
  expect(await backup(page)).toBe(changed); await expect(history(page, '撤销')).toHaveText('0');
  await expect(page.getByLabel('源码选区统计')).toHaveText(`选区 ${newColor.length} UTF-16 · 1 行`);
  await open(page).click(); await expect(scope(page)).not.toBeChecked(); await expect(query(page)).toHaveValue(newColor);
  await page.keyboard.press('Escape');
});

test('the match limit is counted within the frozen selection instead of filtering the truncated whole-file list', async ({ page }) => {
  const text = source.replace(`<p id="one">${marker}`, `<p id="one">${'甲'.repeat(1001)}`).replace(`<p id="two">${marker}`, '<p id="two">甲甲');
  await importSource(page, text); await selectRows(page, 5, 6); await open(page).click(); await query(page).fill('甲'); await value(page).fill('乙');
  await expect(dialog(page).getByRole('status')).toContainText('仅显示前 1000 处'); await scope(page).check();
  await expect(dialog(page).getByRole('status')).toContainText('第 1 / 2 处 · 第 5 行'); await expect(dialog(page).getByRole('status')).not.toContainText('1000');
  await dialog(page).getByRole('button', { name: '下一处匹配', exact: true }).click(); await preview(page).click(); await confirm(page).click();
  expect(await backup(page)).toBe(text.replace('<p id="two">甲甲', '<p id="two">甲乙'));
});

test('source replacement shortcut captures the selection and repeated invocations do not reset the dialog or edit history', async ({ page }) => {
  await importSource(page); await selectRows(page, 5, 6);
  await expect(open(page)).toHaveAttribute('aria-keyshortcuts', 'Control+Alt+H Meta+Alt+H');
  await page.keyboard.press('ControlOrMeta+Alt+h'); await expect(query(page)).toBeFocused();
  await scope(page).check(); await query(page).fill(marker); await value(page).fill(replacement);
  await page.keyboard.press('ControlOrMeta+Alt+h'); await expect(scope(page)).toBeChecked();
  await expect(query(page)).toHaveValue(marker); await expect(value(page)).toHaveValue(replacement);
  await preview(page).click(); await page.keyboard.press('ControlOrMeta+Alt+h'); await expect(confirm(page)).toBeVisible();
  await page.keyboard.press('Escape'); await expect(page.locator('.cm-content')).toBeFocused();
  expect(await backup(page)).toBe(source); await expect(history(page, '撤销')).toHaveText('0');
  await page.keyboard.press('ControlOrMeta+Alt+h'); await expect(scope(page)).not.toBeChecked();
  await query(page).fill(marker); await value(page).fill(replacement);
  await expect(dialog(page).getByRole('status')).toContainText('第 1 / 2 处');
  await dialog(page).getByRole('button', { name: '下一处匹配', exact: true }).click(); await preview(page).click(); await confirm(page).click();
  expect(await backup(page)).toBe(source.replace(`<p id="two">${marker}`, `<p id="two">${replacement}`));
});

test('replacement shortcut rejects composition, repeats, AltGraph, Shift and consumed events without opening a dialog', async ({ page }) => {
  await importSource(page); const editor = page.locator('.cm-content'); await editor.focus();
  for (const change of [{ isComposing: true }, { repeat: true }, { shiftKey: true }, { ctrlKey: false, altKey: true }, { altKey: false }]) {
    await editor.dispatchEvent('keydown', { key: 'h', code: 'KeyH', ctrlKey: true, altKey: true, ...change });
    await expect(dialog(page)).toHaveCount(0);
  }
  await editor.evaluate(el => {
    const event = new KeyboardEvent('keydown', { key: 'h', code: 'KeyH', ctrlKey: true, altKey: true, bubbles: true, cancelable: true });
    Object.defineProperty(event, 'getModifierState', { value: (key: string) => key === 'AltGraph' }); el.dispatchEvent(event);
    const consumed = new KeyboardEvent('keydown', { key: 'h', code: 'KeyH', ctrlKey: true, altKey: true, bubbles: true, cancelable: true });
    consumed.preventDefault(); el.dispatchEvent(consumed);
  });
  await expect(dialog(page)).toHaveCount(0);
  await editor.dispatchEvent('compositionstart'); await page.keyboard.press('ControlOrMeta+Alt+h'); await expect(dialog(page)).toHaveCount(0);
  await editor.dispatchEvent('compositionend');
  await editor.dispatchEvent('keydown', { key: '˙', code: 'KeyH', metaKey: true, altKey: true });
  await expect(query(page)).toBeFocused(); await page.keyboard.press('Escape'); expect(await backup(page)).toBe(source);
});

test('replacement shortcut leaves pending reading text and other modal dialogs untouched, and iframe keys do not open it', async ({ page }) => {
  await importSource(page); await expect(page.frameLocator('iframe').locator('#pending')).toBeVisible();
  await page.frameLocator('iframe').locator('#pending').click(); await page.keyboard.press('ControlOrMeta+Alt+h'); await expect(dialog(page)).toHaveCount(0);
  await page.getByRole('button', { name: '编辑文字', exact: true }).click(); const pending = page.getByLabel('编辑段落文字');
  await pending.fill('未提交的输入'); await page.keyboard.press('ControlOrMeta+Alt+h'); await expect(dialog(page)).toHaveCount(0);
  await expect(pending).toHaveValue('未提交的输入'); await pending.dispatchEvent('compositionstart');
  await page.keyboard.press('ControlOrMeta+Alt+h'); await expect(dialog(page)).toHaveCount(0); await pending.dispatchEvent('compositionend');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await page.getByRole('button', { name: '跳转行', exact: true }).click(); const position = page.getByLabel('行号或行号:列号');
  await position.fill('5:1'); await page.keyboard.press('ControlOrMeta+Alt+h'); await expect(dialog(page)).toHaveCount(0); await expect(position).toHaveValue('5:1');
  await page.keyboard.press('Escape'); await page.getByRole('button', { name: '原文对照', exact: true }).click();
  await page.keyboard.press('ControlOrMeta+Alt+h'); await expect(dialog(page)).toHaveCount(0); await page.keyboard.press('Escape');
  expect(await backup(page)).toBe(source);
});

for (const action of ['preview', 'next', 'locate', 'scope', 'cancel', 'escape'] as const) {
  test(`same-task replacement composition blocks ${action} and resumes without losing source, selection or redo`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (/Cannot update a component|update listener:/.test(message.text())) errors.push(message.text()); });
    await importSource(page); await expect(page.frameLocator('iframe').locator('#one')).toContainText(marker);
    await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+End'); await page.keyboard.insertText(' ');
    await expect(history(page, '撤销')).toHaveText('1'); await page.getByRole('button', { name: '撤销', exact: true }).click();
    await expect(history(page, '重做')).toHaveText('1');
    await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
    await page.frameLocator('iframe').locator('#one').click();
    await expect(page.getByLabel('源码选区统计')).toHaveText(`选区 ${source.split('\r\n')[3].length} UTF-16 · 1 行`);
    const cursor = await page.getByRole('button', { name: '源码光标位置' }).textContent();
    await open(page).click(); await query(page).fill(marker); await value(page).fill(replacement);
    await expect(dialog(page).getByRole('status')).toContainText('第 1 / 2 处');
    const compositionTarget = action === 'preview' || action === 'scope' || action === 'cancel' ? value(page) : query(page);
    await compositionTarget.focus();
    const prevented = await compositionTarget.evaluate((element, action) => {
      const modal = element.closest('dialog')!;
      element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      if (action === 'escape') {
        const event = new Event('cancel', { cancelable: true }); modal.dispatchEvent(event); return event.defaultPrevented;
      }
      if (action === 'scope') modal.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
      else {
        const label = action === 'preview' ? '预览此处替换' : action === 'next' ? '下一处匹配' : action === 'locate' ? '定位此处（不替换）' : '取消替换';
        [...modal.querySelectorAll('button')].find(button => button.textContent === label)!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      }
      return false;
    }, action);
    expect(prevented).toBe(action === 'escape');
    await expect(query(page)).toHaveValue(marker); await expect(value(page)).toHaveValue(replacement);
    await expect(dialog(page).getByRole('status')).toContainText('第 1 / 2 处');
    await expect(scope(page)).not.toBeChecked(); await expect(confirm(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(cursor!);
    await expect(history(page, '撤销')).toHaveText('0'); await expect(history(page, '重做')).toHaveText('1');
    await compositionTarget.dispatchEvent('compositionend'); await expect(preview(page)).toBeEnabled();
    if (action === 'preview' || action === 'next' || action === 'scope') {
      if (action === 'next') { await dialog(page).getByRole('button', { name: '下一处匹配', exact: true }).click(); await expect(dialog(page).getByRole('status')).toContainText('第 2 / 2 处'); }
      if (action === 'scope') { await scope(page).check(); await expect(dialog(page).getByRole('status')).toContainText('第 1 / 1 处'); }
      await preview(page).click(); await confirm(page).click();
      const expected = action === 'next' ? source.replace(`<p id="two">${marker}`, `<p id="two">${replacement}`) : source.replace(marker, replacement);
      expect(await backup(page)).toBe(expected); await expect(history(page, '撤销')).toHaveText('1');
      await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toBe(source);
      await page.getByRole('button', { name: '重做', exact: true }).click(); expect(await backup(page)).toBe(expected);
    } else {
      if (action === 'locate') {
        await dialog(page).getByRole('button', { name: '定位此处（不替换）', exact: true }).click();
        await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(`第 4 行 · 第 ${source.split('\r\n')[3].indexOf(marker) + marker.length + 1} 列`);
      } else if (action === 'cancel') await dialog(page).getByRole('button', { name: '取消替换', exact: true }).click();
      else await page.keyboard.press('Escape');
      await expect(dialog(page)).toHaveCount(0); expect(await backup(page)).toBe(source);
      await page.getByRole('button', { name: '重做', exact: true }).click(); expect(await backup(page)).toBe(source + ' ');
    }
    expect(errors).toEqual([]);
  });
}

test('replacement shortcut is blocked during project loading and works for invalid XHTML and CSS', async ({ page }) => {
  await importSource(page, '<broken'); await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+Alt+h');
  await query(page).fill('broken'); await value(page).fill('fixed'); await preview(page).click(); await confirm(page).click();
  expect(await backup(page)).toBe('<fixed');
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/latest-test.epub', async route => { await gate; await route.fulfill({ status: 500, body: 'fixture unavailable' }); });
  page.on('dialog', prompt => prompt.accept());
  try {
    const requested = page.waitForRequest(request => request.url().endsWith('/latest-test.epub'));
    await page.getByRole('button', { name: '载入综合测试 EPUB ↗', exact: true }).click(); await requested;
    await page.keyboard.press('ControlOrMeta+Alt+h'); await expect(dialog(page)).toHaveCount(0);
  } finally { release(); }
  await expect(open(page)).toBeEnabled(); expect(await backup(page)).toBe('<fixed');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'shortcut.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture()) });
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); await page.locator('.cm-content').focus();
  await page.keyboard.press('ControlOrMeta+Alt+h'); await expect(query(page)).toBeFocused();
  await query(page).fill('rgb(45, 110, 70)'); await value(page).fill('rgb(20, 40, 180)'); await preview(page).click(); await confirm(page).click();
  await expect(page.frameLocator('iframe').locator('.accent')).toHaveCSS('color', 'rgb(20, 40, 180)');
});
