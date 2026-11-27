import { expect, it } from 'vitest';
import { importEpub } from '../src/core/epub';
import { updateBookText } from '../src/core/project';
import { filterNavigation, readNavigation } from '../src/core/navigation';
import { createFixture, navigation, paths } from './fixtures/book';

it('reads decoded labels, namespace aliases, nested groups and relative anchors', async () => {
  const nested = navigation.replace('xmlns:epub=', 'xmlns:ops=').replace('epub:type="toc"', 'ops:type="toc landmarks"')
    .replace('<li><a href="Text/one.xhtml#start">第一章</a></li>', '<li><span>第一部 &amp; 序</span><ol><li><a href="Text/one.xhtml#start">第<strong>一</strong>章</a></li></ol></li>')
    .replace('Text/two.xhtml#second', 'Text/two.xhtml#');
  const book = await importEpub(await createFixture({ [paths.nav]: nested }), 'test.epub');
  const report = readNavigation(book);
  expect(report.error).toBe(''); expect(report.entries[0].label).toBe('第一部 & 序');
  expect(report.entries[0].target).toBeNull();
  expect(report.entries[0].children[0].label).toBe('第一章');
  expect(report.entries[0].children[0].target).toEqual({ path: paths.one, fragment: 'start' });
  expect(report.entries[1].target).toEqual({ path: paths.two, fragment: '' });
});

it('uses ordinary TOC text before image alt and title fallbacks', async () => {
  const entries = [
    '<li><a href="Text/one.xhtml#start" title="不用此标题"><strong><img src="Images/pixel.png" alt=" 第一章 &amp; 导读 " /></strong></a></li>',
    '<li><a href="Text/two.xhtml#second" title=" 第二章 &amp; 备用标题 "><img src="Images/pixel.png" alt="   " /></a></li>',
    '<li><a href="Text/one.xhtml#start" title="第一章备用标题"><img src="Images/pixel.png" /></a></li>',
    '<li><a href="Text/one.xhtml#start" title="不用此标题"><img src="Images/pixel.png" title=" 图片标题 " /></a></li>',
    '<li><a href="Text/two.xhtml#second" title="不用此标题"><img src="Images/pixel.png" alt="不用此图像说明" /><strong>普通</strong>文字目录</a></li>',
  ].join('');
  const source = navigation.replace(/<ol>.*<\/ol>/, `<ol>${entries}</ol>`);
  const book = await importEpub(await createFixture({ [paths.nav]: source }), 'image-labels.epub');
  const report = readNavigation(book);
  expect(report.error).toBe('');
  expect(report.entries.map(({ label, target, issue }) => ({ label, target, issue }))).toEqual([
    { label: '第一章 & 导读', target: { path: paths.one, fragment: 'start' }, issue: '' },
    { label: '第二章 & 备用标题', target: { path: paths.two, fragment: 'second' }, issue: '' },
    { label: '第一章备用标题', target: { path: paths.one, fragment: 'start' }, issue: '' },
    { label: '图片标题', target: { path: paths.one, fragment: 'start' }, issue: '' },
    { label: '普通文字目录', target: { path: paths.two, fragment: 'second' }, issue: '' },
  ]);
});

