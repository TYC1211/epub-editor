import { beforeAll, expect, it } from 'vitest';
import { importEpub, bookText, type BookProject } from '../src/core/epub';
import { clearsFileFilter, filterBookFiles, MAX_FILE_FILTER_LENGTH } from '../src/core/fileFilter';
import { paths } from './fixtures/book';
import { createFileFilterFixture, filterPaths, filterSource } from './fixtures/fileFilter';
import { createVisibilityGroupsFixture, visibilityPaths } from './fixtures/filePathVisibility';

let book: BookProject;
beforeAll(async () => { book = await importEpub(await createFileFilterFixture(), 'file-filter.epub'); });

it('groups every supported manifest file while preserving spine positions, non-linear flags and manifest order', () => {
  const result = filterBookFiles(book, '');
  expect(result).toMatchObject({ shown: 10, total: 10, filtered: false, error: '' });
  expect(result.spine.map(row => [row.item.path, row.index, row.item.linear])).toEqual([[paths.one, 0, true], [paths.two, 1, false]]);
  expect(result.other.map(item => item.path)).toEqual([paths.nav, paths.css, paths.importedCss, filterPaths.outside,
    filterPaths.shared, filterPaths.nestedShared, filterPaths.unicode]);
  expect(result.assets.map(item => item.path)).toEqual([paths.image]);
  expect(result.other.filter(item => item.path === filterPaths.outside)).toHaveLength(1);
});

it('matches full paths case-insensitively and trims only the outer query whitespace without renumbering chapters', () => {
  const chapter = filterBookFiles(book, '  tWo.XhTmL\t');
  expect(chapter.spine).toHaveLength(1); expect(chapter.spine[0]).toMatchObject({ index: 1, item: { path: paths.two, linear: false } });
  expect(chapter).toMatchObject({ shown: 1, total: 10, filtered: true });
  expect(filterBookFiles(book, 'OPS/STYLES/').other).toHaveLength(5);
  expect(filterBookFiles(book, '\t \r\n').shown).toBe(10);
  expect(filterBookFiles(book, '\t \r\n').filtered).toBe(false);
  expect(filterBookFiles(book, 'OPS/ Styles/').shown).toBe(0);
});

it('returns both same-basename CSS paths and matches Unicode and resources without looking at chapter text or book title', () => {
  const repeated = filterBookFiles(book, 'SHARED.CSS');
  expect(repeated.other.map(item => item.path)).toEqual([filterPaths.shared, filterPaths.nestedShared]);
  expect(repeated).toMatchObject({ shown: 2, total: 10 });
  expect(filterBookFiles(book, '附注').other.map(item => item.path)).toEqual([filterPaths.unicode]);
  expect(filterBookFiles(book, 'IMAGES/PIXEL').assets.map(item => item.path)).toEqual([paths.image]);
  for (const text of ['页间示例', '第一章的原始文字', '未列入阅读顺序的正文', '中文路径的样式文件']) expect(filterBookFiles(book, text).shown).toBe(0);
});

it('matches canonically equivalent Unicode spellings without changing or merging raw EPUB paths', () => {
  const decomposed = { ...book.spine[0], path: 'OPS/Text/Cafe\u0301.xhtml' };
  const composed = { ...decomposed, id: 'composed', path: 'OPS/Text/Café.xhtml' };
  const synthetic = { ...book, spine: [decomposed], manifest: [decomposed, composed] };
  for (const query of ['CAFÉ.xhtml', 'cafe\u0301.xhtml']) {
    const result = filterBookFiles(synthetic, query);
    expect(result).toMatchObject({ shown: 2, total: 2, filtered: true, error: '' });
    expect(result.spine[0].item).toBe(decomposed);
    expect(result.other[0]).toBe(composed);
    expect(result.spine[0].item.path).not.toBe(result.other[0].path);
  }
  for (const query of ['cafe.xhtml', 'ｃafé.xhtml']) expect(filterBookFiles(synthetic, query).shown).toBe(0);
});

it('uses literal substrings, not regex/glob, URL decoding or fuzzy matching', () => {
  for (const query of ['.*', '*', '[', '%E9%99%84%E6%B3%A8', 'OPS\\Text', 'one two']) expect(filterBookFiles(book, query).shown).toBe(0);
  const item = { id: 'literal', path: 'OPS/Styles/[ab]*.css', mediaType: 'text/css', properties: [] };
  const synthetic = { ...book, manifest: [...book.manifest, item] };
  expect(filterBookFiles(synthetic, '[ab]*').other).toEqual([item]);
});

