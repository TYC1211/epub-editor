import { expect, it } from 'vitest';
import JSZip from 'jszip';
import { checkBook, exportEpub, importEpub } from '../src/core/epub';
import { inspectZip } from '../src/core/zip';
import { createNumericNameBookFixture } from './fixtures/zipNameIdentity';

it('keeps mimetype first when a valid EPUB includes a root integer filename, preserving every entry on reimport', async () => {
  const input = await createNumericNameBookFixture();
  expect(inspectZip(input)[0]).toMatchObject({ path: 'mimetype', size: 20, compressedSize: 20 });
  expect(new TextDecoder().decode(input.subarray(30, 38))).toBe('mimetype');
  const book = await importEpub(input, 'integer-name.epub');
  expect(checkBook(book)).toEqual([]);
  expect(book.originalEntries.has('7')).toBe(true);
  const output = await exportEpub(book);
  const view = new DataView(output.buffer, output.byteOffset, output.byteLength);
  expect(view.getUint32(0, true)).toBe(0x04034b50);
  const nameLength = view.getUint16(26, true);
  expect(new TextDecoder().decode(output.subarray(30, 30 + nameLength))).toBe('mimetype');
  expect(view.getUint16(8, true)).toBe(0);
  expect(view.getUint16(28, true)).toBe(0);
  expect(inspectZip(output)[0]).toMatchObject({ path: 'mimetype', size: 20, compressedSize: 20 });
  const restored = await importEpub(output, 'integer-name-roundtrip.epub');
  const verifiedZip = await JSZip.loadAsync(output, { checkCRC32: true });
  expect([...restored.originalEntries.keys()].sort()).toEqual([...book.originalEntries.keys()].sort());
  expect(Object.keys(verifiedZip.files).sort()).toEqual([...book.originalEntries.keys()].sort());
  for (const [path, contents] of book.originalEntries) {
    expect(restored.originalEntries.get(path)).toEqual(contents);
    expect(await verifiedZip.file(path)!.async('uint8array')).toEqual(contents);
  }
  expect(book.changes.size).toBe(0);
});
