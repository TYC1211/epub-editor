import { expect, it } from 'vitest';
import { checkBook, importEpub, updateBookText } from '../src/core/epub';
import { createFixture, paths } from './fixtures/book';

const xhtml = (body: string) => `<html xmlns="http://www.w3.org/1999/xhtml"><body>${body}</body></html>`;
const error = (path: string, message: string) => ({ level: 'error', path, message });

it('accepts many references to ordinary, XML and Unicode IDs in one target document', async () => {
  const fragments = ['shared', 'xml-shared', encodeURIComponent('章节-甲')];
  const links = Array.from({ length: 48 }, (_, index) => `<a href="two.xhtml#${fragments[index % fragments.length]}">链接</a>`).join('');
  const book = await importEpub(await createFixture({
    [paths.one]: xhtml(`<h1 id="start">一</h1>${links}`),
    [paths.two]: xhtml('<h1 id="second">二</h1><p id="shared">普通</p><p xml:id="xml-shared">XML</p><p id="章节-甲">中文</p>'),
  }), 'repeated-anchors.epub');
  expect(checkBook(book)).toEqual([]);
});

it('keeps same IDs in separate files independent and missing-fragment diagnostics in document order', async () => {
  const book = await importEpub(await createFixture({
    [paths.one]: xhtml('<h1 id="start">一</h1><p id="shared">共享名字</p><p id="only-one">仅第一章</p>' +
      '<a href="two.xhtml#shared">有效</a><a href="two.xhtml#only-one">缺失</a>'),
    [paths.two]: xhtml('<h1 id="second">二</h1><p id="shared">共享名字</p><p id="only-two">仅第二章</p>' +
      '<a href="one.xhtml#shared">有效</a><a href="one.xhtml#only-two">缺失</a>'),
  }), 'per-file-anchors.epub');
  expect(checkBook(book)).toEqual([
    error(paths.two, '链接目标 id 不存在：one.xhtml#only-two'),
    error(paths.one, '链接目标 id 不存在：two.xhtml#only-one'),
  ]);
});

it('preserves fragment decoding, exact Unicode identity, empty fragments and malformed-reference errors', async () => {
  const decomposed = encodeURIComponent('cafe\u0301');
  const missing = encodeURIComponent('缺少-乙');
  const book = await importEpub(await createFixture({
    [paths.one]: xhtml('<h1 id="start">一</h1>' +
      `<a href="two.xhtml#${encodeURIComponent('章节-甲')}">中文</a>` +
      '<a href="two.xhtml#章节-甲">原样中文</a><a href="two.xhtml#caf%C3%A9">重音</a>' +
      '<a href="two.xhtml">无片段</a><a href="two.xhtml#">空片段</a>' +
      `<a href="two.xhtml#${decomposed}">不同规范形式</a><a href="two.xhtml#${missing}">不存在</a>` +
      '<a href="two.xhtml#%zz">无效编码</a>'),
    [paths.two]: xhtml('<h1 id="second">二</h1><p id="章节-甲">中文</p><p xml:id="café">重音</p>'),
  }), 'unicode-anchors.epub');
  expect(checkBook(book)).toEqual([
    error(paths.one, `链接目标 id 不存在：two.xhtml#${decomposed}`),
    error(paths.one, `链接目标 id 不存在：two.xhtml#${missing}`),
    error(paths.one, '无法解析内部引用：two.xhtml#%zz — URI malformed'),
  ]);
});

it('keeps id precedence over xml:id and reports every duplicate before source-link errors', async () => {
  const book = await importEpub(await createFixture({
    [paths.one]: xhtml('<h1 id="start">一</h1><a href="two.xhtml#same">有效</a>' +
      '<a href="two.xhtml#ignored">被普通id覆盖</a><a href="two.xhtml#hidden">被空id覆盖</a>'),
    [paths.two]: xhtml('<h1 id="second">二</h1><p id="same" xml:id="ignored">优先普通id</p>' +
      '<p id="same">第一次重复</p><p xml:id="same">第二次重复</p><p id="" xml:id="hidden">空值优先</p>'),
  }), 'duplicate-anchors.epub');
  expect(checkBook(book)).toEqual([
    error(paths.two, '重复的元素 id：same'),
    error(paths.two, '重复的元素 id：same'),
    error(paths.one, '链接目标 id 不存在：two.xhtml#ignored'),
    error(paths.one, '链接目标 id 不存在：two.xhtml#hidden'),
  ]);
});

it('rebuilds anchor identity for each check after edits and across books with the same paths', async () => {
  const one = xhtml('<h1 id="start">一</h1><a href="two.xhtml#target">链接</a>');
  const two = xhtml('<h1 id="second">二</h1><p id="target">目标</p>');
  const book = await importEpub(await createFixture({ [paths.one]: one, [paths.two]: two }), 'original-anchors.epub');
  const expected = [error(paths.one, '链接目标 id 不存在：two.xhtml#target')];
  expect(checkBook(book)).toEqual([]);
  const changed = two.replace('id="target"', 'id="elsewhere"');
  expect(checkBook(updateBookText(book, paths.two, changed))).toEqual(expected);
  const nextBook = await importEpub(await createFixture({ [paths.one]: one, [paths.two]: changed }), 'new-anchors.epub');
  expect(checkBook(nextBook)).toEqual(expected);
  expect(checkBook(book)).toEqual([]);
});

it('still checks anchors in a parsed document whose root fails the XHTML requirement', async () => {
  const book = await importEpub(await createFixture({
    [paths.one]: xhtml('<h1 id="start">一</h1><a href="two.xhtml#target">已解析目标</a>'),
    [paths.two]: '<section xmlns="http://www.w3.org/1999/xhtml"><h1 id="second">二</h1><p id="target">目标</p></section>',
  }), 'invalid-root-anchors.epub');
  expect(checkBook(book)).toEqual([error(paths.two, '章节必须使用 XHTML html 根节点。')]);
});
