import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { createFixture, paths } from '../fixtures/book';
import { bodyBatchSource, createBodyBatchFixture } from '../fixtures/previewBodyBatch';

const reading = (page: Page) => page.frameLocator('iframe[title="阅读预览"]');
const failures = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = []; failures.set(page, errors);
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  page.on('console', message => { if (/update listener:|Cannot update a component.*while rendering/.test(message.text())) errors.push(message.text()); });
});
test.afterEach(({ page }) => { expect(failures.get(page)).toEqual([]); });
async function ready(page: Page) {
  await expect(page.locator('.sync-badge')).toHaveText('预览已同步');
  await expect(reading(page).locator('html')).toHaveAttribute('data-preview-ready', 'true');
  await expect(page.locator('.reading-frame')).toHaveAttribute('aria-busy', 'false');
}
async function backup(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.history-actions').getByRole('button', { name: '源码备份', exact: true }).click()]); return readFile((await download.path())!, 'utf8');
}
async function book(page: Page, bytes: Uint8Array, marker = '批量原文😀') {
  await page.getByLabel('选择 EPUB 文件').setInputFiles({ name: 'rendering.epub', mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });
  await expect(page.locator(`.book-files button.active[title="${paths.one}"]`)).toBeVisible();
  // The identity may be the same in different projects, so wait for this input's
  // actual unique paragraph before treating an old ready frame as a new one.
  await expect(reading(page).locator('#batch-edit')).toHaveText(marker); await ready(page);
}
// CSSOM serializes these CSS keywords in canonical lowercase. Keep exact
// expectations; do not fold the observed value or broaden it with a regex.
async function rendering(page: Page, value: string) {
  await expect(reading(page).locator('body')).toHaveCSS('text-rendering', value);
  await expect(reading(page).locator('#batch-edit')).toHaveCSS('text-rendering', value);
}

test('the low-priority default hint retains the complete body, original inline metadata, native resources and authenticated bridge without source transactions', async ({ page }) => {
  await page.goto('/'); await book(page, await createBodyBatchFixture()); await rendering(page, 'optimizespeed');
  await expect(reading(page).locator('html')).toHaveCSS('text-rendering', 'optimizespeed');
  const body = reading(page).locator('body');
  await expect(body).toHaveAttribute('id', 'batch-body'); await expect(body).toHaveAttribute('class', 'batch-book'); await expect(body).toHaveAttribute('lang', 'zh-CN'); await expect(body).toHaveAttribute('dir', 'rtl');
  await expect(body).toHaveCSS('font-size', '20px'); await expect(body).toHaveCSS('padding-left', '41px'); await expect(body).toHaveCSS('color', 'rgb(12, 23, 34)');
  await expect(reading(page).locator('#batch-edit')).toHaveCSS('color', 'rgb(45, 110, 70)'); await expect(reading(page).locator('#batch-mixed')).toHaveText('保留加粗与 & 原文。');
  await expect(reading(page).locator('table caption')).toHaveText('保留表格'); await expect(reading(page).locator('p')).toHaveCount(3);
  await expect.poll(() => reading(page).getByAltText('测试图片').evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(1);
  await expect(reading(page).locator('template')).toHaveCount(0); await expect(reading(page).locator('script')).toHaveCount(1); await expect(reading(page).locator('script')).toHaveAttribute('data-preview-bridge', 'true');
  expect(await body.evaluate(() => window.origin)).toBe('null'); await expect(page.locator('.reading-frame')).toHaveAttribute('sandbox', 'allow-scripts');
  expect(await backup(page)).toBe(bodyBatchSource); await expect(page.locator('.modified')).toHaveCount(0); await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await reading(page).locator('#batch-edit').click(); await expect(reading(page).locator('#batch-edit')).toHaveAttribute('data-selected', 'true'); await expect(page.getByRole('button', { name: '编辑文字', exact: true })).toBeEnabled();
  expect(await backup(page)).toBe(bodyBatchSource);
});

test('book universal declarations, inherited html rules and later layers or inline important values override the default hint and remain exact editable CSS/source', async ({ page }) => {
  await page.goto('/');
  for (const variant of [
    { label: 'universal', css: '* { text-rendering: auto; }', inline: '', expected: 'auto' },
    { label: 'html', css: 'html { text-rendering: optimizeLegibility; }', inline: '', expected: 'optimizelegibility' },
    { label: 'html-layer', css: '@layer book-rendering { html { text-rendering: geometricPrecision; } }', inline: '', expected: 'geometricprecision' },
    { label: 'layer', css: '@layer book-rendering { body { text-rendering: optimizeLegibility; } }', inline: '', expected: 'optimizelegibility' },
    { label: 'inline', css: 'body { text-rendering: auto; }', inline: '; text-rendering: geometricPrecision !important', expected: 'geometricprecision' },
  ]) {
    const marker = `${variant.label}批量原文😀`, source = bodyBatchSource.replace('批量原文😀', marker).replace('color:rgb(12,23,34)"', `color:rgb(12,23,34)${variant.inline}"`);
    const css = '.accent { color: rgb(45, 110, 70); }\r\n' + variant.css;
    await book(page, await createFixture({ [paths.one]: source, [paths.css]: css }), marker); await rendering(page, variant.expected); expect(await backup(page)).toBe(source);
    await page.locator(`.book-files button[title="${paths.css}"]`).click(); await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css); await ready(page);
    expect(await backup(page)).toBe(css); await rendering(page, variant.expected);
    await page.locator(`.book-files button[title="${paths.one}"]`).click(); await bookCurrent(page, marker); expect(await backup(page)).toBe(source);
    await expect(page.locator('.modified')).toHaveCount(0); await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  }
});

async function bookCurrent(page: Page, marker: string) { await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one); await expect(reading(page).locator('#batch-edit')).toHaveText(marker); await ready(page); }

test('EPUB root inline styles preserve rem sizing, variables and rendering through edits and reader zoom', async ({ page }) => {
  const marker = '根元素内联原文😀', color = 'rgb(72, 92, 112)';
  const source = [
    '<html xmlns="http://www.w3.org/1999/xhtml" style="font-size:23px!important; --root-tone:rgb(72,92,112)!important; text-rendering:geometricPrecision!important; zoom:2!important">',
    '<head><title>根元素内联样式</title><link rel="stylesheet" href="../Styles/book.css" /></head>',
    `<body><h1 id="start">根元素内联样式</h1><p id="batch-edit">${marker}</p><p id="root-inline">根字号与变量。</p></body></html>`,
  ].join('\r\n');
  const css = 'html {font-size:11px!important; --root-tone:rgb(12,32,52)!important; text-rendering:optimizeLegibility!important;}\r\n' +
    '#root-inline {font-size:1rem; color:var(--root-tone);}\r\n';
  await page.goto('/');
  const native = await page.evaluate(async ({ source, css }) => {
    const frame = document.createElement('iframe');
    const loaded = new Promise<void>(resolve => { frame.onload = () => resolve(); });
    frame.srcdoc = source.replace('../Styles/book.css', `data:text/css,${encodeURIComponent(css)}`);
    document.body.append(frame);
    try {
      await loaded;
      const style = frame.contentWindow!.getComputedStyle(frame.contentDocument!.querySelector('#root-inline')!);
      return [style.fontSize, style.color, style.textRendering];
    } finally { frame.remove(); }
  }, { source, css });
  expect(native).toEqual(['23px', color, 'geometricprecision']);
  const fixture = await createFixture({ [paths.one]: source, [paths.css]: css });
  await book(page, fixture, marker);
  const styles = () => reading(page).locator('#root-inline').evaluate(element => {
    const style = getComputedStyle(element); return [style.fontSize, style.color, style.textRendering];
  });
  await expect.poll(styles).toEqual(native);
  await expect(reading(page).locator('html')).toHaveCSS('font-size', '23px');
  // Reader zoom owns this property even when the book supplies an important value.
  await expect(reading(page).locator('html')).toHaveCSS('zoom', '1');
  expect(await backup(page)).toBe(source); await expect(page.locator('.modified')).toHaveCount(0);
  const changed = source.replace('font-size:23px', 'font-size:29px').replace('rgb(72,92,112)', 'rgb(82,102,122)').replaceAll('\r\n', '\n');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(changed);
  await expect.poll(styles).toEqual(['29px', 'rgb(82, 102, 122)', 'geometricprecision']); await ready(page);
  await page.getByLabel('阅读缩放', { exact: true }).selectOption('125');
  await expect(reading(page).locator('html')).toHaveCSS('zoom', '1.25');
  await expect.poll(styles).toEqual(['29px', 'rgb(82, 102, 122)', 'geometricprecision']);
  await reading(page).locator('#root-inline').click(); await expect(reading(page).locator('#root-inline')).toHaveAttribute('data-selected', 'true');
  expect(await backup(page)).toBe(changed);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '导出 EPUB', exact: true }).click()]);
  const original = await JSZip.loadAsync(fixture), exported = await JSZip.loadAsync(await readFile((await download.path())!));
  expect(Object.keys(exported.files).sort()).toEqual(Object.keys(original.files).sort());
  for (const path of Object.keys(original.files)) {
    expect(await exported.files[path].async('uint8array')).toEqual(path === paths.one
      ? new TextEncoder().encode(changed) : await original.files[path].async('uint8array'));
  }
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await expect.poll(styles).toEqual(native); await ready(page);
  expect(await backup(page)).toBe(source); await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB root inline styles sanitize resources while standalone XHTML keeps restricted styling', async ({ page }) => {
  const marker = '根元素资源原文😀', requests: string[] = [];
  page.on('request', request => { if (request.url().includes('root-style.invalid')) requests.push(request.url()); });
  const source = [
    '<html xmlns="http://www.w3.org/1999/xhtml" onload="parent.rootStyleAttack=true" style="font-size:27px; background-image:url(\'../Images/pixel.png\'),url(\'https://root-style.invalid/blocked.png\'); --root-image:url(\'../Images/pixel.png\')">',
    '<head><title>根元素资源</title><style>#root-assets { background-image:var(--root-image); }</style></head>',
    `<body><h1 id="start">根元素资源</h1><p id="batch-edit">${marker}</p><p id="root-assets">根元素图片变量。</p></body></html>`,
  ].join('\r\n');
  await page.goto('/'); await book(page, await createFixture({ [paths.one]: source }), marker);
  const root = reading(page).locator('html');
  await expect(root).toHaveCSS('font-size', '27px');
  const background = await root.evaluate(element => getComputedStyle(element).backgroundImage);
  expect(background).toContain('data:image/png;base64,'); expect(background).toContain('about:blank');
  expect(background).not.toContain('root-style.invalid');
  await expect(reading(page).locator('#root-assets')).toHaveCSS('background-image', /data:image\/png;base64,/);
  await expect(root).not.toHaveAttribute('onload');
  expect(await page.evaluate(() => 'rootStyleAttack' in window)).toBe(false);
  expect(await root.evaluate(() => window.origin)).toBe('null'); await expect(page.locator('.reading-frame')).toHaveAttribute('sandbox', 'allow-scripts');
  expect(await backup(page)).toBe(source); expect(requests).toEqual([]);

  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'root-inline.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('root-inline.xhtml'); await ready(page);
  await expect(root).toHaveCSS('font-size', '16px'); await expect(root).toHaveCSS('background-image', 'none');
  await expect(reading(page).locator('#root-assets')).toHaveCSS('background-image', 'none');
  await expect(root).not.toHaveAttribute('onload'); expect(await backup(page)).toBe(source);
  await expect(page.locator('.modified')).toHaveCount(0); expect(requests).toEqual([]);
});

test('standalone display keeps its existing restricted styling and full CRLF source while the hint survives selection and zoom without source history', async ({ page }) => {
  await page.goto('/'); await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'rendering.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(bodyBatchSource) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('rendering.xhtml'); await expect(reading(page).locator('#batch-edit')).toHaveText('批量原文😀'); await ready(page); await rendering(page, 'optimizespeed');
  await expect(reading(page).locator('p')).toHaveCount(3); await expect(reading(page).locator('img')).toHaveCount(0); await expect(reading(page).locator('table caption')).toHaveText('保留表格');
  expect(await backup(page)).toBe(bodyBatchSource); await reading(page).locator('#batch-edit').click(); await page.getByLabel('阅读缩放', { exact: true }).selectOption('125');
  await expect(reading(page).locator('html')).toHaveCSS('zoom', '1.25'); await rendering(page, 'optimizespeed'); await expect(reading(page).locator('#batch-edit')).toHaveAttribute('data-selected', 'true');
  expect(await backup(page)).toBe(bodyBatchSource); await expect(page.locator('.modified')).toHaveCount(0); await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
});

