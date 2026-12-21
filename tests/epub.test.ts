import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { bookText, checkBook, exportEpub, importEpub, updateBookText } from '../src/core/epub';
import { resolveBookReference } from '../src/core/paths';
import { readNavigation } from '../src/core/navigation';
import { inspectZip, ZIP_LIMITS } from '../src/core/zip';
import { budgetPreviewResources, createBookResources, MAX_PREVIEW_RESOURCE_CHARACTERS, previewCss } from '../src/core/resources';
import { chapterOne, createFixture, navigation, paths } from './fixtures/book';

describe('EPUB project and round trip', () => {
  it('finds a nested OPF and follows spine rather than ZIP or manifest order', async () => {
    const book = await importEpub(await createFixture(), 'test.epub');
    expect(book.title).toBe('页间示例');
    expect(book.packagePath).toBe('OPS/book.opf');
    expect(book.spine.map(item => item.path)).toEqual([paths.one, paths.two]);
    expect(checkBook(book)).toEqual([]);
  });

  it('collapses ASCII whitespace in the primary display title and preserves the OPF source', async () => {
    const packagePath = 'OPS/book.opf';
    const fixture = await JSZip.loadAsync(await createFixture());
    const opf = (await fixture.file(packagePath)!.async('string')).replace(
      '<dc:title>页间示例</dc:title>',
      '<dc:title>\n  &#160;The\t  Illustrated\r\n Atlas&#160;  \n</dc:title><dc:title>Other title</dc:title>',
    );
    const book = await importEpub(await createFixture({ [packagePath]: opf }), 'test.epub');
    expect(book.title).toBe('\u00a0The Illustrated Atlas\u00a0');
    const exported = await JSZip.loadAsync(await exportEpub(book));
    expect(await exported.file(packagePath)!.async('uint8array')).toEqual(new TextEncoder().encode(opf));
  });

  it('preserves every unchanged decompressed entry and writes mimetype first/uncompressed', async () => {
    const book = await importEpub(await createFixture(), 'test.epub');
    const bytes = await exportEpub(book);
    const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(header.getUint32(0, true)).toBe(0x04034b50);
    expect(header.getUint16(8, true)).toBe(0);
    expect(new TextDecoder().decode(bytes.subarray(30, 38))).toBe('mimetype');
    const exported = await JSZip.loadAsync(bytes);
    for (const [path, original] of book.originalEntries) expect(await exported.file(path)!.async('uint8array')).toEqual(original);
    expect((await importEpub(bytes, 'again.epub')).spine.map(item => item.path)).toEqual([paths.one, paths.two]);
  });

  it('applies only changed content and drops changes reverted to the original', async () => {
    const original = await importEpub(await createFixture(), 'test.epub');
    const edited = updateBookText(original, paths.one, chapterOne.replace('原始文字', '新的文字'));
    expect(original.changes.size).toBe(0);
    const exported = await JSZip.loadAsync(await exportEpub(edited));
    expect(await exported.file(paths.one)!.async('string')).toContain('新的文字');
    for (const [path, bytes] of original.originalEntries) {
      if (path !== paths.one) expect(await exported.file(path)!.async('uint8array')).toEqual(bytes);
    }
    expect(updateBookText(edited, paths.one, chapterOne).changes.size).toBe(0);
  });

  it('blocks export for invalid edited XHTML, missing references and missing anchor ids', async () => {
    const original = await importEpub(await createFixture(), 'test.epub');
    for (const value of [chapterOne.replace('</body>', ''), chapterOne.replace('../Images/pixel.png', '../Images/missing.png'), chapterOne.replace('id="start"', 'id="different"')]) {
      const book = updateBookText(original, paths.one, value);
      expect(checkBook(book).some(issue => issue.level === 'error')).toBe(true);
      await expect(exportEpub(book)).rejects.toThrow('导出被阻止');
    }
  });

  it('checks missing CSS dependencies before export', async () => {
    const book = await importEpub(await createFixture(), 'test.epub');
    const edited = updateBookText(book, paths.css, 'p { background: url("../Images/absent.png"); }');
    await expect(exportEpub(edited)).rejects.toThrow('导出被阻止');
  });

  it('reports a mixed-case external stylesheet relation without matching part of a token', async () => {
    const chapter = chapterOne.replace('rel="stylesheet" href="../Styles/book.css"', 'rel="StyleSheet" href="https://example.com/style.css"');
    const book = await importEpub(await createFixture({ [paths.one]: chapter }), 'external-style.epub');
    expect(checkBook(book)).toEqual([{ level: 'warning', path: paths.one, message: '外部样式不会在预览中加载，导出保留原链接。' }]);
    expect(checkBook(updateBookText(book, paths.one, chapter.replace('StyleSheet', 'notstylesheet')))).toEqual([]);
  });

  it('checks inline CSS references, duplicate ids and changed encoding declarations', async () => {
    const book = await importEpub(await createFixture(), 'test.epub');
    for (const text of [chapterOne.replace('<body>', '<body style="background:url(../missing.png)">'),
      chapterOne.replace('<body>', '<body><style>p { background:url(../missing.png); }</style>'),
      chapterOne.replace('<body>', '<body><p id="start">重复 id</p>')]) {
      await expect(exportEpub(updateBookText(book, paths.one, text))).rejects.toThrow('导出被阻止');
    }
    await expect(exportEpub(updateBookText(book, paths.css, '@charset "UTF-16"; p { color: red; }'))).rejects.toThrow('UTF-8');
    expect(() => updateBookText(book, book.packagePath, '<package/>')).toThrow('当前仅允许编辑');
  });

  it('preserves BOM bytes when unchanged or reverted', async () => {
    const original = new TextEncoder().encode('\uFEFF' + chapterOne);
    const book = await importEpub(await createFixture({ [paths.one]: original }), 'bom.epub');
    const edited = updateBookText(book, paths.one, bookText(book, paths.one).replace('原始文字', '新文字'));
    const reverted = updateBookText(edited, paths.one, bookText(book, paths.one));
    expect(reverted.changes.size).toBe(0);
    const zip = await JSZip.loadAsync(await exportEpub(reverted));
    expect(await zip.file(paths.one)!.async('uint8array')).toEqual(original);
  });

  it('bounds repeated CSS import expansion without changing original resources', async () => {
    const book = await importEpub(await createFixture(), 'test.epub');
    const repeated = updateBookText(book, paths.css, '@import "parts/type.css";'.repeat(65));
    const resources = createBookResources(book);
    try { expect(() => previewCss(repeated, paths.css, resources)).toThrow('安全限制'); }
    finally { resources.dispose(); }
    expect(book.changes.size).toBe(0);
  });

  it('rewrites local CSS imports and URLs without leaking preview URLs into the book', async () => {
    const book = await importEpub(await createFixture(), 'test.epub');
    const resources = createBookResources(book);
    try {
      const css = previewCss(book, paths.css, resources);
      expect(css).toContain('font-size:18px');
      expect(css).toContain('data:image/png;base64,');
      expect(css).not.toContain('@import');
      expect(bookText(book, paths.css)).not.toContain('data:image/png;base64,');
      const external = updateBookText(book, paths.css, '@import "https://example.com/remote.css"; p { background: url("https://example.com/image.png"); }');
      expect(previewCss(external, paths.css, resources)).not.toContain('example.com');
    } finally { resources.dispose(); }
  });

  it('creates owned data URLs from supported book bytes only and releases them on dispose', async () => {
    const book = await importEpub(await createFixture(), 'test.epub');
    const resources = createBookResources(book);
    const url = resources.url(paths.one, '../Images/pixel.png')!;
    expect(url).toMatch(/^data:image\/png;base64,/);
    expect(new Uint8Array(Buffer.from(url.split(',')[1], 'base64'))).toEqual(book.originalEntries.get(paths.image));
    expect(resources.owns(url)).toBe(true);
    expect(resources.url(paths.one, url)).toBeNull();
    expect(resources.url(paths.one, 'https://example.com/pixel.png')).toBeNull();
    expect(resources.owns('data:image/svg+xml,<svg/>')).toBe(false);
    resources.dispose(); expect(resources.owns(url)).toBe(false);
  });

  it('bounds repeated resource expansion per preview, including already rewritten CSS URLs', async () => {
    const book = await importEpub(await createFixture(), 'test.epub');
    const resources = createBookResources(book), url = resources.url(paths.one, '../Images/pixel.png')!;
    const bounded = budgetPreviewResources(resources, url.length * 2);
    expect(bounded.url(paths.one, '../Images/pixel.png')).toBe(url);
    expect(bounded.owns(url)).toBe(true);
    expect(() => bounded.url(paths.one, '../Images/pixel.png')).toThrow('预览资源展开');
    expect(() => previewCss(book, paths.css, budgetPreviewResources(resources, url.length - 1))).toThrow('预览资源展开');
    expect(budgetPreviewResources(resources, url.length).url(paths.one, '../Images/pixel.png')).toBe(url);
    expect(book.changes.size).toBe(0); resources.dispose();
  });

  it('rejects an oversized single resource before building its base64 representation', async () => {
    const book = await importEpub(await createFixture(), 'test.epub');
    const entries = new Map(book.originalEntries);
    entries.set(paths.image, new Uint8Array(MAX_PREVIEW_RESOURCE_CHARACTERS / 4 * 3));
    const resources = createBookResources({ ...book, originalEntries: entries });
    expect(() => resources.url(paths.one, '../Images/pixel.png')).toThrow('单个预览资源');
    expect(book.changes.size).toBe(0); resources.dispose();
  });

  it('rejects EPUB 2, fixed layout and encrypted resources without changing other projects', async () => {
    const base = await JSZip.loadAsync(await createFixture());
    const opf = await base.file('OPS/book.opf')!.async('string');
    await expect(importEpub(await createFixture({ 'OPS/book.opf': opf.replace('version="3.0"', 'version="2.0"') }), 'v2.epub'))
      .rejects.toThrow('EPUB 包文件 OPS/book.opf 声明了 EPUB 2。仅支持 EPUB 3。');
    await expect(importEpub(await createFixture({ 'OPS/book.opf': opf.replace('</metadata>', '<meta property="rendition:layout">pre-paginated</meta></metadata>') }), 'fixed.epub')).rejects.toThrow('固定版式');
    await expect(importEpub(await createFixture({ 'META-INF/encryption.xml': '<encryption/>' }), 'locked.epub')).rejects.toThrow('加密');
  });

  it('round-trips a fixed-layout package default overridden by every spine item', async () => {
    const packagePath = 'OPS/book.opf';
    const fixture = await JSZip.loadAsync(await createFixture());
    const opf = (await fixture.file(packagePath)!.async('string'))
      .replace('</metadata>', '<meta property="rendition:layout">pre-paginated</meta></metadata>')
      .replace(/<itemref idref="(one|two)"\/>/g, '<itemref idref="$1" properties="rendition:layout-reflowable"/>');
    const book = await importEpub(await createFixture({ [packagePath]: opf }), 'reflowable-overrides.epub');
    expect(book.spine.map(item => item.path)).toEqual([paths.one, paths.two]);
    const exported = await exportEpub(book);
    const zip = await JSZip.loadAsync(exported);
    expect(await zip.file(packagePath)!.async('uint8array')).toEqual(new TextEncoder().encode(opf));
    expect((await importEpub(exported, 'again.epub')).spine).toEqual(book.spine);
  });

  it('rejects a spine item that still inherits the fixed-layout package default', async () => {
    const packagePath = 'OPS/book.opf';
    const fixture = await JSZip.loadAsync(await createFixture());
    const opf = (await fixture.file(packagePath)!.async('string'))
      .replace('</metadata>', '<meta property="rendition:layout">pre-paginated</meta></metadata>')
      .replace('<itemref idref="one"/>', '<itemref idref="one" properties="rendition:layout-reflowable"/>');
    await expect(importEpub(await createFixture({ [packagePath]: opf }), 'mixed-layout.epub'))
      .rejects.toThrow(`EPUB 包文件 ${packagePath} 的阅读顺序第 2 项引用了固定版式章节 ${paths.two}。目前仅支持可重排章节。`);
  });

  it('rejects missing navigation and chapter resources', async () => {
    await expect(importEpub(await createFixture({ [paths.nav]: null }), 'no-nav.epub'))
      .rejects.toThrow(`EPUB 包文件 OPS/book.opf 声明的导航文件 ${paths.nav} 在 EPUB 中不存在。`);
    await expect(importEpub(await createFixture({ [paths.one]: null }), 'no-chapter.epub'))
      .rejects.toThrow(`EPUB 包文件 OPS/book.opf 的阅读顺序第 1 项缺少章节文件 ${paths.one}。`);
  });

  it.each([
    ['<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml"/>',
      '的 manifest 缺少 properties="nav" 的导航条目。'],
    ['<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="extra-nav" href="extra-nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
      '的 manifest 声明了 2 个导航条目，例如 OPS/nav.xhtml 和 OPS/extra-nav.xhtml。仅支持一个 XHTML 导航文件。'],
    ['<item id="nav" href="nav.xhtml" media-type="text/css" properties="nav"/>',
      `声明的导航文件 ${paths.nav} 的 media-type 必须为 application/xhtml+xml。`],
  ])('identifies invalid EPUB navigation declarations: %s', async (item, detail) => {
    const fixture = await JSZip.loadAsync(await createFixture());
    const opf = await fixture.file('OPS/book.opf')!.async('string');
    const bytes = await createFixture({ 'OPS/book.opf': opf.replace(/<item id="nav"[^>]+\/>/, item) });
    await expect(importEpub(bytes, 'invalid-navigation.epub')).rejects.toThrow(`EPUB 包文件 OPS/book.opf ${detail}`);
  });

  it.each([
    { problem: 'malformed XHTML', source: navigation.replace('</html>', ''), detail: 'unclosed tag: html' },
    { problem: 'no table of contents', source: navigation.replace('epub:type="toc"', 'epub:type="landmarks"'), detail: '需要一个 epub:type="toc" 目录' },
  ])('keeps editable EPUB navigation source with $problem', async ({ source, detail }) => {
    const book = await importEpub(await createFixture({ [paths.nav]: source }), 'editable-navigation.epub');
    expect(book.navigationPath).toBe(paths.nav);
    expect(bookText(book, paths.nav)).toBe(source);
    expect(readNavigation(book).error).toContain(detail);
  });

  it.each([
    ['<itemref/>', '缺少 idref。'],
    ['<itemref idref="missing"/>', '引用的 idref “missing” 在 manifest 中不存在。'],
    ['<itemref idref="css"/>', `引用 ${paths.css}，需要 XHTML 章节。`],
    ['<itemref idref="two" properties="rendition:layout-pre-paginated"/>', `引用了固定版式章节 ${paths.two}。目前仅支持可重排章节。`],
  ])('reports the package and reading-order position for %s', async (itemref, detail) => {
    const fixture = await JSZip.loadAsync(await createFixture());
    const opf = await fixture.file('OPS/book.opf')!.async('string');
    const bytes = await createFixture({ 'OPS/book.opf': opf.replace('<itemref idref="two"/>', itemref) });
    await expect(importEpub(bytes, 'invalid-reading-order.epub')).rejects.toThrow(`EPUB 包文件 OPS/book.opf 的阅读顺序第 2 项${detail}`);
  });

  it('identifies both spine positions when a non-linear entry repeats a chapter', async () => {
    const packagePath = 'OPS/book.opf';
    const fixture = await JSZip.loadAsync(await createFixture());
    const opf = await fixture.file(packagePath)!.async('string');
    const bytes = await createFixture({
      [packagePath]: opf.replace('</spine>', '<itemref id="appendix-ref" idref="one" linear="no"/></spine>'),
    });
    await expect(importEpub(bytes, 'duplicate-spine.epub'))
      .rejects.toThrow(`EPUB 包文件 ${packagePath} 的阅读顺序第 1 项和第 3 项引用了相同的 idref “one”。`);
  });

  it('keeps case-distinct spine references and a unique non-linear entry', async () => {
    const packagePath = 'OPS/book.opf';
    const fixture = await JSZip.loadAsync(await createFixture());
    const opf = (await fixture.file(packagePath)!.async('string'))
      .replace('<item id="two"', '<item id="ONE"')
      .replace('<itemref idref="two"/>', '<itemref idref="ONE" linear="no"/>');
    const book = await importEpub(await createFixture({ [packagePath]: opf }), 'case-distinct-spine.epub');
    expect(book.spine.map(({ id, path, linear }) => ({ id, path, linear }))).toEqual([
      { id: 'one', path: paths.one, linear: true },
      { id: 'ONE', path: paths.two, linear: false },
    ]);
  });

  it.each([
    ['<item href="Images/pixel.png" media-type="image/png"/>', '缺少 id。'],
    ['<item id="img" media-type="image/png"/>', '缺少 href。'],
    ['<item id="img" href="Images/pixel.png"/>', '缺少 media-type。'],
    ['<item id="img" href="https://example.com/pixel.png" media-type="image/png"/>', '的 href 指向书外资源。'],
    ['<item id="img" href="Images/%zz.png" media-type="image/png"/>', '的 href 路径或编码无效。'],
    ['<item id="img" href="Images/pixel.png#part" media-type="image/png"/>', '的 href 含有不支持的片段。'],
  ])('identifies the invalid EPUB manifest entry: %s', async (replacement, detail) => {
    const fixture = await JSZip.loadAsync(await createFixture());
    const opf = await fixture.file('OPS/book.opf')!.async('string');
    const bytes = await createFixture({ 'OPS/book.opf': opf.replace(/<item id="img"[^>]+\/>/, replacement) });
    await expect(importEpub(bytes, 'invalid-manifest.epub')).rejects.toThrow(`EPUB 包文件 OPS/book.opf 的 manifest 第 6 项${detail}`);
  });

  it.each([
    ['<item id="one" href="Styles/other.css" media-type="text/css"/>', '第 2 项和第 7 项使用了相同的 id “one”。'],
    ['<item id="alias" href="./Text/%6Fne.xhtml" media-type="application/xhtml+xml"/>', `第 2 项和第 7 项使用了相同的书内路径 “${paths.one}”。`],
    ['<item id="alias" href="./Text/%6Fne.xhtml" media-type="application/xhtml+xml"/><item id="one" href="Styles/other.css" media-type="text/css"/>',
      '第 2 项和第 8 项使用了相同的 id “one”。'],
  ])('identifies both entries in EPUB manifest collisions: %s', async (items, detail) => {
    const fixture = await JSZip.loadAsync(await createFixture());
    const opf = await fixture.file('OPS/book.opf')!.async('string');
    await expect(importEpub(await createFixture({ 'OPS/book.opf': opf.replace('</manifest>', items + '</manifest>') }), 'duplicate-manifest.epub'))
      .rejects.toThrow(`EPUB 包文件 OPS/book.opf 的 manifest ${detail}`);
  });

  it('checks all EPUB manifest entries for valid attributes before checking for duplicates', async () => {
    const fixture = await JSZip.loadAsync(await createFixture());
    const opf = await fixture.file('OPS/book.opf')!.async('string');
    const items = '<item id="one" href="Styles/other.css" media-type="text/css"/><item id="incomplete"/>';
    await expect(importEpub(await createFixture({ 'OPS/book.opf': opf.replace('</manifest>', items + '</manifest>') }), 'invalid-manifest.epub'))
      .rejects.toThrow('EPUB 包文件 OPS/book.opf 的 manifest 第 8 项缺少 href。');
  });

  it('keeps case-distinct EPUB manifest ids and paths separate', async () => {
    const fixture = await JSZip.loadAsync(await createFixture());
    const opf = await fixture.file('OPS/book.opf')!.async('string');
    const bytes = await createFixture({
      'OPS/book.opf': opf.replace('</manifest>', '<item id="ONE" href="Styles/BOOK.css" media-type="text/css"/></manifest>'),
      'OPS/Styles/BOOK.css': 'p { color: teal; }',
    });
    const book = await importEpub(bytes, 'case-distinct.epub');
    expect(book.manifest.find(item => item.id === 'one')?.path).toBe(paths.one);
    expect(book.manifest.find(item => item.id === 'ONE')?.path).toBe('OPS/Styles/BOOK.css');
    expect(book.originalEntries.has(paths.css)).toBe(true);
    expect(bookText(book, 'OPS/Styles/BOOK.css')).toBe('p { color: teal; }');
  });

  it.each(['META-INF/container.xml', 'OPS/book.opf'])('reports the metadata path when %s has invalid UTF-8', async path => {
    const bytes = await createFixture({ [path]: new Uint8Array([0xff]) });
    await expect(importEpub(bytes, 'bad-encoding.epub')).rejects.toThrow(`EPUB 文件 ${path} 不是有效的 UTF-8。`);
  });

  it.each(['META-INF/container.xml', 'OPS/book.opf'])('reports the metadata path and parser detail when %s has malformed XML', async path => {
    const bytes = await createFixture({ [path]: '<unclosed>' });
    await expect(importEpub(bytes, 'bad-metadata.epub')).rejects.toThrow(`EPUB 无法解析 ${path}：1:10: unclosed tag: unclosed`);
  });

  it.each([paths.one, paths.two, paths.css])('reports the book path when reading or comparing invalid UTF-8 in %s', async path => {
    const book = await importEpub(await createFixture({ [path]: new Uint8Array([0xff]) }), 'bad-book-text.epub');
    const message = `EPUB 文件 ${path} 不是有效的 UTF-8。`;
    expect(() => bookText(book, path)).toThrow(message);
    expect(() => updateBookText(book, path, '可用的新文字')).toThrow(message);
    expect(book.changes.size).toBe(0);
  });

  it.each([
    ['<container xmlns="urn:example:container"/>', '根节点必须是容器命名空间下的 container'],
    ['<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles/></container>', '缺少 rootfile 节点'],
    ['<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile/><rootfile/></rootfiles></container>', '声明了多个 rootfile'],
  ])('reports invalid container structure: %s', async (xml, detail) => {
    await expect(importEpub(await createFixture({ 'META-INF/container.xml': xml }), 'bad-container.epub'))
      .rejects.toThrow(`EPUB 容器 META-INF/container.xml ${detail}`);
  });

  it.each([
    ['full-path="OPS/book.opf"', '缺少 media-type。'],
    ['media-type="application/xml" full-path="OPS/book.opf"', '的 media-type 必须为 application/oebps-package+xml。'],
    ['media-type="application/oebps-package+xml"', '缺少 full-path。'],
    ['media-type="application/oebps-package+xml" full-path="OPS/%zz.opf"', '的 full-path 路径或编码无效。'],
    ['media-type="application/oebps-package+xml" full-path="./OPS/book.opf"', '的 full-path 必须是 EPUB 内的规范 OPF 路径。'],
    ['media-type="application/oebps-package+xml" full-path="OPS/missing.opf"', '指向的 OPF 文件 OPS/missing.opf 在 EPUB 中不存在。'],
  ])('identifies invalid EPUB rootfile attributes and targets: %s', async (attributes, detail) => {
    const xml = `<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile ${attributes}/></rootfiles></container>`;
    await expect(importEpub(await createFixture({ 'META-INF/container.xml': xml }), 'invalid-rootfile.epub'))
      .rejects.toThrow(`EPUB 容器 META-INF/container.xml 的 rootfile ${detail}`);
  });

  it.each([
    ['<metadata xmlns="http://www.idpf.org/2007/opf" version="3.0"/>', '根节点必须是 OPF 命名空间下的 package'],
    ['<package xmlns="http://www.idpf.org/2007/opf"/>', '缺少 version 属性'],
    ['<package xmlns="http://www.idpf.org/2007/opf" version="4.0"/>', '声明了不受支持的版本。仅支持 EPUB 3。'],
  ])('reports invalid package structure or version: %s', async (xml, detail) => {
    await expect(importEpub(await createFixture({ 'OPS/book.opf': xml }), 'bad-package.epub'))
      .rejects.toThrow(`EPUB 包文件 OPS/book.opf ${detail}`);
  });
});

