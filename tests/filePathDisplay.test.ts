import { expect, it } from 'vitest';
import { filePathDisplay } from '../src/core/filePathDisplay';
import { filterBookFiles } from '../src/core/fileFilter';
import type { BookProject, ManifestItem } from '../src/core/project';
import { checkBook, importEpub } from '../src/core/epub';
import { createVisibilityGroupsFixture, visibilityPaths } from './fixtures/filePathVisibility';

it.each(['OPS/附注😀/é.css', 'OPS/e\u0301.css', 'OPS/RTL/العربية.css', ' leading .css', 'plain.css'])('keeps ordinary spelling and basename %j without Unicode normalization or trimming', path => {
  expect(filePathDisplay(path)).toEqual({ path, basename: path.split('/').at(-1), markedCharacters: 0 });
});

it('marks all 22 explicitly supported invisible/directional BMP characters with uppercase escapes', () => {
  const codes = [0xad, 0x61c, 0x200b, 0x200c, 0x200d, 0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e,
    0x2060, 0x2061, 0x2062, 0x2063, 0x2064, 0x2066, 0x2067, 0x2068, 0x2069, 0xfeff];
  const original = String.fromCharCode(...codes) + '😀.css', expected = codes.map(code => `\\u${code.toString(16).toUpperCase().padStart(4, '0')}`).join('') + '😀.css';
  expect(filePathDisplay(original)).toEqual({ path: expected, basename: expected, markedCharacters: 22 });
  expect(original).toBe(String.fromCharCode(...codes) + '😀.css');
});

it('counts repeated occurrences in the full path even when the basename itself has no marker', () => {
  expect(filePathDisplay('OPS/\uFEFF\uFEFFdir/plain.css')).toEqual({ path: 'OPS/\\uFEFF\\uFEFFdir/plain.css', basename: 'plain.css', markedCharacters: 2 });
  expect(filePathDisplay('')).toEqual({ path: '', basename: '', markedCharacters: 0 });
});

it('does not pretend to cover every invisible, combining, variation or confusable character', () => {
  const path = '\u00A0\u034F\u180E\u200A\u2010\u2029\u202F\u2065\u206A\uFEFE\uFE0F\u{E0100}.css';
  expect(filePathDisplay(path)).toEqual({ path, basename: path, markedCharacters: 0 });
});

it('does not decode escapes, markup or URI references and never becomes a raw file identity', () => {
  for (const path of ['%EF%BB%BFnames.css', '&lt;img&gt;.css', '<img>.css', '\\uFEFFnames.css']) expect(filePathDisplay(path).path).toBe(path);
  const raw = '\uFEFFnames.css'; expect(filePathDisplay(raw).path).not.toBe(raw);
});

it('matches displayed paths while keeping original metadata keyed by raw names', () => {
  const plain: ManifestItem = { id: 'plain', path: 'names.css', mediaType: 'text/css', properties: [] };
  const marked: ManifestItem = { ...plain, id: 'marked', path: '\uFEFFnames.css' };
  const book = { spine: [], manifest: Object.freeze([Object.freeze(plain), Object.freeze(marked)]) } as unknown as BookProject;
  for (const item of book.manifest) filePathDisplay(item.path);
  expect(filterBookFiles(book, 'names.css').other).toEqual([plain, marked]);
  // Keep the existing query trim rule: leading FEFF in a query is whitespace,
  // even though FEFF in the stored file identity is a real preserved character.
  expect(filterBookFiles(book, '\uFEFFnames.css').other).toEqual([plain, marked]);
  expect(filterBookFiles(book, '\\uFEFF').other).toEqual([marked]);
  expect(filterBookFiles(book, '%EF%BB%BF').other).toEqual([]);
  expect(book.manifest[1]).toBe(marked); expect(marked.path).toBe('\uFEFFnames.css'); expect(marked.id).toBe('marked');
});

it('constructs a complete book with marked paths for chapters, styles and assets and no base-check issues', async () => {
  const book = await importEpub(await createVisibilityGroupsFixture(), 'path-groups.epub');
  expect(book.originalEntries.size).toBe(14); expect(book.manifest).toHaveLength(11); expect(book.spine).toHaveLength(2);
  expect(book.spine[1].path).toBe(visibilityPaths.second); expect(checkBook(book)).toEqual([]);
  for (const path of Object.values(visibilityPaths)) expect(book.originalEntries.has(path)).toBe(true);
  expect(filterBookFiles(book, visibilityPaths.second).spine.map(row => row.item.path)).toEqual([visibilityPaths.second]);
  expect(filterBookFiles(book, visibilityPaths.note).other.map(item => item.path)).toEqual([visibilityPaths.note]);
  expect(filterBookFiles(book, 'Ghost/\\uFEFFnote.xhtml').other.map(item => item.path)).toEqual([visibilityPaths.note]);
  expect(book.changes.size).toBe(0);
});