test('ordered list previews preserve native start, reversed, value and marker type', async ({ page }, info) => {
  const marker = '列表编号原文😀';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>列表编号</title></head><body>',
    `<h1 id="start">列表编号</h1><p id="batch-edit">${marker}</p>`,
    '<div id="ordered-list-fixture" style="font-size:14px;line-height:1.2">',
    '<ol id="continued" start="7" type="A"><li>续编号甲</li><li value="12">跳号乙</li><li>延续丙</li></ol>',
    '<ol id="zero" start="0"><li>零起点</li><li value="-2">负值重置</li><li value="0">零值重置</li></ol>',
    '<ol id="negative-reverse" start="-3" reversed="reversed"><li>负值倒序甲</li><li>负值倒序乙</li></ol>',
    '<ol id="implicit-reverse" reversed="reversed"><li>倒序甲</li><li>倒序乙</li><li>倒序丙</li></ol>',
    '</div></body></html>',
  ].join('\r\n');
  const expected = [
    { id: 'continued', startAttribute: '7', start: 7, reversed: false, type: 'A', values: [null, '12', null], valueProperties: [0, 12, 0] },
    { id: 'zero', startAttribute: '0', start: 0, reversed: false, type: '', values: [null, '-2', '0'], valueProperties: [0, -2, 0] },
    { id: 'negative-reverse', startAttribute: '-3', start: -3, reversed: true, type: '', values: [null, null], valueProperties: [0, 0] },
    { id: 'implicit-reverse', startAttribute: null, start: 1, reversed: true, type: '', values: [null, null, null], valueProperties: [0, 0, 0] },
  ];
  await page.goto('/');
  for (const mode of ['epub', 'xhtml']) {
    if (mode === 'epub') await book(page, await createFixture({ [paths.one]: source }), marker);
    else {
      await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'ordered-lists.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
      await expect(page.locator('.breadcrumbs strong')).toHaveText('ordered-lists.xhtml');
      await ready(page);
    }
    const lists = reading(page).locator('#ordered-list-fixture ol');
    await expect(lists).toHaveCount(4);
    // Native reflected properties describe attributes, not each item's displayed ordinal.
    expect(await lists.evaluateAll(elements => elements.map(element => {
      const list = element as HTMLOListElement;
      const items = [...list.querySelectorAll('li')];
      return { id: list.id, startAttribute: list.getAttribute('start'), start: list.start, reversed: list.reversed, type: list.type,
        values: items.map(item => item.getAttribute('value')), valueProperties: items.map(item => item.value) };
    }))).toEqual(expected);
    await expect(reading(page).locator('#continued')).toHaveCSS('list-style-type', 'upper-alpha');
    await expect(reading(page).locator('#continued li')).toHaveText(['续编号甲', '跳号乙', '延续丙']);
    await expect(reading(page).locator('#ordered-list-fixture li')).toHaveCount(11);
    if (mode === 'epub') await reading(page).locator('#ordered-list-fixture').screenshot({ path: info.outputPath('ordered-list-preview.png') });
    expect(await backup(page)).toBe(source);
    await expect(page.locator('.modified')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
  }
});

test('nested XHTML direction overrides and auto direction survive the reading preview', async ({ page }) => {
  const marker = '文字方向原文😀';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>文字方向</title></head><body id="direction-body" dir="rtl">',
    `<h1 id="start">文字方向</h1><p id="batch-edit">${marker}</p>`,
    '<p id="direction-inherited">Inherits its direction.</p>',
    '<p id="direction-ltr" dir="ltr">Explicit left to right.</p>',
    '<p id="direction-case" dir="LtR">Mixed-case left to right.</p>',
    '<p><span id="direction-auto-latin" dir="auto">123 Hello مرحبا</span></p>',
    '<p><span id="direction-auto-arabic" dir="auto">123 مرحبا Hello</span></p>',
    '</body></html>',
  ].join('\r\n');
  const expected = [
    { id: 'direction-body', attribute: 'rtl', direction: 'rtl' },
    { id: 'direction-inherited', attribute: null, direction: 'rtl' },
    { id: 'direction-ltr', attribute: 'ltr', direction: 'ltr' },
    { id: 'direction-case', attribute: 'LtR', direction: 'ltr' },
    { id: 'direction-auto-latin', attribute: 'auto', direction: 'ltr' },
    { id: 'direction-auto-arabic', attribute: 'auto', direction: 'rtl' },
  ];
  await page.goto('/');
  for (const mode of ['epub', 'xhtml']) {
    if (mode === 'epub') await book(page, await createFixture({ [paths.one]: source }), marker);
    else {
      await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'reading-direction.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
      await expect(page.locator('.breadcrumbs strong')).toHaveText('reading-direction.xhtml');
      await ready(page);
    }
    const directions = await reading(page).locator('[id^="direction-"]').evaluateAll(elements => elements.map(element => ({
      id: element.id, attribute: element.getAttribute('dir'), direction: getComputedStyle(element).direction,
    })));
    expect(directions).toEqual(expected);
    expect(await backup(page)).toBe(source);
    await expect(page.locator('.modified')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  }
});

test('inline bidi isolation and override preserve the complete reading text', async ({ page }) => {
  const marker = '双向文字原文😀';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>双向文字</title></head><body>',
    `<h1 id="start">双向文字</h1><p id="batch-edit">${marker}</p>`,
    '<p id="bidi-line" dir="ltr">Before <bdi>مرحبا</bdi> between <bdo dir="rtl">ABC</bdo> after.</p>',
    '</body></html>',
  ].join('\r\n');
  await page.goto('/');
  for (const mode of ['epub', 'xhtml']) {
    if (mode === 'epub') await book(page, await createFixture({ [paths.one]: source }), marker);
    else {
      await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'inline-bidi.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
      await expect(page.locator('.breadcrumbs strong')).toHaveText('inline-bidi.xhtml');
      await ready(page);
    }
    const line = reading(page).locator('#bidi-line');
    await expect(line).toHaveText('Before مرحبا between ABC after.');
    await expect(line).toHaveCSS('direction', 'ltr');
    const isolation = line.locator('bdi');
    await expect(isolation).toHaveText('مرحبا');
    await expect(isolation).toHaveCSS('direction', 'rtl');
    await expect(isolation).toHaveCSS('unicode-bidi', 'isolate');
    const override = line.locator('bdo');
    await expect(override).toHaveText('ABC');
    await expect(override).toHaveAttribute('dir', 'rtl');
    await expect(override).toHaveCSS('direction', 'rtl');
    await expect(override).toHaveCSS('unicode-bidi', 'isolate-override');
    expect(await backup(page)).toBe(source);
    await expect(page.locator('.modified')).toHaveCount(0);
  }
});

test('ruby previews retain base text, annotation and hidden fallback punctuation', async ({ page }) => {
  const marker = '注音原文😀';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>汉字注音</title></head><body>',
    `<h1 id="start">汉字注音</h1><p id="batch-edit">${marker}</p>`,
    '<p id="ruby-line">前文<ruby>汉字<rp>（</rp><rt>hàn zì</rt><rp>）</rp></ruby>后文。</p>',
    '</body></html>',
  ].join('\r\n');
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source }), marker);
  const line = reading(page).locator('#ruby-line');
  await expect(line).toHaveText('前文汉字（hàn zì）后文。');
  const ruby = line.locator('ruby');
  await expect(ruby).toHaveCSS('display', 'ruby');
  const annotation = ruby.locator('rt');
  await expect(annotation).toHaveText('hàn zì');
  await expect(annotation).toBeVisible();
  await expect(annotation).toHaveCSS('display', 'ruby-text');
  const fallback = ruby.locator('rp');
  await expect(fallback).toHaveText(['（', '）']);
  await expect(fallback.first()).toHaveCSS('display', 'none');
  await expect(fallback.last()).toHaveCSS('display', 'none');
  expect(await backup(page)).toBe(source);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('explicit ruby bases retain annotated text and authored styles in reading previews', async ({ page }) => {
  const marker = '显式注音底文原文😀';
  const paragraph = '<p id="explicit-ruby">例：<ruby><rb id="ruby-base" class="chapter-rb"><strong>漢</strong></rb><rt>かん</rt><rb>字</rb><rt>じ</rt></ruby>。</p>';
  const source = [
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="ja"><head><title>显式注音底文</title>',
    '<style>ruby > rb.chapter-rb { color: rgb(20, 70, 130); }</style></head><body>',
    `<h1 id="start">显式注音底文</h1><p id="batch-edit">${marker}</p>`, paragraph,
    '</body></html>',
  ].join('\r\n');
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source }), marker);
  const frame = reading(page);
  const line = frame.locator('#explicit-ruby');
  await expect(line).toHaveText('例：漢かん字じ。');
  await expect(line.locator('ruby > rb')).toHaveText(['漢', '字']);
  await expect(line.locator('ruby > rt')).toHaveText(['かん', 'じ']);
  const base = line.locator('rb#ruby-base > strong');
  await expect(base).toBeVisible();
  await expect(base).toHaveCSS('color', 'rgb(20, 70, 130)');
  await base.click();
  await expect(line).toHaveAttribute('data-selected', 'true');
  await page.getByRole('button', { name: '在代码中编辑', exact: true }).click();
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${paragraph.length} UTF-16 · 1 行`);

  const standalone = source.replace(marker, '独立 XHTML 注音底文😀');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({
    name: 'ruby-base.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(standalone),
  });
  await expect(frame.locator('#batch-edit')).toHaveText('独立 XHTML 注音底文😀');
  await ready(page);
  await expect(line).toHaveText('例：漢かん字じ。');
  await expect(base).toBeVisible();
  expect(await backup(page)).toBe(standalone);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('ruby annotation groups retain text and nested readings in both previews', async ({ page }) => {
  const marker = '多层注音原文😀';
  const source = [
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="ja"><head><title>多层注音</title>',
    '<style>ruby > rtc.gloss { color: rgb(20, 70, 130); }</style></head><body>',
    `<h1 id="start">多层注音</h1><p id="batch-edit">${marker}</p>`,
    '<p id="layered-ruby">例：<ruby><rb>日</rb><rb>本</rb><rtc><rt>に</rt><rt>ほん</rt></rtc><rtc class="gloss" xml:lang="en">Japan</rtc></ruby>。</p>',
    '</body></html>',
  ].join('\r\n');
  const frame = reading(page);
  const line = frame.locator('#layered-ruby');
  const gloss = line.locator('ruby > rtc.gloss');
  async function expectAnnotations() {
    await expect(line).toHaveText('例：日本にほんJapan。');
    await expect(line.locator('ruby > rb')).toHaveText(['日', '本']);
    await expect(line.locator('ruby > rtc > rt')).toHaveText(['に', 'ほん']);
    await expect(gloss).toHaveText('Japan');
    await expect(gloss).toHaveAttribute('lang', 'en');
  }
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source }), marker);
  await expectAnnotations();
  await expect(gloss).toHaveCSS('color', 'rgb(20, 70, 130)');

  const standalone = source.replace(marker, '独立 XHTML 多层注音😀');
  await page.getByLabel('选择 XHTML 文件').setInputFiles({
    name: 'ruby-annotations.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(standalone),
  });
  await expect(frame.locator('#batch-edit')).toHaveText('独立 XHTML 多层注音😀');
  await ready(page);
  await expectAnnotations();
  expect(await backup(page)).toBe(standalone);
});

test('hidden XHTML content stays in the preview document without being shown', async ({ page }) => {
  const marker = '隐藏属性原文😀';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>隐藏内容</title></head><body>',
    `<h1 id="start">隐藏内容</h1><p id="batch-edit">${marker}</p>`,
    '<section id="hidden-section" hidden="hidden"><p id="hidden-child">隐藏章节中的段落。</p></section>',
    '<p id="hidden-paragraph" hidden="hidden">自身隐藏的段落。</p>',
    '<p id="visible-sibling">正常显示的相邻段落。</p>',
    '</body></html>',
  ].join('\r\n');
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source }), marker);
  const frame = reading(page);
  await expect(frame.locator('#visible-sibling')).toHaveText('正常显示的相邻段落。');
  await expect(frame.locator('#visible-sibling')).toBeVisible();
  const section = frame.locator('#hidden-section');
  const child = section.locator('#hidden-child');
  await expect(child).toHaveText('隐藏章节中的段落。');
  await expect(child).toBeHidden();
  const paragraph = frame.locator('#hidden-paragraph');
  await expect(paragraph).toHaveText('自身隐藏的段落。');
  for (const element of [section, paragraph]) {
    await expect(element).toHaveAttribute('hidden', 'hidden');
    expect(await element.evaluate(node => (node as HTMLElement).hidden)).toBe(true);
    await expect(element).toBeHidden();
  }
  expect(await backup(page)).toBe(source);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB stylesheet media filters screen and print while preserving source order', async ({ page }) => {
  const marker = '媒体样式原文😀';
  const screen = 'rgb(20, 30, 40)';
  const linkedPrint = 'rgb(80, 90, 100)';
  const inlinePrint = 'rgb(130, 140, 150)';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>媒体样式</title>',
    '<link rel="stylesheet" href="../Styles/book.css" />',
    '<link rel="stylesheet" href="../Styles/parts/type.css" media="print" />',
    `<style media="print">#media-color-inline, #media-color-order { color: ${inlinePrint}; }</style>`,
    '</head><body>',
    `<h1 id="start">媒体样式</h1><p id="batch-edit">${marker}</p>`,
    '<p id="media-color-linked">外链打印样式。</p>',
    '<p id="media-color-inline">内嵌打印样式。</p>',
    '<p id="media-color-order">最后一条同级样式。</p>',
    '</body></html>',
  ].join('\r\n');
  const fixture = await createFixture({
    [paths.one]: source,
    [paths.css]: `#media-color-linked, #media-color-inline, #media-color-order { color: ${screen}; }`,
    [paths.importedCss]: `#media-color-linked, #media-color-order { color: ${linkedPrint}; }`,
  });
  await page.goto('/');
  await page.emulateMedia({ media: 'screen' });
  await book(page, fixture, marker);
  const colors = () => reading(page).locator('[id^="media-color-"]').evaluateAll(elements => elements.map(element => getComputedStyle(element).color));
  await expect.poll(colors).toEqual([screen, screen, screen]);
  await page.emulateMedia({ media: 'print' });
  await expect.poll(colors).toEqual([linkedPrint, inlinePrint, inlinePrint]);
  await page.emulateMedia({ media: 'screen' });
  await expect.poll(colors).toEqual([screen, screen, screen]);
  expect(await backup(page)).toBe(source);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB preview preserves XML language inheritance and explicit language clearing', async ({ page }) => {
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:x="urn:example:foreign" xml:lang="ja">',
    '<head><title>言語の確認</title></head><body xml:lang="fr">',
    '<h1 id="batch-edit">Vérification des langues</h1>',
    '<p id="language-inherited">Texte hérité <span id="language-nested" xml:lang="en">English</span>.</p>',
    // The explicit XML clear takes precedence over a conflicting HTML fallback.
    '<p id="language-cleared" xml:lang="" lang="de"><span id="language-cleared-child">Langue inconnue.</span></p>',
    '<p id="language-fallback" lang="es">Texto en español.</p>',
    '<p id="language-foreign" x:lang="de">Toujours en français.</p>',
    '</body></html>',
  ].join('\r\n');
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source }), 'Vérification des langues');
  const languages = await reading(page).locator('html, body, [id^="language-"]').evaluateAll(elements => elements.map(element => ({
    node: element.id || element.localName,
    lang: element.getAttribute('lang'),
    matches: ['ja', 'fr', 'en', 'de', 'es'].filter(language => element.matches(`:lang(${language})`)),
  })));
  expect(languages).toEqual([
    { node: 'html', lang: 'ja', matches: ['ja'] },
    { node: 'body', lang: 'fr', matches: ['fr'] },
    { node: 'language-inherited', lang: null, matches: ['fr'] },
    { node: 'language-nested', lang: 'en', matches: ['en'] },
    { node: 'language-cleared', lang: '', matches: [] },
    { node: 'language-cleared-child', lang: null, matches: [] },
    { node: 'language-fallback', lang: 'es', matches: ['es'] },
    { node: 'language-foreign', lang: null, matches: ['fr'] },
  ]);
  expect(await backup(page)).toBe(source);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB picture previews render the supported fallback image', async ({ page }) => {
  const marker = '图片回退原文😀';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>图片回退</title></head><body>',
    `<h1 id="start">图片回退</h1><p id="batch-edit">${marker}</p>`,
    '<picture id="picture-fallback">',
    '<source type="image/png" srcset="../Images/pixel.png 2x" />',
    '<img src="../Images/pixel.png" srcset="../Images/pixel.png 3x" alt="书内后备图片" />',
    '</picture>',
    '<p id="picture-following">图片之后的正文。</p>',
    '</body></html>',
  ].join('\r\n');
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source }), marker);
  const frame = reading(page);
  await expect(frame.locator('#picture-following')).toBeVisible();

  const picture = frame.locator('picture#picture-fallback');
  const fallback = picture.locator(':scope > img');
  await expect(fallback).toBeVisible();
  await expect(fallback).toHaveAttribute('alt', '书内后备图片');
  await expect(fallback).toHaveAttribute('src', /^data:image\/png;base64,/);
  await expect.poll(() => fallback.evaluate(element => (element as HTMLImageElement).naturalWidth)).toBe(1);
  await expect(picture.locator('source')).toHaveCount(0);
  expect(await fallback.getAttribute('srcset')).toBeNull();

  expect(await backup(page)).toBe(source);
  await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
});

