import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { movableParagraphs, moveParagraph, parseChapter } from '../src/core/xhtml';
import { parseXml, descendants } from '../src/core/xml';
import { searchText } from '../src/core/search';

const source = readFileSync(new URL('../public/latest-test.xhtml', import.meta.url), 'utf8');
it('manual latest-version fixture is valid XHTML with unique ids and safe/unsafe edit examples', () => {
  const chapter = parseChapter(source, 0);
  const root = parseXml(source);
  const ids: string[] = [];
  function visit(element: typeof root) { if (element.attributes.id) ids.push(element.attributes.id); element.children.forEach(visit); }
  visit(root);
  expect(new Set(ids).size).toBe(ids.length);
  const p = descendants(root, 'p');
  expect(chapter.nodes.find(node => node.text.startsWith('基础编辑：'))?.editable).toBe(true);
  expect(chapter.nodes.find(node => node.text.startsWith('复杂格式：'))?.editable).toBe(false);
  expect(p.filter(node => node.text === '重复测试：这两段文字完全相同。')).toHaveLength(2);
  expect(searchText([{ path: 'latest-test.xhtml', source }], '春风与月').hits).toHaveLength(1);
  expect(searchText([{ path: 'latest-test.xhtml', source }], '风 & 月').hits.length).toBeGreaterThan(0);
});
it('manual fixture provides a reversible paragraph move and a comment boundary', () => {
  const chapter = parseChapter(source, 0), first = chapter.nodes.find(node => node.text.startsWith('移动段落用例甲：'))!;
  const moved = moveParagraph(source, 0, chapter, first.textFrom + 12, first.textFrom + 12, 'down');
  expect(moved.source).not.toBe(source);
  expect(moveParagraph(moved.source, 1, parseChapter(moved.source, 1), moved.cursor, moved.cursor, 'up').source).toBe(source);
  const boundary = chapter.nodes.find(node => node.text.startsWith('移动边界用例：'))!;
  expect(movableParagraphs(chapter, boundary.textFrom, boundary.textFrom, 'up')).toBeUndefined();
  expect(movableParagraphs(chapter, boundary.textFrom, boundary.textFrom, 'down')).toBeUndefined();
});
