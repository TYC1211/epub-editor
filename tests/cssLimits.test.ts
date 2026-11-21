import { expect, it } from 'vitest';
import * as css from 'css-tree';
import JSZip from 'jszip';
import { bookText, checkBook, exportEpub, importEpub, updateBookText } from '../src/core/epub';
import { createBookResources, createCssBudget, MAX_PREVIEW_RESOURCE_CHARACTERS, PreviewResourceError, previewCss, sanitizeCss } from '../src/core/resources';
import { createFixture, paths } from './fixtures/book';
import { accentCss, createCssLimitFixture, cssCharacterLimit, cssFileLimit, cssImportRule, cssLoadLimit, sizedCss } from './fixtures/cssLimits';

function isolatedImports(source: string) {
  const tree = css.parse(source);
  if (tree.type !== 'StyleSheet') throw new Error('Expected stylesheet');
  return tree.children.toArray().filter((node): node is css.Atrule => node.type === 'Atrule' && node.name === 'import').map(node => {
    const href = node.prelude?.type === 'AtrulePrelude' && node.prelude.children.first;
    if (!href || (href.type !== 'String' && href.type !== 'Url')) throw new Error('Expected import URL');
    expect(href.value).toMatch(/^data:text\/css;charset=utf-8;base64,/);
    return { text: Buffer.from(href.value.split(',')[1], 'base64').toString('utf8'), url: href.value };
  });
}

