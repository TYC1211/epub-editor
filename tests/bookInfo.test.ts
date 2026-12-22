import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import JSZip from 'jszip';
import { exportEpub, importEpub } from '../src/core/epub';
import { readBookMetadata } from '../src/core/bookInfo';
import { createFixture } from './fixtures/book';

it('reads namespace-aware metadata and the selected primary identifier without changing book', async () => {
  const book = await importEpub(readFileSync(new URL('../public/latest-test.epub', import.meta.url)), 'test.epub');
  const metadata = readBookMetadata(book);
  expect(metadata.titles).toEqual(['页间编辑器 · 最新版本综合测试']);
  expect(metadata.creators).toEqual(['页间测试用例']);
  expect(metadata.languages).toEqual(['zh-CN']);
  expect(metadata.primaryIdentifier).toBe(metadata.identifiers[0]);
  expect(metadata.modified).toBe('2026-09-30T00:00:00Z');
  expect(book.changes.size).toBe(0);
});
it('preserves multiple values and decoded text but excludes similarly named foreign elements', async () => {
  const book = await importEpub(await createFixture(), 'test.epub');
  const decoder = new TextDecoder();
  const xml = decoder.decode(book.originalEntries.get(book.packagePath)).replace('<dc:language>', '<dc:creator>甲 &amp; 乙</dc:creator><dc:creator>丙</dc:creator><creator xmlns="urn:other">忽略</creator><dc:language>');
  book.originalEntries.set(book.packagePath, new TextEncoder().encode(xml));
  const metadata = readBookMetadata(book);
  expect(metadata.creators).toEqual(['甲 & 乙', '丙']);
  expect(metadata.version).toBe('3.0');
});

it('displays titles using EPUB ASCII whitespace rules without rewriting OPF', async () => {
  const fixture = await JSZip.loadAsync(await createFixture());
  const path = 'OPS/book.opf';
  const opf = (await fixture.file(path)!.async('string')).replace('<dc:title>页间示例</dc:title>',
    '<dc:title> \n A\t  Book&#160; </dc:title><dc:title>\n \t </dc:title><dc:title> &#160;译  本 </dc:title>');
  const raw = new TextEncoder().encode(opf);
  const book = await importEpub(await createFixture({ [path]: raw }), 'test.epub');
  expect(book.title).toBe('A Book\u00a0');
  expect(readBookMetadata(book).titles).toEqual([book.title, '\u00a0译 本']);
  const output = await JSZip.loadAsync(await exportEpub(book), { checkCRC32: true });
  expect(await output.file(path)!.async('uint8array')).toEqual(raw);
});
