import { createHash } from 'node:crypto';
import { crc32, inflateSync } from 'node:zlib';
import JSZip from 'jszip';
import { beforeAll, expect, it, vi } from 'vitest';
import { bookText, checkBook, exportEpub, importEpub, updateBookText, type BookProject } from '../src/core/epub';
import { inspectZip, readZip, ZIP_LIMITS } from '../src/core/zip';
import { paths } from './fixtures/book';
import { archiveAssetPaths, archiveEditedText, archiveOriginalText, archiveOversizeExportText, archiveSource, createZipArchiveFixture, zipArchiveByteLimit } from './fixtures/zipArchiveLimits';
import { fixtureZipEnd } from './fixtures/zipEntryLimits';

const hash = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
let exact: Awaited<ReturnType<typeof createZipArchiveFixture>>, over: typeof exact, book: BookProject;
beforeAll(async () => {
  exact = await createZipArchiveFixture(); over = await createZipArchiveFixture(1);
  book = await importEpub(exact.bytes, 'archive-exact.epub');
}, 30_000);

function verifyPng(value: Uint8Array) {
  const bytes = Buffer.from(value), types: string[] = []; let offset = 8;
  expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  while (offset < bytes.length) {
    const length = bytes.readUInt32BE(offset), type = bytes.subarray(offset + 4, offset + 8).toString(); types.push(type);
    expect(crc32(bytes.subarray(offset + 4, offset + length + 8))).toBe(bytes.readUInt32BE(offset + length + 8));
    if (type === 'IHDR') { expect(bytes.readUInt32BE(offset + 8)).toBe(1); expect(bytes.readUInt32BE(offset + 12)).toBe(1); }
    if (type === 'IDAT') expect([...inflateSync(bytes.subarray(offset + 8, offset + length + 8))]).toEqual([0, 45, 110, 70, 255]);
    if (type === 'tEXt') expect(bytes.subarray(offset + 8, offset + 18).toString()).toBe('Synthetic\0');
    offset += length + 12;
  }
  expect(offset).toBe(bytes.length); expect(types).toEqual(['IHDR', 'IDAT', 'tEXt', 'IEND']);
}

it('pins a full exactly-64-MiB package made of declared STORE PNG bytes, with no comments or trailing padding and distinct other budgets', () => {
  expect(ZIP_LIMITS.archive).toBe(zipArchiveByteLimit); expect(zipArchiveByteLimit).toBe(67_108_864);
  const records = inspectZip(exact.bytes); expect(records).toHaveLength(12);
  expect(records.reduce((sum, record) => sum + record.size, 0)).toBeLessThan(ZIP_LIMITS.total / 2);
  for (const [index, path] of archiveAssetPaths.entries()) {
    const size = exact.images[index].length;
    expect(size).toBeLessThan(ZIP_LIMITS.entry); expect(size).toBeGreaterThan(19 * 1024 * 1024);
    expect(records.find(record => record.path === path)).toMatchObject({ size, compressedSize: size });
    verifyPng(exact.images[index]);
  }
  for (const fixture of [exact, over]) {
    const { end, count } = fixtureZipEnd(fixture.bytes); expect(count).toBe(12);
    expect(end + 22).toBe(fixture.bytes.length); expect(new DataView(fixture.bytes.buffer).getUint16(end + 20, true)).toBe(0);
  }
  expect(over.images[2].length).toBe(exact.images[2].length + 1); verifyPng(over.images[2]);
});

it('fully reads all real resources at the archive byte limit with CRCs and unchanged book identity, rather than only accepting a directory', async () => {
  const independent = await JSZip.loadAsync(exact.bytes, { checkCRC32: true });
  expect(book.originalEntries.size).toBe(12); expect(book.manifest).toHaveLength(9); expect(book.spine).toHaveLength(2);
  for (const [path, bytes] of book.originalEntries) expect(hash(bytes)).toBe(hash(await independent.file(path)!.async('uint8array')));
  for (const [index, path] of archiveAssetPaths.entries()) expect(hash(book.originalEntries.get(path)!)).toBe(hash(exact.images[index]));
  expect(bookText(book, paths.one)).toBe(archiveSource); expect(checkBook(book)).toEqual([]); expect(book.changes.size).toBe(0);
}, 20_000);