test('EPUB table previews retain footer totals and native row order', async ({ page }) => {
  const marker = '表格合计原文😀';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>章节统计</title></head><body>',
    `<h1 id="start">章节统计</h1><p id="batch-edit">${marker}</p>`,
    '<table id="chapter-totals">',
    '<caption>统计明细</caption>',
    '<thead><tr><th scope="col">项目</th><th scope="col">数量</th></tr></thead>',
    '<tbody><tr><td>正文</td><td>2</td></tr><tr><td>附录</td><td>1</td></tr></tbody>',
    '<tfoot id="chapter-total-footer"><tr><td colspan="2">合计 3</td></tr></tfoot>',
    '</table></body></html>',
  ].join('\r\n');
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source }), marker);
  const table = reading(page).locator('#chapter-totals');
  await expect(table.locator('caption')).toHaveText('统计明细');
  await expect(table.getByText('合计 3', { exact: true })).toBeVisible();
  const structure = await table.evaluate(element => {
    const nativeTable = element as HTMLTableElement;
    return {
      footerId: nativeTable.tFoot?.id,
      totalSpan: nativeTable.tFoot?.rows[0]?.cells[0]?.colSpan,
      rows: Array.from(nativeTable.rows, row => ({
        section: row.parentElement?.localName,
        cells: Array.from(row.cells, cell => cell.textContent),
      })),
    };
  });
  expect(structure).toEqual({
    footerId: 'chapter-total-footer',
    totalSpan: 2,
    rows: [
      { section: 'thead', cells: ['项目', '数量'] },
      { section: 'tbody', cells: ['正文', '2'] },
      { section: 'tbody', cells: ['附录', '1'] },
      { section: 'tfoot', cells: ['合计 3'] },
    ],
  });
  expect(await backup(page)).toBe(source);
  await expect(page.locator('.modified')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '撤销', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '重做', exact: true })).toBeDisabled();
});

test('EPUB preview retains native inline semantics and locates the enclosing paragraph', async ({ page }) => {
  const marker = '行内语义原文😀';
  const paragraph = '<p id="inline-semantics"><dfn><abbr title="电子出版物">EPUB</abbr></dfn> 引自 <cite>示例书</cite>。'
    + '<q>请核对<mark>正文</mark>。</q> 按 <kbd>Enter</kbd> 后显示 <samp>完成</samp>，变量 <var>x</var>，'
    + '日期 <time datetime="2026-11-12">11月12日</time>。</p>';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>行内语义</title></head><body>',
    `<h1 id="start">行内语义</h1><p id="batch-edit">${marker}</p>`,
    paragraph,
    '</body></html>',
  ].join('\r\n');
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source }), marker);
  const inline = reading(page).locator('#inline-semantics');
  await expect(inline).toHaveText('EPUB 引自 示例书。请核对正文。 按 Enter 后显示 完成，变量 x，日期 11月12日。');
  await expect(inline).toBeVisible();
  expect(await inline.locator('*').evaluateAll(elements => elements.map(element => element.localName)))
    .toEqual(['dfn', 'abbr', 'cite', 'q', 'mark', 'kbd', 'samp', 'var', 'time']);
  await expect(inline.locator('dfn > abbr')).toHaveAttribute('title', '电子出版物');
  await expect(inline.locator('time')).toHaveAttribute('datetime', '2026-11-12');

  await inline.locator('q > mark').click();
  await expect(inline).toHaveAttribute('data-selected', 'true');
  await page.getByRole('button', { name: '在代码中编辑', exact: true }).click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${paragraph.length} UTF-16 · 1 行`);
  expect(await backup(page)).toBe(source);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('preformatted XHTML keeps leading blank lines through EPUB and standalone previews', async ({ page }) => {
  const marker = '代码示例原文😀';
  const source = [
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>代码空白</title></head><body>',
    `<h1 id="start">代码空白</h1><p id="batch-edit">${marker}</p>`,
    '<pre id="pre-code">',
    '\t<code>print(&quot;&lt;示例&gt;&quot;)</code>',
    '</pre>',
    '<pre id="pre-cdata"><![CDATA[', '', '  <示例> &amp;]]></pre>',
    '<pre id="pre-reference"><!--注释-->&#10;行首</pre>',
    '<pre id="pre-inline"><code>&#10;子元素先出现</code></pre>',
    '<pre id="pre-no-break">没有前导换行</pre>',
    '</body></html>',
  ].join('\r\n');
  const expected = ['\n\tprint("<示例>")\n', '\n\n  <示例> &amp;', '\n行首', '\n子元素先出现', '没有前导换行'];
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source }), marker);
  const frame = reading(page);
  const blocks = frame.locator('pre');
  await expect(blocks).toHaveCount(expected.length);
  expect(await blocks.allTextContents()).toEqual(expected);
  await expect(frame.locator('#pre-code')).toHaveCSS('white-space', 'pre');
  await expect(frame.locator('#pre-code > code')).toHaveText('print("<示例>")');

  await page.getByLabel('选择 XHTML 文件').setInputFiles({
    name: 'preformatted.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source),
  });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('preformatted.xhtml');
  await ready(page);
  expect(await blocks.allTextContents()).toEqual(expected);
  expect(await backup(page)).toBe(source);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('data labels retain visible text and string values without creating resource requests or new edit permissions', async ({ page }) => {
  const marker = '数据标记原文😀', requests: string[] = [];
  page.on('request', request => { if (request.url().includes('data-value.invalid')) requests.push(request.url()); });
  const paragraph = '<p id="data-labels">数量：<data id="data-count" value="0012" onclick="parent.dataLabelAttack=true" data-preview-bridge="true">十二<em>册</em></data>，编号：' +
    '<data id="data-code" value="  编号β&amp;&quot;&lt;42&gt;  "><code>编号β</code></data>；资料：' +
    '<data id="data-url" value="https://data-value.invalid/part">资料编号</data>；<data id="data-empty" value="">空值文本</data>／<data id="data-missing">无值文本</data>。</p>';
  const source = [
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>数据标记</title>',
    '<style>data[value="0012"] {color:rgb(76,96,116); font-weight:700;}</style></head><body>',
    `<h1 id="start">数据标记</h1><p id="batch-edit">${marker}</p>`, paragraph, '</body></html>',
  ].join('\r\n');
  await page.goto('/');
  const native = await page.evaluate(async source => {
    const frame = document.createElement('iframe');
    const loaded = new Promise<void>(resolve => { frame.onload = () => resolve(); });
    frame.srcdoc = source; document.body.append(frame);
    try {
      await loaded;
      return [...frame.contentDocument!.querySelectorAll('data')].map(element => ({
        id: element.id, value: element.getAttribute('value'), text: element.textContent,
        display: frame.contentWindow!.getComputedStyle(element).display,
      }));
    } finally { frame.remove(); }
  }, source);
  expect(native).toEqual([
    { id: 'data-count', value: '0012', text: '十二册', display: 'inline' },
    { id: 'data-code', value: '  编号β&"<42>  ', text: '编号β', display: 'inline' },
    { id: 'data-url', value: 'https://data-value.invalid/part', text: '资料编号', display: 'inline' },
    { id: 'data-empty', value: '', text: '空值文本', display: 'inline' },
    { id: 'data-missing', value: null, text: '无值文本', display: 'inline' },
  ]);
  const fixture = await createFixture({ [paths.one]: source });
  await book(page, fixture, marker);
  const frame = reading(page), labels = frame.locator('#data-labels'), count = frame.locator('#data-count');
  const metadata = () => frame.locator('data').evaluateAll(elements => elements.map(element => ({
    id: element.id, value: element.getAttribute('value'), text: element.textContent, display: getComputedStyle(element).display,
  })));
  await expect(labels).toHaveText('数量：十二册，编号：编号β；资料：资料编号；空值文本／无值文本。');
  expect(await metadata()).toEqual(native);
  await expect(count).toHaveCSS('color', 'rgb(76, 96, 116)'); await expect(count).toHaveCSS('font-weight', '700');
  await expect(count).not.toHaveAttribute('onclick'); await expect(count).not.toHaveAttribute('data-preview-bridge');
  await expect(labels.locator('[data-book-href]')).toHaveCount(0); expect(requests).toEqual([]);
  await count.locator('em').click(); await expect(labels).toHaveAttribute('data-selected', 'true');
  await expect(page.getByText('包含内联标签、实体或特殊结构，请在代码中编辑。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '在代码中编辑', exact: true }).click();
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${paragraph.length} UTF-16 · 1 行`);
  expect(await backup(page)).toBe(source); await expect(page.locator('.modified')).toHaveCount(0);
  expect(await page.evaluate(() => 'dataLabelAttack' in window)).toBe(false);

  const changed = source.replace('id="data-count" value="0012"', 'id="data-count" value="0013"').replace('十二<em>', '十三<em>').replaceAll('\r\n', '\n');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(changed);
  await expect(count).toHaveText('十三册'); await expect(count).toHaveAttribute('value', '0013');
  await expect(count).toHaveCSS('font-weight', '400'); await ready(page); expect(await backup(page)).toBe(changed);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '导出 EPUB', exact: true }).click()]);
  const original = await JSZip.loadAsync(fixture), exported = await JSZip.loadAsync(await readFile((await download.path())!));
  expect(Object.keys(exported.files).sort()).toEqual(Object.keys(original.files).sort());
  for (const path of Object.keys(original.files)) {
    expect(await exported.files[path].async('uint8array')).toEqual(path === paths.one
      ? new TextEncoder().encode(changed) : await original.files[path].async('uint8array'));
  }
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await expect(count).toHaveText('十二册'); await ready(page);
  expect(await metadata()).toEqual(native); await expect(count).toHaveCSS('font-weight', '700');
  expect(await backup(page)).toBe(source); await expect(page.locator('.modified')).toHaveCount(0);

  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'data-labels.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('data-labels.xhtml'); await ready(page);
  await expect(count).toHaveCSS('font-weight', '400'); expect(await metadata()).toEqual(native);
  expect(await backup(page)).toBe(source); await expect(page.locator('.modified')).toHaveCount(0); expect(requests).toEqual([]);
});

