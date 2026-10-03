import { inflateSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import { bookText, checkBook, exportEpub, importEpub, updateBookText } from '../src/core/epub';
import { budgetPreviewResources, createBookResources, MAX_PREVIEW_RESOURCE_CHARACTERS, PreviewResourceError, previewCss, sanitizeInlineStyle } from '../src/core/resources';
import { inspectZip } from '../src/core/zip';
import { paths } from './fixtures/book';
import { createResourceFixture, imageBytes, imageRule, imageUrlCharacters, mixedImportedCss, repeatedImages,
  resourceChapter, resourceCharacterLimit, resourceCss, sizedPng, tailBytes, tailPath, tailUrlCharacters } from './fixtures/resourceLimits';

it('pins the 16-million-character resource contract using valid PNGs and a safely importable small archive', async () => {
  expect(MAX_PREVIEW_RESOURCE_CHARACTERS).toBe(resourceCharacterLimit);
  expect(repeatedImages * imageUrlCharacters + tailUrlCharacters).toBe(resourceCharacterLimit);
  const fixture = await createResourceFixture(), book = await importEpub(fixture.bytes, 'resource-limit.epub');
  expect(inspectZip(fixture.bytes).filter(record => !record.path.endsWith('/'))).toHaveLength(10);
  expect(checkBook(book)).toEqual([]); expect(fixture.source.length).toBeLessThan(10_000);
  for (const [image, length, urlLength] of [[fixture.image, imageBytes, imageUrlCharacters], [fixture.tail, tailBytes, tailUrlCharacters]] as const) {
    expect(image.length).toBe(length); expect('data:image/png;base64,'.length + Math.ceil(length / 3) * 4).toBe(urlLength);
    const buffer = Buffer.from(image); expect([...buffer.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    const chunks: string[] = []; let offset = 8;
    while (offset < buffer.length) {
      const size = buffer.readUInt32BE(offset), type = buffer.subarray(offset + 4, offset + 8).toString(); chunks.push(type);
      if (type === 'IHDR') { expect(buffer.readUInt32BE(offset + 8)).toBe(1); expect(buffer.readUInt32BE(offset + 12)).toBe(1); }
      if (type === 'IDAT') expect(inflateSync(buffer.subarray(offset + 8, offset + 8 + size))).toHaveLength(5);
      if (type === 'tEXt') expect(buffer.subarray(offset + 8, offset + 18).toString()).toBe('Synthetic\0');
      offset += size + 12;
    }
    expect(offset).toBe(buffer.length); expect(chunks).toEqual(['IHDR', 'IDAT', 'tEXt', 'IEND']);
  }
});

it('accepts exactly the default URL budget, rejects the next reference, and resets a new preview despite cached URLs', async () => {
  const fixture = await createResourceFixture(), book = await importEpub(fixture.bytes, 'resource-limit.epub'), resources = createBookResources(book);
  try {
    for (let pass = 0; pass < 2; pass++) {
      const bounded = budgetPreviewResources(resources);
      for (let i = 0; i < repeatedImages; i++) expect(bounded.url(paths.one, '../Images/pixel.png')!.length).toBe(imageUrlCharacters);
      expect(bounded.url(paths.one, '../Images/tail.png')!.length).toBe(tailUrlCharacters);
      expect(() => bounded.url(paths.one, '../Images/pixel.png')).toThrow(PreviewResourceError);
      const url = resources.url(paths.one, '../Images/pixel.png')!;
      expect(() => bounded.owns(url)).toThrow('预览资源展开'); expect(resources.owns(url)).toBe(true);
    }
    expect(bookText(book, paths.one)).toBe(fixture.source); expect(book.changes.size).toBe(0);
  } finally { resources.dispose(); }
});

it('does not charge missing, remote, unsupported or author-supplied data URLs as owned resources', async () => {
  const { bytes } = await createResourceFixture(), book = await importEpub(bytes, 'resource-limit.epub'), resources = createBookResources(book);
  try {
    const bounded = budgetPreviewResources(resources, 0);
    for (const href of ['../Images/missing.png', 'https://example.com/image.png', 'data:image/png;base64,AAAA', '../Styles/book.css', '../../../escape.png']) {
      expect(bounded.url(paths.one, href)).toBeNull(); expect(bounded.owns(href)).toBe(false);
    }
    expect(() => bounded.url(paths.one, '../Images/pixel.png')).toThrow(PreviewResourceError);
    expect(budgetPreviewResources(resources, imageUrlCharacters).url(paths.one, '../Images/pixel.png')!.length).toBe(imageUrlCharacters);
    expect(book.changes.size).toBe(0);
  } finally { resources.dispose(); }
});

it('shares one budget between body images, inline styles and already-rewritten imported CSS URLs', async () => {
  const fixture = await createResourceFixture(96, true), book = await importEpub(fixture.bytes, 'mixed-resource-limit.epub'), resources = createBookResources(book);
  try {
    const bounded = budgetPreviewResources(resources);
    for (let i = 0; i < 96; i++) bounded.url(paths.one, '../Images/pixel.png');
    bounded.url(paths.one, '../Images/tail.png');
    expect(sanitizeInlineStyle('background-image: url("../Images/pixel.png")', paths.one, bounded)).toContain('data:image/png;base64,');
    // The child resolves once; the parent charges the already-rewritten owned URL again.
    expect(previewCss(book, paths.css, bounded)).toContain('data:image/png;base64,');
    expect(() => bounded.url(paths.one, '../Images/pixel.png')).toThrow(PreviewResourceError);
    const changed = updateBookText(book, paths.importedCss, mixedImportedCss + imageRule);
    const nearlyFull = budgetPreviewResources(resources);
    for (let i = 0; i < 97; i++) nearlyFull.url(paths.one, '../Images/pixel.png');
    nearlyFull.url(paths.one, '../Images/tail.png');
    expect(() => previewCss(changed, paths.css, nearlyFull)).toThrow(PreviewResourceError);
    expect(bookText(book, paths.css)).toBe(resourceCss); expect(bookText(book, paths.importedCss)).toBe(mixedImportedCss); expect(book.changes.size).toBe(0);
  } finally { resources.dispose(); }
});

it('accepts the largest PNG URL fitting the budget and rejects one more input byte before base64 encoding', async () => {
  const { bytes } = await createResourceFixture(), book = await importEpub(bytes, 'single-resource-limit.epub');
  const maximumBytes = 11_999_982;
  const entries = new Map(book.originalEntries); entries.set(paths.image, sizedPng(maximumBytes));
  const allowed = createBookResources({ ...book, originalEntries: entries }), encode = vi.spyOn(globalThis, 'btoa');
  let blocked: ReturnType<typeof createBookResources> | undefined;
  try {
    expect(allowed.url(paths.one, '../Images/pixel.png')!.length).toBe(resourceCharacterLimit - 2); expect(encode).toHaveBeenCalledTimes(1);
    const larger = new Map(entries); larger.set(paths.image, sizedPng(maximumBytes + 1));
    blocked = createBookResources({ ...book, originalEntries: larger });
    expect(() => blocked!.url(paths.one, '../Images/pixel.png')).toThrow('单个预览资源超过安全限制');
    expect(encode).toHaveBeenCalledTimes(1); expect(book.changes.size).toBe(0);
  } finally { allowed.dispose(); blocked?.dispose(); encode.mockRestore(); }
}, 20_000);

it('keeps a preview-over-budget chapter valid for unchanged export and only changes the corrected chapter on export', async () => {
  const fixture = await createResourceFixture(100), book = await importEpub(fixture.bytes, 'over-resource-limit.epub');
  expect(checkBook(book)).toEqual([]);
  for (const [project, changedSource] of [[book, undefined], [updateBookText(book, paths.one, resourceChapter()), resourceChapter()]] as const) {
    const zip = await JSZip.loadAsync(await exportEpub(project));
    for (const [path, entry] of book.originalEntries) {
      if (path === paths.one && changedSource) expect(await zip.file(path)!.async('string')).toBe(changedSource);
      else expect(await zip.file(path)!.async('uint8array')).toEqual(entry);
    }
    expect(await zip.file(tailPath)!.async('uint8array')).toEqual(fixture.tail);
  }
  expect(book.changes.size).toBe(0);
});