it('exports the exact package and a one-range CRLF edit safely through the ratio fallback, with every unused large asset preserved', async () => {
  const edited = archiveSource.replace(archiveOriginalText, archiveEditedText), changed = updateBookText(book, paths.one, edited);
  for (const [project, source] of [[book, archiveSource], [changed, edited]] as const) {
    const output = await exportEpub(project), independent = await JSZip.loadAsync(output, { checkCRC32: true });
    expect(output.length).toBe(zipArchiveByteLimit - (source === archiveSource ? 0 : 6)); expect(inspectZip(output)).toHaveLength(12);
    expect(Object.keys(independent.files).sort()).toEqual([...book.originalEntries.keys()].sort());
    for (const [path, value] of book.originalEntries) expect(hash(await independent.file(path)!.async('uint8array'))).toBe(
      hash(path === paths.one ? new TextEncoder().encode(source) : value));
    for (const path of archiveAssetPaths) {
      const entry = inspectZip(output).find(record => record.path === path)!; expect(entry.compressedSize).toBe(entry.size);
    }
    expect(inspectZip(output)[0]).toMatchObject({ path: 'mimetype', size: 20, compressedSize: 20 });
  }
  expect(book.changes.size).toBe(0); expect(changed.changes.size).toBe(1);
}, 45_000);

it('rejects an actual generated next byte even for an equal-length chapter edit, without erasing the accepted book or its explicit change', async () => {
  const source = archiveSource.replace(archiveOriginalText, archiveOversizeExportText), changed = updateBookText(book, paths.one, source);
  expect(new TextEncoder().encode(source).length).toBe(new TextEncoder().encode(archiveSource).length);
  const generate = vi.spyOn(JSZip.prototype, 'generateAsync');
  try {
    await expect(exportEpub(changed)).rejects.toThrow('EPUB 压缩包超过 64 MiB 限制');
    expect(generate).toHaveBeenCalledTimes(2);
    const outputs = await Promise.all(generate.mock.results.map(result => result.value as Promise<Uint8Array>));
    expect(outputs[0].length).toBeLessThan(zipArchiveByteLimit); expect(outputs[1].length).toBe(zipArchiveByteLimit + 1);
  } finally { generate.mockRestore(); }
  expect(book.changes.size).toBe(0); expect(bookText(changed, paths.one)).toBe(source); expect(changed.changes.size).toBe(1);
  for (const [index, path] of archiveAssetPaths.entries()) expect(hash(changed.originalEntries.get(path)!)).toBe(hash(exact.images[index]));
}, 30_000);

it('rejects a complete CRC-valid 64-MiB-plus-one input before JSZip loading, preserving the previously accepted original', async () => {
  expect(over.bytes.length).toBe(zipArchiveByteLimit + 1);
  const independent = await JSZip.loadAsync(over.bytes, { checkCRC32: true });
  for (const [index, path] of archiveAssetPaths.entries()) expect(hash(await independent.file(path)!.async('uint8array'))).toBe(hash(over.images[index]));
  const load = vi.spyOn(JSZip, 'loadAsync');
  try {
    expect(() => inspectZip(over.bytes)).toThrow('EPUB 压缩包超过 64 MiB 限制');
    await expect(readZip(over.bytes)).rejects.toThrow('EPUB 压缩包超过 64 MiB 限制');
    await expect(importEpub(over.bytes, 'archive-over.epub')).rejects.toThrow('EPUB 压缩包超过 64 MiB 限制');
    expect(load).not.toHaveBeenCalled();
  } finally { load.mockRestore(); }
  expect(book.changes.size).toBe(0); expect(hash(book.originalEntries.get(archiveAssetPaths[2])!)).toBe(hash(exact.images[2]));
}, 20_000);
