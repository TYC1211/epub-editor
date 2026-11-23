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
it('finds continuous ruby base text and preserves annotation and source matches', () => {
  const paragraph = '<p>前<ruby>日<rp>（</rp><rt>前</rt><rp>）</rp>本<rt>ほん</rt></ruby>語 &amp; 末</p>';
  const source = book(paragraph);
  const files = [{ path: 'a.xhtml', source }];
  const base = searchText(files, '前日本語 & 末').hits;
  expect(base).toHaveLength(1);
  expect(base[0].text).toBe('前日本語 & 末');
  expect(source.slice(base[0].from, base[0].to)).toBe(paragraph);
  const annotation = searchText(files, 'ほん').hits;
  expect(annotation).toEqual([{ ...base[0], text: '前日（前）本ほん語 & 末' }]);
  expect(searchText(files, '前').hits).toEqual(base);
  expect(searchText(files, '<rt>ほん</rt>', false, true).hits[0].text).toBe(source);
});
it('finds continuous base text and separate ruby annotation groups in the same source block', () => {
  const paragraph = '<p>前<ruby><rb>日</rb><rb>本</rb><rtc><rt>に</rt><rt>ほん</rt></rtc><rtc>Japan</rtc></ruby>后 &amp; 末</p>';
  const source = book(paragraph);
  const files = [{ path: 'a.xhtml', source }];
  const base = searchText(files, '前日本后 & 末').hits;
  expect(base).toHaveLength(1);
  expect(source.slice(base[0].from, base[0].to)).toBe(paragraph);
  expect(base[0].text).toBe('前日本后 & 末');
  for (const annotation of ['にほん', 'Japan']) {
    expect(searchText(files, annotation).hits).toEqual([{ ...base[0], text: '前日本にほんJapan后 & 末' }]);
  }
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

it('source lines retain blank-line offsets, CRLF and final Unicode text without matching across lines', () => {
  const source = '\n甲😀\r\n\n乙甲😀';
  const result = searchText([{ path: 'a.xhtml', source }], '甲😀', false, true);
  expect(result.hits.map(({ from, to, text }) => ({ from, to, text }))).toEqual([
    { from: 1, to: 5, text: '甲😀\r' }, { from: 7, to: 11, text: '乙甲😀' },
  ]);
  expect(searchText([{ path: 'a.xhtml', source }], '甲😀\r\n', false, true).hits).toHaveLength(0);
  expect(result.truncated).toBe(false);
});

it('source search caps hits before a million-character empty-line tail without changing original ranges', () => {
  const source = '命中😀\r\n'.repeat(200) + '\n'.repeat(998_800);
  expect(source.length).toBe(1_000_000);
  const result = searchText([{ path: 'a.xhtml', source }], '命中😀', false, true);
  expect(result.hits).toHaveLength(200); expect(result.truncated).toBe(true);
  expect(result.hits[0]).toMatchObject({ from: 0, to: 5, text: '命中😀\r', source });
  expect(result.hits[199]).toMatchObject({ from: 1194, to: 1199, text: '命中😀\r', source });
});

it('keeps search content identity across rebuilt arrays but rejects content, order, paths and count changes', () => {
  const files = [{ path: 'a.xhtml', source: book('<p>甲😀</p>') }, { path: 'b.xhtml', source: book('<p>乙</p>') }];
  expect(sameSearchFiles(files, files.map(file => ({ ...file })))).toBe(true);
  expect(sameSearchFiles([], [])).toBe(true);
  for (const changed of [files.slice(0, 1), [...files].reverse(), [{ ...files[0], path: 'c.xhtml' }, files[1]],
    [{ ...files[0], source: files[0].source.replace('甲', '丙') }, files[1]]]) expect(sameSearchFiles(files, changed)).toBe(false);
});