it('disables remote and missing targets without removing the entries', async () => {
  const book = await importEpub(await createFixture({ [paths.nav]: navigation.replace('Text/one.xhtml#start', 'https://example.com/').replace('Text/two.xhtml#second', 'Text/missing.xhtml') }), 'test.epub');
  const report = readNavigation(book);
  expect(report.entries).toHaveLength(2);
  expect(report.entries.every(entry => entry.target === null && !!entry.issue)).toBe(true);
  expect(report.firstIndexByPath.size).toBe(0);
});
it('updates from edited navigation and reports malformed or missing toc', async () => {
  const book = await importEpub(await createFixture(), 'test.epub');
  expect(readNavigation(updateBookText(book, paths.nav, navigation.replace('第一章</a>', '新目录标题</a>'))).entries[0].label).toBe('新目录标题');
  expect(readNavigation(updateBookText(book, paths.nav, '<broken')).error).not.toBe('');
  expect(readNavigation(updateBookText(book, paths.nav, navigation.replace('epub:type="toc"', 'epub:type="landmarks"'))).error).toContain('toc');
  expect(readNavigation(updateBookText(book, paths.nav, navigation.replace('<body>', '<body xml:base="elsewhere/">'))).error).toContain('xml:base');
});
it('retains late entries with preorder subtree bounds and exact anchor targets', async () => {
  const repeated = '<li><a href="Text/one.xhtml">重复</a></li>'.repeat(510);
  const text = navigation.replace('<ol>', `<ol><li><span>组</span><ol>${repeated}</ol></li>`);
  const book = await importEpub(await createFixture({ [paths.nav]: text }), 'test.epub');
  const report = readNavigation(book);
  expect(report.count).toBe(513);
  expect(report.depthLimited).toBe(false);
  expect(report.entries[0]).toMatchObject({ index: 0, subtreeEnd: 511 });
  expect(report.entries[0].children.at(-1)).toMatchObject({ index: 510, subtreeEnd: 511, target: { path: paths.one } });
  expect(report.entries.at(-1)).toMatchObject({ index: 512, subtreeEnd: 513, target: { path: paths.two, fragment: 'second' } });
  expect([...report.firstIndexByPath]).toEqual([[paths.one, 1], [paths.two, 512]]);
  expect(book.changes.size).toBe(0);
});

it('keeps the existing depth limit separate from the page count', async () => {
  const leaf = '<li><a href="Text/two.xhtml#second">过深目录项</a></li>';
  const nested = '<li><span>分组</span><ol>'.repeat(17) + leaf + '</ol></li>'.repeat(17);
  const text = navigation.replace(/<ol>.*<\/ol>/, `<ol>${nested}<li><a href="Text/one.xhtml#start">后续</a></li></ol>`);
  const book = await importEpub(await createFixture({ [paths.nav]: text }), 'depth.epub');
  const report = readNavigation(book);
  expect(report.depthLimited).toBe(true);
  expect(report.count).toBe(18);
  expect(report.entries.map(({ index, subtreeEnd }) => [index, subtreeEnd])).toEqual([[0, 17], [17, 18]]);
});

it('filters nonadjacent titles without counting or linking their unmatched ancestors', async () => {
  const first = '<li><a href="Text/two.xhtml">分组一</a><ol><li><a href="Text/one.xhtml#start">Alpha 首章</a></li><li><span>略过一</span></li></ol></li>';
  const last = '<li><span>分组二</span><ol><li><a href="Text/two.xhtml#second">alpha 次章</a></li><li><span>略过二</span></li></ol></li>';
  const text = navigation.replace(/<ol>.*<\/ol>/, `<ol>${first}<li><span>略过三</span></li>${last}</ol>`);
  const book = await importEpub(await createFixture({ [paths.nav]: text }), 'directory-filter.epub');
  const report = readNavigation(book);
  const matches = filterNavigation(report, 'alpha');
  expect(matches.count).toBe(2);
  expect(matches.entries.map(({ label, index, subtreeEnd, contextOnly }) => [label, index, subtreeEnd, contextOnly]))
    .toEqual([['分组一', 0, 1, true], ['分组二', 1, 2, true]]);
  expect(matches.entries.map(entry => entry.children.map(child => child.target)))
    .toEqual([[{ path: paths.one, fragment: 'start' }], [{ path: paths.two, fragment: 'second' }]]);
  expect([...matches.firstIndexByPath]).toEqual([[paths.one, 0], [paths.two, 1]]);
  expect(report.count).toBe(7);
  expect(filterNavigation(report, '')).toBe(report);
});