it('accepts 64 loads including the root and counts repeated imports instead of treating them as global deduplication', async () => {
  const fixture = await createCssLimitFixture('loads'), book = await importEpub(fixture.bytes, 'css-loads.epub'), resources = createBookResources(book);
  try {
    for (let i = 0; i < 2; i++) {
      const budget = createCssBudget(), output = previewCss(book, paths.css, resources, new Set(), budget);
      expect(output.match(/\.accent\{/g)).toHaveLength(cssLoadLimit - 1);
      expect(budget).toEqual({ loads: cssLoadLimit, characters: fixture.rootCss.length + (cssLoadLimit - 1) * fixture.importedCss.length });
    }
    const changed = updateBookText(book, paths.css, fixture.rootCss + cssImportRule), budget = createCssBudget();
    expect(() => previewCss(changed, paths.css, resources, new Set(), budget)).toThrow(PreviewResourceError);
    expect(budget.loads).toBe(cssLoadLimit + 1); expect(bookText(book, paths.css)).toBe(fixture.rootCss); expect(book.changes.size).toBe(0);
  } finally { resources.dispose(); }
});

it('accepts exactly four million accumulated source units and rejects one more while each CSS file remains within its own limit', async () => {
  const fixture = await createCssLimitFixture('characters'), book = await importEpub(fixture.bytes, 'css-characters.epub'), resources = createBookResources(book);
  try {
    expect(cssImportRule.length).toBe(25); expect(fixture.rootCss.length).toBe(100); expect(fixture.importedCss.length).toBe(999_975);
    const budget = createCssBudget(), output = previewCss(book, paths.css, resources, new Set(), budget);
    expect(budget).toEqual({ loads: 5, characters: cssCharacterLimit }); expect(output.match(/--synthetic-budget/g)).toHaveLength(4);
    const changed = updateBookText(book, paths.css, fixture.rootCss + ' '), failed = createCssBudget();
    expect(() => previewCss(changed, paths.css, resources, new Set(), failed)).toThrow(PreviewResourceError);
    expect(failed).toEqual({ loads: 5, characters: cssCharacterLimit + 1 });
    expect(bookText(book, paths.importedCss)).toBe(fixture.importedCss); expect(book.changes.size).toBe(0);
  } finally { resources.dispose(); }
}, 20_000);

it('shares the same budget across separate linked and embedded stylesheet calls, then starts fresh for another preview', async () => {
  const fixture = await createCssLimitFixture('shared'), book = await importEpub(fixture.bytes, 'css-shared.epub'), resources = createBookResources(book);
  try {
    const budget = createCssBudget();
    for (let i = 0; i < 32; i++) previewCss(book, paths.css, resources, new Set(), budget);
    for (let i = 0; i < 32; i++) sanitizeCss(accentCss, book, paths.one, resources, new Set(), budget);
    expect(budget).toEqual({ loads: cssLoadLimit, characters: cssLoadLimit * accentCss.length });
    expect(() => sanitizeCss(accentCss, book, paths.one, resources, new Set(), budget)).toThrow('预览样式数量或导入展开大小');
    const next = createCssBudget(); expect(previewCss(book, paths.css, resources, new Set(), next)).toContain('color:rgb(45,110,70)');
    expect(next).toEqual({ loads: 1, characters: accentCss.length }); expect(book.changes.size).toBe(0);
  } finally { resources.dispose(); }
});

it('counts media imports in the shared budget', async () => {
  const root = '@import "parts/type.css" print, screen and (max-width: 600px);';
  const imported = '.accent { background-image: url("../../Images/pixel.png"); }';
  const book = await importEpub(await createFixture({ [paths.css]: root, [paths.importedCss]: imported }), 'media-import.epub');
  const resources = createBookResources(book);
  try {
    const budget = createCssBudget();
    const output = previewCss(book, paths.css, resources, new Set(), budget);
    expect(output).toMatch(/^@media print,screen and \(max-width:600px\)\{\.accent\{background-image:url\(data:image\/png;base64,/);
    expect(budget).toEqual({ loads: 2, characters: root.length + imported.length });
    expect(checkBook(book)).toEqual([]);
  } finally { resources.dispose(); }
});

it('ignores misplaced imports without charging or applying their child styles', async () => {
  const imported = 'p { color: red !important; }';
  const book = await importEpub(await createFixture({ [paths.importedCss]: imported }), 'misplaced-import.epub');
  const resources = createBookResources(book);
  try {
    for (const source of [
      'p { color: blue; } @import "parts/type.css";',
      'p { color: blue; } @import "parts/type.css" screen;',
      '@media screen { @import "parts/type.css"; }',
    ]) {
      const changed = updateBookText(book, paths.css, source);
      const budget = createCssBudget();
      const output = previewCss(changed, paths.css, resources, new Set(), budget);
      expect(output).not.toContain('red');
      expect(output).not.toContain('@import');
      expect(budget).toEqual({ loads: 1, characters: source.length });
      expect(checkBook(changed)).toEqual([{ level: 'warning', path: paths.css,
        message: 'CSS @import 位置无效；请放在样式表开头，预览忽略此导入。' }]);
    }
  } finally { resources.dispose(); }
});

it('stops imports after an interleaved layer statement while allowing layer order before all imports', async () => {
  const child = 'p { color: red !important; }';
  const book = await importEpub(await createFixture({ [paths.importedCss]: child }), 'interleaved-layer.epub');
  const resources = createBookResources(book);
  try {
    for (const [layer, serialized] of [['@layer later;', '@layer later;'], ['@LaYeR later;', '@LaYeR later;'], [String.raw`@\6c ayer later;`, '@layer later;']]) {
      for (const qualifier of ['', 'screen', 'layer(later)', 'layer(later) supports(display: grid) screen']) {
        const first = '@import "parts/type.css" supports(not (display: grid));';
        const last = `@import "parts/type.css" ${qualifier};`;
        const source = `${first} ${layer} ${last}`;
        const changed = updateBookText(book, paths.css, source), budget = createCssBudget();
        expect(previewCss(changed, paths.css, resources, new Set(), budget)).toBe(
          '@supports not (display:grid){p{color:red!important}}' + serialized,
        );
        expect(budget).toEqual({ loads: 2, characters: source.length + child.length });
        expect(checkBook(changed)).toEqual([{ level: 'warning', path: paths.css,
          message: 'CSS @import 位置无效；请放在样式表开头，预览忽略此导入。' }]);

        const corrected = `${layer} ${first} ${last} @layer tail;`;
        const accepted = updateBookText(book, paths.css, corrected), validBudget = createCssBudget();
        expect(previewCss(accepted, paths.css, resources, new Set(), validBudget).match(/color:red/g)).toHaveLength(2);
        expect(validBudget).toEqual({ loads: 3, characters: corrected.length + child.length * 2 });
        expect(checkBook(accepted)).toEqual([]);
      }
    }
  } finally { resources.dispose(); }
});

it('retains reference diagnostics and original bytes for imports made inactive by a layer statement', async () => {
  const source = '@import "parts/type.css"; @layer later; @import "missing.css";';
  const book = await importEpub(await createFixture({ [paths.css]: source }), 'interleaved-reference.epub');
  const resources = createBookResources(book);
  try {
    previewCss(book, paths.css, resources);
    expect(checkBook(book)).toEqual([
      { level: 'warning', path: paths.css, message: 'CSS @import 位置无效；请放在样式表开头，预览忽略此导入。' },
      { level: 'error', path: paths.css, message: 'CSS 引用的资源不存在：missing.css' },
    ]);
    const valid = updateBookText(book, paths.css, source.replace('missing.css', 'parts/type.css'));
    const exported = await JSZip.loadAsync(await exportEpub(valid));
    for (const [path, bytes] of book.originalEntries) {
      expect(await exported.file(path)!.async('uint8array')).toEqual(path === paths.css
        ? new TextEncoder().encode(bookText(valid, path)) : bytes);
    }
    expect(bookText(book, paths.css)).toBe(source);
    expect(book.changes.size).toBe(0);
  } finally { resources.dispose(); }
});

it('does not let empty import statements start the import phase before layer ordering', async () => {
  const child = 'p { color: red; }';
  const initial = await importEpub(await createFixture({ [paths.importedCss]: child }), 'empty-import.epub');
  const resources = createBookResources(initial);
  try {
    for (const empty of ['@import;', '@ImPoRt /**/;', String.raw`@\69mport;`]) {
      const source = `${empty} @layer book; @import "parts/type.css" layer(book);`;
      const book = updateBookText(initial, paths.css, source), budget = createCssBudget();
      expect(previewCss(book, paths.css, resources, new Set(), budget)).toBe('@layer book;@layer book{p{color:red}}');
      expect(budget).toEqual({ loads: 2, characters: source.length + child.length });
      expect(checkBook(book)).toEqual([]);
    }
    // A structurally present empty URL is still an import, even if it cannot load.
    for (const first of ['@import "";', '@import url();']) {
      const book = updateBookText(initial, paths.css, `${first} @layer book; @import "parts/type.css";`);
      expect(previewCss(book, paths.css, resources)).not.toContain('color:red');
      expect(checkBook(book)).toContainEqual({ level: 'warning', path: paths.css,
        message: 'CSS @import 位置无效；请放在样式表开头，预览忽略此导入。' });
    }
  } finally { resources.dispose(); }
});

it('ignores empty layer statements between imports but still stops at named layers and anonymous blocks', async () => {
  const child = 'p { color: red; }';
  const first = '@import "parts/type.css" supports(not (display: grid));';
  const initial = await importEpub(await createFixture({ [paths.importedCss]: child }), 'empty-layer.epub');
  const resources = createBookResources(initial);
  try {
    for (const empty of ['@layer;', '@LaYeR /**/;', String.raw`@\6c ayer;`]) {
      const source = `${first} ${empty} @import "parts/type.css";`;
      const book = updateBookText(initial, paths.css, source), budget = createCssBudget();
      expect(previewCss(book, paths.css, resources, new Set(), budget).match(/color:red/g)).toHaveLength(2);
      expect(budget).toEqual({ loads: 3, characters: source.length + child.length * 2 });
      expect(checkBook(book)).toEqual([]);
      const exported = await JSZip.loadAsync(await exportEpub(book));
      for (const [path, bytes] of initial.originalEntries) expect(await exported.file(path)!.async('uint8array')).toEqual(
        path === paths.css ? new TextEncoder().encode(source) : bytes,
      );
    }
    for (const layer of ['@layer book;', '@layer {}']) {
      const book = updateBookText(initial, paths.css, `${first} ${layer} @import "parts/type.css";`);
      expect(previewCss(book, paths.css, resources).match(/color:red/g)).toHaveLength(1);
      expect(checkBook(book)).toEqual([{ level: 'warning', path: paths.css,
        message: 'CSS @import 位置无效；请放在样式表开头，预览忽略此导入。' }]);
    }
  } finally { resources.dispose(); }
});

it('preserves named and anonymous import layers without charging for unavailable sheets', async () => {
  const root = [
    '@import "missing.css" layer(base);',
    '@import "parts/type.css" layer(base.theme) supports((display: grid) and selector(p)) print;',
    '@import "parts/type.css" layer;',
    '@import "parts/type.css" layer;',
    'p { color: blue; }',
    '@import "parts/type.css" layer(late);',
  ].join('\n');
  const imported = 'p { color: red; }';
  const book = await importEpub(await createFixture({ [paths.css]: root, [paths.importedCss]: imported }), 'layer-import.epub');
  const resources = createBookResources(book);
  try {
    const budget = createCssBudget();
    expect(previewCss(book, paths.css, resources, new Set(), budget)).toBe(
      '@layer base{}@supports (display:grid) and selector(p){@media print{@layer base.theme{p{color:red}}}}' +
      '@layer{p{color:red}}@layer{p{color:red}}p{color:blue}',
    );
    expect(budget).toEqual({ loads: 4, characters: root.length + imported.length * 3 });
    expect(checkBook(book)).toEqual([
      { level: 'warning', path: paths.css, message: 'CSS @import 位置无效；请放在样式表开头，预览忽略此导入。' },
      { level: 'error', path: paths.css, message: 'CSS 引用的资源不存在：missing.css' },
    ]);
  } finally { resources.dispose(); }
});

it('wraps import declarations in supports rules while sharing the CSS expansion budget', async () => {
  const root = '@import "parts/type.css" SuPpOrTs(display: grid) print;';
  const imported = '.accent { color: red; }';
  const book = await importEpub(await createFixture({ [paths.css]: root, [paths.importedCss]: imported }), 'supports-import.epub');
  const resources = createBookResources(book);
  try {
    const budget = createCssBudget();
    expect(previewCss(book, paths.css, resources, new Set(), budget)).toBe('@supports (display:grid){@media print{.accent{color:red}}}');
    expect(budget).toEqual({ loads: 2, characters: root.length + imported.length });
    expect(checkBook(book)).toEqual([]);
  } finally { resources.dispose(); }
});

it('accepts structured import conditions and preserves unrelated parse errors', async () => {
  const root = '@import "parts/type.css" supports((display: grid) or (color: red));';
  const imported = '.accent { color: red; }';
  const book = await importEpub(await createFixture({ [paths.css]: root, [paths.importedCss]: imported }), 'compound-import.epub');
  const resources = createBookResources(book);
  try {
    expect(previewCss(book, paths.css, resources)).toBe('@supports (display:grid) or (color:red){.accent{color:red}}');
    expect(checkBook(book)).toEqual([]);

    for (const invalid of [
      '@import "parts/type.css" supports(foo);',
      '@import "parts/type.css" supports((display: grid) and or (color: red));',
      '@import "parts/type.css" supports(color: ???);',
      '@media print { @import "parts/type.css" supports(not (display: grid)); }',
    ]) {
      const changed = updateBookText(book, paths.css, invalid);
      expect(() => previewCss(changed, paths.css, resources)).toThrow();
      expect(checkBook(changed)).toEqual([expect.objectContaining({ level: 'error', path: paths.css })]);
    }
  } finally { resources.dispose(); }
});

it('preserves media range endpoints through recursive CSS serialization', async () => {
  const root = '@import "parts/type.css" (width < 600px);';
  const imported = '@media (300px < width <= 500px) { .accent { color: red; } }';
  const book = await importEpub(await createFixture({ [paths.css]: root, [paths.importedCss]: imported }), 'media-range.epub');
  const resources = createBookResources(book);
  try {
    expect(previewCss(book, paths.css, resources)).toBe('@media (600px>width){@media (500px>=width>300px){.accent{color:red}}}');
    expect(checkBook(book)).toEqual([]);
  } finally { resources.dispose(); }
});

it('preserves container range endpoints through imported CSS without exposing literal HTML delimiters', async () => {
  const root = '@import "parts/type.css";';
  const imported = '@container note (80px <= width < 160px) { p { color: red; --label: "<note>"; } }';
  const book = await importEpub(await createFixture({ [paths.css]: root, [paths.importedCss]: imported }), 'container-range.epub');
  const resources = createBookResources(book);
  try {
    const output = previewCss(book, paths.css, resources);
    expect(output).toBe('@container note (160px>width>=80px){p{color:red;--label:"\\3c note>"}}');
    expect(output).not.toContain('<');
    expect(checkBook(book)).toEqual([]);
  } finally { resources.dispose(); }
});

it('preserves namespace identifiers while resolving actual CSS resource URLs', async () => {
  const source = '@namespace book url("http://www.w3.org/1999/xhtml");' +
    'book|p { background-image: url("../Images/pixel.png"); }' +
    '.remote { background-image: url("https://example.com/remote.png"); }';
  const book = await importEpub(await createFixture({ [paths.css]: source }), 'namespace-css.epub');
  const resources = createBookResources(book);
  try {
    const output = previewCss(book, paths.css, resources);
    expect(output).toContain('@namespace book url(http://www.w3.org/1999/xhtml);');
    expect(output).toContain('background-image:url(data:image/png;base64,');
    expect(output).toContain('.remote{background-image:url(about:blank)}');
    expect(checkBook(book)).toEqual([{ level: 'warning', path: paths.css,
      message: '预览不加载外部样式资源：https://example.com/remote.png' }]);
  } finally { resources.dispose(); }
});

it('does not reactivate namespaces blocked by a layer when an earlier import is removed', async () => {
  const initial = await importEpub(await createFixture(), 'blocked-namespace.epub');
  const resources = createBookResources(initial);
  try {
    for (const declaration of ['@namespace "urn:foreign";', '@NaMeSpAcE book url("http://www.w3.org/1999/xhtml");', String.raw`@\6e amespace book "http://www.w3.org/1999/xhtml";`]) {
      for (const layer of ['@layer blocker;', '@layer blocker {}', '@layer {}', '@layer initial;']) {
        const source = `@import "data:text/css,"; ${layer} ${declaration} p { color: red; }`;
        const book = updateBookText(initial, paths.css, source), budget = createCssBudget();
        const output = previewCss(book, paths.css, resources, new Set(), budget);
        expect(output).not.toMatch(/@namespace/i);
        expect(output).toContain('p{color:red}');
        expect(budget).toEqual({ loads: 1, characters: source.length });
        expect(checkBook(book)).toEqual([
          { level: 'warning', path: paths.css, message: 'CSS @namespace 位置无效；前面的层规则已结束声明区，预览忽略此声明。' },
          { level: 'warning', path: paths.css, message: '预览不加载外部样式资源：data:text/css,' },
        ]);
      }
    }
  } finally { resources.dispose(); }
});

it('keeps valid namespaces after leading layers, ignored empty rules and a late import', async () => {
  const book = await importEpub(await createFixture(), 'valid-namespace-position.epub');
  const resources = createBookResources(book);
  try {
    for (const prefix of ['@layer book;', '@namespace; @layer book;', '@namespace missing; @layer book;', '@import; @layer book;', '@import "data:text/css,"; @layer;', '@unknown;']) {
      const source = prefix + '@namespace "urn:foreign"; p { color: red; }';
      const output = sanitizeCss(source, book, paths.css, resources);
      expect(output).toContain('@namespace "urn:foreign";');
      expect(checkBook(updateBookText(book, paths.css, source)).some(issue => issue.message.startsWith('CSS @namespace'))).toBe(false);
    }
    const source = '@namespace "urn:foreign"; @import "data:text/css,"; @namespace "http://www.w3.org/1999/xhtml"; p { color: red; }';
    expect(sanitizeCss(source, book, paths.css, resources)).toContain('@namespace "http://www.w3.org/1999/xhtml";');
    const blocked = '@namespace "urn:foreign"; @layer book; @namespace "http://www.w3.org/1999/xhtml"; p { color: red; }';
    expect(sanitizeCss(blocked, book, paths.css, resources)).not.toContain('http://www.w3.org/1999/xhtml');
  } finally { resources.dispose(); }
});

it('applies namespace position guards recursively without changing original export bytes', async () => {
  const root = '@import "parts/type.css";';
  const child = '@import "https://example.com/remote.css"; @layer book; @namespace "urn:foreign"; p { color: red; }';
  const book = await importEpub(await createFixture({ [paths.css]: root, [paths.importedCss]: child }), 'imported-namespace-position.epub');
  const resources = createBookResources(book);
  try {
    const budget = createCssBudget();
    expect(previewCss(book, paths.css, resources, new Set(), budget)).toBe('@layer book;p{color:red}');
    expect(budget).toEqual({ loads: 2, characters: root.length + child.length });
    expect(checkBook(book)).toEqual([
      { level: 'warning', path: paths.importedCss, message: 'CSS @namespace 位置无效；前面的层规则已结束声明区，预览忽略此声明。' },
      { level: 'warning', path: paths.importedCss, message: '预览不加载外部样式资源：https://example.com/remote.css' },
    ]);
    const exported = await JSZip.loadAsync(await exportEpub(book));
    for (const [path, bytes] of book.originalEntries) expect(await exported.file(path)!.async('uint8array')).toEqual(bytes);
    expect(book.changes.size).toBe(0);
  } finally { resources.dispose(); }
});

it('isolates all sibling and recursive namespace imports while retaining conditions, resource paths and source bytes', async () => {
  const root = '@import "plain.css"; @import url("parts/type.css") layer(book) supports((display: grid) and selector(p)) screen; ' +
    '@import "missing.css" layer(reserved); @namespace parent "http://www.w3.org/1999/xhtml"; parent|p { color: blue; }';
  const child = '@import "../leaf.css"; @namespace child "urn:foreign"; child|p { color: red; }';
  const plain = '.plain { background-image: url("../Images/pixel.png"); }';
  const leaf = '@namespace "urn:leaf"; *|p { color: green; --label: "中文😀"; }';
  const initial = await importEpub(await createFixture({ [paths.css]: root, [paths.importedCss]: child }), 'namespace-import.epub');
  const entries = new Map(initial.originalEntries), manifest = [...initial.manifest];
  for (const [name, text] of [['plain', plain], ['leaf', leaf]]) {
    const path = `OPS/Styles/${name}.css`;
    entries.set(path, new TextEncoder().encode(text));
    manifest.push({ id: name, path, mediaType: 'text/css', properties: [] });
  }
  const book = { ...initial, originalEntries: entries, manifest }, resources = createBookResources(book);
  try {
    const budget = createCssBudget(), output = previewCss(book, paths.css, resources, new Set(), budget);
    const sheets = isolatedImports(output);
    expect(sheets).toHaveLength(3);
    expect(sheets[0].text).toContain('background-image:url(data:image/png;base64,');
    expect(sheets[1].text).toContain('@namespace child"urn:foreign";');
    expect(isolatedImports(sheets[1].text)[0].text).toContain('--label:"中文😀"');
    expect(sheets[2].text).toBe('');
    expect(output).toContain('layer(book) supports((display:grid) and selector(p)) screen;');
    expect(output).toContain('@namespace parent"http://www.w3.org/1999/xhtml";parent|p{color:blue}');
    expect(budget.loads).toBe(4);
    expect(budget.characters).toBe(root.length + child.length + plain.length + leaf.length);
    expect(checkBook(book)).toEqual([{ level: 'error', path: paths.css, message: 'CSS 引用的资源不存在：missing.css' }]);
    for (const [path, bytes] of initial.originalEntries) expect(book.originalEntries.get(path)).toEqual(bytes);
    expect(book.changes.size).toBe(0);
  } finally { resources.dispose(); }
});

it('bounds generated namespace stylesheet URLs across calls without changing source or export limits', async () => {
  const root = '@import "parts/type.css"; @namespace "urn:parent";';
  const child = 'p { color: red; }';
  const book = await importEpub(await createFixture({ [paths.css]: root, [paths.importedCss]: child }), 'namespace-budget.epub');
  const resources = createBookResources(book);
  try {
    const urlLength = isolatedImports(previewCss(book, paths.css, resources))[0].url.length;
    const budget = { ...createCssBudget(), embeddedCharacters: MAX_PREVIEW_RESOURCE_CHARACTERS - urlLength };
    previewCss(book, paths.css, resources, new Set(), budget);
    expect(budget.embeddedCharacters).toBe(MAX_PREVIEW_RESOURCE_CHARACTERS);
    expect(() => previewCss(book, paths.css, resources, new Set(), budget)).toThrow(PreviewResourceError);
    expect(checkBook(book)).toEqual([]);
    const exported = await JSZip.loadAsync(await exportEpub(book));
    for (const [path, bytes] of book.originalEntries) expect(await exported.file(path)!.async('uint8array')).toEqual(bytes);
    expect(book.changes.size).toBe(0);
  } finally { resources.dispose(); }
});

it('keeps the individual one-million-unit CSS source limit separate from preview expansion errors', async () => {
  const fixture = await createCssLimitFixture('loads'), book = await importEpub(fixture.bytes, 'css-file-limit.epub'), resources = createBookResources(book);
  try {
    const source = sizedCss(cssFileLimit), budget = createCssBudget();
    expect(sanitizeCss(source, book, paths.css, resources, new Set(), budget)).toContain('--synthetic-budget:');
    expect(budget).toEqual({ loads: 1, characters: cssFileLimit });
    try { sanitizeCss(source + ' ', book, paths.css, resources); throw new Error('Expected single-file budget rejection.'); }
    catch (failure) { expect(failure).not.toBeInstanceOf(PreviewResourceError); expect((failure as Error).message).toContain('CSS 超过 100 万字符'); }
  } finally { resources.dispose(); }
}, 20_000);

it('reparses imported custom properties structurally while preserving local URL ownership, external blocking and unsupported-token rejection', async () => {
  const fixture = await createCssLimitFixture('loads'), book = await importEpub(fixture.bytes, 'css-properties.epub'), resources = createBookResources(book);
  const source = 'body { --local: url("../../Images/pixel.png"); --remote: url("https://example.com/remote.png"); --label: "</style><script>bad</script>"; } .accent { background-image: var(--local); }';
  const changed = updateBookText(updateBookText(book, paths.css, cssImportRule), paths.importedCss, source);
  try {
    const output = previewCss(changed, paths.css, resources);
    expect(output).toContain('--local:url(data:image/png;base64,'); expect(output).toContain('--remote:url(about:blank)');
    expect(output).toContain('var(--local)'); expect(output).toContain('\\3c '); expect(output).not.toContain('<'); expect(output).not.toContain('example.com');
    expect(() => previewCss(updateBookText(changed, paths.importedCss, 'body { --broken: ???; }'), paths.css, resources)).toThrow();
    expect(book.changes.size).toBe(0); expect(bookText(changed, paths.importedCss)).toBe(source);
  } finally { resources.dispose(); }
});

it('bounds cyclic imports and the 12-sheet chain without charging skipped sheets or modifying their original bytes', async () => {
  const fixture = await createCssLimitFixture('loads'), initial = await importEpub(fixture.bytes, 'css-chain.epub');
  const entries = new Map(initial.originalEntries), manifest = [...initial.manifest];
  const root = '@import "parts/type.css"; .root { color: red; }', leaf = '@import "../book.css"; .leaf { color: blue; }';
  entries.set(paths.css, new TextEncoder().encode(root)); entries.set(paths.importedCss, new TextEncoder().encode(leaf));
  const book = { ...initial, originalEntries: entries, manifest }, resources = createBookResources(book);
  try {
    const cycle = createCssBudget(), output = previewCss(book, paths.css, resources, new Set(), cycle);
    expect(cycle).toEqual({ loads: 2, characters: root.length + leaf.length }); expect(output).toContain('.root'); expect(output).toContain('.leaf'); expect(output).not.toContain('@import');
    const sources = [ '@import "depth/1.css"; .depth-0 { color: red; }' ];
    entries.set(paths.css, new TextEncoder().encode(sources[0]));
    for (let i = 1; i <= 12; i++) {
      const path = `OPS/Styles/depth/${i}.css`, source = (i < 12 ? `@import "${i + 1}.css"; ` : '') + `.depth-${i} { color: blue; }`;
      sources.push(source); entries.set(path, new TextEncoder().encode(source)); manifest.push({ id: `depth-${i}`, path, mediaType: 'text/css', properties: [] });
    }
    const depth = createCssBudget(), expanded = previewCss(book, paths.css, resources, new Set(), depth);
    expect(depth).toEqual({ loads: 12, characters: sources.slice(0, 12).reduce((sum, source) => sum + source.length, 0) });
    expect(expanded).toContain('.depth-11'); expect(expanded).not.toContain('.depth-12'); expect(bookText(book, 'OPS/Styles/depth/12.css')).toBe(sources[12]);
    expect(book.changes.size).toBe(0); expect(checkBook(book)).toEqual([]);
  } finally { resources.dispose(); }
});

it('does not make preview-only load/character limits an EPUB export error and preserves every unchanged entry', async () => {
  for (const kind of ['loads', 'characters'] as const) {
    const fixture = await createCssLimitFixture(kind, true), book = await importEpub(fixture.bytes, `css-${kind}-over.epub`);
    expect(checkBook(book)).toEqual([]); const output = await JSZip.loadAsync(await exportEpub(book));
    for (const [path, bytes] of book.originalEntries) expect(await output.file(path)!.async('uint8array')).toEqual(bytes);
    expect(book.changes.size).toBe(0);
  }
}, 20_000);
