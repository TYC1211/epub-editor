import { createHash } from 'node:crypto';
import { crc32, inflateRawSync, inflateSync } from 'node:zlib';
import JSZip from 'jszip';
import { beforeAll, expect, it, vi } from 'vitest';
import { bookText, checkBook, exportEpub, importEpub, updateBookText, type BookProject } from '../src/core/epub';
import { inspectZip, readZip, ZIP_LIMITS } from '../src/core/zip';
import { paths } from './fixtures/book';
import { fixtureZipEnd } from './fixtures/zipEntryLimits';
import { createZipSizeFixture, largeAssetPath, understateLastEntrySize, zipEntryByteLimit, zipSizeEditedText, zipSizeOriginalText } from './fixtures/zipSizeLimits';

const hash = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
let exact: Awaited<ReturnType<typeof createZipSizeFixture>>, over: typeof exact, book: BookProject;
beforeAll(async () => {
  exact = await createZipSizeFixture(); over = await createZipSizeFixture(zipEntryByteLimit + 1);
  book = await importEpub(exact.bytes, 'zip-entry-24m.epub');
}, 30_000);

it('pins the actual 24 MiB single-entry bytes and valid PNG payload, separately from the archive, count, ratio and total budgets', () => {
  expect(ZIP_LIMITS.entry).toBe(zipEntryByteLimit); expect(zipEntryByteLimit).toBe(25_165_824);
  const records = inspectZip(exact.bytes); expect(records).toHaveLength(10);
  const large = records.at(-1)!; expect(large.path).toBe(largeAssetPath); expect(large.size).toBe(zipEntryByteLimit);
  expect(large.compressedSize).toBeLessThan(large.size); expect(large.size / large.compressedSize).toBeLessThan(2);
  expect(exact.bytes.length).toBeLessThan(ZIP_LIMITS.archive / 2);
  expect(records.reduce((sum, record) => sum + record.size, 0)).toBeLessThan(ZIP_LIMITS.total / 4);
  for (const fixture of [exact, over]) {
    const bytes = Buffer.from(fixture.image); expect(bytes.length).toBe(fixture.length);
    expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const chunks: string[] = []; let offset = 8;
    while (offset < bytes.length) {
      const size = bytes.readUInt32BE(offset), type = bytes.subarray(offset + 4, offset + 8).toString(); chunks.push(type);
      expect(crc32(bytes.subarray(offset + 4, offset + 8 + size))).toBe(bytes.readUInt32BE(offset + 8 + size));
      if (type === 'IHDR') { expect(bytes.readUInt32BE(offset + 8)).toBe(1); expect(bytes.readUInt32BE(offset + 12)).toBe(1); }
      if (type === 'IDAT') expect([...inflateSync(bytes.subarray(offset + 8, offset + 8 + size))]).toEqual([0, 45, 110, 70, 255]);
      if (type === 'tEXt') expect(bytes.subarray(offset + 8, offset + 18).toString()).toBe('Synthetic\0');
      offset += size + 12;
    }
    expect(offset).toBe(bytes.length); expect(chunks).toEqual(['IHDR', 'IDAT', 'tEXt', 'IEND']);
  }
});

it('fully inflates and checks a real DEFLATE entry exactly at 24 MiB and imports it as an unchanged declared PNG asset', async () => {
  const independent = await JSZip.loadAsync(exact.bytes, { checkCRC32: true });
  expect(book.originalEntries.size).toBe(10); expect(book.manifest).toHaveLength(7); expect(book.spine).toHaveLength(2);
  expect(book.manifest.find(item => item.path === largeAssetPath)).toMatchObject({ mediaType: 'image/png' });
  expect(book.originalEntries.get(largeAssetPath)!.length).toBe(zipEntryByteLimit);
  for (const [path, value] of book.originalEntries) expect(hash(value)).toBe(hash(await independent.file(path)!.async('uint8array')));
  expect(hash(book.originalEntries.get(largeAssetPath)!)).toBe(hash(exact.image));
  expect(bookText(book, paths.one)).toBe(exact.source); expect(checkBook(book)).toEqual([]); expect(book.changes.size).toBe(0);
}, 20_000);

