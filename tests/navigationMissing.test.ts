import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import JSZip from 'jszip';
import { expect, it } from 'vitest';
import BookContents from '../src/components/BookContents';
import { checkBook, importEpub } from '../src/core/epub';
import { filterNavigation, readNavigation } from '../src/core/navigation';
import { createFixture, navigation, paths } from './fixtures/book';

it.each([false, true])('explains a missing ZIP target without changing checks (manifest registered: %s)', async registered => {
  const path = 'OPS/Text/不存在 A.xhtml';
  const href = 'Text/../Text/不存在%20A.xhtml#target';
  const source = navigation.replace('Text/two.xhtml#second', href).replace('第二章</a>', '缺失的附录</a>');
  const fixture = await JSZip.loadAsync(await createFixture());
  const originalPackage = await fixture.file('OPS/book.opf')!.async('string');
  const packageText = registered ? originalPackage.replace('</manifest>',
    '<item id="missing" href="Text/不存在%20A.xhtml" media-type="application/xhtml+xml"/></manifest>') : originalPackage;
  const book = await importEpub(await createFixture({ [paths.nav]: source, 'OPS/book.opf': packageText }), 'missing-directory-target.epub');
  expect(book.originalEntries.has(path)).toBe(false);
  expect(book.manifest.some(item => item.path === path)).toBe(registered);
  const report = readNavigation(book);
  expect(report.entries[1]).toMatchObject({ target: null, targetStatus: 'missing', issue: `目录目标文件不存在：${path}` });
  expect(report.firstIndexByPath.has(path)).toBe(false);
  const filtered = filterNavigation(report, '附录');
  expect(filtered.entries[0].targetStatus).toBe('missing');
  const html = renderToStaticMarkup(createElement(BookContents, { report: filtered, activePath: paths.one, disabled: false,
    canLocate: () => true, onFilterComposition: () => {}, onNavigate: () => {} }));
  expect(html).toContain(`title="目录目标文件不存在：${path}"`);
  expect(html).toContain('（目标文件不存在）');
  expect(html).not.toContain('（链接不可用）');
  expect(html).not.toContain('未在 manifest 登记');
  expect(book.changes.size).toBe(0);
  expect(book.originalEntries.get(paths.nav)).toEqual(new TextEncoder().encode(source));

  const reference = { level: 'error', path: paths.nav, message: `引用的资源不存在：${href}` };
  expect(checkBook(book)).toEqual(registered
    ? [{ level: 'error', path, message: 'manifest 资源缺失。' }, reference]
    : [reference]);
});
