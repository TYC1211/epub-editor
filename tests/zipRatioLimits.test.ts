import { createHash } from 'node:crypto';
import { crc32, inflateRawSync, inflateSync } from 'node:zlib';
import JSZip from 'jszip';
import { beforeAll, expect, it, vi } from 'vitest';
import { bookText, checkBook, exportEpub, importEpub, updateBookText, type BookProject } from '../src/core/epub';
import { inspectZip, ZIP_LIMITS } from '../src/core/zip';
import { paths } from './fixtures/book';
import { fixtureZipEnd } from './fixtures/zipEntryLimits';
import { createZipRatioFixture, ratioAssetPath, ratioCompressedBytes, ratioEditedText, ratioEntryBytes, ratioOriginalText,
  ratioSource, zipRatioLimit, zipRatioThreshold } from './fixtures/zipRatioLimits';

const hash = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
let exact: Awaited<ReturnType<typeof createZipRatioFixture>>, over: typeof exact, book: BookProject;
beforeAll(async () => {
  exact = await createZipRatioFixture(); over = await createZipRatioFixture(ratioEntryBytes + 1);
  book = await importEpub(exact.bytes, 'ratio-300.epub');
});

function method(bytes: Uint8Array) { return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint16(fixtureZipEnd(bytes).last + 10, true); }
async function unchanged(project: BookProject, output: Uint8Array, source = ratioSource) {
  const independent = await JSZip.loadAsync(output, { checkCRC32: true });
  expect(Object.keys(independent.files).sort()).toEqual([...project.originalEntries.keys()].sort());
  for (const [path, bytes] of project.originalEntries) expect(hash(await independent.file(path)!.async('uint8array'))).toBe(
    hash(path === paths.one ? new TextEncoder().encode(source) : bytes));
}

it('pins a real 300x stream and next-byte PNG with complete empty blocks, CRCs and 1x1 pixel data, not trailing padding or forged lengths', async () => {
  expect(ratioEntryBytes).toBe(ratioCompressedBytes * zipRatioLimit); expect(ratioEntryBytes).toBeGreaterThan(zipRatioThreshold);
  expect(zipRatioLimit).toBe(300); expect(zipRatioThreshold).toBe(1_048_576);
  expect(inspectZip(exact.bytes)).toHaveLength(10);
  expect(inspectZip(exact.bytes).at(-1)).toMatchObject({ path: ratioAssetPath, size: ratioEntryBytes, compressedSize: ratioCompressedBytes });
  for (const fixture of [exact, over]) {
    expect(hash(inflateRawSync(fixture.compressed))).toBe(hash(fixture.image));
    expect(fixture.compressed.length).toBe(ratioCompressedBytes);
    expect([...fixture.compressed.subarray(-5)]).toEqual([1, 0, 0, 255, 255]);
    const independent = await JSZip.loadAsync(fixture.bytes, { checkCRC32: true });
    expect(hash(await independent.file(ratioAssetPath)!.async('uint8array'))).toBe(hash(fixture.image));
    const bytes = Buffer.from(fixture.image), types: string[] = []; let offset = 8;
    expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    while (offset < bytes.length) {
      const length = bytes.readUInt32BE(offset), type = bytes.subarray(offset + 4, offset + 8).toString(); types.push(type);
      expect(crc32(bytes.subarray(offset + 4, offset + length + 8))).toBe(bytes.readUInt32BE(offset + length + 8));
      if (type === 'IHDR') { expect(bytes.readUInt32BE(offset + 8)).toBe(1); expect(bytes.readUInt32BE(offset + 12)).toBe(1); }
      if (type === 'IDAT') expect([...inflateSync(bytes.subarray(offset + 8, offset + length + 8))]).toEqual([0, 45, 110, 70, 255]);
      if (type === 'tEXt') { expect(bytes.subarray(offset + 8, offset + 18).toString()).toBe('Synthetic\0'); expect(bytes.subarray(offset + 18, offset + length + 8).every(byte => byte === 65)).toBe(true); }
      offset += length + 12;
    }
    expect(offset).toBe(bytes.length); expect(types).toEqual(['IHDR', 'IDAT', 'tEXt', 'IEND']);
  }
});

it('accepts exactly 300x and fully reads the declared resource without crossing other ZIP budgets', () => {
  const records = inspectZip(exact.bytes), largest = records.at(-1)!;
  expect(method(exact.bytes)).toBe(8); expect(largest.size / largest.compressedSize).toBe(300);
  expect(exact.bytes.length).toBeLessThan(ZIP_LIMITS.archive / 1000); expect(largest.size).toBeLessThan(ZIP_LIMITS.entry / 10);
  expect(records.reduce((sum, entry) => sum + entry.size, 0)).toBeLessThan(ZIP_LIMITS.total / 50);
  expect(book.originalEntries.get(ratioAssetPath)!.length).toBe(ratioEntryBytes);
  expect(hash(book.originalEntries.get(ratioAssetPath)!)).toBe(hash(exact.image)); expect(checkBook(book)).toEqual([]);
});