test('optional word breaks wrap narrow lines without inserting text or forcing wide lines to break', async ({ page }) => {
  const marker = '可选换行原文😀';
  const opportunity = '<wbr id="soft-opportunity" title="可选断行" onclick="parent.wbrAttack=true" data-preview-bridge="true" />';
  const paragraph = `<p id="soft-narrow" class="soft-line"><span>ABCDEF</span>${opportunity}<span>GHIJKL</span></p>`;
  const source = [
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>可选换行</title><style>',
    '.soft-line {font:20px/24px monospace; width:8ch; overflow-wrap:normal; word-break:normal; white-space:normal; hyphens:none; margin:0; padding:0;}',
    '#soft-wide {width:16ch;}',
    `</style></head><body><h1 id="start">可选换行</h1><p id="batch-edit">${marker}</p>`, paragraph,
    '<p id="soft-wide" class="soft-line"><span>ABCDEF</span><wbr /><span>GHIJKL</span></p>',
    '<p id="soft-unbroken" class="soft-line"><span>ABCDEFGHIJKL</span></p>',
    '</body></html>',
  ].join('\r\n');
  await page.goto('/');
  const native = await page.evaluate(async source => {
    const frame = document.createElement('iframe');
    const loaded = new Promise<void>(resolve => { frame.onload = () => resolve(); });
    frame.srcdoc = source; document.body.append(frame);
    try {
      await loaded;
      return [...frame.contentDocument!.querySelectorAll('.soft-line')].map(element => {
        const spans = element.querySelectorAll('span');
        return { height: element.getBoundingClientRect().height,
          gap: spans[spans.length - 1].getBoundingClientRect().top - spans[0].getBoundingClientRect().top };
      });
    } finally { frame.remove(); }
  }, source);
  expect(native).toEqual([{ height: 48, gap: 24 }, { height: 24, gap: 0 }, { height: 24, gap: 0 }]);
  const fixture = await createFixture({ [paths.one]: source });
  await book(page, fixture, marker);
  const frame = reading(page), narrow = frame.locator('#soft-narrow');
  const layout = () => frame.locator('.soft-line').evaluateAll(elements => elements.map(element => {
    const spans = element.querySelectorAll('span');
    return { height: element.getBoundingClientRect().height,
      gap: spans[spans.length - 1].getBoundingClientRect().top - spans[0].getBoundingClientRect().top };
  }));
  await expect.poll(layout).toEqual(native);
  expect(await frame.locator('.soft-line').allTextContents()).toEqual(['ABCDEFGHIJKL', 'ABCDEFGHIJKL', 'ABCDEFGHIJKL']);
  await expect(frame.locator('wbr')).toHaveCount(2);
  await expect(frame.locator('#soft-opportunity')).toHaveAttribute('title', '可选断行');
  await expect(frame.locator('#soft-opportunity')).not.toHaveAttribute('onclick');
  await expect(frame.locator('#soft-opportunity')).not.toHaveAttribute('data-preview-bridge');
  await narrow.locator('span').last().click(); await expect(narrow).toHaveAttribute('data-selected', 'true');
  await expect(page.getByText('包含内联标签、实体或特殊结构，请在代码中编辑。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '在代码中编辑', exact: true }).click();
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${paragraph.length} UTF-16 · 1 行`);
  expect(await backup(page)).toBe(source); await expect(page.locator('.modified')).toHaveCount(0);

  const changed = source.replace(opportunity, '').replaceAll('\r\n', '\n');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(changed);
  await expect.poll(layout).toEqual([{ height: 24, gap: 0 }, { height: 24, gap: 0 }, { height: 24, gap: 0 }]); await ready(page);
  await expect(narrow).toHaveText('ABCDEFGHIJKL'); expect(await backup(page)).toBe(changed);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '导出 EPUB', exact: true }).click()]);
  const original = await JSZip.loadAsync(fixture), exported = await JSZip.loadAsync(await readFile((await download.path())!));
  expect(Object.keys(exported.files).sort()).toEqual(Object.keys(original.files).sort());
  for (const path of Object.keys(original.files)) {
    expect(await exported.files[path].async('uint8array')).toEqual(path === paths.one
      ? new TextEncoder().encode(changed) : await original.files[path].async('uint8array'));
  }
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await expect.poll(layout).toEqual(native); await ready(page);
  expect(await backup(page)).toBe(source); await expect(page.locator('.modified')).toHaveCount(0);
  expect(await page.evaluate(() => 'wbrAttack' in window)).toBe(false);

  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'word-break.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('word-break.xhtml'); await ready(page);
  await expect(frame.locator('wbr')).toHaveCount(2); await expect(narrow).toHaveText('ABCDEFGHIJKL');
  await expect(narrow).toHaveCSS('font-size', '17px');
  expect(await backup(page)).toBe(source); await expect(page.locator('.modified')).toHaveCount(0);
});

test('contact addresses retain their text, native styling, paragraph editing and book links in both preview modes', async ({ page }) => {
  const marker = '联系信息原文😀';
  const source = [
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN"><head><title>联系信息</title>',
    '<style>address.publisher {font-style:normal; color:rgb(63,83,103);}</style></head><body>',
    `<h1 id="start">联系信息</h1><p id="batch-edit">${marker}</p><footer>`,
    '<address id="author-contact" xml:lang="en" title="作者联系信息" onclick="parent.addressAttack=true" data-preview-bridge="true">',
    '<p id="contact-note">联系编辑部。</p>',
    '<p id="contact-links">作者：<em>页间编辑</em><br /><a id="contact-mail" href="mailto:editor@example.invalid">editor@example.invalid</a> · <a id="contact-book" href="two.xhtml#second">编辑说明</a></p>',
    '</address><address id="publisher-contact" class="publisher"><p>出版方：页间。</p></address>',
    '</footer></body></html>',
  ].join('\r\n');
  await page.goto('/');
  const native = await page.evaluate(async source => {
    const frame = document.createElement('iframe');
    const loaded = new Promise<void>(resolve => { frame.onload = () => resolve(); });
    frame.srcdoc = source; document.body.append(frame);
    try {
      await loaded;
      return [...frame.contentDocument!.querySelectorAll('address')].map(element => ({
        display: frame.contentWindow!.getComputedStyle(element).display,
        fontStyle: frame.contentWindow!.getComputedStyle(element).fontStyle,
      }));
    } finally { frame.remove(); }
  }, source);
  expect(native).toEqual([{ display: 'block', fontStyle: 'italic' }, { display: 'block', fontStyle: 'normal' }]);
  const fixture = await createFixture({ [paths.one]: source });
  await book(page, fixture, marker);
  const frame = reading(page), contact = frame.locator('#author-contact'), note = frame.locator('#contact-note');
  await expect(contact).toBeVisible(); await expect(note).toHaveText('联系编辑部。');
  await expect(frame.locator('#contact-links')).toHaveText('作者：页间编辑editor@example.invalid · 编辑说明');
  await expect(frame.locator('#publisher-contact')).toHaveText('出版方：页间。');
  expect(await frame.locator('address').evaluateAll(elements => elements.map(element => ({
    display: getComputedStyle(element).display, fontStyle: getComputedStyle(element).fontStyle,
  })))).toEqual(native);
  await expect(frame.locator('#publisher-contact')).toHaveCSS('color', 'rgb(63, 83, 103)');
  await expect(contact).toHaveAttribute('lang', 'en'); await expect(contact).toHaveAttribute('title', '作者联系信息');
  await expect(contact).not.toHaveAttribute('onclick'); await expect(contact).not.toHaveAttribute('data-preview-bridge');
  await expect(frame.locator('#contact-mail')).not.toHaveAttribute('href');
  await expect(frame.locator('#contact-mail')).not.toHaveAttribute('data-book-href');
  await frame.locator('#contact-mail').click(); await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.one);
  await expect(frame.locator('#contact-links')).toHaveAttribute('data-selected', 'true');
  await expect(page.getByRole('button', { name: '在代码中编辑', exact: true })).toBeEnabled();
  expect(await backup(page)).toBe(source); await expect(page.locator('.modified')).toHaveCount(0);

  await note.click(); await expect(note).toHaveAttribute('data-selected', 'true');
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('联系出版编辑部。'); await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await expect(note).toHaveText('联系出版编辑部。'); await ready(page);
  const changed = source.replace('联系编辑部。', '联系出版编辑部。');
  expect(await backup(page)).toBe(changed);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '导出 EPUB', exact: true }).click()]);
  const original = await JSZip.loadAsync(fixture), exported = await JSZip.loadAsync(await readFile((await download.path())!));
  expect(Object.keys(exported.files).sort()).toEqual(Object.keys(original.files).sort());
  for (const path of Object.keys(original.files)) {
    expect(await exported.files[path].async('uint8array')).toEqual(path === paths.one
      ? new TextEncoder().encode(changed) : await original.files[path].async('uint8array'));
  }
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await expect(note).toHaveText('联系编辑部。'); await ready(page);
  expect(await backup(page)).toBe(source); await expect(page.locator('.modified')).toHaveCount(0);
  expect(await page.evaluate(() => 'addressAttack' in window)).toBe(false);

  await frame.locator('#contact-book').click(); await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.two);
  await expect(frame.locator('#second')).toBeVisible(); await ready(page);
  await frame.getByRole('link', { name: '返回第一章', exact: true }).click(); await bookCurrent(page, marker);
  expect(await backup(page)).toBe(source);
  await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'contact.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('contact.xhtml'); await ready(page);
  await expect(contact).toBeVisible(); await expect(note).toHaveText('联系编辑部。');
  await expect(frame.locator('#publisher-contact')).toHaveCSS('font-style', 'italic');
  await expect(contact).toHaveCSS('font-style', 'italic');
  await expect(frame.locator('#contact-book')).not.toHaveAttribute('data-book-href');
  expect(await backup(page)).toBe(source); await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB revision markup retains inserted and deleted text, native decoration and metadata through source edits', async ({ page }) => {
  const marker = '校订标记原文😀', requests: string[] = [];
  page.on('request', request => { if (request.url().includes('revision-notes.invalid')) requests.push(request.url()); });
  const paragraph = '<p id="revision-inline">新版<ins id="revision-added" datetime="2026-11-22T08:30:00+08:00" cite="https://revision-notes.invalid/log?entry=2&amp;kind=insert#change" onclick="parent.revisionAttack=true">新增<strong>重点</strong></ins>，旧版<del id="revision-deleted" datetime="2026-11-21" cite="two.xhtml#second">旧文字</del>。</p>';
  const source = [
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN"><head><title>校订标记</title></head><body>',
    `<h1 id="start">校订标记</h1><p id="batch-edit">${marker}</p>`, paragraph, '</body></html>',
  ].join('\r\n');
  await page.goto('/');
  const native = await page.evaluate(async source => {
    const frame = document.createElement('iframe');
    const loaded = new Promise<void>(resolve => { frame.onload = () => resolve(); });
    frame.srcdoc = source; document.body.append(frame);
    try {
      await loaded;
      return [...frame.contentDocument!.querySelectorAll('ins, del')].map(element => ({
        name: element.localName, text: element.textContent,
        decoration: frame.contentWindow!.getComputedStyle(element).textDecorationLine,
      }));
    } finally { frame.remove(); }
  }, source);
  expect(native).toEqual([
    { name: 'ins', text: '新增重点', decoration: 'underline' },
    { name: 'del', text: '旧文字', decoration: 'line-through' },
  ]);
  const fixture = await createFixture({ [paths.one]: source });
  await book(page, fixture, marker);
  const inline = reading(page).locator('#revision-inline');
  await expect(inline).toHaveText('新版新增重点，旧版旧文字。');
  expect(await inline.locator('ins, del').evaluateAll(elements => elements.map(element => ({
    name: element.localName, text: element.textContent, decoration: getComputedStyle(element).textDecorationLine,
  })))).toEqual(native);
  await expect(inline.locator('ins')).toHaveAttribute('datetime', '2026-11-22T08:30:00+08:00');
  await expect(inline.locator('ins')).toHaveAttribute('cite', 'https://revision-notes.invalid/log?entry=2&kind=insert#change');
  await expect(inline.locator('del')).toHaveAttribute('datetime', '2026-11-21');
  await expect(inline.locator('del')).toHaveAttribute('cite', 'two.xhtml#second');
  await expect(inline.locator('ins')).not.toHaveAttribute('onclick');
  await expect(inline.locator('[data-book-href]')).toHaveCount(0);
  await inline.locator('strong').click(); await expect(inline).toHaveAttribute('data-selected', 'true');
  await expect(page.getByText('包含内联标签、实体或特殊结构，请在代码中编辑。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '在代码中编辑', exact: true }).click();
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.getByLabel('源码选区统计', { exact: true })).toHaveText(`选区 ${paragraph.length} UTF-16 · 1 行`);
  expect(await backup(page)).toBe(source); await expect(page.locator('.modified')).toHaveCount(0);
  expect(await page.evaluate(() => 'revisionAttack' in window)).toBe(false); expect(requests).toEqual([]);

  const changed = source.replace('新增<strong>', '修订<strong>').replaceAll('\r\n', '\n');
  await page.locator('.cm-content').focus(); await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.insertText(changed);
  await expect(inline).toHaveText('新版修订重点，旧版旧文字。'); await ready(page);
  expect(await backup(page)).toBe(changed);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '导出 EPUB', exact: true }).click()]);
  const original = await JSZip.loadAsync(fixture), exported = await JSZip.loadAsync(await readFile((await download.path())!));
  expect(Object.keys(exported.files).sort()).toEqual(Object.keys(original.files).sort());
  for (const path of Object.keys(original.files)) {
    expect(await exported.files[path].async('uint8array')).toEqual(path === paths.one
      ? new TextEncoder().encode(changed) : await original.files[path].async('uint8array'));
  }
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(inline).toHaveText('新版新增重点，旧版旧文字。'); await ready(page);
  expect(await backup(page)).toBe(source); await expect(page.locator('.modified')).toHaveCount(0); expect(requests).toEqual([]);
});

test('standalone revision wrappers retain whole paragraphs without expanding styling or edit permissions', async ({ page }) => {
  const marker = '整段校订原文😀';
  const source = [
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>整段校订</title></head><body>',
    '<h1 id="start">整段校订</h1>',
    `<ins id="revision-block" datetime="2026-11-22" cite="notes.xhtml#added" style="color:rgb(211,22,33)" data-preview-bridge="true"><p id="batch-edit">${marker}</p></ins>`,
    '<del id="revision-old"><p>旧段内容。</p><script>parent.revisionAttack=true</script></del>',
    '<ins xmlns="urn:foreign-revision">外来命名空间文字。</ins>',
    '</body></html>',
  ].join('\r\n');
  await page.goto('/'); await page.getByLabel('选择 XHTML 文件').setInputFiles({ name: 'revision.xhtml', mimeType: 'application/xhtml+xml', buffer: Buffer.from(source) });
  await expect(page.locator('.breadcrumbs strong')).toHaveText('revision.xhtml'); await ready(page);
  const frame = reading(page), inserted = frame.locator('#revision-block');
  await expect(inserted.locator('p')).toHaveText(marker); await expect(inserted).toBeVisible();
  await expect(frame.locator('#revision-old p')).toHaveText('旧段内容。'); await expect(frame.locator('#revision-old')).toBeVisible();
  await expect(inserted).toHaveAttribute('datetime', '2026-11-22'); await expect(inserted).toHaveAttribute('cite', 'notes.xhtml#added');
  await expect(inserted).not.toHaveAttribute('style'); await expect(inserted).not.toHaveAttribute('data-preview-bridge');
  await expect(frame.getByText('外来命名空间文字。', { exact: true })).toHaveCount(0);
  await expect(frame.locator('script')).toHaveCount(1); await expect(frame.locator('script')).toHaveAttribute('data-preview-bridge', 'true');
  expect(await page.evaluate(() => 'revisionAttack' in window)).toBe(false);
  await inserted.locator('p').click(); await expect(frame.locator('#batch-edit')).toHaveAttribute('data-selected', 'true');
  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByLabel('编辑段落文字').fill('整段校订新文😀'); await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await expect(inserted.locator('p')).toHaveText('整段校订新文😀'); await ready(page);
  expect(await backup(page)).toBe(source.replace(marker, '整段校订新文😀'));
  await expect(inserted).toHaveAttribute('datetime', '2026-11-22'); await expect(inserted).toHaveAttribute('cite', 'notes.xhtml#added');
  await page.getByRole('button', { name: '撤销', exact: true }).click(); await expect(inserted.locator('p')).toHaveText(marker); await ready(page);
  expect(await backup(page)).toBe(source); await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB table column groups preserve native spans and authored widths', async ({ page }) => {
  const marker = '表格列宽原文😀';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>表格列宽</title><style>',
    '#column-grid { table-layout: fixed; width: 240px; border-spacing: 0; }',
    '#column-grid col.narrow { width: 40px; } #column-grid td { padding: 0; }',
    '</style></head><body>',
    `<h1 id="start">表格列宽</h1><p id="batch-edit">${marker}</p>`,
    '<table id="column-grid"><caption>列宽示例</caption>',
    '<colgroup id="implicit-columns" span="2"></colgroup>',
    '<colgroup><col class="narrow" span="2" /></colgroup>',
    '<tbody><tr><td>甲</td><td>乙</td><td>丙</td><td>丁</td></tr></tbody>',
    '</table></body></html>',
  ].join('\r\n');
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source }), marker);
  const table = reading(page).locator('#column-grid');
  await expect(table.locator('caption')).toHaveText('列宽示例');
  const cells = table.locator('td');
  await expect(cells).toHaveText(['甲', '乙', '丙', '丁']);
  const widths = await cells.evaluateAll(elements => elements.map(element => Math.round(element.getBoundingClientRect().width)));
  expect(widths).toEqual([80, 80, 40, 40]);
  const groups = table.locator(':scope > colgroup');
  await expect(groups).toHaveCount(2);
  await expect(groups.first()).toHaveAttribute('id', 'implicit-columns');
  await expect(groups.first()).toHaveJSProperty('span', 2);
  await expect(groups.first().locator(':scope > col')).toHaveCount(0);
  await expect(groups.last().locator(':scope > col.narrow')).toHaveJSProperty('span', 2);
  expect(await backup(page)).toBe(source);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB preview honors image dimensions within responsive limits', async ({ page }) => {
  const marker = '图片尺寸原文😀';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>图片尺寸</title><style>#image-limit { width: 96px; } #image-size-css { width: 36px; }</style></head><body>',
    `<h1 id="start">图片尺寸</h1><p id="batch-edit">${marker}</p>`,
    '<p><img id="image-size-normal" src="../Images/pixel.png" alt="作者尺寸" width="72" height="72" /></p>',
    '<div id="image-limit"><img id="image-size-capped" src="../Images/pixel.png" alt="容器限宽" width="160" height="160" /></div>',
    '<p><img id="image-size-css" src="../Images/pixel.png" alt="样式表尺寸" width="90" /></p>',
    '</body></html>',
  ].join('\r\n');
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source }), marker);
  const frame = reading(page);
  await expect(frame.locator('#image-limit')).toHaveCSS('width', '96px');
  const images = frame.locator('img[id^="image-size-"]');
  await expect.poll(() => images.evaluateAll(elements => elements.map(element => {
    const image = element as HTMLImageElement;
    const rect = image.getBoundingClientRect();
    return { id: image.id, widthHint: image.getAttribute('width'), heightHint: image.getAttribute('height'),
      natural: [image.naturalWidth, image.naturalHeight], rendered: [Math.round(rect.width), Math.round(rect.height)] };
  }))).toEqual([
    { id: 'image-size-normal', widthHint: '72', heightHint: '72', natural: [1, 1], rendered: [72, 72] },
    { id: 'image-size-capped', widthHint: '160', heightHint: '160', natural: [1, 1], rendered: [96, 96] },
    { id: 'image-size-css', widthHint: '90', heightHint: null, natural: [1, 1], rendered: [36, 36] },
  ]);
  expect(await backup(page)).toBe(source);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB table previews preserve header scope and cell associations', async ({ page }) => {
  const marker = '表头关联原文😀';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>表头关联</title></head><body>',
    `<h1 id="start">表头关联</h1><p id="batch-edit">${marker}</p>`,
    '<table id="header-associations"><caption>附录统计</caption>',
    '<thead><tr><th id="item-column" scope="col">项目</th><th id="count-column" scope="col" abbr="总数">条目总数</th><th scope="col">备注</th></tr></thead>',
    '<tbody><tr><th id="appendix-row" scope="row" headers="item-column">附录</th>',
    '<td id="appendix-count" headers="appendix-row count-column">3</td><td id="unassociated-note" headers="">另见说明</td></tr></tbody>',
    '</table></body></html>',
  ].join('\r\n');
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source }), marker);
  const table = reading(page).locator('#header-associations');
  const column = table.locator('#count-column');
  const row = table.locator('#appendix-row');
  const count = table.locator('#appendix-count');
  await expect(column).toHaveAttribute('scope', 'col');
  await expect(row).toHaveAttribute('scope', 'row');
  await expect(row).toHaveAttribute('headers', 'item-column');
  await expect(count).toHaveAttribute('headers', 'appendix-row count-column');
  await expect(table.locator('#unassociated-note')).toHaveAttribute('headers', '');
  await expect(column).toHaveJSProperty('abbr', '总数');
  const linkedHeaders = await table.locator('[headers]').evaluateAll(elements => elements.map(element => {
    const cell = element as HTMLTableCellElement;
    return { id: cell.id, headings: cell.headers.split(/\s+/).filter(Boolean).map(id => {
      const heading = document.getElementById(id);
      return { id, tag: heading?.localName, text: heading?.textContent };
    }) };
  }));
  expect(linkedHeaders).toEqual([
    { id: 'appendix-row', headings: [{ id: 'item-column', tag: 'th', text: '项目' }] },
    { id: 'appendix-count', headings: [{ id: 'appendix-row', tag: 'th', text: '附录' }, { id: 'count-column', tag: 'th', text: '条目总数' }] },
    { id: 'unassociated-note', headings: [] },
  ]);
  await expect(table.getByRole('columnheader')).toHaveCount(3);
  await expect(table.getByRole('rowheader')).toHaveText('附录');
  expect(await backup(page)).toBe(source);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB table zero rowspan spans only its own row group', async ({ page }) => {
  const marker = '跨行分组原文😀';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>跨行分组</title><style>#row-groups { table-layout: fixed; width: 240px; border-spacing: 0; }</style></head><body>',
    `<h1 id="start">跨行分组</h1><p id="batch-edit">${marker}</p>`,
    '<table id="row-groups"><caption>分组记录</caption>',
    '<thead><tr><th scope="col">分组</th><th scope="col">记录</th></tr></thead>',
    '<tbody id="first-row-group">',
    '<tr><th id="spanning-header" scope="rowgroup" rowspan="0">第一组</th><td id="first-record">甲</td></tr>',
    '<tr><td id="second-record">乙</td></tr></tbody>',
    '<tbody><tr><th id="following-header" scope="row">第二组</th><td id="following-record">丙</td></tr>',
    '<tr><th scope="row">另一行</th><td>丁</td></tr></tbody>',
    '</table></body></html>',
  ].join('\r\n');
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source }), marker);
  const table = reading(page).locator('#row-groups');
  const geometry = await table.evaluate(element => {
    const bounds = (id: string) => element.querySelector(`#${id}`)!.getBoundingClientRect();
    const spanning = bounds('spanning-header');
    return {
      offsets: ['first-record', 'second-record', 'following-header', 'following-record']
        .map(id => Math.round(bounds(id).left - spanning.left)),
      spaceBelowSpan: Math.round(bounds('first-row-group').bottom - spanning.bottom),
    };
  });
  expect(geometry).toEqual({ offsets: [120, 120, 0, 120], spaceBelowSpan: 0 });
  const header = table.locator('#spanning-header');
  await expect(header).toHaveAttribute('rowspan', '0');
  await expect(header).toHaveJSProperty('rowSpan', 0);
  expect(await backup(page)).toBe(source);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('disabled EPUB stylesheets stay inactive until the source enables them', async ({ page }) => {
  const marker = '样式表停用原文😀';
  const disabled = ' disabled="disabled"';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>样式表停用</title>',
    '<link rel="StyleSheet" href="../Styles/book.css" />',
    `<link rel="stylesheet" href="../Styles/parts/type.css"${disabled} />`,
    '</head><body>',
    `<h1 id="start">样式表停用</h1><p id="batch-edit">${marker}</p>`,
    '<p id="sheet-color">检查样式颜色。</p><p id="sheet-size">检查样式字号。</p>',
    '</body></html>',
  ].join('\n');
  const enabled = source.replace(disabled, '');
  const baseColor = 'rgb(21, 51, 71)';
  const laterColor = 'rgb(111, 22, 55)';
  const fixture = await createFixture({
    [paths.one]: source,
    [paths.css]: `#sheet-color { color: ${baseColor}; } #sheet-size { font-size: 19px; }`,
    [paths.importedCss]: `#sheet-color { color: ${laterColor}; } #sheet-size { font-size: 27px; }`,
  });
  await page.goto('/');
  await book(page, fixture, marker);
  const styles = () => reading(page).locator('#sheet-color, #sheet-size').evaluateAll(elements => elements.map(element => {
    const style = getComputedStyle(element);
    return element.id === 'sheet-color' ? style.color : style.fontSize;
  }));
  await expect.poll(styles).toEqual([baseColor, '19px']);
  expect(await backup(page)).toBe(source);
  await expect(page.locator('.modified')).toHaveCount(0);

  await page.locator('.cm-content').focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(enabled);
  await expect.poll(styles).toEqual([laterColor, '27px']);
  await ready(page);
  expect(await backup(page)).toBe(enabled);
});

test('EPUB preview applies the default named stylesheet set and persistent styles', async ({ page }) => {
  const marker = '命名样式默认原文😀';
  const persistent = 'rgb(35, 45, 55)';
  const base = 'rgb(20, 30, 40)';
  const preferred = 'rgb(61, 81, 101)';
  const day = 'rgb(123, 45, 67)';
  const night = 'rgb(89, 109, 129)';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>命名样式</title>',
    `<style>#named-style-persistent { color: ${persistent}; } #named-style-preferred, #named-style-day, #named-style-night { color: ${base}; }</style>`,
    '<link rel="stylesheet" href="../Styles/book.css" title="Night" disabled="disabled" />',
    '<link rel="ALTERNATE StyleSheet" href="../Styles/book.css" title="Day" />',
    `<style title="Other" type="text/less">#named-style-persistent { color: ${day}; }</style>`,
    `<style title="Day">#named-style-preferred { color: ${preferred}; }</style>`,
    '<link rel="alternate stylesheet" href="../Styles/parts/type.css" title="Night" />',
    `<style title="night">#named-style-persistent { color: ${night}; }</style>`,
    '</head><body>',
    `<h1 id="start">命名样式</h1><p id="batch-edit">${marker}</p>`,
    '<p id="named-style-persistent">常驻样式。</p>',
    '<p id="named-style-preferred">默认主题样式。</p>',
    '<p id="named-style-day">同名备用样式。</p>',
    '<p id="named-style-night">另一主题样式。</p>',
    '</body></html>',
  ].join('\r\n');
  const styles = {
    [paths.css]: `#named-style-day { color: ${day}; }`,
    [paths.importedCss]: `#named-style-night { color: ${night}; }`,
  };
  const colors = () => reading(page).locator('[id^="named-style-"]').evaluateAll(elements => elements.map(element => getComputedStyle(element).color));
  await page.goto('/');
  await book(page, await createFixture({ ...styles, [paths.one]: source }), marker);
  await expect.poll(colors).toEqual([persistent, preferred, day, base]);
  expect(await backup(page)).toBe(source);

  const overrideMarker = '命名样式指定原文😀';
  const override = source.replace('</head>', '<meta http-equiv="Default-Style" content="Night" />\r\n<meta http-equiv="default-style" content="" />\r\n</head>')
    .replace(marker, overrideMarker);
  await book(page, await createFixture({ ...styles, [paths.one]: override }), overrideMarker);
  await expect.poll(colors).toEqual([persistent, base, base, night]);
  expect(await backup(page)).toBe(override);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB stylesheet type hints reject non-CSS links before choosing the preferred set', async ({ page }) => {
  const marker = '样式链接类型原文😀';
  const base = 'rgb(31, 51, 71)', preferred = 'rgb(81, 101, 121)', rejected = 'rgb(141, 61, 91)';
  const css = `#type-color, #type-persistent { color: ${rejected}; }\r\n`;
  const child = `#type-color { color: ${preferred}; }\r\n`;
  const source = [
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>样式链接类型</title>',
    `<style>#type-color, #type-persistent { color: ${base}; }</style>`,
    '<link rel="stylesheet" type="text/plain" title="Unsupported" href="../Styles/book.css" />',
    '<link rel="stylesheet" type="image/svg+xml" href="../Styles/book.css" />',
    '<link rel="stylesheet" type="text/css" title="Supported" href="../Styles/parts/type.css" />',
    `</head><body><h1 id="start">样式链接类型</h1><p id="batch-edit">${marker}</p>`,
    '<p id="type-color">首选样式。</p><p id="type-persistent">常驻样式。</p></body></html>',
  ].join('\r\n');
  await page.goto('/');
  const native = await page.evaluate(async ({ source, css, child }) => {
    const frame = document.createElement('iframe');
    const loaded = new Promise<void>(resolve => { frame.onload = () => resolve(); });
    frame.srcdoc = source.replaceAll('../Styles/book.css', `data:text/css,${encodeURIComponent(css)}`)
      .replaceAll('../Styles/parts/type.css', `data:text/css,${encodeURIComponent(child)}`);
    document.body.append(frame);
    try {
      await loaded;
      return [...frame.contentDocument!.querySelectorAll('#type-color, #type-persistent')]
        .map(element => frame.contentWindow!.getComputedStyle(element).color);
    } finally { frame.remove(); }
  }, { source, css, child });
  expect(native).toEqual([preferred, base]);
  const fixture = await createFixture({ [paths.one]: source, [paths.css]: css, [paths.importedCss]: child });
  await book(page, fixture, marker);
  const colors = () => reading(page).locator('#type-color, #type-persistent')
    .evaluateAll(elements => elements.map(element => getComputedStyle(element).color));
  await expect.poll(colors).toEqual(native);
  expect(await backup(page)).toBe(source);
  await expect(page.locator('.modified')).toHaveCount(0);
  const corrected = source.replace('type="text/plain"', 'type="text/css"').replaceAll('\r\n', '\n');
  await page.locator('.cm-content').focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(corrected);
  await expect.poll(colors).toEqual([rejected, rejected]); await ready(page);
  expect(await backup(page)).toBe(corrected);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '导出 EPUB', exact: true }).click()]);
  const original = await JSZip.loadAsync(fixture), exported = await JSZip.loadAsync(await readFile((await download.path())!));
  expect(Object.keys(exported.files).sort()).toEqual(Object.keys(original.files).sort());
  for (const path of Object.keys(original.files)) {
    expect(await exported.files[path].async('uint8array')).toEqual(path === paths.one
      ? new TextEncoder().encode(corrected) : await original.files[path].async('uint8array'));
  }
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect.poll(colors).toEqual(native); await ready(page);
  expect(await backup(page)).toBe(source);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB stylesheet type hints accept CSS MIME parameters and preserve the existing blank-type fallback', async ({ page, browserName }) => {
  const base = 'rgb(41, 61, 81)', styled = 'rgb(91, 111, 131)';
  const css = `#type-hint { color: ${styled}; }`;
  const variants = [
    { type: null, applied: true }, { type: 'TEXT/CSS', applied: true },
    { type: '\tTeXt/CsS \r; charset=utf-8', applied: true }, { type: 'text/css; invalid parameter', applied: true },
    { type: 'image/svg+xml', applied: false }, { type: 'text/cssx', applied: false },
    { type: '\u00a0text/css\u00a0', applied: false }, { type: '', applied: true }, { type: ' \t', applied: true },
  ];
  await page.goto('/');
  for (const [index, variant] of variants.entries()) {
    const marker = `样式类型边界${index}😀`;
    const attribute = variant.type === null ? '' : ` type="${variant.type.replaceAll('\t', '&#9;').replaceAll('\r', '&#13;')}"`;
    const source = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>样式类型边界</title>` +
      `<style>#type-hint { color: ${base}; }</style><link rel="stylesheet"${attribute} href="../Styles/book.css" /></head>` +
      `<body><h1 id="start">样式类型边界</h1><p id="batch-edit">${marker}</p><p id="type-hint">类型适用性。</p></body></html>`;
    const native = await page.evaluate(async ({ source, css }) => {
      const frame = document.createElement('iframe');
      const loaded = new Promise<void>(resolve => { frame.onload = () => resolve(); });
      frame.srcdoc = source.replace('../Styles/book.css', `data:text/css,${encodeURIComponent(css)}`);
      document.body.append(frame);
      try {
        await loaded;
        return frame.contentWindow!.getComputedStyle(frame.contentDocument!.querySelector('#type-hint')!).color;
      } finally { frame.remove(); }
    }, { source, css });
    // Explicitly blank type hints differ between native engines; preview retains its prior fallback.
    const blankWebkit = index >= 7 && browserName === 'webkit';
    expect(native).toBe(variant.applied && !blankWebkit ? styled : base);
    await book(page, await createFixture({ [paths.one]: source, [paths.css]: css }), marker);
    await expect(reading(page).locator('#type-hint')).toHaveCSS('color', variant.applied ? styled : base);
    expect(await backup(page)).toBe(source);
    await expect(page.locator('.modified')).toHaveCount(0);
  }
});

