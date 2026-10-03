import { expect, it } from 'vitest';
import JSZip from 'jszip';
import { applyTextEdit, MAX_SOURCE_LENGTH, parseChapter, XhtmlSyntaxError } from '../src/core/xhtml';
import { parseXml } from '../src/core/xml';
import { bookText, checkBook, exportEpub, importEpub, updateBookText } from '../src/core/epub';
import { createFixture, paths } from './fixtures/book';
import { characterLimit, deepChapter, depthLimit, editedText, elementLimit, fillerParagraphs, largeChapter, nodeChapter, originalText } from './fixtures/chapterLimits';

it('accepts exactly one million UTF-16 units, preserves CRLF/Unicode, and rejects reading edits that exceed it', () => {
  expect(MAX_SOURCE_LENGTH).toBe(characterLimit);
  const source = largeChapter(); expect(source.length).toBe(characterLimit);
  expect(new TextEncoder().encode(source).length).toBeGreaterThan(characterLimit);
  const chapter = parseChapter(source, 11), node = chapter.nodes.find(node => node.text === originalText)!;
  expect(chapter.nodes).toHaveLength(fillerParagraphs + 9);
  expect(node.editable).toBe(true);
  const patch = applyTextEdit(source, 11, chapter, node.id, editedText);
  expect(patch.source).toBe(source.replace(originalText, editedText)); expect(patch.source.length).toBe(characterLimit);
  expect(patch.source.slice(0, patch.from)).toBe(source.slice(0, patch.from));
  expect(patch.source.slice(patch.from + patch.insert.length)).toBe(source.slice(patch.to));
  expect(() => applyTextEdit(source, 11, chapter, node.id, editedText + '甲')).toThrow('100 万字符');
  expect(chapter.source).toBe(source); expect(chapter.revision).toBe(11);
  expect(() => parseChapter(source + ' ', 12)).toThrow('100 万字符');
});

it('accepts exactly 50000 XML elements including document structure and rejects the next without a guessed syntax position', () => {
  const source = nodeChapter(elementLimit), chapter = parseChapter(source, 0);
  expect(chapter.nodes).toHaveLength(elementLimit); expect(parseXml(source).name).toBe('html');
  expect(chapter.nodes.at(-1)!.to).toBe(source.indexOf('</body>'));
  for (const parse of [parseChapter, parseXml]) {
    try { parse(nodeChapter(elementLimit + 1), 0); throw new Error('Expected element budget rejection.'); }
    catch (failure) {
      expect(failure).not.toBeInstanceOf(XhtmlSyntaxError);
      expect((failure as Error).message).toContain('节点数或嵌套深度超过处理限制');
    }
  }
}, 20_000);

it('accepts 96 element levels including html/body and rejects level 97 in both XML paths', () => {
  const source = deepChapter(depthLimit);
  expect(parseChapter(source, 0).nodes).toHaveLength(depthLimit + 2); expect(parseXml(source).text).toBe('结构边界嵌套边界');
  for (const parse of [parseChapter, parseXml]) expect(() => parse(deepChapter(depthLimit + 1), 0)).toThrow('节点数或嵌套深度超过处理限制');
});

it('preserves an unchanged EPUB chapter over the editable character limit but blocks exporting a changed over-limit chapter', async () => {
  const source = largeChapter(characterLimit + 1), bytes = await createFixture({ [paths.one]: source });
  const book = await importEpub(bytes, 'unchanged-over-limit.epub');
  expect(bookText(book, paths.one)).toBe(source); expect(book.changes.size).toBe(0); expect(checkBook(book)).toEqual([]);
  const zip = await JSZip.loadAsync(await exportEpub(book));
  for (const [path, entry] of book.originalEntries) expect(await zip.file(path)!.async('uint8array')).toEqual(entry);
  const edited = updateBookText(book, paths.one, source.replace(originalText, editedText));
  expect(checkBook(edited)).toContainEqual({ level: 'error', path: paths.one, message: '原型支持不超过 100 万字符的单章 XHTML。' });
  await expect(exportEpub(edited)).rejects.toThrow('导出被阻止'); expect(book.changes.size).toBe(0);
}, 20_000);
