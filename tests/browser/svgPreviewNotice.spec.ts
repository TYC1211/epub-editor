import { expect, test, type Page } from '@playwright/test';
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
const withoutSvg = chapter.replace(svg, '').replace(svg.replace('svg-source-id', 'svg-linked-id'), '');
const limitations = (page: Page) => page.getByRole('note', { name: '预览限制', exact: true });
const warning = (count: number) => `此预览有 ${count} 处内嵌 SVG 暂不显示；原文件与导出内容仍保留。`;
async function setSource(page: Page, source: string) {
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(source);
}
async function backup(page: Page) {
  const event = page.waitForEvent('download'); await page.getByRole('button', { name: '源码备份', exact: true }).click();
  return readFile((await (await event).path())!, 'utf8');
}

test('inline SVG gets an inert notice without exposing children, executing scripts or changing exported book bytes', async ({ page }) => {
  await page.goto('/'); const title = await page.title(), requests: string[] = [];
  page.on('request', request => { if (request.url().startsWith('https://example.com/')) requests.push(request.url()); });
  const original = await createFixture({ [paths.one]: chapter });
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'svg-notice.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(original) });
  const frame = page.frameLocator('iframe');
  const notes = frame.locator('[data-preview-notice="unsupported-svg"]');
  await expect(notes).toHaveCount(2); await expect(notes.first()).toContainText('原文件与导出内容仍保留');
  await expect(limitations(page)).toHaveText(warning(2)); await expect(limitations(page)).toBeVisible();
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
  await limitations(page).click();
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
  await expect(limitations(page)).toHaveText(warning(2));
  await frame.locator('#safe').click(); await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('普通 XHTML 编辑仍可完成😀');
  await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await expect(frame.locator('#safe')).toHaveText('普通 XHTML 编辑仍可完成😀');
  await expect(frame.locator('[data-preview-notice]')).toHaveCount(2);
  await expect(limitations(page)).toHaveText(warning(2));
  expect(await backup(page)).toBe(chapter.replace('正常段落仍可选择。', '普通 XHTML 编辑仍可完成😀'));
  await expect(page.locator('.cm-content')).toContainText('svg-source-id');
  await expect(page.locator('.cm-content')).not.toContainText('SVG 内容暂不支持预览');
  await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(frame.locator('#safe')).toHaveText('正常段落仍可选择。');
  await expect(limitations(page)).toHaveText(warning(2));
  expect(await backup(page)).toBe(chapter);
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await expect(page.getByText('草稿已保存到本机', { exact: true })).toBeVisible();
  await page.reload();
  const panel = page.getByRole('dialog', { name: '本地草稿', exact: true });
  await expect(panel).toBeVisible(); await expect(limitations(page)).toHaveCount(0);
  await panel.getByRole('button', { name: '恢复草稿', exact: true }).click();
  await expect(panel).not.toBeVisible();
  await expect(frame.locator('#safe')).toHaveText('正常段落仍可选择。');
  await expect(limitations(page)).toHaveText(warning(2)); expect(await backup(page)).toBe(chapter);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
  await page.clock.install(); await page.clock.pauseAt(new Date(Date.now() + 1000));
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'no-svg.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(withoutSvg) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('no-svg.xhtml');
  // The new document's parse has not run. Old counts must be retired with its preview.
  await expect(page.locator('iframe')).toHaveCount(0); await expect(limitations(page)).toHaveCount(0);
  await page.clock.runFor(300);
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect(frame.locator('#safe')).toHaveText('正常段落仍可选择。');
  await expect(limitations(page)).toHaveCount(0); expect(await backup(page)).toBe(withoutSvg);
});

