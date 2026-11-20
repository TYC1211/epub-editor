import { expect, it } from 'vitest';
import * as css from 'css-tree';
import JSZip from 'jszip';
import { bookText, checkBook, exportEpub, importEpub, updateBookText } from '../src/core/epub';
import { createBookResources, createCssBudget, previewCss, sanitizeCss, sanitizeInlineStyle } from '../src/core/resources';
import { createFixture, paths } from './fixtures/book';

it('routes escaped import keywords through the same untrusted stylesheet blocking and reference checks', async () => {
  for (const keyword of [String.raw`@\69mport`, String.raw`@\000069mport`, String.raw`@im\port`, '@\\69\r\nmport']) {
    const source = `${keyword} "data:text/css,p%7Bcolor:red%7D"; ${keyword} "https://example.com/remote.css"; p { color: blue; }`;
    const book = await importEpub(await createFixture({ [paths.css]: source }), 'escaped-import.epub');
    const resources = createBookResources(book);
    try {
      expect(previewCss(book, paths.css, resources)).toBe('p{color:blue}');
      expect(checkBook(book)).toEqual([
        { level: 'warning', path: paths.css, message: '预览不加载外部样式资源：data:text/css,p%7Bcolor:red%7D' },
        { level: 'warning', path: paths.css, message: '预览不加载外部样式资源：https://example.com/remote.css' },
      ]);
      const exported = await JSZip.loadAsync(await exportEpub(book));
      for (const [path, bytes] of book.originalEntries) expect(await exported.file(path)!.async('uint8array')).toEqual(bytes);
      expect(bookText(book, paths.css)).toBe(source);
      expect(book.changes.size).toBe(0);
    } finally { resources.dispose(); }
  }
});

it('parses escaped import conditions and namespace names before selecting typed rules and resolving resources', async () => {
  const root = String.raw`@\63harset "UTF-8"; @\69mport "parts/type.css" la\79 er(book) s\75pports((display: grid) and sele\63 tor(p)) screen; @\6e amespace main u\72 l("http://www.w3.org/1999/xhtml"); main|p { color: blue; }`;
  const child = String.raw`@\6e amespace child "http://www.w3.org/1999/xhtml"; child|p { background-image: image\2d set("../../Images/pixel.png" 1x); }`;
  const book = await importEpub(await createFixture({ [paths.css]: root, [paths.importedCss]: child }), 'escaped-local.epub');
  const resources = createBookResources(book);
  try {
    const budget = createCssBudget(), output = previewCss(book, paths.css, resources, new Set(), budget);
    expect(output).toContain('layer(book) supports((display:grid) and selector(p)) screen;');
    expect(output).toContain('@namespace main url(http://www.w3.org/1999/xhtml);');
    expect(output).not.toContain('@charset');
    const tree = css.parse(output);
    const rule = tree.type === 'StyleSheet' && tree.children.first;
    const href = rule && rule.type === 'Atrule' && rule.prelude?.type === 'AtrulePrelude' && rule.prelude.children.first;
    if (!href || href.type !== 'String') throw new Error('Expected isolated import');
    const imported = Buffer.from(href.value.split(',')[1], 'base64').toString('utf8');
    expect(imported).toContain('@namespace child"http://www.w3.org/1999/xhtml";');
    expect(imported).toContain('image-set("data:image/png;base64,');
    expect(budget.loads).toBe(2);
    expect(budget.characters).toBe(root.length + child.length);
    expect(checkBook(book)).toEqual([]);
    const inline = String.raw`background-image: u\72 l("../Images/pixel.png"); --candidate: image\2d set("../Images/pixel.png" 1x);`;
    expect(sanitizeInlineStyle(inline, paths.one, resources).match(/data:image\/png;base64,/g)).toHaveLength(2);
  } finally { resources.dispose(); }
});

