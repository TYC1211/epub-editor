import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import BookContents from '../src/components/BookContents';
import { importEpub } from '../src/core/epub';
import { filterNavigation, readNavigation } from '../src/core/navigation';
import { chapterTwo, createFixture, navigation, paths } from './fixtures/book';

it('explains an unregistered ZIP target with its resolved book path and a short visible directory label', async () => {
  const path = 'OPS/Text/附录 A.xhtml';
  const href = 'Text/附录%20A.xhtml#second';
  const source = navigation.replace('Text/two.xhtml#second', href).replace('第二章</a>', '未登记的附录</a>');
  const book = await importEpub(await createFixture({ [paths.nav]: source, [path]: chapterTwo }), 'directory-diagnosis.epub');
  const report = readNavigation(book);
  const item = report.entries[1];
  expect(item).toMatchObject({ target: null, targetStatus: 'unregistered', issue: `目录目标未在 manifest 中登记：${path}` });
  expect(report.firstIndexByPath.has(path)).toBe(false);
  const filtered = filterNavigation(report, '附录');
  expect(filtered.entries[0].targetStatus).toBe('unregistered');
  const html = renderToStaticMarkup(createElement(BookContents, { report: filtered, activePath: paths.one, disabled: false,
    canLocate: () => true, onFilterComposition: () => {}, onNavigate: () => {} }));
  expect(html).toContain(`title="目录目标未在 manifest 中登记：${path}"`);
  expect(html).toContain('未登记的附录');
  expect(html).toContain('（未在 manifest 登记）');
  expect(html).not.toContain('（链接不可用）');
  expect(book.changes.size).toBe(0);
  expect(book.originalEntries.get(paths.nav)).toEqual(new TextEncoder().encode(source));
});

it('distinguishes a missing file while retaining registered non-XHTML, external and invalid-link messages', async () => {
  const source = navigation.replace(/<ol>.*<\/ol>/, '<ol>' +
    '<li><a href="Text/missing.xhtml">缺文件</a></li><li><a href="Images/pixel.png">已登记图片</a></li>' +
    '<li><a href="https://example.test/">外链</a></li><li><a href="bad%">无效路径</a></li><li><a>缺链接</a></li>' +
    '<li><a href="#toc">非主线目录</a></li></ol>');
  const book = await importEpub(await createFixture({ [paths.nav]: source }), 'unchanged-directory-diagnostics.epub');
  const entries = readNavigation(book).entries;
  expect(entries.map(item => item.issue)).toEqual([
    '目录目标文件不存在：OPS/Text/missing.xhtml',
    '目标不是可打开的书内 XHTML 文件。',
    '外部链接不在编辑器中打开。',
    '目录链接路径或编码无效：bad% — URI malformed',
    '目录链接缺少 href 属性。',
    '',
  ]);
  expect(entries.slice(0, 5).every(item => item.target === null)).toBe(true);
  expect(entries[0].targetStatus).toBe('missing');
  expect(entries[3].targetStatus).toBe('invalid-reference');
  expect(entries[4].targetStatus).toBe('missing-href');
  expect([entries[1], entries[2], entries[5]].every(item => !('targetStatus' in item))).toBe(true);
  expect(entries[5].target).toEqual({ path: paths.nav, fragment: 'toc' });
  expect(book.spine.some(item => item.path === paths.nav)).toBe(false);
  const html = renderToStaticMarkup(createElement(BookContents, { report: readNavigation(book), activePath: paths.one, disabled: false,
    canLocate: () => true, onFilterComposition: () => {}, onNavigate: () => {} }));
  expect(html).toContain('（链接不可用）');
  expect(html).not.toContain('未在 manifest 登记');
});
