import { beforeAll, expect, it } from 'vitest';
import { bookText, checkBook, importEpub, updateBookText, type BookProject } from '../src/core/epub';
import { sameSearchFiles, searchFiles, searchText, type SearchFile } from '../src/core/search';
import { paths } from './fixtures/book';
import { createSearchLimitFixture, firstScanSource, navScanSource, scanParagraph, scanQuery, searchScanLimit } from './fixtures/searchLimits';

let book: BookProject, files: SearchFile[];
beforeAll(async () => {
  const fixture = await createSearchLimitFixture(); book = await importEpub(fixture.bytes, 'search-limit.epub'); files = fixture.files;
}, 30_000);

it('pins exactly sixteen million UTF-16 source units and includes each spine/manifest XHTML once, but not matching CSS or package metadata', () => {
  expect(files).toHaveLength(22); expect(book.spine).toHaveLength(21);
  expect(files.reduce((sum, file) => sum + file.source.length, 0)).toBe(searchScanLimit);
  expect(files.every(file => file.source.length < 1_000_000)).toBe(true);
  expect(files.reduce((sum, file) => sum + new TextEncoder().encode(file.source).length, 0)).toBeGreaterThan(searchScanLimit);
  expect(searchFiles(book, paths.one, firstScanSource)).toEqual(files);
  expect(new Set(searchFiles(book, paths.one, firstScanSource).map(file => file.path)).size).toBe(22);
  expect(bookText(book, paths.css)).toContain(scanQuery); expect(bookText(book, book.packagePath)).toContain(scanQuery); expect(checkBook(book)).toEqual([]);
}, 20_000);

it('processes the final entire file at the exact scan limit in text and source mode, returning original UTF-16 ranges rather than edit matches', () => {
  for (const sourceMode of [false, true]) {
    const report = searchText(files, scanQuery, true, sourceMode);
    expect(report.truncated).toBe(false); expect(report.skipped).toEqual([]); expect(report.hits.map(hit => hit.path)).toEqual([paths.one, paths.nav]);
    for (const hit of report.hits) {
      const source = hit.path === paths.one ? firstScanSource : navScanSource;
      const start = source.indexOf(scanParagraph);
      expect(hit.from).toBe(start); expect(hit.to).toBe(start + scanParagraph.length + (sourceMode ? 1 : 0));
      expect(hit.source).toBe(source); expect(source.slice(hit.from, hit.to)).toBe(scanParagraph + (sourceMode ? '\r' : ''));
      expect(hit.nodeId === null).toBe(sourceMode);
    }
  }
  expect(book.changes.size).toBe(0);
}, 20_000);

it('rejects the entire crossing file after one extra source unit without reporting it as invalid XML or partially searching its early hit', () => {
  const over = [{ ...files[0], source: files[0].source + ' ' }, ...files.slice(1)];
  for (const sourceMode of [false, true]) {
    const report = searchText(over, scanQuery, true, sourceMode);
    expect(report.truncated).toBe(true); expect(report.skipped).toEqual([]); expect(report.hits.map(hit => hit.path)).toEqual([paths.one]);
    expect(report.hits[0].source).toBe(firstScanSource + ' ');
  }
  expect(searchText(over, '肯定不存在', true).hits).toEqual([]); expect(searchText(over, '肯定不存在', true).truncated).toBe(true);
}, 20_000);

it('starts a fresh budget for single-file scope and ignores prior rejected reports when corrected or searched again', () => {
  const over = [{ ...files[0], source: files[0].source + ' ' }, ...files.slice(1)];
  expect(searchText(over, scanQuery, true, true).truncated).toBe(true);
  const selected = over.filter(file => file.path === paths.nav);
  for (const sourceMode of [false, true]) {
    const report = searchText(selected, scanQuery, true, sourceMode);
    expect(report.hits.map(hit => hit.path)).toEqual([paths.nav]); expect(report.truncated).toBe(false); expect(report.skipped).toEqual([]);
  }
  expect(searchText(files, scanQuery, true, true).truncated).toBe(false);
  expect(searchText(files, '  ').truncated).toBe(false);
  expect(book.changes.size).toBe(0);
}, 20_000);

it('charges an invalid in-budget XHTML file before skipping its text parse, so invalid files cannot make room beyond the scan limit', () => {
  const broken = { ...files[1], source: files[1].source.slice(0, -7) + '<!bad!!' };
  expect(broken.source.length).toBe(files[1].source.length);
  const over = [{ ...files[0], source: files[0].source + ' ' }, broken, ...files.slice(2)];
  const report = searchText(over, scanQuery, true);
  expect(report.skipped).toEqual([broken.path]); expect(report.truncated).toBe(true); expect(report.hits.map(hit => hit.path)).toEqual([paths.one]);
  const raw = searchText(over, scanQuery, true, true);
  expect(raw.skipped).toEqual([]); expect(raw.truncated).toBe(true); expect(raw.hits.map(hit => hit.path)).toEqual([paths.one]);
}, 20_000);

it('preserves search identity during navigation but incorporates current unsaved source and committed changes before rechecking the budget', () => {
  const baseline = searchFiles(book, paths.one, firstScanSource);
  expect(sameSearchFiles(baseline, searchFiles(book, paths.nav, navScanSource))).toBe(true);
  const pending = searchFiles(book, paths.one, firstScanSource + ' ');
  expect(sameSearchFiles(baseline, pending)).toBe(false);
  const changed = updateBookText(book, paths.one, firstScanSource + ' ');
  const elsewhere = searchFiles(changed, paths.nav, navScanSource);
  expect(sameSearchFiles(pending, elsewhere)).toBe(true);
  expect(searchText(elsewhere, scanQuery, true, true).truncated).toBe(true);
  expect(book.changes.size).toBe(0); expect(bookText(book, paths.one)).toBe(firstScanSource);
}, 20_000);
