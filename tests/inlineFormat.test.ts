import { expect, it } from 'vitest';
import { inlineSelectionNode, parseChapter, removableInlineNode, unwrapInlineText, wrapInlineText } from '../src/core/xhtml';

const book = (body: string) => `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>测试</title></head><body>${body}</body></html>`;
it('inserts only matching tags at selected text boundaries, preserving attributes, CRLF and duplicates', () => {
  const source = book('\r\n  <p class="kept">甲😀乙</p>\r\n  <p id="second">甲😀乙</p>\r\n');
  const chapter = parseChapter(source, 4);
  const node = chapter.nodes.filter(node => node.name === 'p')[1];
  const wrapped = wrapInlineText(source, 4, chapter, node.textFrom, node.textFrom + 3, 'strong');
  expect(wrapped.source).toBe(source.replace('<p id="second">甲😀乙</p>', '<p id="second"><strong>甲😀</strong>乙</p>'));
  expect(wrapped.changes).toEqual([{ from: node.textFrom, to: node.textFrom, insert: '<strong>' }, { from: node.textFrom + 3, to: node.textFrom + 3, insert: '</strong>' }]);
  expect(parseChapter(wrapped.source, 5).nodes.find(node => node.name === 'strong')?.namespace).toBe('http://www.w3.org/1999/xhtml');
});
it('supports reversed heading selections and preserves namespace prefixes when default namespace is different', () => {
  const source = book('<x:h2 xmlns:x="http://www.w3.org/1999/xhtml" xmlns="urn:other">标题文字</x:h2>');
  const chapter = parseChapter(source, 0), node = chapter.nodes.find(node => node.name === 'h2')!;
  const wrapped = wrapInlineText(source, 0, chapter, node.textTo, node.textFrom, 'em');
  expect(wrapped.source).toContain('<x:em>标题文字</x:em>');
  expect(parseChapter(wrapped.source, 1).nodes.find(node => node.name === 'em')?.namespace).toBe('http://www.w3.org/1999/xhtml');
});
it('rejects stale versions, forbidden targets and unsafe Unicode/empty/outside selections', () => {
  const source = book('<p>甲😀 乙</p>'), chapter = parseChapter(source, 0), node = chapter.nodes.find(node => node.name === 'p')!;
  expect(() => wrapInlineText(source, 1, chapter, node.textFrom, node.textTo, 'em')).toThrow('源码已变化');
  expect(() => wrapInlineText(source.replace('甲', '丙'), 0, chapter, node.textFrom, node.textTo, 'em')).toThrow('源码已变化');
  expect(() => wrapInlineText(source, 0, chapter, node.textFrom, node.textTo, 'script')).toThrow('strong 和 em');
  for (const [from, to] of [[node.textFrom, node.textFrom], [node.textFrom + 1, node.textFrom + 2], [node.textFrom + 2, node.textTo], [node.textFrom + 3, node.textFrom + 4], [node.from, node.textTo], [-1, node.textTo], [NaN, node.textTo], [node.textFrom + 0.5, node.textTo]]) {
    expect(inlineSelectionNode(chapter, from, to)).toBeUndefined();
    expect(() => wrapInlineText(source, 0, chapter, from, to, 'em')).toThrow();
  }
});
it.each(['<p>甲<strong>乙</strong></p>', '<p>甲&amp;乙</p>', '<p>甲<!--注释-->乙</p>', '<p>甲\n乙</p>', '<p>甲  乙</p>', '<p><![CDATA[甲乙]]></p>'])('rejects existing complex/unsafe blocks: %s', body => {
  const chapter = parseChapter(book(body), 0), node = chapter.nodes.find(node => node.name === 'p')!;
  expect(() => wrapInlineText(chapter.source, 0, chapter, node.textFrom, node.textTo, 'strong')).toThrow();
});
it('rejects selections crossing paragraphs or pointing outside the XHTML body', () => {
  const chapter = parseChapter(book('<p>甲乙</p><p>丙丁</p>'), 0), nodes = chapter.nodes.filter(node => node.name === 'p');
  expect(inlineSelectionNode(chapter, nodes[0].textFrom, nodes[1].textTo)).toBeUndefined();
  const outside = parseChapter(book('<p>正文</p>').replace('<title>测试</title>', '<title>测试</title><p>不在正文</p>'), 0);
  const node = outside.nodes.find(node => node.text === '不在正文')!;
  expect(inlineSelectionNode(outside, node.textFrom, node.textTo)).toBeUndefined();
});

it('removes only the complete plain inline tags, preserving surrounding text, attributes and CRLF', () => {
  const source = book('\r\n<p id="keep">前<strong >甲😀乙</strong >后</p>\r\n');
  const chapter = parseChapter(source, 0), node = chapter.nodes.find(node => node.name === 'strong')!;
  const unwrapped = unwrapInlineText(source, 0, chapter, node.textFrom, node.textFrom);
  expect(unwrapped.source).toBe(source.replace('<strong >甲😀乙</strong >', '甲😀乙'));
  expect(unwrapped.changes).toHaveLength(2);
  expect(parseChapter(unwrapped.source, 1).nodes.find(node => node.name === 'p')?.editable).toBe(true);
  expect(() => unwrapInlineText(source, 1, chapter, node.textFrom, node.textFrom)).toThrow('源码已变化');
});
it.each(['<strong id="keep">甲</strong>', '<em class="keep">甲</em>', '<strong xmlns="http://www.w3.org/1999/xhtml">甲</strong>', '<em>甲&amp;乙</em>', '<em>甲<strong>乙</strong></em>', '<em><!--注释-->甲</em>', '<em><![CDATA[甲]]></em>', '<em/>', '<a>甲</a>', '<strong xmlns="urn:other">甲</strong>'])('does not remove attributes, complex or foreign markup: %s', body => {
  const chapter = parseChapter(book(`<p>${body}</p>`), 0), node = chapter.nodes.find(node => ['strong', 'em', 'a'].includes(node.name))!;
  expect(removableInlineNode(chapter, node.from, node.to)).toBeUndefined();
  expect(() => unwrapInlineText(chapter.source, 0, chapter, node.from, node.to)).toThrow();
});
it('preserves namespace prefixes and selects the next node at an adjacent tag boundary', () => {
  const source = book('<p xmlns:x="http://www.w3.org/1999/xhtml"><x:em>甲😀</x:em><strong>乙</strong></p>');
  const chapter = parseChapter(source, 0), em = chapter.nodes.find(node => node.name === 'em')!, strong = chapter.nodes.find(node => node.name === 'strong')!;
  expect(unwrapInlineText(source, 0, chapter, em.textFrom, em.textTo).source).toContain('>甲😀<strong>乙</strong>');
  expect(removableInlineNode(chapter, em.to, em.to)?.id).toBe(strong.id);
  expect(removableInlineNode(chapter, em.textFrom + 2, em.textFrom + 2)).toBeUndefined();
  expect(removableInlineNode(chapter, em.textFrom, strong.textTo)).toBeUndefined();
});
it('rejects removal when joining text would create invalid XML', () => {
  const chapter = parseChapter(book('<p>甲]]<em>></em>乙</p>'), 0), node = chapter.nodes.find(node => node.name === 'em')!;
  expect(() => unwrapInlineText(chapter.source, 0, chapter, node.textFrom, node.textTo)).toThrow();
  expect(chapter.source).toContain(']]<em>></em>');
});
