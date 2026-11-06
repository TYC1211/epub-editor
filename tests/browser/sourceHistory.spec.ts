import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { chapterOne, chapterTwo, createFixture, paths } from '../fixtures/book';

const firstText = '甲😀乙丙', secondText = '第二段文字。';
const original = ['<html xmlns="http://www.w3.org/1999/xhtml">', '<head><title>源码历史</title></head>', '<body>',
  `  <p>${firstText}</p>`, `  <p>${secondText}</p>`, '</body>', '</html>'].join('\r\n');
const undo = (page: Page) => page.getByRole('button', { name: '撤销', exact: true });
const redo = (page: Page) => page.getByRole('button', { name: '重做', exact: true });
const frame = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const failures: string[] = []; errors.set(page, failures);
  page.on('pageerror', error => failures.push(error.stack ?? error.message));
  page.on('console', message => {
    if (/update listener:|Cannot update a component.*while rendering/.test(message.text())) failures.push(message.text());
  });
});
test.afterEach(({ page }) => { expect(errors.get(page)).toEqual([]); });

async function history(page: Page, undoSteps: number, redoSteps: number, paused = false) {
  for (const [button, steps] of [[undo(page), undoSteps], [redo(page), redoSteps]] as const) {
    await expect(button.locator('.history-count')).toHaveText(String(steps));
    await expect(button).toHaveAccessibleDescription(new RegExp(`当前文件有 ${undoSteps} 步可撤销、${redoSteps} 步可重做的源码修改`));
    if (steps && !paused) await expect(button).toBeEnabled();
    else await expect(button).toBeDisabled();
  }
}
async function importSource(page: Page) {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'history.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(original) });
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
}
async function jump(page: Page, position: string) {
  await page.getByRole('button', { name: '跳转行', exact: true }).click();
  await page.getByLabel('行号或行号:列号').fill(position);
  await page.getByRole('button', { name: '跳转', exact: true }).click();
}
async function backup(page: Page) {
  const pending = page.waitForEvent('download'); await page.getByRole('button', { name: '源码备份', exact: true }).click();
  return readFile((await (await pending).path())!, 'utf8');
}
async function editText(page: Page, before: string, after: string) {
  await frame(page).getByText(before, { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill(after);
  await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await expect(frame(page).getByText(after, { exact: true })).toBeVisible();
}
async function setSource(page: Page, text: string) {
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(text);
}
async function save(page: Page) {
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
}

test('empty history stays disabled through display settings, navigation and no-op reading edits', async ({ page }) => {
  await importSource(page); await history(page, 0, 0);
  await expect(undo(page)).toHaveAttribute('title', '当前文件没有可撤销的源码修改');
  await expect(redo(page)).toHaveAttribute('title', '当前文件没有可重做的源码修改');
  await page.getByRole('button', { name: '自动换行', exact: true }).click();
  await page.getByRole('button', { name: '显示空白', exact: true }).click();
  await page.getByLabel('源码字号').selectOption('150'); await page.getByLabel('阅读缩放').selectOption('125');
  await page.getByRole('separator', { name: '调整源码与阅读宽度' }).focus(); await page.keyboard.press('Home');
  await jump(page, '4:6'); await page.keyboard.press('ArrowRight');
  await editText(page, firstText, firstText);
  await page.getByLabel('段落或标题类型').selectOption('p');
  await page.getByRole('button', { name: '原文对照', exact: true }).click(); await page.keyboard.press('Escape');
  await history(page, 0, 0); expect(await backup(page)).toBe(original);
  await expect(page.locator('.pane-footer')).toContainText('v0'); await expect(page.locator('.modified')).toHaveCount(0);
  for (const button of [undo(page), redo(page)]) {
    const box = (await button.boundingBox())!, pane = (await page.locator('.code-pane').boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(pane.x); expect(box.x + box.width).toBeLessThanOrEqual(pane.x + pane.width);
  }
});

test('reading commits, block conversion and restoration each add one shared history step', async ({ page }) => {
  await importSource(page); const editedText = '修改后的甲😀乙丙', edited = original.replace(firstText, editedText);
  await editText(page, firstText, editedText); await history(page, 1, 0);
  await page.getByLabel('段落或标题类型').selectOption('h2');
  const converted = edited.replace(`<p>${editedText}</p>`, `<h2>${editedText}</h2>`);
  await history(page, 2, 0); expect(await backup(page)).toBe(converted);
  await page.getByRole('button', { name: '恢复原文', exact: true }).click();
  await page.getByRole('dialog', { name: '恢复当前文件原文', exact: true }).getByRole('button', { name: '确认恢复此文件', exact: true }).click();
  await history(page, 3, 0); expect(await backup(page)).toBe(original);
  await expect(page.locator('.modified')).toHaveCount(0);
  await undo(page).click(); await history(page, 2, 1);
  await expect(page.locator('.cm-content')).toBeFocused();
  expect(await backup(page)).toBe(converted);
  await undo(page).click(); await history(page, 1, 2); expect(await backup(page)).toBe(edited);
  await undo(page).click(); await history(page, 0, 3); expect(await backup(page)).toBe(original);
  await jump(page, '4:6'); await page.getByRole('button', { name: '显示空白', exact: true }).click();
  await page.getByRole('button', { name: '自动换行', exact: true }).click(); await page.getByLabel('源码字号').selectOption('130');
  await history(page, 0, 3);
  for (const [steps, text] of [[1, edited], [2, converted], [3, original]] as const) {
    await redo(page).click(); await history(page, steps, 3 - steps); expect(await backup(page)).toBe(text);
  }
  await expect(page.locator('.pane-footer')).toContainText('v9');
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${original.length} UTF-16 · 7 行`);
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect(frame(page).getByText(firstText, { exact: true })).toBeVisible();
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('paragraph and inline patches count document steps rather than tag edits or selection transactions', async ({ page }) => {
  await importSource(page); await jump(page, '4:9');
  await page.getByRole('button', { name: '拆分段落', exact: true }).click(); await history(page, 1, 0);
  await jump(page, '4:6'); await page.getByRole('button', { name: '合并下一段', exact: true }).click();
  await history(page, 2, 0); expect(await backup(page)).toBe(original);
  await jump(page, '4:9'); await page.getByRole('button', { name: '段落下移', exact: true }).click(); await history(page, 3, 0);
  await page.getByRole('button', { name: '段落上移', exact: true }).click(); await history(page, 4, 0); expect(await backup(page)).toBe(original);
  await jump(page, '4:6');
  // Wait for CodeMirror's layout measurement before extending the freshly positioned caret.
  await page.locator('.cm-content').evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.keyboard.press('Shift+ArrowRight'); await page.getByRole('button', { name: '加粗', exact: true }).click();
  await history(page, 5, 0); const formatted = original.replace(firstText, `<strong>甲</strong>😀乙丙`);
  expect(await backup(page)).toBe(formatted);
  await jump(page, '4:14'); await page.getByRole('button', { name: '移除内联格式', exact: true }).click();
  await history(page, 6, 0); expect(await backup(page)).toBe(original);
  await undo(page).click(); await history(page, 5, 1); expect(await backup(page)).toBe(formatted);
  await redo(page).click(); await history(page, 6, 0); expect(await backup(page)).toBe(original);
});

test('source keyboard undo/redo updates actual grouped counts and a new edit clears redo', async ({ page }) => {
  await importSource(page); await jump(page, '4:6'); await page.keyboard.type('abc');
  await history(page, 1, 0); expect(await backup(page)).toBe(original.replace(firstText, `abc${firstText}`));
  await jump(page, '4:6'); await page.keyboard.press('ControlOrMeta+z');
  await history(page, 0, 1); expect(await backup(page)).toBe(original);
  await jump(page, '4:6'); await page.keyboard.press('ControlOrMeta+Shift+z');
  await history(page, 1, 0); expect(await backup(page)).toBe(original.replace(firstText, `abc${firstText}`));
  await undo(page).click(); await history(page, 0, 1);
  await jump(page, '4:6'); await page.keyboard.insertText('xyz'); await history(page, 1, 0);
  expect(await backup(page)).toBe(original.replace(firstText, `xyz${firstText}`));
});

test('chapter and CSS histories are independent and draft recovery starts all files with empty history', async ({ page }) => {
  const bytes = Buffer.from(await createFixture()), input = await JSZip.loadAsync(bytes);
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'history.epub', mimeType: 'application/epub+zip', buffer: bytes });
  await history(page, 0, 0);
  await editText(page, '第一章的原始文字。', '第一章的已提交文字。'); await history(page, 1, 0);
  const editedOne = chapterOne.replace('原始文字', '已提交文字');
  await page.getByRole('button', { name: '下一章', exact: true }).click(); await history(page, 0, 0);
  await editText(page, '第二章的原始文字。', '第二章的暂时修改。'); await history(page, 1, 0);
  await undo(page).click(); await history(page, 0, 1); expect(await backup(page)).toBe(chapterTwo);
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); await history(page, 0, 0);
  const editedCss = '.accent { color: rgb(12, 34, 180); }'; await setSource(page, editedCss); await history(page, 1, 0);
  await page.locator(`.book-files button[title="${paths.one}"]`).click(); await history(page, 1, 0);
  expect(await backup(page)).toBe(editedOne);
  await undo(page).click(); await history(page, 0, 1); expect(await backup(page)).toBe(chapterOne);
  await redo(page).click(); await history(page, 1, 0); expect(await backup(page)).toBe(editedOne);
  await page.locator(`.book-files button[title="${paths.two}"]`).click(); await history(page, 0, 1);
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); await history(page, 1, 0);
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  const pending = page.waitForEvent('download'); await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  const exported = await JSZip.loadAsync(await readFile((await (await pending).path())!));
  for (const [path, entry] of Object.entries(input.files)) {
    if (!entry.dir) expect(await exported.file(path)!.async('uint8array')).toEqual(path === paths.one ? new TextEncoder().encode(editedOne) :
      path === paths.css ? new TextEncoder().encode(editedCss) : await entry.async('uint8array'));
  }
  await history(page, 1, 0); await save(page); await page.reload();
  await page.getByRole('dialog', { name: '本地草稿' }).getByRole('button', { name: '恢复草稿', exact: true }).first().click();
  await history(page, 0, 0); expect(await backup(page)).toBe(editedCss);
  await page.locator(`.book-files button[title="${paths.one}"]`).click(); await history(page, 0, 0);
  expect(await backup(page)).toBe(editedOne);
  await page.locator(`.book-files button[title="${paths.two}"]`).click(); await history(page, 0, 0);
  expect(await backup(page)).toBe(chapterTwo);
});

test('composition pauses buttons and source undo preserves uncommitted reading text and its native history', async ({ page }) => {
  await importSource(page); const editedText = '第一次已提交文字', nextText = '第二次已提交文字';
  await editText(page, firstText, editedText); await editText(page, editedText, nextText);
  await history(page, 2, 0); await undo(page).click(); await history(page, 1, 1);
  await frame(page).getByText(editedText, { exact: true }).click(); await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  const input = page.getByLabel('编辑段落文字'), code = page.locator('.cm-content');
  await input.fill('尚未提交'); await history(page, 1, 1);
  const version = await page.locator('.pane-footer').textContent();
  for (const target of [code, input]) {
    await target.dispatchEvent('compositionstart'); await history(page, 1, 1, true);
    await undo(page).dispatchEvent('click'); await redo(page).dispatchEvent('click');
    await expect(code).toContainText(editedText); await expect(input).toHaveValue('尚未提交');
    await expect(page.locator('.pane-footer')).toHaveText(version!);
    await target.dispatchEvent('compositionend'); await history(page, 1, 1);
  }
  await input.focus(); await page.keyboard.type('ABC'); const beforeUndo = await input.inputValue();
  await page.keyboard.press('ControlOrMeta+z'); await expect(input).not.toHaveValue(beforeUndo);
  await history(page, 1, 1); await expect(code).toContainText(editedText);
  const uncommitted = await input.inputValue();
  await undo(page).click(); await history(page, 0, 2); expect(await backup(page)).toBe(original);
  await expect(input).toHaveValue(uncommitted); await expect(code).not.toBeFocused();
  await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await expect(page.getByText(/源码已变化，无法提交到旧版本/)).toBeVisible();
  await expect(input).toHaveValue(uncommitted); await history(page, 0, 2); expect(await backup(page)).toBe(original);
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await redo(page).click(); await history(page, 1, 1); await expect(code).toBeFocused();
  expect(await backup(page)).toBe(original.replace(firstText, editedText));
});

for (const direction of ['undo', 'redo'] as const) test(`same-task reading composition blocks source ${direction}`, async ({ page }) => {
  const editedText = '第一次已提交文字', nextText = '第二次已提交文字', pending = '尚未提交的中文😀文字';
  const edited = original.replace(firstText, editedText);
  const code = page.locator('.cm-content');
  const version = page.locator('.pane-footer > span').last(), stale = page.locator('#reading-edit-stale');
  await importSource(page);
  await editText(page, firstText, editedText); await editText(page, editedText, nextText);
  await undo(page).click(); await history(page, 1, 1);
  await frame(page).getByText(secondText, { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  const input = page.getByLabel('编辑段落文字');
  await input.fill(pending); await expect(input).toBeFocused();
  await expect(code).toContainText(editedText); await expect(version).toHaveText(/\bv3$/); await expect(stale).toBeEmpty();

  const label = direction === 'undo' ? '撤销' : '重做';
  const wasEnabled = await input.evaluate((element, label) => {
    const button = document.querySelector<HTMLButtonElement>(`.code-pane button[aria-label="${label}"]`)!;
    element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    const enabled = !button.disabled;
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    return enabled;
  }, label);
  expect(wasEnabled).toBe(true);
  await expect(version).toHaveText(/\bv3$/); await expect(code).toContainText(editedText);
  await history(page, 1, 1, true);
  await expect(input).toBeFocused(); await expect(input).toHaveValue(pending); await expect(stale).toBeEmpty();

  await input.dispatchEvent('compositionend'); await history(page, 1, 1);
  await expect(version).toHaveText(/\bv3$/); await expect(code).toContainText(editedText);
  await expect(input).toBeFocused(); await expect(input).toHaveValue(pending); await expect(stale).toBeEmpty();
  expect(await backup(page)).toBe(edited);

  await (direction === 'undo' ? undo(page) : redo(page)).click();
  await history(page, direction === 'undo' ? 0 : 2, direction === 'undo' ? 2 : 0);
  await expect(version).toHaveText(/\bv4$/);
  await expect(input).toHaveValue(pending); await expect(stale).toContainText('编辑基准已过期');
  expect(await backup(page)).toBe(direction === 'undo' ? original : original.replace(firstText, nextText));
});

test('invalid source remains undoable and importing a new document resets the previous history', async ({ page }) => {
  await importSource(page); await setSource(page, '<broken'); await history(page, 1, 0);
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  expect(await backup(page)).toBe('<broken');
  await undo(page).click(); await history(page, 0, 1); expect(await backup(page)).toBe(original);
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await redo(page).click(); await history(page, 1, 0); expect(await backup(page)).toBe('<broken');
  await save(page);
  page.on('dialog', dialog => dialog.accept());
  const next = original.replace('源码历史', '新文档');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'new-history.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(next) });
  await expect(page.locator('.breadcrumbs')).toContainText('new-history.xhtml');
  await history(page, 0, 0); expect(await backup(page)).toBe(next);
});

test('a pending file import pauses history buttons and a failed import preserves both branches', async ({ page }) => {
  await importSource(page); const editedText = '第一次已提交文字';
  await editText(page, firstText, editedText); await editText(page, editedText, '第二次已提交文字');
  await undo(page).click(); await history(page, 1, 1); await save(page);
  // Hold only this file read so busy-state assertions do not depend on import timing.
  await page.evaluate(() => {
    const arrayBuffer = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      if (this.name === 'blocked-import.xhtml') {
        await new Promise<void>(resolve => {
          window.addEventListener('release-test-import', () => resolve(), { once: true });
          document.documentElement.setAttribute('data-test-import-waiting', 'true');
        });
        File.prototype.arrayBuffer = arrayBuffer;
      }
      return arrayBuffer.call(this);
    };
  });
  page.on('dialog', dialog => dialog.accept());
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'blocked-import.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from([0xff]) });
  await expect(page.locator('html')).toHaveAttribute('data-test-import-waiting', 'true');
  await history(page, 1, 1, true);
  await undo(page).dispatchEvent('click'); await redo(page).dispatchEvent('click');
  await expect(page.locator('.cm-content')).toContainText(editedText);
  await page.evaluate(() => window.dispatchEvent(new Event('release-test-import')));
  await history(page, 1, 1); expect(await backup(page)).toBe(original.replace(firstText, editedText));
  await undo(page).click(); await history(page, 0, 2); expect(await backup(page)).toBe(original);
  await redo(page).click(); await history(page, 1, 1); expect(await backup(page)).toBe(original.replace(firstText, editedText));
});
