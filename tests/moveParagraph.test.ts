import { expect, it } from 'vitest';
import { movableParagraphs, moveParagraph, parseChapter, type ParagraphDirection } from '../src/core/xhtml';

const book = (body: string) => `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>移动</title></head><body>${body}</body></html>`;

it.each(['up', 'down'] as const)('swaps exact paragraphs %s without moving the gap or unrelated source', direction => {
  const first = '<p >甲😀乙</p >', second = '<p\n>第二段更长的文字</p>', gap = '\r\n\t \n  ';
  const source = book(`\r\n  ${first}${gap}${second}\r\n<p id="keep">保留</p>`), chapter = parseChapter(source, 7);
  const paragraphs = chapter.nodes.filter(node => node.name === 'p'), paragraph = paragraphs[direction === 'down' ? 0 : 1];
  const cursor = paragraph.textFrom + (direction === 'down' ? 3 : 2);
  const moved = moveParagraph(source, 7, chapter, cursor, cursor, direction);
  expect(moved.source).toBe(source.replace(first + gap + second, second + gap + first));
  expect(moved.from).toBe(paragraphs[0].from); expect(moved.to).toBe(paragraphs[1].to);
  expect(moved.insert).toBe(second + gap + first);
  expect(moved.source.slice(0, moved.from)).toBe(source.slice(0, moved.from));
  expect(moved.source.slice(moved.to)).toBe(source.slice(moved.to));
  expect(moved.source.length).toBe(source.length);
  const nextChapter = parseChapter(moved.source, 8), movedNode = nextChapter.nodes.find(node => node.id === moved.nodeId)!;
  expect(movedNode.text).toBe(paragraph.text); expect(moved.cursor - movedNode.textFrom).toBe(cursor - paragraph.textFrom);
  const reversed = moveParagraph(moved.source, 8, nextChapter, moved.cursor, moved.cursor, direction === 'down' ? 'up' : 'down');
  expect(reversed.source).toBe(source); expect(reversed.cursor).toBe(cursor);
});

it('retains inherited XHTML prefixes and allows moves within a single nested parent', () => {
  const source = book('<div class="keep"><x:p>甲😀</x:p>\r\n<x:p >乙</x:p ></div>')
    .replace('<body>', '<body xmlns:x="http://www.w3.org/1999/xhtml">');
  const chapter = parseChapter(source, 0), node = chapter.nodes.find(node => node.name === 'p')!;
  expect(moveParagraph(source, 0, chapter, node.textFrom, node.textFrom, 'down').source)
    .toBe(source.replace('<x:p>甲😀</x:p>\r\n<x:p >乙</x:p >', '<x:p >乙</x:p >\r\n<x:p>甲😀</x:p>'));
});

it.each([
  ['<p id="keep">甲</p>', '<p>乙</p>'], ['<p>甲</p>', '<p class="keep">乙</p>'],
  ['<p xmlns="http://www.w3.org/1999/xhtml">甲</p>', '<p>乙</p>'], ['<p>甲&amp;丙</p>', '<p>乙</p>'],
  ['<p>甲</p>', '<p><em>乙</em></p>'], ['<p><![CDATA[甲]]></p>', '<p>乙</p>'],
  ['<p> 甲</p>', '<p>乙</p>'], ['<p>甲</p>', '<p>乙 </p>'], ['<p>甲  丙</p>', '<p>乙</p>'],
  ['<p>甲</p>', '<p>乙\t丙</p>'], ['<p>甲\n丙</p>', '<p>乙</p>'], ['<p></p>', '<p>乙</p>'],
  ['<p>甲</p>', '<p/>'], ['<p>甲</p>', '<h2>乙</h2>'],
])('rejects attributes and unsafe content on either side: %s / %s', (first, second) => {
  const source = book(first + '\r\n' + second), chapter = parseChapter(source, 0);
  const nodes = chapter.nodes.filter(node => ['p', 'h2'].includes(node.name));
  for (const [paragraph, direction] of [[nodes[0], 'down'], [nodes.at(-1)!, 'up']] as const) {
    expect(movableParagraphs(chapter, paragraph.textFrom, paragraph.textFrom, direction)).toBeUndefined();
    expect(() => moveParagraph(source, 0, chapter, paragraph.textFrom, paragraph.textFrom, direction)).toThrow('仅可移动');
  }
});