describe('ZIP and path boundaries', () => {
  it('resolves relative paths and encoded fragments only inside the book', () => {
    expect(resolveBookReference(paths.one, '../Images/pixel.png')).toStrictEqual({ path: paths.image, fragment: undefined });
    expect(resolveBookReference(paths.one, '#')).toEqual({ path: paths.one, fragment: '' });
    expect(resolveBookReference(paths.one, 'two.xhtml#')).toEqual({ path: paths.two, fragment: '' });
    expect(resolveBookReference(paths.one, 'two.xhtml#%23')).toEqual({ path: paths.two, fragment: '#' });
    expect(resolveBookReference(paths.one, 'two.xhtml#%E7%AB%A0')).toEqual({ path: paths.two, fragment: '章' });
    expect(resolveBookReference(paths.one, 'https://example.com/a')).toBeNull();
    expect(() => resolveBookReference(paths.one, '../../../escape')).toThrow();
    expect(() => resolveBookReference(paths.one, '%2Fetc/passwd')).toThrow();
    expect(() => resolveBookReference(paths.one, '..\\outside')).toThrow();
  });

  it('rejects traversal names before JSZip sanitizes them', async () => {
    await expect(importEpub(await createFixture({ '../escape.txt': 'bad' }), 'bad.epub')).rejects.toThrow('路径');
  });

  it('rejects duplicate names and excessive declared decompression size', async () => {
    const zip = new JSZip();
    zip.file('a.txt', 'one'); zip.file('b.txt', 'two');
    const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'STORE' });
    const changed = new Uint8Array(bytes);
    for (let i = 0; i < changed.length - 5; i++) {
      if (new TextDecoder().decode(changed.subarray(i, i + 5)) === 'b.txt') changed[i] = 'a'.charCodeAt(0);
    }
    expect(() => inspectZip(changed)).toThrow('重复');
    const excessive = new Uint8Array(bytes);
    const view = new DataView(excessive.buffer);
    for (let i = 0; i < bytes.length - 46; i++) {
      if (view.getUint32(i, true) === 0x02014b50) { view.setUint32(i + 24, ZIP_LIMITS.entry + 1, true); break; }
    }
    expect(() => inspectZip(excessive)).toThrow('安全限制');
  });

  it('rejects mismatched actual decompression sizes and CRC checksums', async () => {
    const zip = new JSZip(); zip.file('test.txt', 'value', { createFolders: false });
    const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'STORE' });
    const corrupt = new Uint8Array(bytes);
    const view = new DataView(corrupt.buffer);
    const dataStart = 30 + view.getUint16(26, true) + view.getUint16(28, true);
    corrupt[dataStart] ^= 1;
    await expect(importEpub(corrupt, 'corrupt.epub')).rejects.toThrow('校验和');
    const undersized = new Uint8Array(bytes);
    const shortView = new DataView(undersized.buffer);
    for (let i = 0; i < bytes.length - 46; i++) {
      if (shortView.getUint32(i, true) === 0x02014b50) { shortView.setUint32(i + 24, 1, true); break; }
    }
    await expect(importEpub(undersized, 'undersized.epub')).rejects.toThrow();
  });

  it('rejects file/directory collisions', async () => {
    const zip = new JSZip(); zip.file('a', 'file', { createFolders: false }); zip.file('a/b', 'child', { createFolders: false });
    const bytes = await zip.generateAsync({ type: 'uint8array' });
    expect(() => inspectZip(bytes)).toThrow('路径冲突');
  });
});