it('matches visible escapes as path substrings across file groups without replacing raw paths', async () => {
  const markedBook = await importEpub(await createVisibilityGroupsFixture(), 'visible-filter.epub');
  const chapter = filterBookFiles(markedBook, '  ops/text/\\U200ftwo.xhtml  ');
  expect(chapter).toMatchObject({ shown: 1, filtered: true, error: '' });
  expect(chapter.spine[0].index).toBe(1);
  expect(chapter.spine[0].item).toBe(markedBook.spine[1]);
  expect(chapter.spine[0].item.path).toBe(visibilityPaths.second);
  expect(filterBookFiles(markedBook, visibilityPaths.second)).toEqual(chapter);
  expect(filterBookFiles(markedBook, '\\uFEFFnote.xhtml').other.map(item => item.path)).toEqual([visibilityPaths.note]);
  const directory = filterBookFiles(markedBook, 'ghost/\\u200bdir/');
  expect(directory.shown).toBe(2);
  expect(directory.other.map(item => item.path)).toEqual([visibilityPaths.dirCss]);
  expect(directory.assets.map(item => item.path)).toEqual([visibilityPaths.image]);
  expect(filterBookFiles(markedBook, 'ghost/%E2%80%8Bdir/').shown).toBe(0);
});

it('keeps raw and visible comparison keys independent even when paths look the same', () => {
  const marked = { id: 'marked', path: 'OPS/Cafe\u0301\u202E\u200B.css', mediaType: 'text/css', properties: [] };
  const literal = { ...marked, id: 'literal', path: 'OPS/Café\\u202E\\u200B.css' };
  const unmarked = { ...marked, id: 'unmarked', path: 'OPS/Café\u2065.css' };
  const synthetic = { ...book, spine: [], manifest: [literal, marked, unmarked] };
  const both = filterBookFiles(synthetic, 'CAFÉ\\u202e\\u200b.CSS');
  expect(both.shown).toBe(2);
  expect(both.other[0]).toBe(literal);
  expect(both.other[1]).toBe(marked);
  const raw = filterBookFiles(synthetic, 'CAFÉ\u202E\u200B.CSS');
  expect(raw.shown).toBe(1);
  expect(raw.other[0]).toBe(marked);
  for (const query of ['\u202E\\u200B', '\\u202E\u200B', '\\u2065']) expect(filterBookFiles(synthetic, query).shown).toBe(0);
  expect(filterBookFiles(synthetic, '\u2065').other[0]).toBe(unmarked);
});

it('pins the 128 UTF-16 query bound, rejects the next unit without silently truncating and keeps total counts available', () => {
  expect(MAX_FILE_FILTER_LENGTH).toBe(128);
  for (const query of ['x'.repeat(128), '😀'.repeat(64), 'e\u0301'.repeat(64)]) expect(filterBookFiles(book, query).error).toBe('');
  for (const query of ['x'.repeat(129), '😀'.repeat(64) + 'x', ' '.repeat(129), 'e\u0301'.repeat(64) + 'x']) {
    expect(filterBookFiles(book, query)).toMatchObject({ spine: [], other: [], assets: [], shown: 0, total: 10, filtered: true,
      error: '文件筛选最多 128 个 UTF-16 字符，请缩短或清空；未执行筛选。' });
  }
  expect(filterBookFiles(book, '').shown).toBe(10);
});

it('counts spine occurrences rather than distinct ZIP records and does not duplicate navigation when it is already in the spine', () => {
  const navigation = book.manifest.find(item => item.path === paths.nav)!;
  const repeated = { ...book, spine: [...book.spine, { ...navigation, linear: false }, book.spine[0]] };
  const result = filterBookFiles(repeated, 'xhtml');
  expect(result).toMatchObject({ shown: 5, total: 11 });
  expect(result.spine.map(row => row.index)).toEqual([0, 1, 2, 3]);
  expect(result.other.map(item => item.path)).toEqual([filterPaths.outside]);
  expect(filterBookFiles(repeated, 'one.xhtml').spine.map(row => row.index)).toEqual([0, 3]);
});

it('does not read original bytes, source changes or metadata and cannot alter frozen spine/manifest items', () => {
  const protectedBook = { ...book, spine: Object.freeze(book.spine.map(item => Object.freeze({ ...item }))),
    manifest: Object.freeze(book.manifest.map(item => Object.freeze({ ...item }))) } as unknown as BookProject;
  for (const name of ['originalEntries', 'changes', 'title', 'filename']) Object.defineProperty(protectedBook, name,
    { get: () => { throw new Error(`unexpected ${name} read`); } });
  const result = filterBookFiles(protectedBook, 'styles'); expect(result.shown).toBe(5);
  expect(result.other[0]).toBe(protectedBook.manifest.find(item => item.path === paths.css));
  expect(bookText(book, paths.one)).toBe(filterSource); expect(book.changes.size).toBe(0);
  expect(book.spine.map(item => item.path)).toEqual([paths.one, paths.two]);
});

it('only clears for an unconsumed plain Escape, not IME, modifiers, repeats or another key', () => {
  const event = { key: 'Escape', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false,
    isComposing: false, repeat: false, defaultPrevented: false };
  expect(clearsFileFilter(event)).toBe(true);
  for (const change of [{ key: 'Enter' }, { ctrlKey: true }, { metaKey: true }, { altKey: true }, { shiftKey: true },
    { isComposing: true }, { repeat: true }, { defaultPrevented: true }, { getModifierState: (key: string) => key === 'AltGraph' }]) {
    expect(clearsFileFilter({ ...event, ...change })).toBe(false);
  }
});
