import { createHash } from 'node:crypto';
import JSZip from 'jszip';
import { expect, it, vi } from 'vitest';
import { bookText, checkBook, exportEpub, importEpub, updateBookText } from '../src/core/epub';
import { inspectZip } from '../src/core/zip';
import { createFixture, paths } from './fixtures/book';
import { moderatePng } from './fixtures/zipTotalLimits';

const threshold = 1_048_576;
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

for (const [length, level] of [[threshold - 1, 6], [threshold, 6], [threshold + 1, 4]]) {
  it(`uses DEFLATE level ${level} for an actual ${length}-byte entry without changing bytes, names, CRCs or mimetype`, async () => {
    const input = await createFixture({ [paths.image]: moderatePng(length) }), book = await importEpub(input, 'compression.epub');
    expect(checkBook(book)).toEqual([]);
    const file = vi.spyOn(JSZip.prototype, 'file'), generate = vi.spyOn(JSZip.prototype, 'generateAsync');
    let output: Uint8Array;
    try {
      output = await exportEpub(book);
      const image = file.mock.calls.find(call => call[0] === paths.image)!;
      expect(image[1]).toBe(book.originalEntries.get(paths.image));
      expect(image[2]).toEqual({ createFolders: false, compressionOptions: { level } });
      expect(file.mock.calls.find(call => call[0] === 'mimetype')![2]).toEqual({ compression: 'STORE', createFolders: false });
      for (const call of file.mock.calls.filter(call => call[0] !== paths.image && call[0] !== 'mimetype')) {
        expect(call[2]).toEqual({ createFolders: false, compressionOptions: { level: 6 } });
      }
      expect(generate).toHaveBeenCalledExactlyOnceWith({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    } finally { file.mockRestore(); generate.mockRestore(); }
    expect(inspectZip(output!)[0]).toMatchObject({ path: 'mimetype', size: 20, compressedSize: 20 });
    expect(inspectZip(output!).find(record => record.path === paths.image)).toMatchObject({ size: length });
    const independent = await JSZip.loadAsync(output!, { checkCRC32: true }), restored = await importEpub(output!, 'again.epub');
    expect(Object.keys(independent.files).sort()).toEqual([...book.originalEntries.keys()].sort());
    for (const [path, bytes] of book.originalEntries) {
      expect(hash(await independent.file(path)!.async('uint8array'))).toBe(hash(bytes));
      expect(hash(restored.originalEntries.get(path)!)).toBe(hash(bytes));
    }
    expect(book.changes.size).toBe(0); expect(restored.changes.size).toBe(0);
  });
}

it('chooses from the final encoded UTF-8 bytes of a changed file, not its UTF-16 source length or media type', async () => {
  const original = await importEpub(await createFixture(), 'changed-css.epub'), before = bookText(original, paths.css);
  const source = `/*${'中'.repeat(350_000)}😀*/p { color: red; }`, encoded = new TextEncoder().encode(source);
  expect(source.length).toBeLessThan(threshold); expect(encoded.length).toBeGreaterThan(threshold);
  const changed = updateBookText(original, paths.css, source); expect(checkBook(changed)).toEqual([]);
  const file = vi.spyOn(JSZip.prototype, 'file');
  let output: Uint8Array;
  try {
    output = await exportEpub(changed);
    // This highly compressible entry also exercises the existing one-STORE retry.
    const calls = file.mock.calls.filter(call => call[0] === paths.css);
    expect(calls).toHaveLength(2);
    expect(calls[0][2]).toEqual({ createFolders: false, compressionOptions: { level: 4 } });
    expect(calls[1][2]).toEqual({ compression: 'STORE', createFolders: false });
  } finally { file.mockRestore(); }
  const restored = await importEpub(output!, 'changed-again.epub'), independent = await JSZip.loadAsync(output!, { checkCRC32: true });
  expect(hash(await independent.file(paths.css)!.async('uint8array'))).toBe(hash(encoded));
  expect(bookText(restored, paths.css)).toBe(source);
  for (const [path, bytes] of original.originalEntries) if (path !== paths.css) {
    expect(hash(restored.originalEntries.get(path)!)).toBe(hash(bytes));
  }
  expect(bookText(original, paths.css)).toBe(before); expect(original.changes.size).toBe(0); expect(changed.changes.size).toBe(1);
});
