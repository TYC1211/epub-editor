import JSZip from 'jszip';
import { chapterOne, createFixture, paths } from './book';

export const filterPaths = { outside: 'OPS/Text/outside.xhtml', shared: 'OPS/Styles/shared.css',
  nestedShared: 'OPS/Styles/parts/shared.css', unicode: 'OPS/Styles/附注.css' };
export const filterOriginalText = '第一章的原始文字。';
export const filterEditedText = '文件筛选后的已提交文字。';
export const filterSource = chapterOne.replaceAll('\n', '\r\n');
export const outsideSource = '<?xml version="1.0" encoding="UTF-8"?>\r\n<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN"><head><title>其他正文</title></head><body><p id="outside">未列入阅读顺序的正文。</p></body></html>';

export async function createFileFilterFixture() {
  const base = await JSZip.loadAsync(await createFixture());
  const opf = (await base.file('OPS/book.opf')!.async('string'))
    .replace('<itemref idref="two"/>', '<itemref idref="two" linear="no"/>')
    .replace('</manifest>', '<item id="outside" href="Text/outside.xhtml" media-type="application/xhtml+xml"/>' +
      '<item id="shared" href="Styles/shared.css" media-type="text/css"/>' +
      '<item id="nested-shared" href="Styles/parts/shared.css" media-type="text/css"/>' +
      '<item id="unicode" href="Styles/附注.css" media-type="text/css"/></manifest>');
  return createFixture({ 'OPS/book.opf': opf, [paths.one]: filterSource, [filterPaths.outside]: outsideSource,
    [filterPaths.shared]: 'p { color: rgb(80, 90, 100); }', [filterPaths.nestedShared]: 'p { color: rgb(100, 90, 80); }',
    [filterPaths.unicode]: '/* 中文路径的样式文件。 */\r\np { line-height: 1.6; }' });
}