test('conditional EPUB CSS imports honor print media and later parent rules', async ({ page }) => {
  const marker = '条件导入原文😀';
  const screen = 'rgb(30, 40, 50)';
  const printed = 'rgb(85, 95, 105)';
  const parent = 'rgb(130, 140, 150)';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>条件导入</title>',
    `<style>#conditional-import { color: ${screen}; }</style>`,
    '<link rel="stylesheet" href="../Styles/book.css" />',
    '</head><body>',
    `<h1 id="start">条件导入</h1><p id="batch-edit">${marker}</p>`,
    '<p id="conditional-import">只在打印时应用导入样式。</p>',
    '<p id="import-source-order">后写的主样式优先。</p>',
    '</body></html>',
  ].join('\r\n');
  const css = `@import "parts/type.css" print;\r\n#import-source-order { color: ${parent}; }\r\n`;
  const fixture = await createFixture({
    [paths.one]: source,
    [paths.css]: css,
    [paths.importedCss]: `#conditional-import, #import-source-order { color: ${printed}; }`,
  });
  await page.goto('/');
  await page.emulateMedia({ media: 'screen' });
  await book(page, fixture, marker);
  const colors = () => reading(page).locator('#conditional-import, #import-source-order')
    .evaluateAll(elements => elements.map(element => getComputedStyle(element).color));
  await expect.poll(colors).toEqual([screen, parent]);
  await page.emulateMedia({ media: 'print' });
  await expect.poll(colors).toEqual([printed, parent]);
  await page.emulateMedia({ media: 'screen' });
  await expect.poll(colors).toEqual([screen, parent]);

  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  await ready(page);
  expect(await backup(page)).toBe(css);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB CSS media ranges retain comparison operators in the preview', async ({ page }) => {
  const marker = '媒体范围原文😀';
  const screen = 'rgb(31, 41, 51)';
  const importedPrint = 'rgb(72, 82, 92)';
  const rangePrint = 'rgb(113, 123, 133)';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>媒体范围</title><link rel="stylesheet" href="../Styles/book.css" /></head><body>',
    `<h1 id="start">媒体范围</h1><p id="batch-edit">${marker}</p>`,
    '<p id="import-range">导入的媒体范围。</p><p id="rule-range">主样式表中的媒体范围。</p>',
    '</body></html>',
  ].join('\r\n');
  const css = [
    '@import "parts/type.css" print and (width < 100000px);',
    `#import-range, #rule-range { color: ${screen}; }`,
    `@media print and (1px <= width <= 100000px) { #rule-range { color: ${rangePrint}; } }`,
    '',
  ].join('\r\n');
  const fixture = await createFixture({
    [paths.one]: source,
    [paths.css]: css,
    [paths.importedCss]: `#import-range { color: ${importedPrint} !important; }`,
  });
  await page.goto('/');
  await page.emulateMedia({ media: 'screen' });
  await book(page, fixture, marker);
  const colors = () => reading(page).locator('#import-range, #rule-range')
    .evaluateAll(elements => elements.map(element => getComputedStyle(element).color));
  await expect.poll(colors).toEqual([screen, screen]);
  await page.emulateMedia({ media: 'print' });
  await expect.poll(colors).toEqual([importedPrint, rangePrint]);
  await page.emulateMedia({ media: 'screen' });
  await expect.poll(colors).toEqual([screen, screen]);

  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  await ready(page);
  expect(await backup(page)).toBe(css);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB CSS import supports conditions combine with print media', async ({ page }) => {
  const marker = '功能条件导入原文😀';
  const base = 'rgb(32, 52, 72)';
  const imported = 'rgb(82, 102, 122)';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>功能条件导入</title><link rel="stylesheet" href="../Styles/book.css" /></head><body>',
    `<h1 id="start">功能条件导入</h1><p id="batch-edit">${marker}</p>`,
    '<p id="supports-print">功能条件成立时应用打印样式。</p>',
    '</body></html>',
  ].join('\r\n');
  const css = [
    '@import "parts/type.css" supports(display: grid) print;',
    '@import "parts/type.css" supports(display: imaginary-value);',
    `#supports-print { color: ${base}; }`,
    '',
  ].join('\r\n');
  const fixture = await createFixture({
    [paths.one]: source,
    [paths.css]: css,
    [paths.importedCss]: `#supports-print { color: ${imported} !important; }`,
  });
  await page.goto('/');
  await page.emulateMedia({ media: 'screen' });
  await book(page, fixture, marker);
  const target = reading(page).locator('#supports-print');
  await expect(target).toHaveCSS('color', base);
  await page.emulateMedia({ media: 'print' });
  await expect(target).toHaveCSS('color', imported);
  await page.emulateMedia({ media: 'screen' });
  await expect(target).toHaveCSS('color', base);

  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  await ready(page);
  expect(await backup(page)).toBe(css);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB CSS imports accept compound supports conditions', async ({ page }) => {
  const marker = '复合条件原文😀';
  const base = 'rgb(33, 53, 73)';
  const imported = 'rgb(83, 103, 123)';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>复合条件</title><link rel="stylesheet" href="../Styles/book.css" /></head><body>',
    `<h1 id="start">复合条件</h1><p id="batch-edit">${marker}</p>`,
    '<p id="compound-supports">多个条件成立时应用打印样式。</p>',
    '</body></html>',
  ].join('\r\n');
  const css = [
    '@import "parts/type.css" supports((display: grid) and selector(p)) print;',
    '@import "parts/type.css" supports(not (display: grid));',
    `#compound-supports { color: ${base}; }`,
    '',
  ].join('\r\n');
  const fixture = await createFixture({
    [paths.one]: source,
    [paths.css]: css,
    [paths.importedCss]: `#compound-supports { color: ${imported} !important; }`,
  });
  await page.goto('/');
  await page.emulateMedia({ media: 'screen' });
  await book(page, fixture, marker);
  const target = reading(page).locator('#compound-supports');
  await expect(target).toHaveCSS('color', base);
  await page.emulateMedia({ media: 'print' });
  await expect(target).toHaveCSS('color', imported);
  await page.emulateMedia({ media: 'screen' });
  await expect(target).toHaveCSS('color', base);

  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  await ready(page);
  expect(await backup(page)).toBe(css);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB CSS imports preserve named cascade layers', async ({ page }) => {
  const marker = '导入级联层原文😀';
  const imported = 'rgb(34, 54, 74)';
  const overrides = 'rgb(84, 104, 124)';
  const unlayered = 'rgb(134, 154, 174)';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>导入级联层</title><link rel="stylesheet" href="../Styles/book.css" /></head><body>',
    `<h1 id="start">导入级联层</h1><p id="batch-edit">${marker}</p>`,
    '<p id="layer-imported">导入的主题颜色。</p>',
    '<p id="layer-overridden" class="layer-override">后声明层的颜色。</p>',
    '<p id="layer-unlayered" class="layer-plain">未分层规则的颜色。</p>',
    '</body></html>',
  ].join('\r\n');
  const css = [
    '@layer book.theme, overrides;',
    '@import "parts/type.css" layer(book.theme);',
    `@layer overrides { .layer-override { color: ${overrides}; } }`,
    `.layer-plain { color: ${unlayered}; }`,
    '',
  ].join('\r\n');
  const fixture = await createFixture({
    [paths.one]: source,
    [paths.css]: css,
    [paths.importedCss]: `#layer-imported, #layer-overridden, #layer-unlayered { color: ${imported}; }`,
  });
  await page.goto('/');
  await book(page, fixture, marker);
  const colors = () => reading(page).locator('[id^="layer-"]')
    .evaluateAll(elements => elements.map(element => getComputedStyle(element).color));
  await expect.poll(colors).toEqual([imported, overrides, unlayered]);

  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  await ready(page);
  expect(await backup(page)).toBe(css);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('misplaced EPUB CSS imports stay inactive until their source order is corrected', async ({ page }) => {
  const marker = '导入位置原文😀';
  const base = 'rgb(36, 56, 76)';
  const imported = 'rgb(86, 106, 126)';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>导入位置</title><link rel="stylesheet" href="../Styles/book.css" /></head><body>',
    `<h1 id="start">导入位置</h1><p id="batch-edit">${marker}</p>`,
    '<p id="import-placement">核对导入顺序。</p>',
    '</body></html>',
  ].join('\n');
  const rule = `#import-placement { color: ${base}; }`;
  const css = [rule, '@import "parts/type.css";', '@import "parts/type.css" print;',
    '@media screen { @import "parts/type.css"; }', ''].join('\n');
  await page.goto('/');
  await page.emulateMedia({ media: 'screen' });
  await book(page, await createFixture({ [paths.one]: source, [paths.css]: css,
    [paths.importedCss]: `#import-placement { color: ${imported} !important; }` }), marker);
  const target = reading(page).locator('#import-placement');
  await expect(target).toHaveCSS('color', base);
  await page.emulateMedia({ media: 'print' });
  await expect(target).toHaveCSS('color', base);
  await page.emulateMedia({ media: 'screen' });

  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  await ready(page);
  expect(await backup(page)).toBe(css);
  const corrected = `@import "parts/type.css";\n${rule}\n`;
  await page.locator('.cm-content').focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(corrected);
  await expect(target).toHaveCSS('color', imported);
  await ready(page);
  expect(await backup(page)).toBe(corrected);
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(target).toHaveCSS('color', base);
  await ready(page);
  expect(await backup(page)).toBe(css);
});