it('exports the complete 24 MiB asset unchanged before and after a single CRLF-preserving chapter edit, without dropping unused resources', async () => {
  const edited = exact.source.replace(zipSizeOriginalText, zipSizeEditedText), changed = updateBookText(book, paths.one, edited);
  for (const [project, source] of [[book, exact.source], [changed, edited]] as const) {
    const output = await exportEpub(project), zip = await JSZip.loadAsync(output, { checkCRC32: true });
    expect(inspectZip(output).at(-1)).toMatchObject({ path: largeAssetPath, size: zipEntryByteLimit });
    expect(Object.keys(zip.files).sort()).toEqual([...book.originalEntries.keys()].sort());
    for (const [path, value] of book.originalEntries) {
      const expected = path === paths.one ? new TextEncoder().encode(source) : value;
      expect(hash(await zip.file(path)!.async('uint8array'))).toBe(hash(expected));
    }
    expect(inspectZip(output)[0]).toMatchObject({ path: 'mimetype', size: 20, compressedSize: 20 });
  }
  expect(book.changes.size).toBe(0); expect(changed.changes.size).toBe(1);
}, 30_000);

it('rejects a complete valid 24 MiB plus one-byte resource before JSZip loading/inflation, not just a forged declaration', async () => {
  const independent = await JSZip.loadAsync(over.bytes, { checkCRC32: true });
  const actual = await independent.file(largeAssetPath)!.async('uint8array');
  expect(actual.length).toBe(zipEntryByteLimit + 1); expect(hash(actual)).toBe(hash(over.image));
  expect(fixtureZipEnd(over.bytes).count).toBe(10);
  const load = vi.spyOn(JSZip, 'loadAsync');
  try {
    expect(() => inspectZip(over.bytes)).toThrow('EPUB 解压大小或压缩比例超过安全限制');
    await expect(readZip(over.bytes)).rejects.toThrow('EPUB 解压大小或压缩比例超过安全限制');
    await expect(importEpub(over.bytes, 'zip-entry-over.epub')).rejects.toThrow('EPUB 解压大小或压缩比例超过安全限制');
    expect(load).not.toHaveBeenCalled();
  } finally { load.mockRestore(); }
  expect(book.changes.size).toBe(0); expect(hash(book.originalEntries.get(largeAssetPath)!)).toBe(hash(exact.image));
}, 20_000);

it('rejects the actual next byte during bounded inflation when both declarations understate the last entry as exactly 24 MiB', async () => {
  const bytes = understateLastEntrySize(over.bytes), { last, local } = fixtureZipEnd(bytes), view = new DataView(bytes.buffer);
  expect(view.getUint32(last + 24, true)).toBe(zipEntryByteLimit); expect(view.getUint32(local + 22, true)).toBe(zipEntryByteLimit);
  expect(inspectZip(bytes).at(-1)).toMatchObject({ path: largeAssetPath, size: zipEntryByteLimit });
  const before = fixtureZipEnd(over.bytes), original = new DataView(over.bytes.buffer);
  expect(view.getUint32(last + 16, true)).toBe(original.getUint32(before.last + 16, true));
  const dataStart = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
  const compressed = bytes.subarray(dataStart, dataStart + view.getUint32(last + 20, true));
  const decoded = inflateRawSync(compressed);
  expect(decoded.length).toBe(zipEntryByteLimit + 1); expect(hash(decoded)).toBe(hash(over.image));
  const load = vi.spyOn(JSZip, 'loadAsync');
  try {
    await expect(importEpub(bytes, 'zip-entry-understated.epub')).rejects.toThrow(`解压数据超出声明大小：${largeAssetPath}`);
    expect(load).toHaveBeenCalledTimes(1);
  } finally { load.mockRestore(); }
  expect(book.changes.size).toBe(0); expect(book.originalEntries.get(largeAssetPath)!.length).toBe(zipEntryByteLimit);
}, 20_000);

it('also accepts an actual 24 MiB STORE entry with complete byte verification rather than treating DEFLATE as the only supported method', async () => {
  const stored = await createZipSizeFixture(zipEntryByteLimit, 'STORE', exact.image), { last, local } = fixtureZipEnd(stored.bytes), view = new DataView(stored.bytes.buffer);
  expect(view.getUint16(last + 10, true)).toBe(0); expect(view.getUint16(local + 8, true)).toBe(0);
  expect(inspectZip(stored.bytes).at(-1)).toMatchObject({ size: zipEntryByteLimit, compressedSize: zipEntryByteLimit });
  const imported = await importEpub(stored.bytes, 'zip-entry-stored.epub');
  expect(hash(imported.originalEntries.get(largeAssetPath)!)).toBe(hash(exact.image));
  expect(checkBook(imported)).toEqual([]); expect(imported.changes.size).toBe(0);
}, 20_000);
