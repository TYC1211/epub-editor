import { createHash } from 'node:crypto';
import { crc32, inflateRawSync, inflateSync } from 'node:zlib';
import JSZip from 'jszip';
import { beforeAll, expect, it, vi } from 'vitest';
import { bookText, checkBook, exportEpub, importEpub, updateBookText, type BookProject } from '../src/core/epub';
import { inspectZip, readZip, ZIP_LIMITS } from '../src/core/zip';
import { paths } from './fixtures/book';
import { fixtureZipEnd } from './fixtures/zipEntryLimits';
import { createZipTotalFixture, totalAssetPaths, totalEditedText, totalOriginalText, totalSource, understateLastTotalEntry, zipTotalByteLimit } from './fixtures/zipTotalLimits';

const hash = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
let exact: Awaited<ReturnType<typeof createZipTotalFixture>>, over: typeof exact, book: BookProject;
beforeAll(async () => {
  exact = await createZipTotalFixture(); over = await createZipTotalFixture(1); book = await importEpub(exact.bytes, 'zip-total-exact.epub');
}, 90_000);

function verifyPng(value: Uint8Array) {
  const bytes = Buffer.from(value), types: string[] = []; let offset = 8;
  expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  while (offset < bytes.length) {
    const length = bytes.readUInt32BE(offset), type = bytes.subarray(offset + 4, offset + 8).toString(); types.push(type);
    expect(crc32(bytes.subarray(offset + 4, offset + length + 8))).toBe(bytes.readUInt32BE(offset + length + 8));
    if (type === 'IHDR') { expect(bytes.readUInt32BE(offset + 8)).toBe(1); expect(bytes.readUInt32BE(offset + 12)).toBe(1); }
    if (type === 'IDAT') expect([...inflateSync(bytes.subarray(offset + 8, offset + length + 8))]).toEqual([0, 45, 110, 70, 255]);
    if (type === 'tEXt') { expect(bytes.subarray(offset + 8, offset + 18).toString()).toBe('Synthetic\0'); expect(bytes.subarray(offset + 18, offset + length + 8).every(byte => byte >= 65 && byte <= 68)).toBe(true); }
    offset += length + 12;
  }
  expect(offset).toBe(bytes.length); expect(types).toEqual(['IHDR', 'IDAT', 'tEXt', 'IEND']);
}

it('pins the full actual 128-MiB cumulative bytes with 15 complete files and moderate compression, independently of the other ZIP budgets', () => {
  expect(zipTotalByteLimit).toBe(134_217_728); expect(ZIP_LIMITS.total).toBe(zipTotalByteLimit);
  const records = inspectZip(exact.bytes); expect(records).toHaveLength(15);
  expect(records.reduce((sum, record) => sum + record.size, 0)).toBe(zipTotalByteLimit);
  expect(exact.otherBytes + exact.images.reduce((sum, image) => sum + image.length, 0)).toBe(zipTotalByteLimit);
  expect(exact.bytes.length).toBeLessThan(ZIP_LIMITS.archive); expect(over.bytes.length).toBeLessThan(ZIP_LIMITS.archive);
  for (const [index, path] of totalAssetPaths.entries()) {
    const record = records.find(value => value.path === path)!;
    expect(record.size).toBe(exact.images[index].length); expect(record.size).toBeLessThan(ZIP_LIMITS.entry);
    expect(record.size / record.compressedSize).toBeGreaterThan(2); expect(record.size / record.compressedSize).toBeLessThan(10);
  }
  expect(over.images[5].length).toBe(exact.images[5].length + 1);
  for (const image of [exact.images[0], exact.images[5], over.images[5]]) verifyPng(image);
});

it('actually reads and CRC-checks all 128 MiB into an unchanged book, including the last declared but unreferenced resource', async () => {
  const independent = await JSZip.loadAsync(exact.bytes, { checkCRC32: true });
  expect(book.originalEntries.size).toBe(15); expect(book.manifest).toHaveLength(12); expect(book.spine).toHaveLength(2);
  expect([...book.originalEntries.values()].reduce((sum, bytes) => sum + bytes.length, 0)).toBe(zipTotalByteLimit);
  for (const [path, bytes] of book.originalEntries) expect(hash(bytes)).toBe(hash(await independent.file(path)!.async('uint8array')));
  for (const [index, path] of totalAssetPaths.entries()) expect(hash(book.originalEntries.get(path)!)).toBe(hash(exact.images[index]));
  expect(bookText(book, paths.one)).toBe(totalSource); expect(checkBook(book)).toEqual([]); expect(book.changes.size).toBe(0);
}, 45_000);

