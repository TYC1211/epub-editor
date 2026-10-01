import { expect, it } from 'vitest';
import { parseChapter } from '../src/core/xhtml';
import { chapterOutline } from '../src/core/outline';

const source = (body: string) => `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>不计入</title></head><body>${body}</body></html>`;
it('lists heading levels, decoded inline text, empty and duplicate labels with exact node identities', () => {
  const chapter = parseChapter(source('<h1>风 &amp; <em>月</em></h1><h4>相同</h4><h2>相同</h2><h6/>'), 3);
  const outline = chapterOutline(chapter);
  expect(outline.headings.map(item => [item.level, item.label])).toEqual([[1, '风 & 月'], [4, '相同'], [2, '相同'], [6, '空标题']]);
  expect(new Set(outline.headings.map(item => item.nodeId)).size).toBe(4);
  for (const heading of outline.headings) expect(chapter.nodes.find(node => node.id === heading.nodeId)?.name).toBe(`h${heading.level}`);
});
it('excludes foreign namespace headings and non-heading content', () => {
  expect(chapterOutline(parseChapter(source('<h2 xmlns="urn:other">其他命名空间</h2><p>正文</p>'), 0)).headings).toEqual([]);
});
it('caps display at 500 headings without changing source', () => {
  const chapter = parseChapter(source('<h2>标题</h2>'.repeat(501)), 0);
  const outline = chapterOutline(chapter);
  expect(outline.headings).toHaveLength(500); expect(outline.truncated).toBe(true);
  expect(chapter.source).toContain('<h2>标题</h2>'.repeat(501));
});
