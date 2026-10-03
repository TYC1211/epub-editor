import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { createFixture, paths } from '../fixtures/book';

const svg = `<svg:svg xmlns:svg="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" id="svg-source-id" onload="parent.document.title='SVG ATTACK'">
  <svg:image xlink:href="https://example.com/svg-image.png"/>
  <svg:script>parent.document.title='SVG ATTACK'; fetch('https://example.com/svg-script')</svg:script>
  <svg:foreignObject><style xmlns="http://www.w3.org/1999/xhtml">p { color: rgb(251, 0, 1) !important; }</style>
    <link xmlns="http://www.w3.org/1999/xhtml" rel="stylesheet" href="../Styles/book.css"/>
    <p xmlns="http://www.w3.org/1999/xhtml">不能泄露的 SVG 子树文字</p></svg:foreignObject>
  <svg:svg><svg:text>嵌套 SVG 不重复提示</svg:text></svg:svg>
</svg:svg>`;
const chapter = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>SVG 预览边界</title><style>#safe { font-style: italic; }</style></head><body>
<h1 id="start">SVG 预览边界</h1><div>${svg}</div>
<p id="safe" data-preview-notice="forged">正常段落仍可选择。</p>
<p id="wrapped">复杂段落 <a href="#other">${svg.replace('svg-source-id', 'svg-linked-id')}</a> 保留源码。</p>
<p id="other">不应被提示点击定位。</p></body></html>`;

test('inline SVG gets an inert notice without exposing children, executing scripts or changing exported book bytes', async ({ page }) => {
  await page.goto('/'); const title = await page.title(), requests: string[] = [];
  page.on('request', request => { if (request.url().startsWith('https://example.com/')) requests.push(request.url()); });
  const original = await createFixture({ [paths.one]: chapter });
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'svg-notice.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(original) });
  const frame = page.frameLocator('iframe');
  const notes = frame.locator('[data-preview-notice="unsupported-svg"]');
  await expect(notes).toHaveCount(2); await expect(notes.first()).toContainText('原文件与导出内容仍保留');
  await expect(notes.first()).toHaveAttribute('role', 'note');
  await expect(notes.first()).not.toHaveAttribute('data-source-node', /.+/);
  await expect(frame.locator('svg, image, foreignObject')).toHaveCount(0);
  await expect(frame.locator('body')).not.toContainText('不能泄露的 SVG 子树文字');
  await expect(frame.locator('body')).not.toContainText('嵌套 SVG 不重复提示');
  await expect(frame.locator('#safe')).not.toHaveCSS('color', 'rgb(251, 0, 1)');
  await expect(frame.locator('body')).toHaveCSS('font-size', '17px');
  await expect(frame.locator('#safe')).toHaveCSS('font-style', 'italic');
  await expect(frame.locator('#safe')).not.toHaveAttribute('data-preview-notice', /.+/);
  await frame.locator('#safe').click();
  await expect(frame.locator('[data-selected]')).toHaveText('正常段落仍可选择。');
  const cursor = await page.getByRole('button', { name: '源码光标位置' }).textContent();
  await notes.nth(1).click();
  await expect(frame.locator('[data-selected]')).toHaveText('正常段落仍可选择。');
  await expect(page.getByRole('button', { name: '源码光标位置' })).toHaveText(cursor!);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  page.once('dialog', async dialog => {
    expect(dialog.type()).toBe('confirm');
    expect(dialog.message()).toBe('书籍检查有警告。基础检查不代替 EPUBCheck，仍要导出吗？');
    await dialog.accept();
  });
  const event = page.waitForEvent('download'); await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  const zip = await JSZip.loadAsync(await readFile((await (await event).path())!)), source = await JSZip.loadAsync(original);
  expect(Object.keys(zip.files).sort()).toEqual(Object.keys(source.files).sort());
  for (const [path, entry] of Object.entries(source.files)) expect(await zip.files[path].async('uint8array')).toEqual(await entry.async('uint8array'));
  expect(requests).toEqual([]); expect(await page.title()).toBe(title);
});

test('standalone SVG notice does not become an editable range and ordinary XHTML still supports single-step text edits', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'standalone-svg.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(chapter) });
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('[data-preview-notice]')).toHaveCount(2);
  await frame.locator('#safe').click(); await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('普通 XHTML 编辑仍可完成😀');
  await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await expect(frame.locator('#safe')).toHaveText('普通 XHTML 编辑仍可完成😀');
  await expect(frame.locator('[data-preview-notice]')).toHaveCount(2);
  await expect(page.locator('.cm-content')).toContainText('svg-source-id');
  await expect(page.locator('.cm-content')).not.toContainText('SVG 内容暂不支持预览');
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(frame.locator('#safe')).toHaveText('正常段落仍可选择。');
});
