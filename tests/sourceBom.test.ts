import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import { bookText, exportEpub, importEpub, updateBookText } from '../src/core/epub';
import { chapterOne, createFixture, paths } from './fixtures/book';
import { encodeSourceUtf8, hasUtf8Bom } from '../src/core/sourceEncoding';
import { applyTextEdit, parseChapter } from '../src/core/xhtml';
import { createOrigin, DraftDatabase, DraftRepository, type DraftSnapshot } from '../src/core/drafts';
import { inspectZip } from '../src/core/zip';

it.each([paths.one, paths.css])('retains the original UTF-8 BOM preamble and every unrelated byte after editing %s', async path => {
  const source = path === paths.one ? chapterOne.replace('原始文字', '甲😀原文') : 'p { color: red; }\r\n';
  const original = new TextEncoder().encode('\uFEFF' + source);
  const input = await createFixture({ [path]: original }), before = await JSZip.loadAsync(input, { checkCRC32: true });
  const book = await importEpub(input, 'bom.epub');
  // The existing editor representation treats BOM as an encoding preamble,
  // not an extra source character. Do not change this or old draft offsets.
  expect(bookText(book, path)).toBe(source);
  const changed = source.replace(path === paths.one ? '原文' : 'red', path === paths.one ? '新文' : 'tan');
  const edited = updateBookText(book, path, changed);
  const after = await JSZip.loadAsync(await exportEpub(edited), { checkCRC32: true });
  expect(Object.keys(after.files).sort()).toEqual(Object.keys(before.files).sort());
  for (const [name, entry] of Object.entries(before.files)) {
    expect(await after.file(name)!.async('uint8array')).toEqual(name === path ? new TextEncoder().encode('\uFEFF' + changed) : await entry.async('uint8array'));
  }
  expect(book.changes.size).toBe(0); expect(book.originalEntries.get(path)).toEqual(original);
});

it('does not invent a preamble for unmarked input and keeps literal source U+FEFF independent of a marked original', () => {
  const marked = new TextEncoder().encode('\uFEFFold');
  expect(encodeSourceUtf8('新😀', new TextEncoder().encode('old'))).toEqual(new TextEncoder().encode('新😀'));
  expect(encodeSourceUtf8('\uFEFF新😀', marked)).toEqual(new TextEncoder().encode('\uFEFF\uFEFF新😀'));
  expect(encodeSourceUtf8('\uFEFF新😀')).toEqual(new TextEncoder().encode('\uFEFF新😀'));
});

it('retains a marked empty or invalid source backup and every interior BOM/CRLF/emoji byte without validating it as XML', () => {
  const original = new TextEncoder().encode('\uFEFFold');
  expect(encodeSourceUtf8('', original)).toEqual(new Uint8Array([0xef, 0xbb, 0xbf]));
  expect(encodeSourceUtf8('<broken\r\n甲\uFEFF😀', original)).toEqual(new TextEncoder().encode('\uFEFF<broken\r\n甲\uFEFF😀'));
});

it('recognizes only the complete UTF-8 preamble and never mutates or aliases original bytes', () => {
  for (const bytes of [undefined, new Uint8Array(), new Uint8Array([0xef]), new Uint8Array([0xef, 0xbb]), new Uint8Array([0xff, 0xfe])]) {
    expect(hasUtf8Bom(bytes)).toBe(false); expect(encodeSourceUtf8('甲', bytes)).toEqual(new TextEncoder().encode('甲'));
  }
  const original = new TextEncoder().encode('\uFEFFold'), copy = original.slice(), result = encodeSourceUtf8('new', original);
  expect(hasUtf8Bom(original)).toBe(true); result[0] = 0; expect(original).toEqual(copy);
});

it('includes all three retained preamble bytes in the final UTF-8 byte size, independent of UTF-16 length', () => {
  const source = '甲'.repeat(349_525), original = new TextEncoder().encode('\uFEFFold');
  expect(source.length).toBe(349_525); expect(new TextEncoder().encode(source).length).toBe(1_048_575);
  expect(encodeSourceUtf8(source, original).length).toBe(1_048_578);
});

