import { expect, it } from 'vitest';
import { sameSearchFiles, searchFiles, searchText, type SearchFile } from '../src/core/search';
import { importEpub } from '../src/core/epub';
import { chapterOne, createFixture, paths } from './fixtures/book';
const book = (body: string) => `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>不搜索书名</title></head><body>${body}</body></html>`;
it('finds decoded entities and text across inline tags while locating full source blocks', () => {
  const source = book('<p>风 &amp; <strong>月</strong></p>');
  const result = searchText([{ path: 'a.xhtml', source }], '风 & 月');
  expect(result.hits).toHaveLength(1);
  const hit = result.hits[0]; expect(source.slice(hit.from, hit.to)).toBe('<p>风 &amp; <strong>月</strong></p>');
  expect(searchText([{ path: 'a', source }], '不搜索书名').hits).toHaveLength(0);
});
it('matches spaces across XHTML line breaks without changing source ranges or literal search', () => {
  const paragraph = '<p>New<br/><strong>York</strong><br/>City</p>';
  const source = book(paragraph);
  const files = [{ path: 'a.xhtml', source }];
  const [hit] = searchText(files, 'new york city').hits;
  expect(hit?.text).toBe('New York City');
  expect(source.slice(hit.from, hit.to)).toBe(paragraph);
  expect(searchText(files, 'NewYorkCity').hits[0]?.text).toBe('NewYorkCity');
  expect(searchText(files, 'new york city', true).hits).toEqual([]);
  expect(searchText(files, 'New York City', false, true).hits).toEqual([]);
});
it('finds phrases across br with indentation without folding nonbreaking or preformatted whitespace', () => {
  const paragraph = '<p>New <br/>\r\n  <strong>York</strong></p>';
  const source = book(paragraph + '<pre>New <br/>\n  York</pre><p>New&#160;<br/> York</p>');
  const files = [{ path: 'a.xhtml', source }];
  const report = searchText(files, 'New York');
  expect(report.hits.map(hit => source.slice(hit.from, hit.to))).toEqual([paragraph]);
  expect(searchText(files, 'new   york').hits).toEqual(report.hits);
  expect(searchText(files, 'new york', true).hits).toEqual([]);
  expect(searchText(files, 'New York', false, true).hits).toEqual([]);
});

