import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import BookContents from '../src/components/BookContents';
import { checkBook, importEpub } from '../src/core/epub';
import { filterNavigation, readNavigation } from '../src/core/navigation';
import { chapterOne, createFixture, navigation, paths } from './fixtures/book';

it.each([
  ['Text/bad%.xhtml?mode=local&part=1#point', 'URI malformed'],
  ['../../../outside.xhtml', '引用越过书籍根目录：../../../outside.xhtml'],
  ['%2Foutside.xhtml', '引用不能越过书籍根目录：%2Foutside.xhtml'],
  ['..', '不安全或不规范的 ZIP 路径：'],
])('shows the original invalid TOC href and resolver cause for %s', async (href, cause) => {
  const source = navigation.replace('Text/two.xhtml#second', href.replace(/&/g, '&amp;'));
  const book = await importEpub(await createFixture({ [paths.nav]: source }), 'invalid-directory-href.epub');
  const report = readNavigation(book);
  expect(report.entries[1]).toMatchObject({ target: null, targetStatus: 'invalid-reference',
    issue: `目录链接路径或编码无效：${href} — ${cause}` });
  const filtered = filterNavigation(report, '第二章');
  expect(filtered.entries[0].targetStatus).toBe('invalid-reference');
  const html = renderToStaticMarkup(createElement(BookContents, { report: filtered, activePath: paths.one, disabled: false,
    canLocate: () => true, onFilterComposition: () => {}, onNavigate: () => {} }));
  expect(html).toContain('title="目录链接路径或编码无效：');
  expect(html).toContain(cause);
  expect(html).toContain('（路径或编码无效）');
  expect(html).not.toContain('（链接不可用）');
  if (href.includes('&')) expect(html).toContain('mode=local&amp;part=1');
  expect(checkBook(book)).toEqual([{ level: 'error', path: paths.nav, message: `无法解析内部引用：${href} — ${cause}` }]);
  expect(book.changes.size).toBe(0);
  expect(book.originalEntries.get(paths.nav)).toEqual(new TextEncoder().encode(source));
});

it('distinguishes a nested TOC entry without href while keeping ordinary placeholders unmarked', async () => {
  const source = navigation.replace('xmlns:epub=', 'xmlns:ops=').replace('epub:type="toc"', 'ops:type="toc landmarks"')
    .replace('<h1>目录</h1>', '<h1><a>标题占位</a></h1>')
    .replace(/<ol>.*<\/ol>/, '<ol><li><span>分组</span><a>后置占位</a><ol><li><a>真正入口</a></li></ol></li></ol>')
    .replace('</nav>', '</nav><nav ops:type="landmarks"><ol><li><a>地标占位</a></li></ol></nav>');
  const book = await importEpub(await createFixture({ [paths.nav]: source,
    [paths.one]: chapterOne.replace('</body>', '<a>正文占位</a></body>') }), 'missing-directory-href.epub');
  const report = readNavigation(book);
  expect(report.entries[0]).toMatchObject({ label: '分组', issue: '' });
  expect(report.entries[0].targetStatus).toBeUndefined();
  expect(report.entries[0].children[0]).toMatchObject({ target: null, targetStatus: 'missing-href', issue: '目录链接缺少 href 属性。' });
  const html = renderToStaticMarkup(createElement(BookContents, { report, activePath: paths.one, disabled: false,
    canLocate: () => true, onFilterComposition: () => {}, onNavigate: () => {} }));
  expect(html).toContain('title="目录链接缺少 href 属性。"');
  expect(html).toContain('（缺少 href）');
  expect(checkBook(book)).toEqual([{ level: 'error', path: paths.nav, message: '目录链接缺少 href 属性。' }]);
});

it('keeps empty href, empty fragments and external links separate from invalid references', async () => {
  const source = navigation.replace(/<ol>.*<\/ol>/, '<ol><li><a href="">空属性</a></li><li><a href="#">空片段</a></li>' +
    '<li><a href="https://example.test/bad%">外链</a></li><li><a href="Images/pixel.png">已登记图片</a></li></ol>');
  const book = await importEpub(await createFixture({ [paths.nav]: source }), 'empty-directory-href.epub');
  const entries = readNavigation(book).entries;
  expect(entries.map(entry => entry.target)).toEqual([
    { path: paths.nav, fragment: undefined }, { path: paths.nav, fragment: '' }, null, null,
  ]);
  expect(entries.map(entry => entry.issue)).toEqual(['', '', '外部链接不在编辑器中打开。', '目标不是可打开的书内 XHTML 文件。']);
  expect(entries.every(entry => !('targetStatus' in entry))).toBe(true);
  expect(checkBook(book)).toEqual([]);
});
