import { expect, it } from 'vitest';
import { checkBook, exportEpub, importEpub } from '../src/core/epub';
import { createFixture, paths } from './fixtures/book';

const xhtml = (body: string) => `<html xmlns="http://www.w3.org/1999/xhtml"><body><h1 id="start">一</h1>${body}</body></html>`;
const error = (path: string, message: string) => ({ level: 'error', path, message });

it.each([
  ['href', '<a href="bad%">链接</a>'],
  ['src', '<img src="bad%" alt="测试图片"/>'],
  ['poster', '<video poster="bad%"/>'],
  ['xlink:href', '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><image xlink:href="bad%"/></svg>'],
])('reports the malformed %s cause and continues with later resource and anchor checks', async (_attribute, markup) => {
  const source = xhtml(markup + '<img src="../Images/absent.png" alt="缺少图片"/>' +
    '<a href="two.xhtml#absent">缺少锚点</a><a href="two.xhtml#second">正常锚点</a>' +
    '<a href="https://example.test/bad%">书外链接</a>');
  const book = await importEpub(await createFixture({ [paths.one]: source }), 'reference-causes.epub');
  expect(checkBook(book)).toEqual([
    error(paths.one, '无法解析内部引用：bad% — URI malformed'),
    error(paths.one, '引用的资源不存在：../Images/absent.png'),
    error(paths.one, '链接目标 id 不存在：two.xhtml#absent'),
  ]);
  expect(book.changes.size).toBe(0);
  expect(book.originalEntries.get(paths.one)).toEqual(new TextEncoder().encode(source));
});

it.each([
  ['../../../outside.png', '引用越过书籍根目录：../../../outside.png'],
  ['%2Foutside.png', '引用不能越过书籍根目录：%2Foutside.png'],
  ['../..', '不安全或不规范的 ZIP 路径：'],
])('distinguishes the resolver failure for %s without losing subsequent diagnostics', async (href, cause) => {
  const book = await importEpub(await createFixture({
    [paths.one]: xhtml(`<img src="${href}" alt="无效路径"/><a href="missing.xhtml">缺少文件</a>`),
  }), 'unsafe-reference.epub');
  expect(checkBook(book)).toEqual([
    error(paths.one, `无法解析内部引用：${href} — ${cause}`),
    error(paths.one, '引用的资源不存在：missing.xhtml'),
  ]);
});

it('keeps document order, a malformed stylesheet link and later CSS checks independent', async () => {
  const book = await importEpub(await createFixture({
    [paths.two]: '<html xmlns="http://www.w3.org/1999/xhtml"><body><h1 id="second">二</h1><a href="one.xhtml#bad%">无效片段</a></body></html>',
    [paths.one]: '<html xmlns="http://www.w3.org/1999/xhtml"><head><link rel="stylesheet" href="../../../outside.css"/></head>' +
      '<body><h1 id="start">一</h1><a href="missing.xhtml">缺少文件</a></body></html>',
    [paths.css]: 'p { background-image: url("bad%"); }',
  }), 'mixed-reference-causes.epub');
  expect(checkBook(book)).toEqual([
    error(paths.two, '无法解析内部引用：one.xhtml#bad% — URI malformed'),
    error(paths.one, '无法解析内部引用：../../../outside.css — 引用越过书籍根目录：../../../outside.css'),
    error(paths.one, '引用的资源不存在：missing.xhtml'),
    error(paths.css, '无法解析 CSS 引用：bad% — URI malformed'),
  ]);
});

it('keeps malformed internal references blocking export and includes the specific cause', async () => {
  const book = await importEpub(await createFixture({
    [paths.one]: xhtml('<img src="../Images/bad%" alt="无效编码"/>'),
  }), 'blocked-reference-export.epub');
  await expect(exportEpub(book)).rejects.toThrow(`导出被阻止：${paths.one} — 无法解析内部引用：../Images/bad% — URI malformed`);
  expect(book.changes.size).toBe(0);
});
