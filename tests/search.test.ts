import { expect, it } from 'vitest';
import { sameSearchFiles, searchText } from '../src/core/search';
const book = (body: string) => `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>不搜索书名</title></head><body>${body}</body></html>`;
it('finds decoded entities and text across inline tags while locating full source blocks', () => {
  const source = book('<p>风 &amp; <strong>月</strong></p>');
  const result = searchText([{ path: 'a.xhtml', source }], '风 & 月');
  expect(result.hits).toHaveLength(1);
  const hit = result.hits[0]; expect(source.slice(hit.from, hit.to)).toBe('<p>风 &amp; <strong>月</strong></p>');
  expect(searchText([{ path: 'a', source }], '不搜索书名').hits).toHaveLength(0);
});
it('distinguishes repeated paragraphs and avoids counting nested list blocks twice', () => {
  const source = book('<p>相同</p><p>相同</p><li><p>相同</p></li>');
  const result = searchText([{ path: 'a', source }], '相同');
  expect(result.hits).toHaveLength(3); expect(new Set(result.hits.map(hit => hit.from)).size).toBe(3);
});
it('supports case options and skips invalid XML with an explicit report', () => {
  const files = [{ path: 'a', source: book('<p>Hello</p>') }, { path: 'broken', source: '<p>Hello' }];
  expect(searchText(files, 'hello').hits).toHaveLength(1);
  expect(searchText(files, 'hello', true).hits).toHaveLength(0);
  expect(searchText(files, 'hello').skipped).toEqual(['broken']);
  expect(searchText(files, 'hello', false, true).hits).toHaveLength(2);
});
it('matches complete source lines preserving UTF-16 offsets despite Unicode case folding', () => {
  const source = 'İABC\r\n中文😀'; const result = searchText([{ path: 'a', source }], 'abc', false, true);
  expect(result.hits[0].from).toBe(0); expect(result.hits[0].to).toBe(5);
  expect(source.slice(result.hits[0].from, result.hits[0].to)).toBe('İABC\r');
});
it('bounds result count and ignores empty queries', () => {
  expect(searchText([{ path: 'a', source: book('<p>字</p>'.repeat(250)) }], '字').hits).toHaveLength(200);
  expect(searchText([{ path: 'a', source: book('<p>字</p>'.repeat(250)) }], '字').truncated).toBe(true);
  expect(searchText([], '  ').hits).toEqual([]);
});

it('keeps search content identity across rebuilt arrays but rejects content, order, paths and count changes', () => {
  const files = [{ path: 'a.xhtml', source: book('<p>甲😀</p>') }, { path: 'b.xhtml', source: book('<p>乙</p>') }];
  expect(sameSearchFiles(files, files.map(file => ({ ...file })))).toBe(true);
  expect(sameSearchFiles([], [])).toBe(true);
  for (const changed of [files.slice(0, 1), [...files].reverse(), [{ ...files[0], path: 'c.xhtml' }, files[1]],
    [{ ...files[0], source: files[0].source.replace('甲', '丙') }, files[1]]]) expect(sameSearchFiles(files, changed)).toBe(false);
});
