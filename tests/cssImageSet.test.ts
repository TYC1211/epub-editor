import { expect, it } from 'vitest';
import JSZip from 'jszip';
import { bookText, checkBook, exportEpub, importEpub, updateBookText } from '../src/core/epub';
import { budgetPreviewResources, createBookResources, previewCss, sanitizeCss, sanitizeInlineStyle } from '../src/core/resources';
import { chapterOne, createFixture, paths } from './fixtures/book';

it('resolves literal image-set candidates in imported, embedded and inline CSS while preserving descriptors and ordinary strings', async () => {
  const root = '@import "parts/type.css"; .root { background-image: ImAgE-SeT("../Images/pixel.png" type("image/png") 1x); content: "../Images/absent.png"; }';
  const child = '.accent { background-image: image-set("../../Images/pi\\78 el.png" 1x, url("../../Images/pixel.png") 2x); }';
  const book = await importEpub(await createFixture({ [paths.css]: root, [paths.importedCss]: child }), 'image-set.epub');
  const resources = createBookResources(book);
  try {
    const url = resources.url(paths.css, '../Images/pixel.png')!;
    const output = previewCss(book, paths.css, resources);
    expect(output.split(url)).toHaveLength(4);
    expect(output).toContain('type("image/png")');
    expect(output).toContain('content:"../Images/absent.png"');
    const inline = 'background-image: -webkit-image-set("../Images/pixel.png" 1x, url("../Images/pixel.png") 2x); --label: "../Images/absent.png";';
    expect(sanitizeInlineStyle(inline, paths.one, resources).split(url)).toHaveLength(3);
    expect(sanitizeCss(`p { ${inline} }`, book, paths.one, resources)).toContain(`"${url}"1x`);
    expect(checkBook(book)).toEqual([]);
    const exported = await JSZip.loadAsync(await exportEpub(book));
    for (const [path, bytes] of book.originalEntries) expect(await exported.file(path)!.async('uint8array')).toEqual(bytes);
    expect(bookText(book, paths.css)).toBe(root);
    expect(book.changes.size).toBe(0);
  } finally { resources.dispose(); }
});

it('reports missing image-set strings before export and blocks remote or author-supplied data candidates in every CSS context', async () => {
  const initial = await importEpub(await createFixture(), 'image-set-references.epub');
  for (const name of ['image-set', '-webkit-image-set']) {
    const declaration = `background-image: ${name}("../Images/absent.png" 1x, "https://example.com/pixel.png" 2x type("image/png"), "data:image/png;base64,AAAA" 3x);`;
    for (const [path, source] of [
      [paths.css, `p { ${declaration} }`],
      [paths.one, chapterOne.replace('</head>', `<style>p { ${declaration} }</style></head>`)],
      [paths.one, chapterOne.replace('<body>', `<body style='${declaration}'>`)],
    ]) {
      const book = updateBookText(initial, path, source);
      const issues = checkBook(book);
      expect(issues).toEqual([
        { level: 'error', path, message: 'CSS 引用的资源不存在：../Images/absent.png' },
        { level: 'warning', path, message: '预览不加载外部样式资源：https://example.com/pixel.png' },
        { level: 'warning', path, message: '预览不加载外部样式资源：data:image/png;base64,AAAA' },
      ]);
      await expect(exportEpub(book)).rejects.toThrow('导出被阻止');
    }
    const resources = createBookResources(initial);
    try {
      expect(sanitizeInlineStyle(declaration, paths.one, resources)).toBe(
        `background-image:${name}("about:blank"1x,"about:blank"2x type("image/png"),"about:blank"3x)`,
      );
      expect(sanitizeCss(`p { ${declaration} }`, initial, paths.css, resources)).not.toContain('example.com');
    } finally { resources.dispose(); }
  }
});

it('charges every literal image-set candidate and owned imported candidate to the existing resource budget', async () => {
  const book = await importEpub(await createFixture(), 'image-set-budget.epub');
  const resources = createBookResources(book);
  try {
    const url = resources.url(paths.css, '../Images/pixel.png')!;
    const source = 'background-image: image-set("../Images/pixel.png" 1x, "../Images/pixel.png" 2x);';
    expect(sanitizeInlineStyle(source, paths.one, budgetPreviewResources(resources, url.length * 2))).toContain(url);
    expect(() => sanitizeInlineStyle(source, paths.one, budgetPreviewResources(resources, url.length * 2 - 1))).toThrow('预览资源展开超过安全限制');
    const changed = updateBookText(updateBookText(book, paths.css, '@import "parts/type.css";'), paths.importedCss,
      '.accent { background-image: image-set("../../Images/pixel.png" 1x); }');
    expect(previewCss(changed, paths.css, budgetPreviewResources(resources, url.length * 2))).toContain(url);
    expect(() => previewCss(changed, paths.css, budgetPreviewResources(resources, url.length * 2 - 1))).toThrow('预览资源展开超过安全限制');
  } finally { resources.dispose(); }
});
