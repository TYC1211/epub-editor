import { expect, it } from 'vitest';
import { parseChapter, splittableParagraph, splitParagraph } from '../src/core/xhtml';
const book = (body: string) => `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>拆分</title></head><body>${body}</body></html>`;

it('splits a paragraph by one insertion, keeping text, CRLF indentation and other source exact', () => {
  const source = book('\r\n  <p >甲😀乙丙</p >\r\n  <p>保持不变</p>\r\n');
  const chapter = parseChapter(source, 3), node = chapter.nodes.find(node => node.name === 'p')!;
  const split = splitParagraph(source, 3, chapter, node.textFrom + 3, node.textFrom + 3);
  expect(split.source).toBe(source.replace('甲😀乙丙', '甲😀</p>\r\n  <p>乙丙'));
  expect(split.from).toBe(split.to); expect(split.insert).toBe('</p>\r\n  <p>');
  expect(parseChapter(split.source, 4).nodes.filter(node => node.name === 'p').map(node => node.text)).toEqual(['甲😀', '乙丙', '保持不变']);
});
it('preserves inherited namespace prefixes and supports single-line XHTML', () => {
  const source = book('<x:p xmlns="urn:other">甲乙</x:p>').replace('<body>', '<body xmlns:x="http://www.w3.org/1999/xhtml">');
  // A local namespace declaration is an attribute and must not be copied or lost.
  const withAttributes = parseChapter(source, 0), first = withAttributes.nodes.find(node => node.name === 'p')!;
  expect(splittableParagraph(withAttributes, first.textFrom + 1, first.textFrom + 1)).toBeUndefined();
  const inherited = source.replace(' xmlns="urn:other"', ''), chapter = parseChapter(inherited, 0), node = chapter.nodes.find(node => node.name === 'p')!;
  const split = splitParagraph(inherited, 0, chapter, node.textFrom + 1, node.textFrom + 1);
  expect(split.source).toContain('<x:p>甲</x:p>\n<x:p>乙</x:p>');
});
it.each(['<p id="keep">甲乙</p>', '<p class="keep">甲乙</p>', '<h2>甲乙</h2>', '<p>甲&amp;乙</p>', '<p>甲<strong>乙</strong></p>', '<p>甲\n乙</p>', '<p>甲  乙</p>'])('rejects unsafe blocks: %s', body => {
  const chapter = parseChapter(book(body), 0), node = chapter.nodes.find(node => ['p', 'h2'].includes(node.name))!;
  expect(() => splitParagraph(chapter.source, 0, chapter, node.textFrom + 1, node.textFrom + 1)).toThrow();
});
it('rejects empty/newline-adjacent selections, broken surrogate pairs and outdated source', () => {
  const source = book('<p>甲😀 乙</p>'), chapter = parseChapter(source, 0), node = chapter.nodes.find(node => node.name === 'p')!;
  for (const offset of [node.textFrom, node.textTo, node.textFrom + 2, node.textFrom + 3, node.textFrom + 4, NaN]) expect(splittableParagraph(chapter, offset, offset)).toBeUndefined();
  expect(() => splitParagraph(source, 0, chapter, node.textFrom + 1, node.textTo)).toThrow();
  expect(() => splitParagraph(source, 1, chapter, node.textFrom + 1, node.textFrom + 1)).toThrow('源码已变化');
  expect(() => splitParagraph(source.replace('甲', '丙'), 0, chapter, node.textFrom + 1, node.textFrom + 1)).toThrow('源码已变化');
});
