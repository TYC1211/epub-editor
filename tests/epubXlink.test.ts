import { expect, it } from 'vitest';
import { checkBook, exportEpub, importEpub } from '../src/core/epub';
import { chapterOne, createFixture, paths } from './fixtures/book';

it('checks XLink href by namespace while retaining ordinary attribute diagnostics', async () => {
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:link="http://www.w3.org/1999/xlink">
    <image link:href="../Images/missing-alias.png"/>
    <a link:href="two.xhtml#missing-alias-anchor">缺少锚点</a>
    <image link:href="bad%"/>
    <image link:href="../Images/pixel.png"/>
    <a link:href="two.xhtml#second">有效目标</a>
    <a link:href="https://example.test/">书外链接</a>
    <g xmlns:xlink="urn:not-xlink"><image xlink:href="missing-fake.png"/><image xlink:href="fake%"/></g>
    <g xmlns:xlink="http://www.w3.org/1999/xlink">
      <image href="missing-href.png" src="missing-src.png" poster="missing-poster.png" xlink:href="missing-literal.png"/>
    </g>
  </svg>`;
  const source = chapterOne.replace('</body>', markup + '</body>');
  const book = await importEpub(await createFixture({ [paths.one]: source }), 'xlink-namespaces.epub');
  const error = (message: string) => ({ level: 'error', path: paths.one, message });
  expect(checkBook(book)).toEqual([
    error('引用的资源不存在：../Images/missing-alias.png'),
    error('链接目标 id 不存在：two.xhtml#missing-alias-anchor'),
    error('无法解析内部引用：bad% — URI malformed'),
    error('引用的资源不存在：missing-href.png'),
    error('引用的资源不存在：missing-src.png'),
    error('引用的资源不存在：missing-poster.png'),
    error('引用的资源不存在：missing-literal.png'),
  ]);
  await expect(exportEpub(book)).rejects.toThrow(`导出被阻止：${paths.one} — 引用的资源不存在：../Images/missing-alias.png`);
  expect(book.changes.size).toBe(0);
  expect(book.originalEntries.get(paths.one)).toEqual(new TextEncoder().encode(source));

  const fakeOnly = chapterOne.replace('</body>', '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="urn:not-xlink">' +
    '<image xlink:href="missing-fake.png"/><image xlink:href="fake%"/></svg></body>');
  const control = await importEpub(await createFixture({ [paths.one]: fakeOnly }), 'not-xlink.epub');
  expect(checkBook(control)).toEqual([]);
  expect(await exportEpub(control)).toBeInstanceOf(Uint8Array);
});
