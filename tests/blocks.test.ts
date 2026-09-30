import { describe, expect, it } from 'vitest';
import { canConvertBlock, convertBlock, parseChapter } from '../src/core/xhtml';

const book = (body: string) => `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>测试</title></head><body>${body}</body></html>`;

describe('local block type conversion', () => {
  it('changes only both tag names, preserving attributes, CRLF and mixed content', () => {
    const body = '\r\n  <p class="keep" id="note">甲<strong>乙</strong> &amp; 丙</p>\r\n';
    const source = book(body); const chapter = parseChapter(source, 4);
    const node = chapter.nodes.find(node => node.name === 'p')!;
    expect(node.editable).toBe(false); expect(canConvertBlock(node)).toBe(true);
    const result = convertBlock(source, 4, chapter, node.id, 'h2');
    expect(result.changes).toHaveLength(2);
    expect(result.source).toBe(book(body.replace('<p ', '<h2 ').replace('</p>', '</h2>')));
  });
  it('distinguishes repeated paragraphs and allows conversion back', () => {
    const source = book('<p>相同</p><p>相同</p>'); const chapter = parseChapter(source, 0);
    const node = chapter.nodes.filter(node => node.name === 'p')[1];
    const converted = convertBlock(source, 0, chapter, node.id, 'h1');
    expect(converted.source).toBe(book('<p>相同</p><h1>相同</h1>'));
    expect(convertBlock(converted.source, 1, parseChapter(converted.source, 1), node.id, 'p').source).toBe(source);
  });
  it('preserves explicitly bound XHTML namespace prefixes', () => {
    const source = book('<x:p xmlns:x="http://www.w3.org/1999/xhtml">字</x:p>');
    const chapter = parseChapter(source, 0); const node = chapter.nodes.find(node => node.name === 'p')!;
    expect(convertBlock(source, 0, chapter, node.id, 'h3').source).toContain('<x:h3 xmlns:x="http://www.w3.org/1999/xhtml">字</x:h3>');
  });
  it('rejects foreign namespaces, unsupported tags, self-closing blocks and stale versions', () => {
    const source = book('<p xmlns="urn:foreign">字</p><p/><div>字</div><p>字</p>');
    const chapter = parseChapter(source, 0);
    const paragraphs = chapter.nodes.filter(node => node.name === 'p');
    expect(paragraphs[0].editable).toBe(false);
    for (const node of [paragraphs[0], paragraphs[1], chapter.nodes.find(node => node.name === 'div')!]) {
      expect(() => convertBlock(source, 0, chapter, node.id, 'h2')).toThrow();
    }
    expect(() => convertBlock(source, 1, chapter, paragraphs[2].id, 'h2')).toThrow('源码已变化');
    expect(() => convertBlock(source, 0, chapter, paragraphs[2].id, 'script')).toThrow();
    expect(convertBlock(source, 0, chapter, paragraphs[2].id, 'p').changes).toEqual([]);
  });
});
