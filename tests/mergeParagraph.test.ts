import { expect, it } from 'vitest';
import { mergeableParagraphs, mergeNextParagraph, parseChapter, splitParagraph } from '../src/core/xhtml';
const book = (body: string) => `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>合并</title></head><body>${body}</body></html>`;

it('merges adjacent plain paragraphs by one deletion, keeping text and unrelated CRLF exact', () => {
  const source = book('\r\n  <p >甲😀</p>\r\n  <p>乙丙</p >\r\n  <p id="keep">保留</p>\r\n');
  const chapter = parseChapter(source, 0), node = chapter.nodes.find(node => node.name === 'p')!;
  const merged = mergeNextParagraph(source, 0, chapter, node.textFrom, node.textFrom);
  expect(merged.source).toBe(source.replace('<p >甲😀</p>\r\n  <p>乙丙</p >', '<p >甲😀乙丙</p >'));
  expect(source.slice(merged.from, merged.to)).toBe('</p>\r\n  <p>');
  expect(merged.insert).toBe('');
});
it.each([
  '<p id="keep">甲</p><p>乙</p>', '<p>甲</p><p class="keep">乙</p>', '<p>甲&amp;乙</p><p>丙</p>',
  '<p>甲</p><p><em>乙</em></p>', '<p>甲</p><!--注释--><p>乙</p>', '<p>甲</p><h2>中间标题</h2><p>乙</p>',
  '<p>甲</p>\u00a0<p>乙</p>', '<div><p>甲</p></div><div><p>乙</p></div>', '<p>甲</p><p> 乙</p>', '<p>甲</p>',
])('rejects attributes, semantic gaps, different parents or unsafe text: %s', body => {
  const chapter = parseChapter(book(body), 0), first = chapter.nodes.find(node => node.name === 'p')!;
  expect(mergeableParagraphs(chapter, first.textFrom, first.textFrom)).toBeUndefined();
  expect(() => mergeNextParagraph(chapter.source, 0, chapter, first.textFrom, first.textFrom)).toThrow();
});
it('preserves inherited prefixes but refuses different prefix names', () => {
  const source = book('<x:p>甲</x:p><x:p>乙</x:p>').replace('<body>', '<body xmlns:x="http://www.w3.org/1999/xhtml" xmlns:y="http://www.w3.org/1999/xhtml">');
  const chapter = parseChapter(source, 0), first = chapter.nodes.find(node => node.name === 'p')!;
  expect(mergeNextParagraph(source, 0, chapter, first.textFrom, first.textFrom).source).toContain('<x:p>甲乙</x:p>');
  const changedPrefix = parseChapter(source.replace('<x:p>乙</x:p>', '<y:p>乙</y:p>'), 0);
  expect(mergeableParagraphs(changedPrefix, first.textFrom, first.textFrom)).toBeUndefined();
});
it('rejects stale source, nonempty selections, surrogate splits and invalid XML joins', () => {
  const source = book('<p>甲😀</p><p>乙</p>'), chapter = parseChapter(source, 0), first = chapter.nodes.find(node => node.name === 'p')!;
  expect(() => mergeNextParagraph(source, 1, chapter, first.textFrom, first.textFrom)).toThrow('源码已变化');
  expect(() => mergeNextParagraph(source.replace('甲', '丙'), 0, chapter, first.textFrom, first.textFrom)).toThrow('源码已变化');
  expect(mergeableParagraphs(chapter, first.textFrom, first.textTo)).toBeUndefined();
  expect(mergeableParagraphs(chapter, first.textFrom + 2, first.textFrom + 2)).toBeUndefined();
  const invalidJoin = parseChapter(book('<p>甲]]</p><p>>乙</p>'), 0), node = invalidJoin.nodes.find(node => node.name === 'p')!;
  expect(() => mergeNextParagraph(invalidJoin.source, 0, invalidJoin, node.textFrom, node.textFrom)).toThrow();
});
it('joins a just-split paragraph back to exact original text without adding spaces', () => {
  const source = book('<p>Hello😀World</p>'), chapter = parseChapter(source, 0), node = chapter.nodes.find(node => node.name === 'p')!;
  const split = splitParagraph(source, 0, chapter, node.textFrom + 7, node.textFrom + 7);
  const divided = parseChapter(split.source, 1), first = divided.nodes.find(node => node.name === 'p')!;
  expect(mergeNextParagraph(split.source, 1, divided, first.textFrom, first.textFrom).source).toBe(source);
});