test('book CSS can hide inline SVG notes but not the app warning; CSS editing describes the last previewed chapter', async ({ page }) => {
  const source = chapter.replace('</head>', '<link rel="stylesheet" href="../Styles/book.css"/></head>');
  const css = '.preview-limitations, .reading-pane, [role="note"], [data-preview-notice="unsupported-svg"] { display: none !important; visibility: hidden !important; }';
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'svg-hidden.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(await createFixture({ [paths.one]: source, [paths.css]: css })) });
  const frame = page.frameLocator('iframe'), notes = frame.locator('[data-preview-notice="unsupported-svg"]');
  await expect(notes).toHaveCount(2);
  await expect(notes.first()).toBeHidden(); await expect(notes.nth(1)).toBeHidden();
  await expect(frame.locator('#safe')).toBeVisible();
  await expect(limitations(page)).toHaveText(warning(2)); await expect(limitations(page)).toBeVisible();
  expect(await backup(page)).toBe(source); await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await page.locator(`.book-files button.file-item[title="${paths.css}"]`).click();
  await expect(page.getByLabel('CSS 源码')).toBeVisible();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect(limitations(page)).toHaveText(warning(2)); await expect(limitations(page)).toBeVisible();
  const changedCss = 'p { color: rgb(12, 34, 180); }';
  await setSource(page, changedCss);
  await expect(frame.locator('#safe')).toHaveCSS('color', 'rgb(12, 34, 180)');
  await expect(notes.first()).toBeVisible(); await expect(limitations(page)).toHaveText(warning(2));
  expect(await backup(page)).toBe(changedCss); await expect(page.getByRole('button', { name: '撤销', exact: true }).locator('.history-count')).toHaveText('1');
  await page.locator(`.book-files button.file-item[title="${paths.two}"]`).click();
  await expect(frame.getByText('第二章的原始文字。', { exact: true })).toBeVisible(); await expect(limitations(page)).toHaveCount(0);
  await page.locator(`.book-files button.file-item[title="${paths.css}"]`).click();
  await expect(page.getByLabel('CSS 源码')).toBeVisible();
  await expect(frame.getByText('第二章的原始文字。', { exact: true })).toBeVisible(); await expect(limitations(page)).toHaveCount(0);
  await page.locator(`.book-files button.file-item[title="${paths.one}"]`).click();
  await expect(frame.locator('#safe')).toBeVisible(); await expect(limitations(page)).toHaveText(warning(2));
  expect(await backup(page)).toBe(source); await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
});

test('SVG warning counts generated placeholders, not nested SVG, same-named XHTML or discarded subtrees', async ({ page }) => {
  const source = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>SVG 计数范围</title>${svg}</head><body>
    <div>${svg}</div><svg><span>不是 SVG 命名空间</span></svg><object>${svg}</object>
    <p id="safe" data-preview-notice="unsupported-svg">文字中 &lt;svg/&gt; 不算 SVG。</p></body></html>`;
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'svg-count.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('[data-preview-notice]')).toHaveCount(1); await expect(limitations(page)).toHaveText(warning(1));
  await expect(frame.locator('#safe')).not.toHaveAttribute('data-preview-notice', /.+/);
  expect(await backup(page)).toBe(source); await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
});

test('SVG warning stays bound to the last valid preview during invalid or unparsed source changes', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'svg-stale.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(chapter) });
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('[data-preview-notice]')).toHaveCount(2); await expect(limitations(page)).toHaveText(warning(2));
  await page.clock.install(); await page.clock.pauseAt(new Date(Date.now() + 1000));
  const invalid = withoutSvg.replace('</body>', '');
  await setSource(page, invalid);
  await expect(limitations(page)).toContainText(warning(2));
  await expect(limitations(page)).toContainText('这是上一次有效预览的说明，当前源码尚未同步。');
  await page.clock.runFor(300);
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  await expect(limitations(page)).toContainText(warning(2)); await expect(frame.locator('[data-preview-notice]')).toHaveCount(2);
  expect(await backup(page)).toBe(invalid);
  await setSource(page, withoutSvg);
  await expect(limitations(page)).toContainText(warning(2));
  await page.clock.runFor(300);
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect(limitations(page)).toHaveCount(0); await expect(frame.locator('[data-preview-notice]')).toHaveCount(0);
  await setSource(page, chapter);
  await expect(limitations(page)).toHaveCount(0);
  await page.clock.runFor(300);
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect(limitations(page)).toHaveText(warning(2)); expect(await backup(page)).toBe(chapter);
});