test('EPUB container width ranges preserve inclusive and exclusive boundaries', async ({ page }) => {
  const marker = '容器范围原文😀';
  const base = 'rgb(37, 57, 77)';
  const narrow = 'rgb(87, 107, 127)';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>容器范围</title><link rel="stylesheet" href="../Styles/book.css" /></head><body>',
    `<h1 id="start">容器范围</h1><p id="batch-edit">${marker}</p>`,
    ...[80, 120, 160, 240].map(width => `<section class="range-container" style="width: ${width}px"><p class="range-colour">${width} 像素容器</p><p class="range-chain">区间文字。</p></section>`),
    '</body></html>',
  ].join('\r\n');
  const css = [
    '@import "parts/type.css";',
    '.range-container { container-type: inline-size; container-name: note; }',
    `.range-colour { color: ${base}; } .range-chain { font-weight: 400; }`,
    '@container note (80px <= width < 160px) { .range-chain { font-weight: 700; } }',
    '',
  ].join('\r\n');
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source, [paths.css]: css,
    [paths.importedCss]: `@container note (width < 160px) { .range-colour { color: ${narrow} !important; } }` }), marker);
  const frame = reading(page);
  await expect.poll(() => frame.locator('.range-colour').evaluateAll(elements => elements.map(element => getComputedStyle(element).color)))
    .toEqual([narrow, narrow, base, base]);
  await expect.poll(() => frame.locator('.range-chain').evaluateAll(elements => elements.map(element => getComputedStyle(element).fontWeight)))
    .toEqual(['700', '700', '400', '400']);
  expect(await backup(page)).toBe(source);
  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  await ready(page);
  expect(await backup(page)).toBe(css);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB CSS namespace URLs preserve qualified selectors without network requests', async ({ page }) => {
  const marker = '命名空间原文😀';
  const colour = 'rgb(38, 58, 78)';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>样式命名空间</title><link rel="stylesheet" href="../Styles/book.css" /></head><body>',
    `<h1 id="start">样式命名空间</h1><p id="batch-edit">${marker}</p>`,
    '<p class="namespace-url">URL 形式的命名空间。</p>',
    '<p class="namespace-string">字符串形式的命名空间。</p>',
    '</body></html>',
  ].join('\r\n');
  const css = [
    '@namespace book url("http://www.w3.org/1999/xhtml");',
    '@namespace quoted "http://www.w3.org/1999/xhtml";',
    `book|p.namespace-url, quoted|p.namespace-string { color: ${colour}; }`,
    'book|p.namespace-url { background-image: url("../Images/pixel.png"); }',
    '',
  ].join('\r\n');
  const namespaceRequests: string[] = [];
  page.on('request', request => {
    if (request.url().startsWith('http://www.w3.org/1999/xhtml')) namespaceRequests.push(request.url());
  });
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source, [paths.css]: css }), marker);
  const frame = reading(page);
  await expect(frame.locator('.namespace-url')).toHaveCSS('color', colour);
  await expect(frame.locator('.namespace-string')).toHaveCSS('color', colour);
  await expect(frame.locator('.namespace-url')).toHaveCSS('background-image', /^url\("?data:image\/png;base64,/);
  expect(await backup(page)).toBe(source);
  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  await ready(page);
  expect(await backup(page)).toBe(css);
  expect(namespaceRequests).toEqual([]);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB imported CSS keeps conflicting namespace prefixes local to each stylesheet', async ({ page }) => {
  const marker = '导入命名空间原文😀';
  const parentColour = 'rgb(39, 59, 79)', childColour = 'rgb(89, 109, 129)';
  const source = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">',
    '<head><title>导入作用域</title><link rel="stylesheet" href="../Styles/book.css" /></head><body>',
    `<h1 id="start">导入作用域</h1><p id="batch-edit">${marker}</p>`,
    '<p class="parent-scope">主表前缀。</p><p class="child-scope">子表前缀。</p>',
    '</body></html>',
  ].join('\r\n');
  const css = '@import "parts/type.css";\r\n@namespace book "http://www.w3.org/1999/xhtml";\r\n' +
    `book|p.parent-scope { color: ${parentColour}; }\r\n`;
  const child = '@namespace book url("urn:foreign");\r\n@namespace local url("http://www.w3.org/1999/xhtml");\r\n' +
    `local|p.child-scope { color: ${childColour}; background-image: url("../../Images/pixel.png"); }\r\n` +
    'book|p.child-scope { color: red !important; }\r\n';
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source, [paths.css]: css, [paths.importedCss]: child }), marker);
  const frame = reading(page);
  await expect(frame.locator('.parent-scope')).toHaveCSS('color', parentColour);
  await expect(frame.locator('.child-scope')).toHaveCSS('color', childColour);
  await expect(frame.locator('.child-scope')).toHaveCSS('background-image', /^url\("?data:image\/png;base64,/);
  expect(await backup(page)).toBe(source);
  for (const [path, original] of [[paths.css, css], [paths.importedCss, child]]) {
    await page.locator(`.book-files button[title="${path}"]`).click();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(path);
    await ready(page);
    expect(await backup(page)).toBe(original);
  }
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB default namespaces stay local across layered conditional imports', async ({ page }) => {
  const base = 'rgb(40, 60, 80)', imported = 'rgb(90, 110, 130)';
  await page.goto('/');
  for (const ownDefault of [true, false]) {
    const marker = `默认作用域${ownDefault}😀`;
    const source = [
      '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>默认作用域</title>',
      `<style>p { color: ${base}; }</style><link rel="stylesheet" href="../Styles/book.css" /></head><body>`,
      `<h1 id="start">默认作用域</h1><p id="batch-edit">${marker}</p>`,
      '<p class="parent-scope">主表规则。</p><p class="child-scope">子表规则。</p>',
      '</body></html>',
    ].join('\r\n');
    const css = '@import "parts/type.css" layer(book) supports((display: grid) and selector(p)) screen;\r\n' +
      (ownDefault ? '@namespace "urn:foreign";\r\np.parent-scope { color: red; }' : `p.parent-scope { color: ${base}; }`);
    const child = ownDefault ? `p.child-scope { color: ${imported} !important; }` :
      '@namespace "urn:foreign";\r\np.parent-scope { color: red !important; }\r\n' +
      `*|p.child-scope { color: ${imported} !important; }`;
    await page.emulateMedia({ media: 'screen' });
    await book(page, await createFixture({ [paths.one]: source, [paths.css]: css, [paths.importedCss]: child }), marker);
    await expect(reading(page).locator('.parent-scope')).toHaveCSS('color', base);
    await expect(reading(page).locator('.child-scope')).toHaveCSS('color', imported);
    await page.emulateMedia({ media: 'print' });
    await expect(reading(page).locator('.child-scope')).toHaveCSS('color', base);
    await page.emulateMedia({ media: 'screen' });
    await expect(reading(page).locator('.child-scope')).toHaveCSS('color', imported);
    expect(await backup(page)).toBe(source);
    await expect(page.locator('.modified')).toHaveCount(0);
  }
});

