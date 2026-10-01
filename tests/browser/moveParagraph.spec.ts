import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { chapterTwo, createFixture, paths } from '../fixtures/book';

const first = '<p >甲😀乙</p >', second = '<p>更长的第二段</p>', gap = '\r\n\t';
const source = ['<html xmlns="http://www.w3.org/1999/xhtml">', '<head><title>段落移动</title></head>', '<body>',
  '  <h1 id="start">段落移动测试</h1>', `  ${first}`, `\t${second}`, '  <p>第三段甲乙</p>',
  '  <p id="keep">保留属性段落</p>', '</body>', '</html>'].join('\r\n');
const downSource = source.replace(first + gap + second, second + gap + first);
const up = (page: Page) => page.getByRole('button', { name: '段落上移', exact: true });
const down = (page: Page) => page.getByRole('button', { name: '段落下移', exact: true });
async function importSource(page: Page, text = source) {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'move.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(text) });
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

test('moves a paragraph both ways preserving CRLF, gap, cursor and independent undo/redo', async ({ page }) => {
  await importSource(page); await jump(page, '5:10');
  await expect(up(page)).toBeDisabled(); await expect(down(page)).toBeEnabled();
  await down(page).click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 6 行 · 第 9 列');
  await expect(page.locator('.pane-footer')).toContainText('v1');
  await expect(page.frameLocator('iframe').locator('p')).toHaveText(['更长的第二段', '甲😀乙', '第三段甲乙', '保留属性段落']);
  await expect(page.frameLocator('iframe').locator('p[data-selected="true"]')).toHaveText('甲😀乙');
  expect(await backup(page)).toBe(downSource);
  await up(page).click();
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 5 行 · 第 10 列');
  expect(await backup(page)).toBe(source); await expect(page.locator('.modified')).toHaveCount(0);
  await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toBe(downSource);
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 6 行 · 第 9 列');
  await expect(page.frameLocator('iframe').locator('p[data-selected="true"]')).toHaveText('甲😀乙');
  await page.getByRole('button', { name: '重做', exact: true }).click(); expect(await backup(page)).toBe(source);
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 5 行 · 第 10 列');
  await expect(page.frameLocator('iframe').locator('p[data-selected="true"]')).toHaveText('甲😀乙');
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toBe(source);
});

test('prefixed duplicate paragraphs move by source position, not by matching their text', async ({ page }) => {
  const duplicate = '<x:p>重复😀</x:p>', other = '<x:p >中间较长文字</x:p >';
  const text = source.replace('<body>', '<body xmlns:x="http://www.w3.org/1999/xhtml">')
    .replace(`  ${first}\r\n\t${second}\r\n  <p>第三段甲乙</p>`, `  ${duplicate}\r\n\t${other}\r\n  ${duplicate}`);
  await importSource(page, text); await jump(page, '7:10');
  await up(page).click();
  await expect(page.frameLocator('iframe').locator('p[data-selected="true"]')).toHaveText('重复😀');
  expect(await backup(page)).toBe(text.replace(`${other}\r\n  ${duplicate}`, `${duplicate}\r\n  ${other}`));
  await expect(up(page)).toBeDisabled();
  await down(page).click(); expect(await backup(page)).toBe(text);
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 7 行 · 第 10 列');
});

test('movement controls cannot cross attributes, comments, entities, headings or parent boundaries', async ({ page }) => {
  const blocks = ['<p id="keep">属性</p>', '<p>普通甲</p>', '<!--保留注释-->', '<p>普通乙</p>', '<p>实体&amp;内容</p>',
    '<p>普通丙</p>', '<h2>标题</h2>', '<div><p>父节点甲</p></div>', '<div><p>父节点乙</p></div>'];
  const text = ['<html xmlns="http://www.w3.org/1999/xhtml">', '<head><title>安全边界</title></head>', '<body>', ...blocks, '</body>', '</html>'].join('\n');
  await importSource(page, text);
  for (const position of ['5:4', '7:4', '9:4', '11:9', '12:9']) {
    await jump(page, position); await expect(up(page)).toBeDisabled(); await expect(down(page)).toBeDisabled();
  }
  expect(await backup(page)).toBe(text); await expect(page.locator('.modified')).toHaveCount(0);
});

test('nonempty selections, composition, pending reading edits and invalid source block movement', async ({ page }) => {
  await importSource(page); await jump(page, '5:7'); await expect(down(page)).toBeEnabled();
  await page.keyboard.press('ControlOrMeta+a'); await expect(up(page)).toBeDisabled(); await expect(down(page)).toBeDisabled();
  await jump(page, '5:7');
  await page.locator('.cm-content').dispatchEvent('compositionstart');
  await expect(up(page)).toBeDisabled(); await expect(down(page)).toBeDisabled();
  await page.locator('.cm-content').dispatchEvent('compositionend'); await expect(down(page)).toBeEnabled();
  await page.frameLocator('iframe').locator('p').first().click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('尚未提交');
  await expect(up(page)).toBeDisabled(); await expect(down(page)).toBeDisabled();
  await expect(page.getByLabel('编辑段落文字')).toHaveValue('尚未提交');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await jump(page, '5:7'); await page.keyboard.insertText('<');
  await expect(down(page)).toBeDisabled();
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  expect(await backup(page)).toBe(source.replace('甲😀乙', '<甲😀乙'));
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await expect(down(page)).toBeEnabled();
  expect(await backup(page)).toBe(source);
});

test('movement and cursor survive chapter switching and draft recovery; export leaves other bytes intact', async ({ page }) => {
  const bytes = Buffer.from(await createFixture({ [paths.one]: source }));
  await page.goto('/'); await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'move.epub', mimeType: 'application/epub+zip', buffer: bytes });
  await jump(page, '5:10'); await down(page).click(); await expect(up(page)).toBeEnabled();
  await page.getByRole('button', { name: '下一章', exact: true }).click();
  const changedTwo = chapterTwo.replace('</body>', '<p>其他文件的修改</p></body>');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(changedTwo);
  await page.getByRole('button', { name: '上一章', exact: true }).click();
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 6 行 · 第 9 列');
  await page.getByRole('button', { name: '撤销', exact: true }).click(); expect(await backup(page)).toBe(source);
  await page.getByRole('button', { name: '重做', exact: true }).click(); expect(await backup(page)).toBe(downSource);
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 6 行 · 第 9 列');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  const pending = page.waitForEvent('download'); await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  const exported = await JSZip.loadAsync(await readFile((await (await pending).path())!)), original = await JSZip.loadAsync(bytes);
  for (const [path, entry] of Object.entries(original.files)) {
    if (!entry.dir) expect(await exported.file(path)!.async('uint8array')).toEqual(path === paths.one ? new TextEncoder().encode(downSource) :
      path === paths.two ? new TextEncoder().encode(changedTwo) : await entry.async('uint8array'));
  }
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 6 行 · 第 9 列');
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  await page.reload(); await page.getByRole('dialog', { name: '本地草稿' }).getByRole('button', { name: '恢复草稿', exact: true }).first().click();
  expect(await backup(page)).toBe(downSource);
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText('第 6 行 · 第 9 列');
  await up(page).click(); expect(await backup(page)).toBe(source);
  await page.getByRole('button', { name: '下一章', exact: true }).click(); expect(await backup(page)).toBe(changedTwo);
  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  await expect(up(page)).toHaveCount(0); await expect(down(page)).toHaveCount(0);
});