it.each(['<!--注释-->', '<h2>标题</h2>', '<div/>', '<img alt="图片"/>', '中间文字', '\u00a0', '\u3000', '<?instruction keep?>'])
  ('cannot cross semantic content or non-XML whitespace: %s', gap => {
    const chapter = parseChapter(book(`<p>甲</p>${gap}<p>乙</p>`), 0), paragraphs = chapter.nodes.filter(node => node.name === 'p');
    expect(movableParagraphs(chapter, paragraphs[0].textFrom, paragraphs[0].textFrom, 'down')).toBeUndefined();
    expect(movableParagraphs(chapter, paragraphs[1].textFrom, paragraphs[1].textFrom, 'up')).toBeUndefined();
  });

it('does not cross parent boundaries, differing prefixes or namespaces', () => {
  for (const body of ['<div><p>甲</p></div><div><p>乙</p></div>', '<p>甲</p><div><p>乙</p></div>',
    '<div><p>甲</p></div><p>乙</p>', '<p>甲</p><p xmlns="urn:foreign">乙</p>']) {
    const chapter = parseChapter(book(body), 0), paragraphs = chapter.nodes.filter(node => node.name === 'p');
    expect(movableParagraphs(chapter, paragraphs[0].textFrom, paragraphs[0].textFrom, 'down')).toBeUndefined();
    expect(movableParagraphs(chapter, paragraphs[1].textFrom, paragraphs[1].textFrom, 'up')).toBeUndefined();
  }
  const source = book('<x:p>甲</x:p><y:p>乙</y:p>')
    .replace('<body>', '<body xmlns:x="http://www.w3.org/1999/xhtml" xmlns:y="http://www.w3.org/1999/xhtml">');
  const chapter = parseChapter(source, 0), first = chapter.nodes.find(node => node.name === 'p')!;
  expect(movableParagraphs(chapter, first.textFrom, first.textFrom, 'down')).toBeUndefined();
});

it('rejects a nonempty selection, invalid offsets and Unicode surrogate interiors, but accepts text edges', () => {
  const chapter = parseChapter(book('<p>甲😀乙</p><p>丙</p>'), 0), first = chapter.nodes.find(node => node.name === 'p')!;
  expect(movableParagraphs(chapter, first.textFrom, first.textTo, 'down')).toBeUndefined();
  for (const offset of [-1, NaN, Infinity, 0.5, chapter.source.length + 1, first.from, first.textTo + 1, first.textFrom + 2]) {
    expect(movableParagraphs(chapter, offset, offset, 'down')).toBeUndefined();
  }
  for (const offset of [first.textFrom, first.textTo]) {
    const moved = moveParagraph(chapter.source, 0, chapter, offset, offset, 'down');
    expect(moved.source.slice(moved.cursor).startsWith(chapter.source.slice(offset, first.to))).toBe(true);
  }
});

it('rejects stale source or revision, unsupported direction and document edges', () => {
  const source = book('<p>甲</p><p>乙</p>'), chapter = parseChapter(source, 1), paragraphs = chapter.nodes.filter(node => node.name === 'p');
  const offset = paragraphs[0].textFrom;
  expect(() => moveParagraph(source, 2, chapter, offset, offset, 'down')).toThrow('源码已变化');
  expect(() => moveParagraph(source.replace('甲', '丙'), 1, chapter, offset, offset, 'down')).toThrow('源码已变化');
  expect(() => moveParagraph(source, 1, chapter, offset, offset, 'sideways' as ParagraphDirection)).toThrow('仅可移动');
  expect(movableParagraphs(chapter, offset, offset, 'up')).toBeUndefined();
  expect(movableParagraphs(chapter, paragraphs[1].textFrom, paragraphs[1].textFrom, 'down')).toBeUndefined();
});

it('uses structural ranges rather than matching duplicate text and avoids no-op swaps', () => {
  const source = book('<p>重复😀</p><p>中间</p><p>重复😀</p>'), chapter = parseChapter(source, 0);
  const paragraphs = chapter.nodes.filter(node => node.name === 'p'), cursor = paragraphs[2].textFrom + 2;
  const moved = moveParagraph(source, 0, chapter, cursor, cursor, 'up');
  expect(moved.from).toBe(paragraphs[1].from); expect(moved.source).toBe(book('<p>重复😀</p><p>重复😀</p><p>中间</p>'));
  const next = parseChapter(moved.source, 1);
  expect(movableParagraphs(next, moved.cursor, moved.cursor, 'up')).toBeUndefined();
  expect(moveParagraph(moved.source, 1, next, moved.cursor, moved.cursor, 'down').source).toBe(source);
});