test('EPUB recursive namespace imports preserve earlier siblings and block untrusted stylesheet URLs', async ({ page }) => {
  const marker = '递归作用域原文😀', colour = 'rgb(41, 61, 81)';
  const source = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>递归作用域</title><link rel="stylesheet" href="../Styles/book.css" /></head>` +
    `<body><h1 id="start">递归作用域</h1><p id="batch-edit">${marker}</p><p class="sibling">普通子表。</p>` +
    '<p class="child">中间表。</p><p class="leaf">叶子表。</p></body></html>';
  const root = '@import "plain.css"; @import "parts/type.css"; .child { font-weight: 700; }';
  const child = '@import "../leaf.css" supports((display: grid) and selector(p)); .child { font-style: italic; }';
  const leaf = '@import "https://example.com/remote.css";' +
    '@import "data:text/css,.leaf%7Bcolor:red!important%7D";' +
    '@namespace "urn:foreign"; p.child { font-weight: 400 !important; }' +
    `*|p.leaf { color: ${colour}; background-image: url("https://example.com/remote.png"); }`;
  const zip = await JSZip.loadAsync(await createFixture({ [paths.one]: source, [paths.css]: root, [paths.importedCss]: child }));
  zip.file('OPS/Styles/plain.css', '.sibling { font-weight: 700; }');
  zip.file('OPS/Styles/leaf.css', leaf);
  const opf = await zip.file('OPS/book.opf')!.async('string');
  zip.file('OPS/book.opf', opf.replace('</manifest>',
    '<item id="plain" href="Styles/plain.css" media-type="text/css"/><item id="leaf" href="Styles/leaf.css" media-type="text/css"/></manifest>'));
  const external: string[] = [];
  page.on('request', request => { if (request.url().includes('example.com')) external.push(request.url()); });
  await page.goto('/');
  await book(page, await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }), marker);
  const frame = reading(page);
  await expect(frame.locator('.sibling')).toHaveCSS('font-weight', '700');
  await expect(frame.locator('.child')).toHaveCSS('font-weight', '700');
  await expect(frame.locator('.child')).toHaveCSS('font-style', 'italic');
  await expect(frame.locator('.leaf')).toHaveCSS('color', colour);
  await expect(frame.locator('script:not([data-preview-bridge])')).toHaveCount(0);
  expect(external).toEqual([]);
  expect(await backup(page)).toBe(source);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('EPUB image-set string candidates resolve in linked, imported, embedded and inline styles', async ({ page }, info) => {
  const marker = '候选图片原文😀';
  const source = [
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>候选图片</title>',
    '<style>.image-set-sample { width:64px; height:32px; background-size:32px 32px; }',
    '.embedded-set { background-image: image-set("../Images/pixel.png" type("image/png") 1x); }</style>',
    '<link rel="stylesheet" href="../Styles/book.css" /></head><body>',
    `<h1 id="start">候选图片</h1><p id="batch-edit">${marker}</p>`,
    '<section id="image-set-fixture">',
    ...['linked', 'imported', 'embedded', 'webkit', 'external'].map(name => `<div class="image-set-sample ${name}-set"></div>`),
    '<div class="image-set-sample inline-set" style="background-image:image-set(\'../Images/pixel.png\' 1x)"></div>',
    '</section></body></html>',
  ].join('\r\n');
  const css = '@import "parts/type.css";\r\n@namespace book "http://www.w3.org/1999/xhtml";\r\n' +
    '.linked-set { background-image: ImAgE-SeT("../Images/pixel.png" 1x, url("../Images/pixel.png") 2x); }\r\n' +
    '.webkit-set { background-image: -webkit-image-set("../Images/pixel.png" 1x); }\r\n' +
    '.external-set { background-image: image-set("https://example.com/pixel.png" 1x); }\r\n';
  const child = '.imported-set { background-image: image-set("../../Images/pixel.png" type("image/png") 1x); }\r\n';
  const external: string[] = [];
  page.on('request', request => { if (request.url().includes('example.com')) external.push(request.url()); });
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source, [paths.css]: css, [paths.importedCss]: child }), marker);
  for (const name of ['linked', 'imported', 'embedded', 'inline', 'webkit']) {
    await expect(reading(page).locator(`.${name}-set`)).toHaveCSS('background-image', /data:image\/png;base64,/);
  }
  await expect(reading(page).locator('.imported-set')).toHaveCSS('background-image', /image\/png/);
  await expect(reading(page).locator('.external-set')).toHaveCSS('background-image', /about:blank/);
  await reading(page).locator('#image-set-fixture').screenshot({ path: info.outputPath('image-set-preview.png') });
  expect(external).toEqual([]);
  expect(await backup(page)).toBe(source);
  for (const [path, original] of [[paths.css, css], [paths.importedCss, child]]) {
    await page.locator(`.book-files button[title="${path}"]`).click();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(path);
    await ready(page);
    expect(await backup(page)).toBe(original);
  }
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('escaped CSS imports cannot load untrusted data stylesheets through linked or embedded styles', async ({ page }) => {
  const marker = '转义导入保护原文😀', base = 'rgb(42, 62, 82)';
  const attack = (id: string) => `data:text/css,${encodeURIComponent(`#${id} { color: red !important; }`)}`;
  const embedded = String.raw`@\000069mport "${attack('embedded-guard')}";`;
  const source = [
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>转义导入</title>',
    `<style>${embedded} p { color: ${base}; }</style>`,
    '<link rel="stylesheet" href="../Styles/book.css" /></head><body>',
    `<h1 id="start">转义导入</h1><p id="batch-edit">${marker}</p>`,
    '<p id="linked-guard">链接样式。</p><p id="embedded-guard">内嵌样式。</p></body></html>',
  ].join('\r\n');
  const css = String.raw`@\69mport "${attack('linked-guard')}"; @im\port "https://example.com/remote.css";` + '\r\n#linked-guard { font-weight: 700; }\r\n';
  const requests: string[] = [];
  page.on('request', request => { if (request.url().includes('example.com')) requests.push(request.url()); });
  await page.goto('/');
  await book(page, await createFixture({ [paths.one]: source, [paths.css]: css }), marker);
  await expect(reading(page).locator('#linked-guard')).toHaveCSS('color', base);
  await expect(reading(page).locator('#embedded-guard')).toHaveCSS('color', base);
  await expect(reading(page).locator('#linked-guard')).toHaveCSS('font-weight', '700');
  expect(await backup(page)).toBe(source);
  await page.locator(`.book-files button[title="${paths.css}"]`).click();
  await expect(page.locator('.breadcrumbs strong')).toHaveText(paths.css);
  await ready(page);
  expect(await backup(page)).toBe(css);
  expect(requests).toEqual([]);
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('escaped CSS rule and function names retain local imports, namespace scope, media and image paths', async ({ page }) => {
  const marker = '转义样式原文😀', base = 'rgb(43, 63, 83)', imported = 'rgb(93, 113, 133)';
  const source = [
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>转义样式</title>',
    `<style>p { color: ${base}; }</style><link rel="stylesheet" href="../Styles/book.css" /></head><body>`,
    `<h1 id="start">转义样式</h1><p id="batch-edit">${marker}</p>`,
    '<p class="parent-escaped">主表前缀。</p><p class="child-escaped">子表前缀。</p>',
    String.raw`<p class="inline-escaped" style="background-image: u\72 l('../Images/pixel.png')">行内图片。</p>`,
    '</body></html>',
  ].join('\r\n');
  const css = String.raw`@\69mport "parts/type.css" la\79 er(book) s\75pports((display: grid) and sele\63 tor(p)) screen;` + '\r\n' +
    String.raw`@\6e amespace book u\72 l("http://www.w3.org/1999/xhtml");` + `\r\nbook|p.parent-escaped { color: ${base}; font-weight: 700; }\r\n`;
  const child = String.raw`@\6e amespace book "http://www.w3.org/1999/xhtml";` + '\r\n' +
    `book|p.child-escaped { color: ${imported} !important; background-image: ` + String.raw`image\2d set("../../Images/pixel.png" 1x); }` + '\r\n';
  await page.goto('/');
  await page.emulateMedia({ media: 'screen' });
  await book(page, await createFixture({ [paths.one]: source, [paths.css]: css, [paths.importedCss]: child }), marker);
  const frame = reading(page);
  await expect(frame.locator('.parent-escaped')).toHaveCSS('font-weight', '700');
  await expect(frame.locator('.child-escaped')).toHaveCSS('color', imported);
  await expect(frame.locator('.child-escaped')).toHaveCSS('background-image', /data:image\/png;base64,/);
  await expect(frame.locator('.inline-escaped')).toHaveCSS('background-image', /data:image\/png;base64,/);
  await page.emulateMedia({ media: 'print' });
  await expect(frame.locator('.child-escaped')).toHaveCSS('color', base);
  await page.emulateMedia({ media: 'screen' });
  await expect(frame.locator('.child-escaped')).toHaveCSS('color', imported);
  expect(await backup(page)).toBe(source);
  for (const [path, original] of [[paths.css, css], [paths.importedCss, child]]) {
    await page.locator(`.book-files button[title="${path}"]`).click();
    await expect(page.locator('.breadcrumbs strong')).toHaveText(path);
    await ready(page);
    expect(await backup(page)).toBe(original);
  }
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  await expect(page.getByRole('region', { name: '检查结果' })).toContainText('基础检查通过');
  await expect(page.locator('.modified')).toHaveCount(0);
});

test('CSS escaped less-than selectors retain matching styles through imports and safe HTML embedding', async ({ page }) => {
  const marker = '小于号样式原文😀', colour = 'rgb(44, 64, 84)';
  const embedded = String.raw`.embedded\<note { font-style: italic; }`;
  const source = [
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>小于号样式</title>',
    `<style>${embedded.replaceAll('<', '&lt;')}</style><link rel="stylesheet" href="../Styles/book.css" /></head><body>`,
    `<h1 id="start">小于号样式</h1><p id="batch-edit">${marker}</p>`,
    '<p class="chapter&lt;wide embedded&lt;note" id="chapter&lt;id">转义名称。</p>',
    '<p class="imported&lt;note">导入样式。</p><p id="string-probe">字符串内容。</p>',
    '</body></html>',
  ].join('\r\n');
  const child = String.raw`.imported\<note { font-weight: 700; }` + '\r\n';
  const rules = String.raw`.chapter\<wide { color: ${colour}; } #chapter\<id { letter-spacing: 2px; }` + '\r\n' +
    String.raw`#string-probe::before { content: "\\<note></style><script>bad</script>"; }` + '\r\n';
  await page.goto('/');
  for (const isolated of [false, true]) {
    const css = '@import "parts/type.css";\r\n' + (isolated ? '@namespace book "http://www.w3.org/1999/xhtml";\r\n' : '') + rules;
    await book(page, await createFixture({ [paths.one]: source.replace(marker, `${marker}${isolated}`), [paths.css]: css, [paths.importedCss]: child }), `${marker}${isolated}`);
    const target = reading(page).locator('[id="chapter<id"]');
    await expect(target).toHaveCSS('color', colour);
    await expect(target).toHaveCSS('letter-spacing', '2px');
    await expect(target).toHaveCSS('font-style', 'italic');
    await expect(reading(page).locator('[class="imported<note"]')).toHaveCSS('font-weight', '700');
    expect(await reading(page).locator('#string-probe').evaluate(element => getComputedStyle(element, '::before').content))
      .toBe('"\\\\<note></style><script>bad</script>"');
    await expect(reading(page).locator('script:not([data-preview-bridge])')).toHaveCount(0);
    expect(await backup(page)).toBe(source.replace(marker, `${marker}${isolated}`));
    for (const [path, original] of [[paths.css, css], [paths.importedCss, child]]) {
      await page.locator(`.book-files button[title="${path}"]`).click();
      await expect(page.locator('.breadcrumbs strong')).toHaveText(path);
      await ready(page);
      expect(await backup(page)).toBe(original);
    }
    await expect(page.locator('.modified')).toHaveCount(0);
  }
});