it('rejects an actual next byte at the same complete compressed size before JSZip loading', async () => {
  expect(over.image.length).toBe(ratioEntryBytes + 1); expect(over.compressed.length).toBe(ratioCompressedBytes);
  const load = vi.spyOn(JSZip, 'loadAsync');
  try {
    await expect(importEpub(over.bytes, 'ratio-over.epub')).rejects.toThrow('EPUB 解压大小或压缩比例超过安全限制');
    expect(load).not.toHaveBeenCalled();
  } finally { load.mockRestore(); }
  expect(book.changes.size).toBe(0);
});

it('exempts exactly 1 MiB from ratio checking but rejects the true next byte, and keeps the exempt export DEFLATE', async () => {
  const threshold = await createZipRatioFixture(zipRatioThreshold, false), next = await createZipRatioFixture(zipRatioThreshold + 1, false);
  expect(threshold.image.length / threshold.compressed.length).toBeGreaterThan(300);
  expect(next.image.length / next.compressed.length).toBeGreaterThan(300);
  const imported = await importEpub(threshold.bytes, 'ratio-threshold.epub');
  expect(hash(imported.originalEntries.get(ratioAssetPath)!)).toBe(hash(threshold.image));
  await expect(importEpub(next.bytes, 'ratio-threshold-over.epub')).rejects.toThrow('压缩比例');
  const output = await exportEpub(imported); expect(method(output)).toBe(8); await unchanged(imported, output);
  expect((await importEpub(output, 'threshold-roundtrip.epub')).originalEntries.get(ratioAssetPath)!.length).toBe(zipRatioThreshold);
});

it('round-trips an accepted exactly-300x book unmodified by falling back to STORE for only its newly over-compressed entry', async () => {
  const output = await exportEpub(book);
  const restored = await importEpub(output, 'ratio-roundtrip.epub');
  expect(method(output)).toBe(0); expect(restored.originalEntries.get(ratioAssetPath)!.length).toBe(ratioEntryBytes);
  expect(inspectZip(output).at(-1)).toMatchObject({ size: ratioEntryBytes, compressedSize: ratioEntryBytes });
  await unchanged(book, output); expect(book.changes.size).toBe(0);
});

it('round-trips a one-range CRLF chapter edit without changing or dropping the ratio-limited asset', async () => {
  const edited = ratioSource.replace(ratioOriginalText, ratioEditedText), project = updateBookText(book, paths.one, edited);
  const output = await exportEpub(project), restored = await importEpub(output, 'ratio-edited.epub');
  expect(bookText(restored, paths.one)).toBe(edited); expect(method(output)).toBe(0); await unchanged(book, output, edited);
  expect(book.changes.size).toBe(0); expect(project.changes.size).toBe(1);
});

it('uses one bounded regeneration for all offending entries, not one whole-archive compression pass per resource', async () => {
  const multiple = await createZipRatioFixture(ratioEntryBytes, true, 2), imported = await importEpub(multiple.bytes, 'ratio-multiple.epub');
  const generate = vi.spyOn(JSZip.prototype, 'generateAsync');
  let output: Uint8Array;
  try { output = await exportEpub(imported); expect(generate).toHaveBeenCalledTimes(2); }
  finally { generate.mockRestore(); }
  const records = inspectZip(output!);
  for (const path of multiple.assetPaths) expect(records.find(record => record.path === path)).toMatchObject({ size: ratioEntryBytes, compressedSize: ratioEntryBytes });
  expect(records.find(record => record.path === paths.css)!.compressedSize).toBeLessThan(records.find(record => record.path === paths.css)!.size);
  const restored = await importEpub(output!, 'ratio-multiple-roundtrip.epub'); expect(restored.originalEntries.size).toBe(11);
});

it('classifies all actual ratio offenders only after structural/size validation, with immutable paths and unchanged rejection text', async () => {
  const malformedRatio = await createZipRatioFixture(ratioEntryBytes, false, 2);
  let error: unknown; try { inspectZip(malformedRatio.bytes); } catch (failure) { error = failure; }
  expect(error).toMatchObject({ name: 'ZipCompressionRatioError', paths: malformedRatio.assetPaths,
    message: 'EPUB 解压大小或压缩比例超过安全限制。' });
  expect(Object.isFrozen((error as { paths: readonly string[] }).paths)).toBe(true);
  const damaged = new Uint8Array(malformedRatio.bytes), { last } = fixtureZipEnd(damaged);
  new DataView(damaged.buffer).setUint16(last + 10, 99, true);
  expect(() => inspectZip(damaged)).toThrow('不支持加密或异常 ZIP 条目');
});

it('refuses a generated archive above 64 MiB after STORE fallback while retaining the accepted original book and resources', async () => {
  const large = await createZipRatioFixture(22 * 1024 * 1024, true, 3), imported = await importEpub(large.bytes, 'ratio-store-over-archive.epub');
  expect(inspectZip(large.bytes)).toHaveLength(12); expect(inspectZip(large.bytes).reduce((sum, entry) => sum + entry.size, 0)).toBeLessThan(ZIP_LIMITS.total);
  expect(large.bytes.length).toBeLessThan(ZIP_LIMITS.archive); expect(large.image.length).toBeLessThan(ZIP_LIMITS.entry);
  await expect(exportEpub(imported)).rejects.toThrow('EPUB 压缩包超过 64 MiB 限制');
  expect(imported.changes.size).toBe(0);
  for (const path of large.assetPaths) expect(hash(imported.originalEntries.get(path)!)).toBe(hash(large.image));
}, 45_000);
