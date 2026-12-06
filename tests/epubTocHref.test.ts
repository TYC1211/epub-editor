import { expect, it } from 'vitest';
import { checkBook, exportEpub, importEpub, updateBookText } from '../src/core/epub';
import { readNavigation } from '../src/core/navigation';
import { chapterOne, createFixture, navigation, paths } from './fixtures/book';

const message = '目录链接缺少 href 属性。';
const error = { level: 'error', path: paths.nav, message };

it('reports a missing href on the actual nested TOC entry and allows source repair before export', async () => {
  const source = navigation.replace('xmlns:epub=', 'xmlns:ops=').replace('epub:type="toc"', 'ops:type="toc landmarks"')
    .replace(/<ol>.*<\/ol>/, '<ol><li><span>分组</span><ol><li><a>缺少目标</a></li>' +
      '<li><a href="Text/two.xhtml#second">有效章节</a></li></ol></li></ol>');
  const book = await importEpub(await createFixture({ [paths.nav]: source }), 'missing-toc-href.epub');
  expect(readNavigation(book).entries[0].children[0]).toMatchObject({ target: null, issue: '目录链接缺少 href 属性。' });
  expect(checkBook(book)).toEqual([error]);
  await expect(exportEpub(book)).rejects.toThrow(`导出被阻止：${paths.nav} — ${message}`);
  expect(book.changes.size).toBe(0);
  expect(book.originalEntries.get(paths.nav)).toEqual(new TextEncoder().encode(source));

  const repaired = updateBookText(book, paths.nav, source.replace('<a>缺少目标</a>', '<a href="Text/one.xhtml#start">缺少目标</a>'));
  expect(checkBook(repaired)).toEqual([]);
  expect(await exportEpub(repaired)).toBeInstanceOf(Uint8Array);
});

it('preserves empty href semantics and ignores placeholders outside actual TOC entry anchors', async () => {
  const source = navigation.replace('<h1>目录</h1>', '<h1><a>标题占位</a></h1>')
    .replace(/<ol>.*<\/ol>/, '<ol><li><a href="">空链接</a></li><li><a href="#">空片段</a></li>' +
      '<li><span>纯文字标签</span><a>后置占位</a></li><li><a xmlns="urn:foreign">其他命名空间</a></li>' +
      '<li><a href="Images/pixel.png">已登记图片</a></li></ol>')
    .replace('</nav>', '</nav><nav epub:type="landmarks"><ol><li><a>地标占位</a></li></ol></nav>');
  const book = await importEpub(await createFixture({ [paths.nav]: source,
    [paths.one]: chapterOne.replace('</body>', '<a>正文占位</a></body>') }), 'toc-placeholder-controls.epub');
  const report = readNavigation(book);
  expect(report.entries[0].target).toEqual({ path: paths.nav, fragment: undefined });
  expect(report.entries[1].target).toEqual({ path: paths.nav, fragment: '' });
  expect(checkBook(book)).toEqual([]);
  expect(await exportEpub(book)).toBeInstanceOf(Uint8Array);
});

it('skips missing href under xml:base and retains later diagnostics in document order', async () => {
  const source = navigation.replace(/<ol>.*<\/ol>/, '<ol><li xml:base="./"><a>继承基准</a></li>' +
    '<li><span>分组</span><ol><li><a xml:base="">本节点基准</a></li><li><a>实际缺失</a></li>' +
    '<li><a href="bad%">错误路径</a></li></ol></li></ol>');
  const book = await importEpub(await createFixture({ [paths.nav]: source }), 'based-toc-href.epub');
  const warning = { level: 'warning', path: paths.nav,
    message: 'xml:base 暂不支持预览；基础检查已跳过受影响分支的引用，请使用 EPUBCheck 与阅读器验证。' };
  expect(checkBook(book)).toEqual([
    warning,
    error,
    { level: 'error', path: paths.nav, message: '无法解析内部引用：bad% — URI malformed' },
  ]);
  const basedRoot = await importEpub(await createFixture({ [paths.nav]: source.replace('<html ', '<html xml:base="" ') }), 'root-based-toc.epub');
  expect(checkBook(basedRoot)).toEqual([warning]);
});
