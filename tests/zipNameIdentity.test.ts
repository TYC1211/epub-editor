import { expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import { inspectZip, readZip } from '../src/core/zip';
import { createZipNameBookFixture, createZipNameFixture, nameSource, plainCss, plainCssPath, prefixCss, prefixCssEdited, prefixCssPath } from './fixtures/zipNameIdentity';
import { bookText, checkBook, exportEpub, importEpub, updateBookText } from '../src/core/epub';
import { paths } from './fixtures/book';

it('retains a leading U+FEFF as a literal UTF-8 filename character rather than stripping it as a text-file BOM', async () => {
  const path = '\uFEFFresource.txt', bytes = createZipNameFixture([{ central: path }]);
  const independent = await JSZip.loadAsync(bytes, { checkCRC32: true }); expect(Object.keys(independent.files)).toEqual([path]);
  expect(inspectZip(bytes).map(record => record.path)).toEqual([path]);
  const files = await readZip(bytes); expect([...files.keys()]).toEqual([path]);
  expect(files.get(path)).toEqual(await independent.file(path)!.async('uint8array'));
});

it('does not collapse distinct filenames that differ by an actual U+FEFF prefix', async () => {
  const plain = 'resource.txt', marked = '\uFEFF' + plain, first = new Uint8Array([1, 2]), second = new Uint8Array([3, 4]);
  const bytes = createZipNameFixture([{ central: plain, contents: first }, { central: marked, contents: second }]);
  const independent = await JSZip.loadAsync(bytes, { checkCRC32: true }); expect(Object.keys(independent.files)).toEqual([plain, marked]);
  expect(inspectZip(bytes).map(record => record.path)).toEqual([plain, marked]);
  expect(await readZip(bytes)).toEqual(new Map([[plain, first], [marked, second]]));
});

it.each([['\uFEFFresource.txt', 'resource.txt'], ['resource.txt', '\uFEFFresource.txt']])('rejects differing local %j and central %j filenames before calling JSZip', async (local, central) => {
  const bytes = createZipNameFixture([{ central, local }]), load = vi.spyOn(JSZip, 'loadAsync');
  try {
    expect(() => inspectZip(bytes)).toThrow('ZIP 本地文件头与目录不一致');
    await expect(readZip(bytes)).rejects.toThrow('ZIP 本地文件头与目录不一致'); expect(load).not.toHaveBeenCalled();
  } finally { load.mockRestore(); }
});

it('does not normalize Unicode, trim names, fold case or strip an internal filename character', async () => {
  const names = ['é.txt', 'e\u0301.txt', ' resource.txt', 'Resource.txt', 'dir/\uFEFFresource.txt'];
  const entries = names.map((central, index) => ({ central, contents: new Uint8Array([index, 255 - index]) }));
  const bytes = createZipNameFixture(entries); expect(inspectZip(bytes).map(record => record.path)).toEqual(names);
  const files = await readZip(bytes); expect([...files.keys()]).toEqual(names);
  for (const entry of entries) expect(files.get(entry.central)).toEqual(entry.contents);
});

it.each([['same.txt', 'same.txt'], ['dir', 'dir/'], ['dir', 'dir/file.txt']])('still rejects actual duplicate or file/directory conflict %j / %j before loading', async (first, second) => {
  const bytes = createZipNameFixture([{ central: first }, { central: second }]), load = vi.spyOn(JSZip, 'loadAsync');
  try { await expect(readZip(bytes)).rejects.toThrow(/重复或冲突路径|文件与目录路径冲突/); expect(load).not.toHaveBeenCalled(); }
  finally { load.mockRestore(); }
});

it.each(['../escape.txt', '/absolute.txt', 'C:/drive.txt', 'dir\\file.txt', '\uFEFFbad\u0000name.txt'])('keeps the existing unsafe path rejection for matched physical filename %j', async path => {
  const bytes = createZipNameFixture([{ central: path }]), load = vi.spyOn(JSZip, 'loadAsync');
  try { await expect(readZip(bytes)).rejects.toThrow('不安全或不规范的 ZIP 路径'); expect(load).not.toHaveBeenCalled(); }
  finally { load.mockRestore(); }
});

it.each([false, true])('retains fatal UTF-8 decoding of %s local/central raw name bytes before JSZip can replace malformed characters', async localInvalid => {
  const invalid = new Uint8Array([0xef, 0xbb, 0xbf, 0xc3, 0x28]);
  const bytes = createZipNameFixture([{ central: localInvalid ? 'ok.txt' : invalid, local: localInvalid ? invalid : 'ok.txt' }]);
  const load = vi.spyOn(JSZip, 'loadAsync');
  try { await expect(readZip(bytes)).rejects.toThrow(); expect(load).not.toHaveBeenCalled(); }
  finally { load.mockRestore(); }
});

it('counts literal prefix and plain directory records separately without publishing either as a file', async () => {
  const prefix = '\uFEFFdir/', plain = 'dir/', first = new Uint8Array([1]), second = new Uint8Array([2]);
  const bytes = createZipNameFixture([{ central: prefix, contents: new Uint8Array() }, { central: plain, contents: new Uint8Array() },
    { central: prefix + 'file.txt', contents: first }, { central: plain + 'file.txt', contents: second }]);
  expect(inspectZip(bytes)).toHaveLength(4);
  expect(await readZip(bytes)).toEqual(new Map([[prefix + 'file.txt', first], [plain + 'file.txt', second]]));
});

it('imports and exports a complete EPUB with two distinct root CSS names and escaped references without renaming either or altering any bytes', async () => {
  const bytes = await createZipNameBookFixture(), book = await importEpub(bytes, 'names.epub');
  expect(book.originalEntries.size).toBe(11); expect(book.manifest).toHaveLength(8); expect(checkBook(book)).toEqual([]);
  expect(bookText(book, plainCssPath)).toBe(plainCss); expect(bookText(book, prefixCssPath)).toBe(prefixCss); expect(bookText(book, paths.one)).toBe(nameSource);
  const output = await exportEpub(book), restored = await importEpub(output, 'again.epub');
  expect(restored.originalEntries).toEqual(book.originalEntries); expect(book.changes.size).toBe(0);
  const zip = await JSZip.loadAsync(output, { checkCRC32: true });
  expect(Object.keys(zip.files).sort()).toEqual([...book.originalEntries.keys()].sort());
  for (const [path, value] of book.originalEntries) expect(await zip.file(path)!.async('uint8array')).toEqual(value);
});

it('changes only an explicitly edited literal-prefix CSS entry and preserves the plain-name payload and original project', async () => {
  const original = await importEpub(await createZipNameBookFixture(), 'names.epub'), changed = updateBookText(original, prefixCssPath, prefixCssEdited);
  expect(changed.changes).toEqual(new Map([[prefixCssPath, prefixCssEdited]])); expect(checkBook(changed)).toEqual([]);
  const output = await exportEpub(changed), zip = await JSZip.loadAsync(output, { checkCRC32: true }), restored = await importEpub(output, 'edited.epub');
  expect(Object.keys(zip.files).sort()).toEqual([...original.originalEntries.keys()].sort());
  for (const [path, value] of original.originalEntries) expect(await zip.file(path)!.async('uint8array')).toEqual(path === prefixCssPath ? new TextEncoder().encode(prefixCssEdited) : value);
  expect(bookText(restored, prefixCssPath)).toBe(prefixCssEdited); expect(bookText(restored, plainCssPath)).toBe(plainCss);
  expect(bookText(original, prefixCssPath)).toBe(prefixCss); expect(original.changes.size).toBe(0);
});