it('matches canonical Unicode spelling only in text mode and preserves the original block', () => {
  const block = '<p>Café &amp; thé</p>';
  const source = book(block);
  const files = [{ path: 'a.xhtml', source }];
  const [hit] = searchText(files, 'CAFÉ').hits;
  expect(hit.text).toBe('Café & thé');
  expect(source.slice(hit.from, hit.to)).toBe(block);
  expect(searchText(files, 'Café', true).hits).toEqual([hit]);
  expect(searchText(files, 'CAFÉ', true).hits).toEqual([]);
  expect(searchText(files, 'Café', false, true).hits).toEqual([]);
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
it('finds captions and preformatted text as individual source blocks', () => {
  const figure = '<figcaption>样本 &amp; 插图</figcaption>';
  const table = '<caption>样本表</caption>';
  const code = '<pre>样本\n  indented text</pre>';
  const source = book(`<ol><li><figure>${figure}</figure></li></ol><table>${table}<tr><td>数据</td></tr></table>${code}`);
  const files = [{ path: 'illustrations.xhtml', source }];
  const hits = searchText(files, '样本').hits;
  expect(hits.map(hit => source.slice(hit.from, hit.to))).toEqual([figure, table, code]);
  expect(hits.map(hit => hit.text)).toEqual(['样本 & 插图', '样本表', '样本\n  indented text']);
  expect(new Set(hits.map(hit => hit.nodeId)).size).toBe(3);
});
it('finds text in table cells without duplicating nested paragraph hits or joining neighboring cells', () => {
  const header = '<th scope="col">Price &amp; tax</th>';
  const cell = '<td><span>Price</span><br/>today</td>';
  const paragraph = '<p>Price details</p>';
  const foreign = '<p>Price <demo:td xmlns:demo="urn:demo">preview</demo:td></p>';
  const source = book(`<table><tr>${header}<th>Other</th></tr><tr>${cell}<td>${paragraph}</td></tr></table>${foreign}`);
  const files = [{ path: 'table.xhtml', source }];
  const hits = searchText(files, 'Price').hits;
  expect(hits.map(hit => source.slice(hit.from, hit.to))).toEqual([header, cell, paragraph, foreign]);
  expect(new Set(hits.map(hit => hit.nodeId)).size).toBe(4);
  expect(searchText(files, 'Price & tax').hits[0]?.text).toBe('Price & tax');
  expect(searchText(files, 'Price today').hits[0]?.text).toBe('Price today');
  expect(searchText(files, 'taxOther').hits).toEqual([]);
  expect(searchText(files, 'Price today', false, true).hits).toEqual([]);
});
it('supports case options and skips invalid XML with an explicit report', () => {
  const files = [{ path: 'a', source: book('<p>Hello</p>') }, { path: 'broken', source: '<p>Hello' }];
  expect(searchText(files, 'hello').hits).toHaveLength(1);
  expect(searchText(files, 'hello', true).hits).toHaveLength(0);
  expect(searchText(files, 'hello').skipped).toEqual(['broken']);
  expect(searchText(files, 'hello', false, true).hits).toHaveLength(2);
});
it('reports unreadable EPUB text in both modes while malformed XML remains searchable as source', async () => {
  const project = await importEpub(await createFixture({
    [paths.two]: new Uint8Array([0xff]), [paths.nav]: '<p>原始文字',
  }), 'unreadable-search.epub');
  const files = searchFiles(project, paths.one, chapterOne);
  expect(files.find(file => file.path === paths.two)).toEqual({ path: paths.two, source: '', unreadable: true });
  const text = searchText(files, '原始文字');
  expect(text.hits.map(hit => hit.path)).toEqual([paths.one]);
  expect(text.unreadable).toEqual([paths.two]);
  expect(text.skipped).toEqual([paths.nav]);
  expect(text.truncated).toBe(false);
  const raw = searchText(files, '原始文字', false, true);
  expect(raw.hits.map(hit => hit.path)).toEqual([paths.one, paths.nav]);
  expect(raw.unreadable).toEqual([paths.two]);
  expect(raw.skipped).toEqual([]);
  expect(raw.truncated).toBe(false);
  expect(project.originalEntries.get(paths.two)).toEqual(new Uint8Array([0xff]));
  expect(project.changes.size).toBe(0);

  const current = searchFiles(project, paths.two, '');
  expect(current.find(file => file.path === paths.two)).toEqual({ path: paths.two, source: '' });
  expect(searchText(current, '原始文字', false, true).unreadable).toEqual([]);
});
it('distinguishes unreadable search input from readable empty text when matching cached reports', () => {
  const empty: SearchFile[] = [{ path: 'empty.xhtml', source: '' }];
  const unreadable: SearchFile[] = [{ ...empty[0], unreadable: true }];
  expect(sameSearchFiles(empty, unreadable)).toBe(false);
  expect(sameSearchFiles(unreadable, empty)).toBe(false);
  expect(sameSearchFiles(unreadable, unreadable.map(file => ({ ...file })))).toBe(true);
  expect(searchText(empty, '字', false, true).unreadable).toEqual([]);
  expect(searchText(unreadable, '字', false, true).unreadable).toEqual(['empty.xhtml']);
  expect(searchText(unreadable, ' ').unreadable).toEqual([]);
});
it('reports only unreadable files reached before the existing source and result limits', () => {
  const unreadable: SearchFile = { path: 'visited.xhtml', source: '', unreadable: true };
  const text = searchText([
    { path: 'exact.xhtml', source: 'a'.repeat(16_000_000) }, unreadable,
    { path: 'over.xhtml', source: 'a' }, { ...unreadable, path: 'unvisited.xhtml' },
  ], 'match', true, true);
  expect(text.hits).toEqual([]);
  expect(text.unreadable).toEqual(['visited.xhtml']);
  expect(text.truncated).toBe(true);
  const capped = searchText([{ path: 'full.xhtml', source: 'match\n'.repeat(200) }, unreadable], 'match', true, true);
  expect(capped.hits).toHaveLength(200);
  expect(capped.unreadable).toEqual([]);
  expect(capped.truncated).toBe(true);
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

it('distinguishes an exact text result limit from an omitted match in a nested block', () => {
  const first = '<p>match first</p>';
  const last = '<p>match two hundred</p>';
  const body = first + '<p>match</p>'.repeat(198) + last + '<div><p>not included</p></div>';
  const source = book(body);
  const exact = searchText([{ path: 'a', source }], 'match');
  expect(exact.truncated).toBe(false);
  expect(exact.hits).toHaveLength(200);
  const overflow = book(body + '<section><div><p>match beyond the limit</p></div></section><p>match later</p>');
  const capped = searchText([{ path: 'a', source: overflow }], 'match');
  expect(capped.truncated).toBe(true);
  expect(capped.hits.map(({ from, to, text }) => ({ from, to, text })))
    .toEqual(exact.hits.map(({ from, to, text }) => ({ from, to, text })));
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
