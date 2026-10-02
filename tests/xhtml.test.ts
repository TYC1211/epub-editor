import { describe, expect, it } from 'vitest';
import { applyTextEdit, parseChapter, readingTextProblem } from '../src/core/xhtml';
import { sample } from '../src/sample';

const book = (body: string) => `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>测试</title></head><body>${body}</body></html>`;

describe('XHTML source mapping', () => {
  it('shares reading format feedback with commit rejection without normalizing text', () => {
    const source = book('<p>原字</p>'), chapter = parseChapter(source, 0);
    const node = chapter.nodes.find(node => node.name === 'p')!;
    const invalid = ['', ' ', '甲\n乙', '甲\r乙', '甲\r\n乙', '甲\t乙', ' 甲', '甲 ', '\u00a0甲', '甲\u3000', '甲  乙'];
    for (const text of invalid) {
      expect(readingTextProblem(text)).toBeTypeOf('string');
      expect(() => applyTextEdit(source, 0, chapter, node.id, text)).toThrow('当前仅支持非空的单行文字');
    }
    for (const text of ['中文😀', '甲 乙', '甲\u00a0乙', '风 & <月>']) {
      expect(readingTextProblem(text)).toBeNull();
      expect(applyTextEdit(source, 0, chapter, node.id, text).source).not.toBe(source);
    }
    // Feedback is not a replacement for source/version or XML validation.
    expect(readingTextProblem('甲\u0000乙')).toBeNull();
    expect(() => applyTextEdit(source, 0, chapter, node.id, '甲\u0000乙')).toThrow();
    expect(() => applyTextEdit(source, 1, chapter, node.id, '中文😀')).toThrow('源码已变化');
  });
  it('parses the sample and exposes safe paragraph ranges', () => {
    const chapter = parseChapter(sample, 0);
    const paragraph = chapter.nodes.find(node => node.text === '一本书的修改，可以从一个词开始。')!;
    expect(paragraph.editable).toBe(true);
    expect(sample.slice(paragraph.textFrom, paragraph.textTo)).toBe(paragraph.text);
    expect(sample.slice(paragraph.from, paragraph.to)).toBe(`<p>${paragraph.text}</p>`);
  });

  it('uses structural positions to distinguish duplicate paragraphs', () => {
    const source = book('<p class="kept">相同</p><p>相同</p>');
    const chapter = parseChapter(source, 3);
    const paragraphs = chapter.nodes.filter(node => node.name === 'p');
    expect(paragraphs[0].id).not.toBe(paragraphs[1].id);
    const patch = applyTextEdit(source, 3, chapter, paragraphs[1].id, '不同');
    expect(patch.source).toBe(book('<p class="kept">相同</p><p>不同</p>'));
    expect(patch.insert).toBe('不');
  });

  it('preserves unrelated attributes, indentation, CRLF and text', () => {
    const source = book('\r\n  <p class="a" id="p1">甲乙丙</p>\r\n  <p>保留</p>\r\n');
    const chapter = parseChapter(source, 1);
    const node = chapter.nodes.find(node => node.name === 'p')!;
    const patch = applyTextEdit(source, 1, chapter, node.id, '甲新丙');
    expect(patch.source).toBe(source.replace('甲乙丙', '甲新丙'));
    expect(patch.insert).toBe('新');
    expect(patch.to - patch.from).toBe(1);
  });

  it('does not split emoji surrogate pairs', () => {
    const source = book('<p>中文😀尾</p>');
    const chapter = parseChapter(source, 0);
    const node = chapter.nodes.find(node => node.name === 'p')!;
    const patch = applyTextEdit(source, 0, chapter, node.id, '中文😁尾');
    expect(patch.insert).toBe('😁');
    expect(patch.to - patch.from).toBe(2);
    expect(patch.source).toContain('中文😁尾');
  });

  it('XML-escapes inserted text', () => {
    const source = book('<p>文字</p>');
    const chapter = parseChapter(source, 0);
    const node = chapter.nodes.find(node => node.name === 'p')!;
    expect(applyTextEdit(source, 0, chapter, node.id, '风 & <月>').source).toContain('风 &amp; &lt;月&gt;');
  });

  it.each(['<p>甲<strong>乙</strong></p>', '<p>风 &amp; 月</p>', '<p>风 &#38; 月</p>', '<p>甲<!--注释-->乙</p>', '<p><![CDATA[甲]]></p>', '<p> 甲 </p>', '<p>甲\n乙</p>', '<p></p>', '<p/>'])('disables unsafe visual edits: %s', body => {
    const chapter = parseChapter(book(body), 0);
    const node = chapter.nodes.find(node => node.name === 'p')!;
    expect(node.editable).toBe(false);
    expect(() => applyTextEdit(chapter.source, 0, chapter, node.id, '新字')).toThrow();
  });

  it('rejects outdated revisions and changed source', () => {
    const source = book('<p>旧字</p>');
    const chapter = parseChapter(source, 0);
    const node = chapter.nodes.find(node => node.name === 'p')!;
    expect(() => applyTextEdit(source, 1, chapter, node.id, '新字')).toThrow('源码已变化');
    expect(() => applyTextEdit(source.replace('旧', '变'), 0, chapter, node.id, '新字')).toThrow('源码已变化');
  });

  it.each(['<p>未闭合', '<p>未知 &undefined;</p>', '<p a="1" a="2">重复属性</p>', '<x:p>未声明前缀</x:p>'])('rejects invalid XML: %s', body => {
    expect(() => parseChapter(book(body), 0)).toThrow();
  });

  it('rejects DTDs and non-XHTML roots', () => {
    expect(() => parseChapter('<!DOCTYPE html SYSTEM "https://example.com/a.dtd">' + book('<p>字</p>'), 0)).toThrow();
    expect(() => parseChapter('<html><body><p>字</p></body></html>', 0)).toThrow('命名空间');
  });

  it('rejects non-UTF-8 encoding declarations before export', () => {
    expect(() => parseChapter(book('<p>字</p>').replace('version="1.0"', 'version="1.0" encoding="UTF-16"'), 0)).toThrow('UTF-8');
  });

  it('refuses empty, multiline and invalid XML input without producing a patch', () => {
    const source = book('<p>原字</p>');
    const chapter = parseChapter(source, 0);
    const node = chapter.nodes.find(node => node.name === 'p')!;
    for (const value of ['', '甲\n乙', '甲\u0000乙', ' 甲', '甲  乙']) {
      expect(() => applyTextEdit(source, 0, chapter, node.id, value)).toThrow();
    }
  });
});