test('layer statements between CSS imports disable later imports until their order is corrected', async ({ page }) => {
  const marker = '层声明顺序原文😀', firstColour = 'rgb(45, 65, 85)', laterColour = 'rgb(95, 115, 135)';
  const source = [
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>层声明顺序</title>',
    '<link rel="stylesheet" href="../Styles/book.css" /></head><body>',
    `<h1 id="start">层声明顺序</h1><p id="batch-edit">${marker}</p>`,
    '<p id="layer-position">核对导入与层声明。</p></body></html>',
  ].join('\r\n');
  const first = `#layer-position { color: ${firstColour}; font-style: italic; }`;
  const later = `#layer-position { color: ${laterColour} !important; }`;
  const css = '@layer seed;\r\n@import "parts/type.css";\r\n@layer later;\r\n@import "later.css" layer(later) screen;\r\n';
  await page.goto('/');
  await page.emulateMedia({ media: 'screen' });
  // Native stylesheets provide a reference independent of the editor's import expansion.
  const native = await page.evaluate(async ({ css, first, later }) => {
    const frame = document.createElement('iframe');
    const loaded = new Promise<void>(resolve => { frame.onload = () => resolve(); });
    const nativeCss = css.replace('parts/type.css', `data:text/css,${encodeURIComponent(first)}`)
      .replace('later.css', `data:text/css,${encodeURIComponent(later)}`);
    frame.srcdoc = `<style>${nativeCss}</style><p id="layer-position">native</p>`;
    document.body.append(frame);
    try {
      await loaded;
      const style = frame.contentWindow!.getComputedStyle(frame.contentDocument!.querySelector('#layer-position')!);
      return { colour: style.color, fontStyle: style.fontStyle };
    } finally { frame.remove(); }
  }, { css, first, later });
  expect(native).toEqual({ colour: firstColour, fontStyle: 'italic' });
  const zip = await JSZip.loadAsync(await createFixture({ [paths.one]: source, [paths.css]: css, [paths.importedCss]: first }));
  zip.file('OPS/Styles/later.css', later);
  const opf = await zip.file('OPS/book.opf')!.async('string');
  zip.file('OPS/book.opf', opf.replace('</manifest>', '<item id="later" href="Styles/later.css" media-type="text/css"/></manifest>'));
  await book(page, await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }), marker);
  const target = reading(page).locator('#layer-position');
  await expect(target).toHaveCSS('color', firstColour);
  await expect(target).toHaveCSS('font-style', 'italic');
  expect(await backup(page)).toBe(source);
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  const results = page.getByRole('region', { name: '检查结果' });
  await expect(results).toContainText('CSS @import 位置无效');
  await results.getByRole('button', { name: `打开检查文件 ${paths.css}`, exact: true }).click();
  await ready(page);
  expect(await backup(page)).toBe(css);
  // Use explicit LF for synthetic typing; Firefox normalizes injected CRLF.
  const corrected = '@layer seed;\n@layer later;\n@import "parts/type.css";\n@import "later.css" layer(later) screen;\n';
  await page.locator('.cm-content').focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(corrected);
  await expect(target).toHaveCSS('color', laterColour);
  await ready(page);
  expect(await backup(page)).toBe(corrected);
  await page.getByRole('button', { name: '检查书籍', exact: true }).click();
  await expect(results).toContainText('基础检查通过');
  await page.getByRole('button', { name: '关闭检查', exact: true }).click();
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await expect(target).toHaveCSS('color', firstColour);
  await ready(page);
  expect(await backup(page)).toBe(css);
});

test('removing restricted CSS imports does not reactivate layer-blocked namespace declarations', async ({ page }) => {
  const base = 'rgb(46, 66, 86)', accent = 'rgb(96, 116, 136)';
  await page.goto('/');
  for (const named of [true, false]) {
    const marker = `命名空间位置${named}😀`;
    const source = [
      '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>命名空间位置</title>',
      `<style>#namespace-position { color: ${base}; }</style><link rel="stylesheet" href="../Styles/book.css" /></head><body>`,
      `<h1 id="start">命名空间位置</h1><p id="batch-edit">${marker}</p>`,
      '<p id="namespace-position">核对声明的位置。</p></body></html>',
    ].join('\r\n');
    const declaration = named ? '@namespace book url("http://www.w3.org/1999/xhtml");' : '@namespace "urn:foreign";';
    const rule = `${named ? 'book|' : ''}p#namespace-position { color: ${accent}; }`;
    const css = `@import "data:text/css,";\r\n@layer blocker;\r\n${declaration}\r\n${rule}\r\n`;
    const nativeColour = await page.evaluate(async ({ css, base }) => {
      const frame = document.createElement('iframe');
      const loaded = new Promise<void>(resolve => { frame.onload = () => resolve(); });
      frame.srcdoc = `<style>#namespace-position {color:${base}}</style><style>${css}</style><p id="namespace-position">native</p>`;
      document.body.append(frame);
      try {
        await loaded;
        return frame.contentWindow!.getComputedStyle(frame.contentDocument!.querySelector('#namespace-position')!).color;
      } finally { frame.remove(); }
    }, { css, base });
    const expected = named ? base : accent;
    expect(nativeColour).toBe(expected);
    await book(page, await createFixture({ [paths.one]: source, [paths.css]: css }), marker);
    const target = reading(page).locator('#namespace-position');
    await expect(target).toHaveCSS('color', expected);
    expect(await backup(page)).toBe(source);
    await page.getByRole('button', { name: '检查书籍', exact: true }).click();
    const results = page.getByRole('region', { name: '检查结果' });
    await expect(results).toContainText('CSS @namespace 位置无效');
    await results.getByRole('paragraph').filter({ hasText: 'CSS @namespace 位置无效' })
      .getByRole('button', { name: `打开检查文件 ${paths.css}`, exact: true }).click();
    await ready(page);
    expect(await backup(page)).toBe(css);
    const corrected = `@layer blocker;\n@import "data:text/css,";\n${declaration}\n${rule}\n`;
    await page.locator('.cm-content').focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText(corrected);
    await expect(target).toHaveCSS('color', named ? accent : base);
    await ready(page);
    expect(await backup(page)).toBe(corrected);
    await page.getByRole('button', { name: '检查书籍', exact: true }).click();
    await expect(results).not.toContainText('CSS @namespace 位置无效');
    await expect(results).toContainText('预览不加载外部样式资源：data:text/css,');
    await page.getByRole('button', { name: '关闭检查', exact: true }).click();
    await page.getByRole('button', { name: '撤销', exact: true }).click();
    await expect(target).toHaveCSS('color', expected);
    await ready(page);
    expect(await backup(page)).toBe(css);
    await page.locator(`.book-files button[title="${paths.one}"]`).click();
    await bookCurrent(page, marker);
  }
});

test('empty CSS import and layer statements do not suppress later valid imports', async ({ page }) => {
  const base = 'rgb(47, 67, 87)', imported = 'rgb(97, 117, 137)';
  const child = `#empty-rule-position { color: ${imported} !important; font-weight: 700; }`;
  const variants = [
    { name: 'empty-import', css: '@import;\r\n@layer book;\r\n@import "parts/type.css" layer(book) screen;\r\n',
      replace: ['@import;', '@import "parts/type.css" supports(not (display: grid));'] },
    { name: 'empty-layer', css: '@import "parts/type.css" supports(not (display: grid));\r\n@layer;\r\n@import "parts/type.css" layer(book) screen;\r\n',
      replace: ['@layer;', '@layer book;'] },
  ];
  await page.goto('/');
  await page.emulateMedia({ media: 'screen' });
  for (const variant of variants) {
    const marker = `空样式规则${variant.name}😀`, css = variant.css;
    const source = [
      '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>空样式规则</title>',
      `<style>#empty-rule-position { color: ${base}; }</style><link rel="stylesheet" href="../Styles/book.css" /></head><body>`,
      `<h1 id="start">空样式规则</h1><p id="batch-edit">${marker}</p>`,
      '<p id="empty-rule-position">后续合法导入。</p></body></html>',
    ].join('\r\n');
    const nativeColour = await page.evaluate(async ({ css, child, base }) => {
      const frame = document.createElement('iframe');
      const loaded = new Promise<void>(resolve => { frame.onload = () => resolve(); });
      const nativeCss = css.replaceAll('parts/type.css', `data:text/css,${encodeURIComponent(child)}`);
      frame.srcdoc = `<style>#empty-rule-position {color:${base}}</style><style>${nativeCss}</style><p id="empty-rule-position">native</p>`;
      document.body.append(frame);
      try {
        await loaded;
        return frame.contentWindow!.getComputedStyle(frame.contentDocument!.querySelector('#empty-rule-position')!).color;
      } finally { frame.remove(); }
    }, { css, child, base });
    expect(nativeColour).toBe(imported);
    await book(page, await createFixture({ [paths.one]: source, [paths.css]: css, [paths.importedCss]: child }), marker);
    const target = reading(page).locator('#empty-rule-position');
    await expect(target).toHaveCSS('color', imported);
    await expect(target).toHaveCSS('font-weight', '700');
    expect(await backup(page)).toBe(source);
    await page.getByRole('button', { name: '检查书籍', exact: true }).click();
    const results = page.getByRole('region', { name: '检查结果' });
    await expect(results).toContainText('基础检查通过');
    await page.getByRole('button', { name: '关闭检查', exact: true }).click();
    await page.locator(`.book-files button[title="${paths.css}"]`).click();
    await ready(page);
    expect(await backup(page)).toBe(css);
    const changed = css.replace(variant.replace[0], variant.replace[1]).replaceAll('\r\n', '\n');
    await page.locator('.cm-content').focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText(changed);
    await expect(target).toHaveCSS('color', base);
    await ready(page);
    expect(await backup(page)).toBe(changed);
    await page.getByRole('button', { name: '检查书籍', exact: true }).click();
    await expect(results).toContainText('CSS @import 位置无效');
    await page.getByRole('button', { name: '关闭检查', exact: true }).click();
    await page.getByRole('button', { name: '撤销', exact: true }).click();
    await expect(target).toHaveCSS('color', imported);
    await ready(page);
    expect(await backup(page)).toBe(css);
    await page.locator(`.book-files button[title="${paths.one}"]`).click();
    await bookCurrent(page, marker);
  }
});