it('keeps the existing decoded reading patch coordinates and source versions while retaining original BOM bytes on export', async () => {
  const original = new TextEncoder().encode('\uFEFF' + chapterOne), book = await importEpub(await createFixture({ [paths.one]: original }), 'bom.epub');
  const source = bookText(book, paths.one), chapter = parseChapter(source, 7), node = chapter.nodes.find(node => node.text === '第一章的原始文字。')!;
  const patch = applyTextEdit(source, 7, chapter, node.id, '甲😀新文。');
  expect(patch.source).toBe(chapterOne.replace('第一章的原始文字。', '甲😀新文。'));
  const zip = await JSZip.loadAsync(await exportEpub(updateBookText(book, paths.one, patch.source)), { checkCRC32: true });
  expect(await zip.file(paths.one)!.async('uint8array')).toEqual(new TextEncoder().encode('\uFEFF' + patch.source));
});

it('reverting or reopening uses the original preamble and does not modify project source strings or history representation', async () => {
  const original = new TextEncoder().encode('\uFEFF' + chapterOne), book = await importEpub(await createFixture({ [paths.one]: original }), 'bom.epub');
  const edited = updateBookText(book, paths.one, chapterOne.replace('原始文字', '新文字'));
  const reopened = await importEpub(await exportEpub(edited), 'again.epub');
  expect(bookText(reopened, paths.one)).toBe(edited.changes.get(paths.one)); expect(hasUtf8Bom(reopened.originalEntries.get(paths.one))).toBe(true);
  const restored = updateBookText(edited, paths.one, bookText(book, paths.one)); expect(restored.changes.size).toBe(0);
  const zip = await JSZip.loadAsync(await exportEpub(restored)); expect(await zip.file(paths.one)!.async('uint8array')).toEqual(original);
});

it('preserves an actual leading U+FEFF source character separately from the hidden original BOM preamble', async () => {
  const source = '\uFEFF' + chapterOne, original = new TextEncoder().encode('\uFEFF' + source);
  const book = await importEpub(await createFixture({ [paths.one]: original }), 'double-bom.epub');
  expect(bookText(book, paths.one)).toBe(source);
  const changed = source.replace('原始文字', '甲😀新文');
  const zip = await JSZip.loadAsync(await exportEpub(updateBookText(book, paths.one, changed)), { checkCRC32: true });
  expect(await zip.file(paths.one)!.async('uint8array')).toEqual(new TextEncoder().encode('\uFEFF' + changed));
  expect(book.originalEntries.get(paths.one)).toEqual(original);
});

it.each(['xhtml', 'epub'] as const)('restores existing decoded %s snapshots and offsets without adding fields or moving the source', async kind => {
  const marked = new TextEncoder().encode('\uFEFF' + chapterOne), bytes = kind === 'epub' ? await createFixture({ [paths.one]: marked }) : marked;
  const origin = await createOrigin(bytes, kind, 'legacy.' + kind), source = chapterOne.replace('原始文字', '甲😀新文');
  const activePath = kind === 'epub' ? paths.one : origin.filename, offset = source.indexOf('😀');
  const snapshot: DraftSnapshot = { activePath, source, revision: 4, changes: kind === 'epub' ? [[paths.one, source]] : [],
    lastChapter: kind === 'epub' ? paths.one : '', mobileView: 'code', codeSelection: { anchor: offset, head: offset + 2 }, readingScroll: 0, pending: null };
  const db = new DraftDatabase('bom-legacy-' + crypto.randomUUID()), repo = new DraftRepository(db);
  try {
    await repo.save('legacy', origin, snapshot, 0); const before = await db.drafts.get('legacy');
    const restored = await repo.restore('legacy');
    expect(restored.record.schema).toBe(1); expect(restored.record.snapshot).toEqual(snapshot); expect(restored.baseline).toBe(chapterOne);
    expect(restored.origin.bytes).toEqual(bytes); expect(await db.drafts.get('legacy')).toEqual(before);
    const output = restored.book ? await (await JSZip.loadAsync(await exportEpub(restored.book))).file(paths.one)!.async('uint8array') :
      encodeSourceUtf8(restored.record.snapshot.source, restored.origin.bytes);
    expect(output).toEqual(new TextEncoder().encode('\uFEFF' + source));
  } finally { db.close(); await db.delete(); }
});

