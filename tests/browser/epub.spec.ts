import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { createFixture, chapterOne, navigation, paths } from '../fixtures/book';

const frame = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const content = (page: Page) => page.locator('.cm-content');
const selectFile = (page: Page, path: string) => page.locator(`.book-files button[title="${path}"]`).click();
async function importBook(page: Page, buffer?: Uint8Array) {
  await page.goto('/');
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'fixture.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(buffer ?? await createFixture()) });
  await expect(frame(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
}
async function replaceSource(page: Page, source: string) {
  await content(page).click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(source);
}

test('imports spine order, local CSS imports and images', async ({ page }) => {
  const external: string[] = [];
  page.on('request', request => { if (request.url().includes('example.com')) external.push(request.url()); });
  const chapter = chapterOne.replace('rel="stylesheet"', 'rel="StyleSheet"');
  await importBook(page, await createFixture({ [paths.one]: chapter }));
  await expect(page.locator('.book-files .file-item').first()).toHaveAttribute('title', paths.one);
  await expect(frame(page).locator('.accent')).toHaveCSS('color', 'rgb(45, 110, 70)');
  await expect(frame(page).locator('body')).toHaveCSS('font-size', '18px');
  await expect(frame(page).getByAltText('测试图片')).toHaveAttribute('src', /^data:image\/png;base64,/);
  await expect.poll(() => frame(page).getByAltText('测试图片').evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(1);
  expect(external).toEqual([]);
});

test('chapter switch preserves edits and per-file history; export keeps all other bytes', async ({ page }) => {
  const original = await createFixture();
  await importBook(page, original);
  await frame(page).getByText('第一章的原始文字。', { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('第一章的新文字。');
  await page.getByRole('button', { name: '完成编辑' }).click();
  await expect(frame(page).getByText('第一章的新文字。', { exact: true })).toBeVisible();
  await selectFile(page, paths.two);
  await expect(frame(page).getByText('第二章的原始文字。', { exact: true })).toBeVisible();
  await selectFile(page, paths.one);
  await expect(frame(page).getByText('第一章的新文字。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(frame(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '重做', exact: true }).click();
  await expect(frame(page).getByText('第一章的新文字。', { exact: true })).toBeVisible();
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe('fixture-edited.epub');
  const exported = await JSZip.loadAsync(await readFile((await download.path())!));
  const originalZip = await JSZip.loadAsync(original);
  for (const path of Object.keys(originalZip.files)) {
    const bytes = await exported.files[path].async('uint8array');
    if (path === paths.one) expect(new TextDecoder().decode(bytes)).toBe(chapterOne.replace('原始文字', '新文字'));
    else expect(bytes).toEqual(await originalZip.files[path].async('uint8array'));
    expect(new TextDecoder().decode(bytes)).not.toContain('blob:');
    expect(new TextDecoder().decode(bytes)).not.toContain('data:image/png;base64,');
    expect(new TextDecoder().decode(bytes)).not.toContain('data-preview-bridge');
  }
});

test('editing CSS updates chapter preview and survives switching away and back', async ({ page }) => {
  await importBook(page);
  await selectFile(page, paths.css);
  await expect(page.getByLabel('CSS 源码')).toBeVisible();
  await replaceSource(page, '.accent { color: rgb(20, 40, 180); }');
  await expect(frame(page).locator('.accent')).toHaveCSS('color', 'rgb(20, 40, 180)');
  await expect(page.getByRole('button', { name: '编辑文字', exact: true })).toBeDisabled();
  await selectFile(page, paths.one);
  await expect(frame(page).locator('.accent')).toHaveCSS('color', 'rgb(20, 40, 180)');
  await selectFile(page, paths.css);
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(frame(page).locator('.accent')).toHaveCSS('color', 'rgb(45, 110, 70)');
});

test('internal links navigate to chapter and anchor without navigating the app', async ({ page }) => {
  await importBook(page);
  const applicationUrl = page.url();
  await frame(page).getByText('前往第二章', { exact: true }).click();
  await expect(frame(page).getByText('第二章的原始文字。', { exact: true })).toBeVisible();
  await expect(frame(page).locator('[data-selected]')).toHaveText('第二章 · 保留原文');
  await expect(page).toHaveURL(applicationUrl);
});

test('navigation file displays its contents and opens linked chapters', async ({ page }) => {
  await importBook(page);
  await selectFile(page, paths.nav);
  await expect(frame(page).getByRole('heading', { name: '目录', exact: true })).toBeVisible();
  await frame(page).getByText('第二章', { exact: true }).click();
  await expect(frame(page).getByText('第二章的原始文字。', { exact: true })).toBeVisible();
});

test('blocks export if a previously edited chapter is invalid', async ({ page }) => {
  await importBook(page);
  await replaceSource(page, chapterOne.replace('</body>', ''));
  await expect(page.getByText('源码暂时无法解析')).toBeVisible();
  await selectFile(page, paths.two);
  await expect(frame(page).getByText('第二章的原始文字。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '导出 EPUB', exact: true }).click();
  await expect(page.getByText('检查发现错误，已阻止导出。请查看检查结果。')).toBeVisible();
  await expect(page.getByRole('region', { name: '检查结果' })).toContainText(paths.one);
  await page.getByRole('region', { name: '检查结果' }).getByRole('button', { name: `打开检查文件 ${paths.one}`, exact: true }).click();
  await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.one);
  await expect(page.getByText('源码暂时无法解析')).toBeVisible();
});

test('rejects encrypted import while retaining the current book', async ({ page }) => {
  await importBook(page);
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'locked.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ 'META-INF/encryption.xml': '<encryption/>' })) });
  await expect(page.getByText(/第一版不支持 DRM、加密资源或字体混淆/)).toBeVisible();
  await expect(frame(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
});

test('reports the invalid EPUB metadata path while retaining the current book', async ({ page }) => {
  await importBook(page);
  const input = page.getByLabel('选择 EPUB 文件');
  const status = page.locator('.workspace-footer').getByRole('status');
  await input.setInputFiles({ name: 'invalid-package.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ 'OPS/book.opf': new Uint8Array([0xff]) })) });
  await expect(status).toContainText('EPUB 文件 OPS/book.opf 不是有效的 UTF-8。');
  await expect(content(page)).toContainText('第一章的原始文字。');
  await expect(frame(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  await input.setInputFiles({ name: 'invalid-container.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ 'META-INF/container.xml': '<unclosed>' })) });
  await expect(status).toContainText('EPUB 无法解析 META-INF/container.xml');
  await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.one);
});

test('distinguishes an EPUB 2 package from a missing EPUB container rootfile', async ({ page }) => {
  await importBook(page);
  const input = page.getByLabel('选择 EPUB 文件');
  const status = page.locator('.workspace-footer').getByRole('status');
  await input.setInputFiles({ name: 'legacy.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ 'OPS/book.opf': '<package xmlns="http://www.idpf.org/2007/opf" version="2.0"/>' })) });
  await expect(status).toContainText('EPUB 包文件 OPS/book.opf 声明了 EPUB 2。仅支持 EPUB 3。');
  await input.setInputFiles({ name: 'no-rootfile.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({
      'META-INF/container.xml': '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles/></container>',
    })) });
  await expect(status).toContainText('EPUB 容器 META-INF/container.xml 缺少 rootfile 节点。');
  await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.one);
  await expect(frame(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
});

test('reports the actual package path when an EPUB is missing a required OPF section', async ({ page }) => {
  await importBook(page);
  const originalEditor = (await content(page).elementHandle())!;
  const packagePath = 'OPS/书 包.opf';
  const container = `<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles>
    <rootfile full-path="${packagePath}" media-type="application/oebps-package+xml"/>
    </rootfiles></container>`;
  const opf = '<package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata/><spine/></package>';
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'missing-section.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ 'OPS/book.opf': null, 'META-INF/container.xml': container, [packagePath]: opf })) });
  const status = page.locator('.workspace-footer').getByRole('status');
  await expect(status).toContainText('missing-section.epub');
  await expect(status).toContainText(`EPUB 包文件 ${packagePath} 缺少 manifest 节点。`, { timeout: 3000 });
  expect(await originalEditor.evaluate(node => node.isConnected)).toBe(true);
  await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.one);
  await expect(frame(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
});

test('reports the reading-order position and missing EPUB chapter file without replacing the book', async ({ page }) => {
  await importBook(page);
  const input = page.getByLabel('选择 EPUB 文件');
  const status = page.locator('.workspace-footer').getByRole('status');
  const editor = (await content(page).elementHandle())!;
  const fixture = await JSZip.loadAsync(await createFixture());
  const opf = await fixture.file('OPS/book.opf')!.async('string');
  await input.setInputFiles({ name: 'bad-idref.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ 'OPS/book.opf': opf.replace('idref="two"', 'idref="missing"') })) });
  await expect(status).toContainText('EPUB 包文件 OPS/book.opf 的阅读顺序第 2 项引用的 idref “missing” 在 manifest 中不存在。');
  await input.setInputFiles({ name: 'missing-chapter.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.two]: null })) });
  await expect(status).toContainText(`EPUB 包文件 OPS/book.opf 的阅读顺序第 2 项缺少章节文件 ${paths.two}。`);
  expect(await editor.evaluate(node => node.isConnected)).toBe(true);
  await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.one);
  await page.getByRole('button', { name: '下一章', exact: true }).click();
  await expect(frame(page).getByText('第二章的原始文字。', { exact: true })).toBeVisible();
});

test('reports invalid EPUB rootfile attributes and missing package targets', async ({ page }) => {
  await importBook(page);
  const input = page.getByLabel('选择 EPUB 文件');
  const status = page.locator('.workspace-footer').getByRole('status');
  const editor = (await content(page).elementHandle())!;
  const prefix = 'EPUB 容器 META-INF/container.xml 的 rootfile ';
  for (const [pathAttribute, detail] of [
    ['', '缺少 full-path。'],
    ['full-path="OPS/missing.opf"', '指向的 OPF 文件 OPS/missing.opf 在 EPUB 中不存在。'],
  ]) {
    const xml = `<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile media-type="application/oebps-package+xml" ${pathAttribute}/></rootfiles></container>`;
    await input.setInputFiles({ name: 'invalid-rootfile.epub', mimeType: 'application/epub+zip',
      buffer: Buffer.from(await createFixture({ 'META-INF/container.xml': xml })) });
    await expect(status).toContainText(prefix + detail);
  }
  expect(await editor.evaluate(node => node.isConnected)).toBe(true);
  await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.one);
});

for (const layout of ['desktop', 'narrow'] as const) {
  test(`shows the failed EPUB filename and reason above the editor (${layout})`, async ({ page }) => {
    if (layout === 'narrow') await page.setViewportSize({ width: 390, height: 844 });
    await importBook(page);
    const badName = `导入失败-${'longfilename'.repeat(9)}.epub`;
    const message = 'EPUB 容器 META-INF/container.xml 的 rootfile 缺少 full-path。';
    const xml = '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile media-type="application/oebps-package+xml"/></rootfiles></container>';
    const input = page.getByLabel('选择 EPUB 文件');
    const status = page.locator('.workspace-footer').getByRole('status');
    await input.setInputFiles({ name: badName, mimeType: 'application/epub+zip',
      buffer: Buffer.from(await createFixture({ 'META-INF/container.xml': xml })) });
    await expect(status).toContainText(badName);
    await expect(status).toContainText('当前项目已保留。');
    await expect(page.getByText(message, { exact: true })).toHaveCount(1);
    expect((await status.boundingBox())!.y).toBeLessThan((await page.locator('.document-bar').boundingBox())!.y);
    await expect(status).toBeInViewport({ ratio: 0.95 });
    await expect(frame(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    const dismiss = page.getByRole('button', { name: '关闭提示', exact: true });
    await expect(dismiss).toBeInViewport();
    await expect(page.getByRole('button', { name: '复制详情', exact: true })).toBeInViewport();
    await dismiss.click();
    await expect(dismiss).toHaveCount(0);
    await expect(status).not.toContainText(badName);
    await expect(page.getByRole('button', { name: '打开 EPUB', exact: true })).toBeFocused();
    await expect(frame(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();

    await input.setInputFiles({ name: 'ok-retry.epub', mimeType: 'application/epub+zip',
      buffer: Buffer.from(await createFixture({ [paths.one]: chapterOne.replace('第一章的原始文字。', '重试后的内容。') })) });
    await expect(frame(page).getByText('重试后的内容。', { exact: true })).toBeVisible();
    await expect(status).toContainText('已导入');
    await expect(status).not.toContainText(badName);
    expect((await status.boundingBox())!.y).toBeGreaterThan((await page.locator('.document-bar').boundingBox())!.y);
  });
}

test('reports invalid EPUB manifest attributes and paths with the package position', async ({ page }) => {
  await importBook(page);
  const input = page.getByLabel('选择 EPUB 文件');
  const status = page.locator('.workspace-footer').getByRole('status');
  const fixture = await JSZip.loadAsync(await createFixture());
  const opf = await fixture.file('OPS/book.opf')!.async('string');
  const image = /<item id="img"[^>]+\/>/;
  const position = 'EPUB 包文件 OPS/book.opf 的 manifest 第 6 项';
  for (const [replacement, detail] of [
    ['<item id="img" href="Images/pixel.png"/>', '缺少 media-type。'],
    ['<item id="img" href="Images/%zz.png" media-type="image/png"/>', '的 href 路径或编码无效。'],
  ]) {
    await input.setInputFiles({ name: 'invalid-manifest.epub', mimeType: 'application/epub+zip',
      buffer: Buffer.from(await createFixture({ 'OPS/book.opf': opf.replace(image, replacement) })) });
    await expect(status).toContainText(position + detail);
    await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.one);
    await expect(frame(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  }
});

test('identifies duplicate EPUB manifest ids and decoded paths without replacing the book', async ({ page }) => {
  await importBook(page);
  const input = page.getByLabel('选择 EPUB 文件');
  const status = page.locator('.workspace-footer').getByRole('status');
  const fixture = await JSZip.loadAsync(await createFixture());
  const opf = await fixture.file('OPS/book.opf')!.async('string');
  const editor = (await content(page).elementHandle())!;
  const position = 'EPUB 包文件 OPS/book.opf 的 manifest 第 2 项和第 7 项';
  for (const [item, detail] of [
    ['<item id="one" href="Styles/other.css" media-type="text/css"/>', '使用了相同的 id “one”。'],
    ['<item id="alias" href="./Text/%6Fne.xhtml" media-type="application/xhtml+xml"/>', `使用了相同的书内路径 “${paths.one}”。`],
  ]) {
    await input.setInputFiles({ name: 'duplicate-manifest.epub', mimeType: 'application/epub+zip',
      buffer: Buffer.from(await createFixture({ 'OPS/book.opf': opf.replace('</manifest>', item + '</manifest>') })) });
    await expect(status).toContainText(position + detail);
  }
  expect(await editor.evaluate(node => node.isConnected)).toBe(true);
  await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.one);
  await expect(frame(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
});

test('reports invalid EPUB navigation declarations and missing navigation files', async ({ page }) => {
  await importBook(page);
  const input = page.getByLabel('选择 EPUB 文件');
  const status = page.locator('.workspace-footer').getByRole('status');
  const fixture = await JSZip.loadAsync(await createFixture());
  const opf = await fixture.file('OPS/book.opf')!.async('string');
  const editor = (await content(page).elementHandle())!;
  await input.setInputFiles({ name: 'no-nav-declaration.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ 'OPS/book.opf': opf.replace(' properties="nav"', '') })) });
  await expect(status).toContainText('EPUB 包文件 OPS/book.opf 的 manifest 缺少 properties="nav" 的导航条目。');
  await input.setInputFiles({ name: 'missing-navigation.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.nav]: null })) });
  await expect(status).toContainText(`EPUB 包文件 OPS/book.opf 声明的导航文件 ${paths.nav} 在 EPUB 中不存在。`);
  expect(await editor.evaluate(node => node.isConnected)).toBe(true);
  await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.one);
});

test('keeps malformed EPUB navigation source editable after import', async ({ page }) => {
  await importBook(page, await createFixture({ [paths.nav]: navigation.replace('</html>', '') }));
  const contents = page.locator('.sidebar').getByRole('navigation', { name: '书籍目录', exact: true });
  await expect(contents.getByRole('status')).toContainText('unclosed tag: html');
  await selectFile(page, paths.nav);
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.nav);
  await expect(page.getByText('源码暂时无法解析', { exact: true })).toBeVisible();
  await replaceSource(page, navigation);
  await expect(contents.getByRole('button', { name: '第二章', exact: true })).toBeVisible();
  await expect(frame(page).getByRole('heading', { name: '目录', exact: true })).toBeVisible();
});

test('reports the invalid EPUB opening chapter path and retains the previous editor', async ({ page }) => {
  await importBook(page);
  await replaceSource(page, chapterOne.replace('第一章的原始文字。', '可重做的修改。'));
  await expect(frame(page).getByText('可重做的修改。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(frame(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  const redo = page.getByRole('button', { name: '重做', exact: true });
  const editor = (await content(page).elementHandle())!;
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'invalid-first-chapter.epub', mimeType: 'application/epub+zip',
    buffer: Buffer.from(await createFixture({ [paths.one]: new Uint8Array([0xff]) })) });
  await expect(page.locator('.workspace-footer').getByRole('status')).toContainText(`EPUB 文件 ${paths.one} 不是有效的 UTF-8。`);
  expect(await editor.evaluate(node => node.isConnected)).toBe(true);
  await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.one);
  await expect(redo).toBeEnabled();
  await redo.click();
  await expect(frame(page).getByText('可重做的修改。', { exact: true })).toBeVisible();
});

test('reports invalid EPUB later chapter and stylesheet paths without switching files', async ({ page }) => {
  const invalidText = new Uint8Array([0xff]);
  await importBook(page, await createFixture({
    [paths.one]: chapterOne.replace(/<link[^>]+\/>/, ''),
    [paths.two]: invalidText,
    [paths.css]: invalidText,
  }));
  const editor = (await content(page).elementHandle())!;
  const status = page.locator('.workspace-footer').getByRole('status');
  for (const path of [paths.two, paths.css]) {
    await selectFile(page, path);
    await expect(status).toContainText(`EPUB 文件 ${path} 不是有效的 UTF-8。`);
    await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.one);
    expect(await editor.evaluate(node => node.isConnected)).toBe(true);
    await expect(frame(page).getByText('第一章的原始文字。', { exact: true })).toBeVisible();
  }
});

for (const entry of ['next chapter', 'book check'] as const) {
  test(`keeps the mobile view and redo when a ${entry} target cannot be read`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await importBook(page, await createFixture({ [paths.two]: new Uint8Array([0xff]) }));
    const tabs = page.locator('.mobile-tabs');
    const code = tabs.getByRole('button', { name: '代码', exact: true });
    const reading = tabs.getByRole('button', { name: '阅读', exact: true });
    await code.click();
    await replaceSource(page, chapterOne.replace('第一章的原始文字。', '稍后重做的修改。'));
    const undo = page.getByRole('button', { name: '撤销', exact: true });
    const redo = page.getByRole('button', { name: '重做', exact: true });
    await expect(undo).toBeEnabled();
    await undo.click();
    await expect(redo).toBeEnabled();
    const editor = (await content(page).elementHandle())!;
    const original = await content(page).innerText();

    if (entry === 'next chapter') {
      await page.getByRole('button', { name: '下一章', exact: true }).click();
      await expect(code).toHaveAttribute('aria-pressed', 'true');
      await expect(content(page)).toBeVisible();
    } else {
      await reading.click();
      await page.getByRole('button', { name: '检查书籍', exact: true }).click();
      const report = page.getByRole('region', { name: '检查结果' });
      await report.getByRole('button', { name: `打开检查文件 ${paths.two}`, exact: true }).click();
      await expect(reading).toHaveAttribute('aria-pressed', 'true');
      await expect(report).toBeVisible();
      await code.click();
    }

    const feedback = entry === 'next chapter' ? page.locator('.workspace-footer').getByRole('status')
      : page.getByRole('region', { name: '检查结果' }).getByRole('alert');
    await expect(feedback).toContainText(`EPUB 文件 ${paths.two} 不是有效的 UTF-8。`);
    await expect(page.getByLabel('选择书内文件')).toHaveValue(paths.one);
    expect(await editor.evaluate(node => node.isConnected)).toBe(true);
    expect(await content(page).innerText()).toBe(original);
    await expect(redo).toBeEnabled();
    await redo.click();
    await expect(content(page)).toContainText('稍后重做的修改。');
  });
}

test('mobile chapter selector works and uncommitted edits prevent switching', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await importBook(page);
  await frame(page).getByText('第一章的原始文字。', { exact: true }).click();
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('选择书内文件').selectOption(paths.two);
  await expect(page.getByText('请先完成或取消当前文字编辑，再切换文件。')).toBeVisible();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await page.getByLabel('选择书内文件').selectOption(paths.two);
  await expect(frame(page).getByText('第二章的原始文字。', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('book preview blocks remote CSS imports, URLs and script execution', async ({ page }) => {
  const external: string[] = [];
  page.on('request', request => { if (request.url().includes('example.com')) external.push(request.url()); });
  const modified = chapterOne.replace('<body>', '<body onload="parent.document.title=\'ATTACK\'"><script>parent.document.title="ATTACK"</script><style>p::after { content: "&lt;/style&gt;&lt;script&gt;bad&lt;/script&gt;"; }</style><img src="https://example.com/pixel" />');
  await importBook(page, await createFixture({ [paths.one]: modified,
    [paths.css]: '@import "https://example.com/remote.css"; .accent { color: rgb(45,110,70); background:url("https://example.com/pixel"); }' }));
  await expect(frame(page).locator('script:not([data-preview-bridge]),iframe')).toHaveCount(0);
  await expect(frame(page).locator('script[data-preview-bridge]')).toHaveCount(1);
  await expect(frame(page).locator('img[src^="https:"]')).toHaveCount(0);
  await expect(page).toHaveTitle('页间 · EPUB 编辑器原型');
  expect(external).toEqual([]);
});
