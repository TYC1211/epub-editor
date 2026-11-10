import { expect, it } from 'vitest';
import { importEpub } from '../src/core/epub';
import { updateBookText } from '../src/core/project';
import { readNavigation } from '../src/core/navigation';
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
it('disables remote and missing targets without removing the entries', async () => {
  const book = await importEpub(await createFixture({ [paths.nav]: navigation.replace('Text/one.xhtml#start', 'https://example.com/').replace('Text/two.xhtml#second', 'Text/missing.xhtml') }), 'test.epub');
  const report = readNavigation(book);
  expect(report.entries).toHaveLength(2);
  expect(report.entries.every(entry => entry.target === null && !!entry.issue)).toBe(true);
});
it('updates from edited navigation and reports malformed or missing toc', async () => {
  const book = await importEpub(await createFixture(), 'test.epub');
  expect(readNavigation(updateBookText(book, paths.nav, navigation.replace('第一章</a>', '新目录标题</a>'))).entries[0].label).toBe('新目录标题');
  expect(readNavigation(updateBookText(book, paths.nav, '<broken')).error).not.toBe('');
  expect(readNavigation(updateBookText(book, paths.nav, navigation.replace('epub:type="toc"', 'epub:type="landmarks"'))).error).toContain('toc');
  expect(readNavigation(updateBookText(book, paths.nav, navigation.replace('<body>', '<body xml:base="elsewhere/">'))).error).toContain('xml:base');
});
it('limits oversized displayed directories while leaving source unchanged', async () => {
  const text = navigation.replace('<ol>', '<ol>' + '<li><a href="Text/one.xhtml">重复</a></li>'.repeat(510));
  const book = await importEpub(await createFixture({ [paths.nav]: text }), 'test.epub');
  const report = readNavigation(book);
  expect(report.entries).toHaveLength(500); expect(report.truncated).toBe(true); expect(book.changes.size).toBe(0);
});