it('restores a pending reading patch against its original decoded base and serializes the preamble only after an explicit commit', async () => {
  const bytes = new TextEncoder().encode('\uFEFF' + chapterOne), origin = await createOrigin(bytes, 'xhtml', 'pending.xhtml');
  const node = parseChapter(chapterOne, 2).nodes.find(node => node.text === '第一章的原始文字。')!;
  const snapshot: DraftSnapshot = { activePath: origin.filename, source: chapterOne, revision: 2, changes: [], lastChapter: '', mobileView: 'reading',
    codeSelection: { anchor: node.textFrom, head: node.textTo }, readingScroll: 0,
    pending: { id: node.id, baseSource: chapterOne, baseRevision: 2, text: '甲😀候选文字。' } };
  const db = new DraftDatabase('bom-pending-' + crypto.randomUUID()), repo = new DraftRepository(db);
  try {
    await repo.save('pending', origin, snapshot, 0); const restored = await repo.restore('pending');
    expect(restored.record.snapshot).toEqual(snapshot); expect(restored.pendingChapter!.source).toBe(chapterOne);
    const patch = applyTextEdit(restored.record.snapshot.source, 2, restored.pendingChapter!, node.id, snapshot.pending!.text);
    expect(encodeSourceUtf8(patch.source, restored.origin.bytes)).toEqual(new TextEncoder().encode('\uFEFF' + chapterOne.replace(node.text, snapshot.pending!.text)));
    expect(encodeSourceUtf8(snapshot.pending!.text)).toEqual(new TextEncoder().encode(snapshot.pending!.text));
  } finally { db.close(); await db.delete(); }
});

it('chooses compression from final bytes including the retained BOM and still rechecks the complete generated ZIP', async () => {
  const start = performance.now();
  const original = new TextEncoder().encode('\uFEFFp { color: red; }'), book = await importEpub(await createFixture({ [paths.css]: original }), 'threshold.epub');
  const source = '/*' + '甲'.repeat(349_523) + '*/  ';
  expect(new TextEncoder().encode(source).length).toBe(1_048_575); expect(encodeSourceUtf8(source, original).length).toBe(1_048_578);
  const file = vi.spyOn(JSZip.prototype, 'file'); let output: Uint8Array;
  try {
    output = await exportEpub(updateBookText(book, paths.css, source));
    const calls = file.mock.calls.filter(call => call[0] === paths.css);
    expect(calls).toHaveLength(2); expect(calls[0][2]).toEqual({ createFolders: false, compressionOptions: { level: 4 } });
    expect(calls[1][2]).toEqual({ compression: 'STORE', createFolders: false });
  } finally { file.mockRestore(); }
  expect(inspectZip(output!).find(record => record.path === paths.css)).toMatchObject({ size: 1_048_578, compressedSize: 1_048_578 });
  const exported = performance.now(), zip = await JSZip.loadAsync(output!, { checkCRC32: true });
  const actual = await zip.file(paths.css)!.async('uint8array'), expected = encodeSourceUtf8(source, original);
  // Compare every byte natively; recursive matcher expansion of >1 MiB is not a product export budget.
  expect(actual.length).toBe(expected.length); expect(Buffer.compare(Buffer.from(actual), Buffer.from(expected))).toBe(0);
  expect(book.originalEntries.get(paths.css)).toEqual(original); expect(book.changes.size).toBe(0);
  console.info('BOM compression core phases (ms): export+assertions', Math.round(exported - start), 'full ZIP bytes', Math.round(performance.now() - exported));
});