async function verifyExport(project: BookProject, source: string) {
  const generate = vi.spyOn(JSZip.prototype, 'generateAsync');
  try {
    const output = await exportEpub(project), independent = await JSZip.loadAsync(output, { checkCRC32: true });
    expect(output.length).toBeLessThan(ZIP_LIMITS.archive);
    expect(inspectZip(output).reduce((sum, record) => sum + record.size, 0)).toBe(zipTotalByteLimit);
    expect(Object.keys(independent.files).sort()).toEqual([...book.originalEntries.keys()].sort());
    for (const [path, value] of book.originalEntries) expect(hash(await independent.file(path)!.async('uint8array'))).toBe(
      hash(path === paths.one ? new TextEncoder().encode(source) : value));
    const restored = await importEpub(output, 'zip-total-restored.epub'); expect(bookText(restored, paths.one)).toBe(source);
    expect(generate).toHaveBeenCalledTimes(1);
  } finally { generate.mockRestore(); }
}

it('exports all original cumulative-limit resources byte-for-byte and reimports them without ratio fallback', async () => {
  await verifyExport(book, totalSource); expect(book.changes.size).toBe(0);
}, 90_000);

it('exports one equal-byte CRLF edit at the cumulative limit with all other actual resources preserved', async () => {
  const edited = totalSource.replace(totalOriginalText, totalEditedText), changed = updateBookText(book, paths.one, edited);
  expect(new TextEncoder().encode(edited).length).toBe(new TextEncoder().encode(totalSource).length);
  await verifyExport(changed, edited);
  expect(book.changes.size).toBe(0); expect(changed.changes.size).toBe(1);
}, 90_000);

it('refuses an actual generated cumulative next byte after a valid one-byte text edit without losing the explicit source or original assets', async () => {
  const source = totalSource.replace(totalOriginalText, totalOriginalText + '!'), changed = updateBookText(book, paths.one, source);
  expect(new TextEncoder().encode(source).length).toBe(new TextEncoder().encode(totalSource).length + 1);
  expect(checkBook(changed)).toEqual([]);
  const generate = vi.spyOn(JSZip.prototype, 'generateAsync');
  try {
    await expect(exportEpub(changed)).rejects.toThrow('EPUB 解压大小或压缩比例超过安全限制');
    expect(generate).toHaveBeenCalledTimes(1);
    const output = await (generate.mock.results[0].value as Promise<Uint8Array>);
    expect(output.length).toBeLessThan(ZIP_LIMITS.archive);
    const independent = await JSZip.loadAsync(output, { checkCRC32: true }); let actualTotal = 0;
    for (const [path, value] of book.originalEntries) {
      const actual = await independent.file(path)!.async('uint8array'); actualTotal += actual.length;
      expect(hash(actual)).toBe(hash(path === paths.one ? new TextEncoder().encode(source) : value));
    }
    expect(actualTotal).toBe(zipTotalByteLimit + 1);
  } finally { generate.mockRestore(); }
  expect(book.changes.size).toBe(0); expect(changed.changes.size).toBe(1); expect(bookText(changed, paths.one)).toBe(source);
}, 90_000);

it('rejects a genuine complete next cumulative byte before JSZip loading without changing the previously accepted book', async () => {
  const independent = await JSZip.loadAsync(over.bytes, { checkCRC32: true });
  let total = 0;
  for (const entry of Object.values(independent.files)) total += (await entry.async('uint8array')).length;
  expect(total).toBe(zipTotalByteLimit + 1); expect(hash(await independent.file(totalAssetPaths[5])!.async('uint8array'))).toBe(hash(over.images[5]));
  const load = vi.spyOn(JSZip, 'loadAsync');
  try {
    expect(() => inspectZip(over.bytes)).toThrow('EPUB 解压大小或压缩比例超过安全限制');
    await expect(readZip(over.bytes)).rejects.toThrow('EPUB 解压大小或压缩比例超过安全限制');
    await expect(importEpub(over.bytes, 'zip-total-over.epub')).rejects.toThrow('EPUB 解压大小或压缩比例超过安全限制');
    expect(load).not.toHaveBeenCalled();
  } finally { load.mockRestore(); }
  expect(book.changes.size).toBe(0);
}, 45_000);

it('still refuses actual last-entry inflation after both declarations are lowered one byte to make the declared cumulative sum acceptable', async () => {
  const bytes = understateLastTotalEntry(over.bytes), { last, local } = fixtureZipEnd(bytes), view = new DataView(bytes.buffer);
  expect(inspectZip(bytes).reduce((sum, record) => sum + record.size, 0)).toBe(zipTotalByteLimit);
  const dataStart = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
  const decoded = inflateRawSync(bytes.subarray(dataStart, dataStart + view.getUint32(last + 20, true)));
  expect(decoded.length).toBe(over.images[5].length); expect(hash(decoded)).toBe(hash(over.images[5]));
  const load = vi.spyOn(JSZip, 'loadAsync');
  try {
    await expect(importEpub(bytes, 'zip-total-understated.epub')).rejects.toThrow(`解压数据超出声明大小：${totalAssetPaths[5]}`);
    expect(load).toHaveBeenCalledTimes(1);
  } finally { load.mockRestore(); }
  expect(book.changes.size).toBe(0); expect(hash(book.originalEntries.get(totalAssetPaths[5])!)).toBe(hash(exact.images[5]));
}, 45_000);
