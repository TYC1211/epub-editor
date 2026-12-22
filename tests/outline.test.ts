import { expect, it } from 'vitest';
import { parseChapter } from '../src/core/xhtml';
import { chapterOutline, matchOutlineHeadings } from '../src/core/outline';

const source = (body: string) => `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>不计入</title></head><body>${body}</body></html>`;
it('lists heading levels, decoded inline text, empty and duplicate labels with exact node identities', () => {
  const chapter = parseChapter(source('<h1>风 &amp; <em>月</em></h1><h4>相同</h4><h2>相同</h2><h6/>'), 3);
  const outline = chapterOutline(chapter);
  expect(outline.headings.map(item => [item.level, item.label])).toEqual([[1, '风 & 月'], [4, '相同'], [2, '相同'], [6, '空标题']]);
  expect(new Set(outline.headings.map(item => item.nodeId)).size).toBe(4);
  for (const heading of outline.headings) expect(chapter.nodes.find(node => node.id === heading.nodeId)?.name).toBe(`h${heading.level}`);
});

it('lists continuous ruby base text without changing the heading target', () => {
  const annotated = '<h2 id="ruby-title">前 <ruby>日<rp>（</rp><rt>に</rt><rp>）</rp>本<rt>ほん</rt></ruby> &amp; 後</h2>';
  const layered = '<h3>前 <ruby><rb>日</rb><rb>本</rb><rtc><rt>に</rt><rt>ほん</rt></rtc><rtc>Japan</rtc></ruby> &amp; 後</h3>';
  const ordinary = '<h3>普通 &amp; <em>标题</em></h3>';
  const original = source(`${annotated}${layered}${ordinary}`);
  const chapter = parseChapter(original, 3);
  const outline = chapterOutline(chapter);
  expect(outline.headings.map(({ level, label }) => [level, label])).toEqual([[2, '前 日本 & 後'], [3, '前 日本 & 後'], [3, '普通 & 标题']]);
  const target = chapter.nodes.find(node => node.id === outline.headings[0].nodeId)!;
  const from = original.indexOf(annotated);
  expect(target).toMatchObject({ from, to: from + annotated.length });
  expect(chapter.source.slice(target.from, target.to)).toBe(annotated);
  expect(chapter.source.slice(target.from, target.textFrom)).toBe('<h2 id="ruby-title">');
});

it('excludes foreign namespace headings and non-heading content', () => {
  expect(chapterOutline(parseChapter(source('<h2 xmlns="urn:other">其他命名空间</h2><p>正文</p>'), 0)).headings).toEqual([]);
});

it('separates real heading line breaks while preserving inline and ruby label rules', () => {
  const heading = '<h2 id="two-lines">Chap<wbr/>ter Two<br/><br/>The <ruby>港<rtc>p<br/>ort</rtc></ruby><br xmlns="urn:other"/>口<br/></h2>';
  const chapter = parseChapter(source(heading), 0);
  const [item] = chapterOutline(chapter).headings;
  expect(item.label).toBe('Chapter Two The 港口');
  const target = chapter.nodes.find(node => node.id === item.nodeId)!;
  expect(chapter.source.slice(target.from, target.to)).toBe(heading);
});
it('retains all unfiltered headings in source order for pagination', () => {
  const chapter = parseChapter(source('<h2>标题</h2>'.repeat(501)), 0);
  const outline = chapterOutline(chapter);
  const headings = matchOutlineHeadings(outline, '');
  expect(headings).toHaveLength(501);
  expect(headings.at(-1)?.nodeId).toBe(chapter.nodes.at(-1)?.id);
  expect(chapter.source).toContain('<h2>标题</h2>'.repeat(501));
});

it('matches the full chapter and preserves duplicate heading targets', () => {
  const earlier = '<h2>Common</h2>'.repeat(505);
  const late = ['<h3 id="late-one">附录 <em>Index</em> &amp; 说明</h3>', '<h4 id="late-two">附录 Index &amp; 说明</h4>'];
  const chapter = parseChapter(source(`${earlier}${late.join('')}`), 0);
  const outline = chapterOutline(chapter);
  const result = matchOutlineHeadings(outline, 'index &');
  expect(result.map(heading => [heading.level, heading.label])).toEqual([[3, '附录 Index & 说明'], [4, '附录 Index & 说明']]);
  expect(result.map(heading => {
    const node = chapter.nodes.find(candidate => candidate.id === heading.nodeId)!;
    return chapter.source.slice(node.from, node.to);
  })).toEqual(late);
  const broad = matchOutlineHeadings(outline, 'common');
  expect(broad).toHaveLength(505);
});

it('matches canonical accents, whitespace and case without changing displayed labels or targets', () => {
  const exactHeadings = ['<h2 id="first">Café<br/>Notes</h2>', '<h3 id="second">CAFE\u0301&#160; Notes</h3>'];
  const chapter = parseChapter(source([...exactHeadings, '<h4>Cafe Notes</h4>'].join('')), 0);
  const outline = chapterOutline(chapter);
  const expected = outline.headings.slice(0, 2);
  const matches = matchOutlineHeadings(outline, ' \tCAFE\u0301\u3000\n noTES  ');
  expect(matches).toEqual(expected);
  expect(matchOutlineHeadings(outline, 'Café Notes')).toEqual(expected);
  expect(matches.map(heading => heading.label)).toEqual(['Café Notes', 'CAFE\u0301 Notes']);
  expect(matches.map(heading => {
    const node = chapter.nodes.find(candidate => candidate.id === heading.nodeId)!;
    return chapter.source.slice(node.from, node.to);
  })).toEqual(exactHeadings);
  expect(matchOutlineHeadings(outline, '\t\u3000\n')).toBe(outline.headings);
});

it('matches the displayed localized fallback only for empty headings', () => {
  const chapter = parseChapter(source('<h2/><h3>空标题</h3>'), 0);
  const outline = chapterOutline(chapter);
  const [empty, literal] = outline.headings;
  const fallback = 'Titre rédigé';
  expect(matchOutlineHeadings(outline, '  TITRE\u00a0RE\u0301DIGE\u0301 ', fallback)).toEqual([empty]);
  expect(matchOutlineHeadings(outline, '空标题', fallback)).toEqual([literal]);
  expect(matchOutlineHeadings(outline, '空标题')).toEqual([empty, literal]);
});

it('uses image alternative text for image-only headings while retaining existing text labels', () => {
  const imageHeading = '<h2 id="plates"><span><img src="one.png" alt="  图版 &amp;   导读  " /></span><img src="two.png" alt="附图" /></h2>';
  const chapter = parseChapter(source([
    imageHeading,
    '<h3>普通标题<img src="one.png" alt="图像说明" /></h3>',
    '<h4><img src="one.png" alt="" title="装饰图像" /><img xmlns="urn:other" alt="外部图像" /></h4>',
  ].join('')), 0);
  const { headings } = chapterOutline(chapter);
  expect(headings.map(({ label }) => label)).toEqual(['图版 & 导读 附图', '普通标题', '空标题']);
  const target = chapter.nodes.find(node => node.id === headings[0].nodeId)!;
  expect(chapter.source.slice(target.from, target.to)).toBe(imageHeading);
});