it('keeps original source charging, import positions and edited charset checks for escaped keywords', async () => {
  const imported = 'p { color: red; }', rule = String.raw`@\69mport "parts/type.css";`;
  const root = rule.repeat(63);
  const book = await importEpub(await createFixture({ [paths.css]: root, [paths.importedCss]: imported }), 'escaped-budget.epub');
  const resources = createBookResources(book);
  try {
    const budget = createCssBudget();
    expect(previewCss(book, paths.css, resources, new Set(), budget).match(/color:red/g)).toHaveLength(63);
    expect(budget).toEqual({ loads: 64, characters: root.length + 63 * imported.length });
    expect(() => sanitizeCss(root + rule, book, paths.css, resources)).toThrow('预览样式数量或导入展开大小');
    const late = updateBookText(book, paths.css, 'p { color: blue; }' + rule);
    expect(previewCss(late, paths.css, resources)).toBe('p{color:blue}');
    expect(checkBook(late)).toEqual([{ level: 'warning', path: paths.css,
      message: 'CSS @import 位置无效；请放在样式表开头，预览忽略此导入。' }]);
    const encoding = updateBookText(book, paths.css, String.raw`@\63harset "UTF-16"; p { color: blue; }`);
    await expect(exportEpub(encoding)).rejects.toThrow('UTF-8');
    expect(() => sanitizeCss(String.raw`@\69mport "parts/type.css" supports(foo);`, book, paths.css, resources)).toThrow();
  } finally { resources.dispose(); }
});

it('preserves string and comment boundaries and re-escapes delimiters without decoding unknown identifiers twice', async () => {
  const source = String.raw`/* @\69mport "parts/type.css"; */ @\69mportant "label"; @im\\port "data:text/css,p%7Bcolor:red%7D"; p { content: "@\69mport and image\2d set()"; --unknown: test\3b function("value"); --html-name: test\3c function("value"); color: blue; }`;
  const book = await importEpub(await createFixture(), 'escaped-boundaries.epub');
  const resources = createBookResources(book);
  try {
    const output = sanitizeCss(source, book, paths.css, resources);
    expect(output).toContain('@important "label";');
    expect(output).toContain(String.raw`@im\\port "data:text/css,p%7Bcolor:red%7D";`);
    expect(output).toContain('content:"@import and image-set()"');
    expect(output).toContain(String.raw`test\3b function("value")`);
    expect(output).toContain(String.raw`test\3c function("value")`);
    expect(sanitizeCss(output, book, paths.css, resources)).toBe(output);
    expect(() => sanitizeInlineStyle(String.raw`--unsafe: image\2d set(???);`, paths.one, resources)).toThrow();
  } finally { resources.dispose(); }
});

it('preserves less-than escapes in selector and function names without exposing HTML delimiters', async () => {
  const source = String.raw`.chapter\<wide, #chapter\<id { --name: test\<function("value"); color: red; }`;
  const book = await importEpub(await createFixture({ [paths.css]: source }), 'less-than-names.epub');
  const resources = createBookResources(book);
  const names = (text: string) => {
    const result: string[] = [];
    css.walk(css.parse(text, { parseCustomProperty: true }), node => {
      if (node.type === 'ClassSelector' || node.type === 'IdSelector' || node.type === 'Function') result.push(css.ident.decode(node.name));
    });
    return result;
  };
  try {
    const output = previewCss(book, paths.css, resources);
    expect(output).not.toContain('<');
    expect(names(source)).toEqual(['chapter<wide', 'chapter<id', 'test<function']);
    expect(names(output)).toEqual(names(source));
    expect(sanitizeCss(output, book, paths.css, resources)).toBe(output);
    expect(checkBook(book)).toEqual([]);
    const exported = await JSZip.loadAsync(await exportEpub(book));
    for (const [path, bytes] of book.originalEntries) expect(await exported.file(path)!.async('uint8array')).toEqual(bytes);
    expect(book.changes.size).toBe(0);
  } finally { resources.dispose(); }
});

it('retains string values across backslash parity and handles long escape runs without literal HTML delimiters', async () => {
  const book = await importEpub(await createFixture(), 'less-than-strings.epub');
  const resources = createBookResources(book);
  const strings = (text: string) => {
    const values: string[] = [];
    css.walk(css.parse(text, { parseCustomProperty: true }), node => { if (node.type === 'String') values.push(node.value); });
    return values;
  };
  try {
    for (const count of [0, 1, 2, 3, 4, 31, 32]) {
      const source = `p { --text: "${'\\'.repeat(count)}<note>"; --boundary: "</style><script>bad</script>"; }`;
      const output = sanitizeCss(source, book, paths.css, resources);
      expect(output).not.toContain('<');
      expect(strings(output)).toEqual(strings(source));
    }
    const long = 'p { --long: "' + '\\'.repeat(100_000) + '"; --name: test\\<function("value"); }';
    const output = sanitizeCss(long, book, paths.css, resources);
    expect(output).not.toContain('<');
    expect(strings(output)).toEqual(strings(long));
  } finally { resources.dispose(); }
});
