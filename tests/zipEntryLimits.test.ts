import { beforeAll, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import { bookText, checkBook, exportEpub, importEpub, type BookProject } from '../src/core/epub';
import { inspectZip, readZip, ZIP_LIMITS } from '../src/core/zip';
import { corruptLastEntryCrc, createZipEntryFixture, directoryPaths, extraCssText, fixtureZipEnd, zipEntryLimit } from './fixtures/zipEntryLimits';

let exact: Awaited<ReturnType<typeof createZipEntryFixture>>, over: typeof exact, book: BookProject;
beforeAll(async () => {
  exact = await createZipEntryFixture(); over = await createZipEntryFixture(zipEntryLimit + 1);
  book = await importEpub(exact.bytes, 'zip-3000.epub');
}, 30_000);

it('accepts 3000 real distinct file records, verifies every declared size/CRC during reading, and imports the complete manifest without modifying it', async () => {
  expect(ZIP_LIMITS.count).toBe(zipEntryLimit); expect(fixtureZipEnd(exact.bytes).count).toBe(zipEntryLimit);
  const records = inspectZip(exact.bytes); expect(records).toHaveLength(zipEntryLimit); expect(new Set(records.map(record => record.path)).size).toBe(zipEntryLimit);
  expect(records.at(-1)?.path).toBe(exact.lastPath); expect(book.originalEntries.size).toBe(zipEntryLimit);
  expect(book.manifest).toHaveLength(2997); expect(book.spine).toHaveLength(2); expect(bookText(book, exact.lastPath)).toBe(extraCssText(2991));
  const independentlyLoaded = await JSZip.loadAsync(exact.bytes, { checkCRC32: true });
  for (const [path, value] of book.originalEntries) expect(value).toEqual(await independentlyLoaded.file(path)!.async('uint8array'));
  expect(checkBook(book)).toEqual([]); expect(book.changes.size).toBe(0);
}, 20_000);

it('exports all 3000 file entries unchanged, with mimetype first and uncompressed, rather than dropping otherwise-unused styles', async () => {
  const bytes = await exportEpub(book), records = inspectZip(bytes), zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  expect(records).toHaveLength(zipEntryLimit); expect(records[0]).toMatchObject({ path: 'mimetype', size: 20, compressedSize: 20 });
  expect(new Set(records.map(record => record.path))).toEqual(new Set(book.originalEntries.keys()));
  for (const [path, value] of book.originalEntries) expect(await zip.file(path)!.async('uint8array')).toEqual(value);
  expect(book.changes.size).toBe(0);
}, 20_000);

it('rejects a real 3001-record EPUB before calling JSZip loading/inflation, not merely a forged record count', async () => {
  const independent = await JSZip.loadAsync(over.bytes, { checkCRC32: true });
  expect(Object.keys(independent.files)).toHaveLength(zipEntryLimit + 1); expect(fixtureZipEnd(over.bytes).count).toBe(zipEntryLimit + 1);
  const load = vi.spyOn(JSZip, 'loadAsync');
  try {
    expect(() => inspectZip(over.bytes)).toThrow('ZIP 目录过大或结构异常');
    await expect(readZip(over.bytes)).rejects.toThrow('ZIP 目录过大或结构异常');
    await expect(importEpub(over.bytes, 'zip-3001.epub')).rejects.toThrow('ZIP 目录过大或结构异常');
    expect(load).not.toHaveBeenCalled();
  } finally { load.mockRestore(); }
  expect(book.originalEntries.size).toBe(zipEntryLimit); expect(book.changes.size).toBe(0);
}, 20_000);

it('counts zero-byte explicit directory records too, even though project/export file maps omit them', async () => {
  const fixture = await createZipEntryFixture(zipEntryLimit, true), records = inspectZip(fixture.bytes);
  expect(records).toHaveLength(zipEntryLimit); expect(records.filter(record => record.path.endsWith('/')).map(record => record.path)).toEqual(directoryPaths);
  const imported = await importEpub(fixture.bytes, 'zip-directories.epub');
  expect(imported.originalEntries.size).toBe(2998); for (const path of directoryPaths) expect(imported.originalEntries.has(path)).toBe(false);
  const output = await exportEpub(imported), restored = await readZip(output);
  expect(inspectZip(output)).toHaveLength(2998); expect(restored).toEqual(imported.originalEntries);
  const overDirectories = await createZipEntryFixture(zipEntryLimit + 1, true);
  const independent = await JSZip.loadAsync(overDirectories.bytes); expect(Object.values(independent.files).filter(file => !file.dir)).toHaveLength(2999);
  expect(() => inspectZip(overDirectories.bytes)).toThrow('ZIP 目录过大或结构异常');
}, 30_000);

it('does not accept an understated EOCD count as a way to hide the real 3001st central record', () => {
  const changed = new Uint8Array(over.bytes), view = new DataView(changed.buffer), { end } = fixtureZipEnd(changed);
  view.setUint16(end + 8, zipEntryLimit, true); view.setUint16(end + 10, zipEntryLimit, true);
  const load = vi.spyOn(JSZip, 'loadAsync');
  try { expect(() => inspectZip(changed)).toThrow('ZIP 目录长度不一致'); expect(load).not.toHaveBeenCalled(); }
  finally { load.mockRestore(); }
});

it('rejects a last-entry CRC mismatch after an otherwise acceptable 3000-record preflight without publishing a partial project', async () => {
  const corrupted = corruptLastEntryCrc(exact.bytes);
  expect(inspectZip(corrupted)).toHaveLength(zipEntryLimit);
  await expect(importEpub(corrupted, 'zip-late-crc.epub')).rejects.toThrow(`ZIP 校验和不一致：${exact.lastPath}`);
  await expect(JSZip.loadAsync(corrupted, { checkCRC32: true })).rejects.toThrow('CRC32');
  expect(book.originalEntries.size).toBe(zipEntryLimit); expect(book.changes.size).toBe(0);
}, 20_000);
