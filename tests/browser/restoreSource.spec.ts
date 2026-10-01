import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { createFixture, paths } from '../fixtures/book';

const original = '<html xmlns="http://www.w3.org/1999/xhtml">\r\n<head><title>恢复原文</title></head>\r\n<body><p id="target">甲😀乙  丙</p></body>\r\n</html>';
const dialog = (page: Page) => page.getByRole('dialog', { name: '恢复当前文件原文', exact: true });
async function setSource(page: Page, text: string) {
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(text);
}
async function backup(page: Page) {
  const pending = page.waitForEvent('download'); await page.getByRole('button', { name: '源码备份', exact: true }).click();
  return readFile((await (await pending).path())!, 'utf8');
}
async function importSource(page: Page) {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'original.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(original) });
}
async function restore(page: Page) {
  await page.getByRole('button', { name: '恢复原文', exact: true }).click();
  await dialog(page).getByRole('button', { name: '确认恢复此文件', exact: true }).click();
  await expect(dialog(page)).toHaveCount(0);
}

test('explicit restoration preserves original CRLF and forms one undo step even from invalid source', async ({ page }) => {
  await importSource(page); await expect(page.getByRole('button', { name: '恢复原文', exact: true })).toBeDisabled();
  await setSource(page, '<broken'); await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '恢复原文', exact: true }).click();
  await expect(dialog(page).getByRole('button', { name: '取消恢复', exact: true })).toBeFocused();
  await page.keyboard.press('Enter'); await expect(dialog(page)).toHaveCount(0);
  expect(await backup(page)).toBe('<broken');
  await page.getByRole('button', { name: '恢复原文', exact: true }).click(); await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0); expect(await backup(page)).toBe('<broken');
  await restore(page); expect(await backup(page)).toBe(original);
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 1 行 · 第 1 列');
  await expect(page.getByRole('button', { name: '恢复原文', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toBe('<broken');
  await page.getByRole('button', { name: '重做', exact: true }).click(); expect(await backup(page)).toBe(original);
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toBe(original);
});

test('restoring CSS removes only its change and export preserves chapter changes and all other resource bytes', async ({ page }) => {
  const input = Buffer.from(await createFixture());
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'restore.epub', mimeType: 'application/epub+zip', buffer: input });
  const chapter = (await page.locator('.book-files button.active').getAttribute('title'))!;
  const book = await JSZip.loadAsync(input), chapterSource = await book.file(chapter)!.async('string');
  const changed = chapterSource.replace('</body>', '<p>保留其他文件的修改</p></body>');
  await setSource(page, changed);
  await page.locator(`.book-files button[title="${paths.css}"]`).click(); await setSource(page, 'p { color: red; }');
  await restore(page); expect(await backup(page)).toBe(await book.file(paths.css)!.async('string'));
  await expect(page.locator(`.book-files button[title="${paths.css}"] .modified`)).toHaveCount(0);
  await page.locator(`.book-files button[title="${chapter}"]`).click(); expect(await backup(page)).toBe(changed);
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  const pending = page.waitForEvent('download'); await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  const exported = await JSZip.loadAsync(await readFile((await (await pending).path())!));
  for (const [path, entry] of Object.entries(book.files)) {
    if (!entry.dir) expect(await exported.file(path)!.async('uint8array')).toEqual(path === chapter ? new TextEncoder().encode(changed) : await entry.async('uint8array'));
  }
});

test('pending reading edits and composition disable restore and confirmation does not intercept global shortcuts', async ({ page }) => {
  const changed = original.replace('甲', '增甲').replace('  丙', ' 丙').replace(/\r\n/g, '\n');
  await importSource(page); await setSource(page, changed);
  await page.locator('.cm-content').dispatchEvent('compositionstart');
  await expect(page.getByRole('button', { name: '恢复原文', exact: true })).toBeDisabled();
  await page.locator('.cm-content').dispatchEvent('compositionend');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await page.frameLocator('iframe').locator('#target').click(); await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('尚未提交');
  await expect(page.getByRole('button', { name: '恢复原文', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await page.getByRole('button', { name: '恢复原文', exact: true }).click();
  await page.keyboard.press('ControlOrMeta+Alt+g'); await page.keyboard.press('ControlOrMeta+Shift+f');
  await expect(page.getByRole('dialog', { name: '跳转到源码行' })).toHaveCount(0);
  await expect(page.getByLabel('搜索文字或源码')).toHaveCount(0);
  await expect(dialog(page)).toBeVisible(); await page.keyboard.press('Escape');
  expect(await backup(page)).toBe(changed);
});

test('confirmation rejects source changed after the snapshot instead of overwriting it', async ({ page }) => {
  await importSource(page); await setSource(page, '<broken');
  await page.getByRole('button', { name: '恢复原文', exact: true }).click();
  const before = Number((await page.locator('.pane-footer').textContent())!.match(/v(\d+)$/)![1]);
  // Simulate a late editor mutation while the modal is open; no test-only editor API is exposed.
  await page.locator('.cm-line').first().evaluate(el => { el.textContent = '<newer'; });
  await expect.poll(async () => Number((await page.locator('.pane-footer').textContent())!.match(/v(\d+)$/)![1])).toBeGreaterThan(before);
  await dialog(page).getByRole('button', { name: '确认恢复此文件', exact: true }).click();
  await expect(dialog(page).getByRole('alert')).toContainText('源码版本已变化');
  await dialog(page).getByRole('button', { name: '取消恢复', exact: true }).click();
  expect(await backup(page)).toBe('<newer');
});

test('after draft recovery restore uses imported original, not the recovered modified source', async ({ page }) => {
  // Browser text insertion normalizes CRLF; restoration must still recover imported CRLF.
  const changed = original.replace('甲', '草稿甲').replace(/\r\n/g, '\n');
  await importSource(page); await setSource(page, changed);
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  await page.reload(); await page.getByRole('dialog', { name: '本地草稿' }).getByRole('button', { name: '恢复草稿', exact: true }).first().click();
  expect(await backup(page)).toBe(changed);
  await restore(page); expect(await backup(page)).toBe(original);
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  await page.reload(); await page.getByRole('dialog', { name: '本地草稿' }).getByRole('button', { name: '恢复草稿', exact: true }).first().click();
  expect(await backup(page)).toBe(original);
  await expect(page.getByRole('button', { name: '恢复原文', exact: true })).toBeDisabled();
});

test('invalid imported original is restored verbatim rather than silently repaired', async ({ page }) => {
  const invalid = original.replace('</html>', '');
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'invalid-original.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(invalid) });
  await setSource(page, original); await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await restore(page); expect(await backup(page)).toBe(invalid);
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '恢复原文', exact: true })).toBeDisabled();
});
