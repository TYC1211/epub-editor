import { expect, it } from 'vitest';
import JSZip from 'jszip';
import { checkBook, exportEpub, importEpub } from '../src/core/epub';
import { chapterOne, chapterTwo, createFixture, paths } from './fixtures/book';

const warning = { level: 'warning', path: paths.two,
  message: 'xml:base 暂不支持预览；基础检查已跳过受影响分支的引用，请使用 EPUBCheck 与阅读器验证。' };
const error = (message: string) => ({ level: 'error', path: paths.two, message });

it('checks ancestor CSS and sibling references while skipping nodes that inherit xml:base', async () => {
  const source = chapterTwo.replace('</body>', `<div style="background: url('../Images/parent.png')">
    <a xml:base="elsewhere/" href="skipped.xhtml"><span id="based" style="background: url('skipped.png')">跳过</span></a>
    <div xml:base=""><a href="also-skipped.xhtml">跳过</a></div>
    <p><a href="one.xhtml#missing-sibling">应报告</a></p>
  </div></body>`);
  const book = await importEpub(await createFixture({ [paths.one]: chapterOne.replace('two.xhtml#second', 'two.xhtml#based'),
    [paths.two]: source }), 'nested-base.epub');
  expect(checkBook(book)).toEqual([
    warning,
    error('CSS 引用的资源不存在：../Images/parent.png'),
    error('链接目标 id 不存在：one.xhtml#missing-sibling'),
  ]);
  await expect(exportEpub(book)).rejects.toThrow('CSS 引用的资源不存在：../Images/parent.png');
});

it('keeps whole-document ID checks when an explicitly empty xml:base affects the root', async () => {
  const source = chapterTwo.replace('<html ', '<html xml:base="" ')
    .replace('</body>', '<p id="second"><a href="skipped.xhtml">重复 ID</a></p></body>');
  const book = await importEpub(await createFixture({ [paths.two]: source }), 'root-base-with-duplicate.epub');
  expect(checkBook(book)).toEqual([error('重复的元素 id：second'), warning]);

  const withoutDuplicate = source.replace('<p id="second">', '<p id="other">');
  const clean = await importEpub(await createFixture({ [paths.two]: withoutDuplicate }), 'root-base.epub');
  expect(checkBook(clean)).toEqual([warning]);
  const exported = await JSZip.loadAsync(await exportEpub(clean));
  expect(await exported.file(paths.two)!.async('uint8array')).toEqual(clean.originalEntries.get(paths.two));
});

it('does not treat unqualified or other namespace base attributes as xml:base', async () => {
  const source = chapterTwo.replace('</body>', `<div base="ignored/" xmlns:custom="urn:example" custom:base="ignored-too/">
    <img src="../Images/still-checked.png" alt="缺图" />
  </div></body>`);
  const book = await importEpub(await createFixture({ [paths.two]: source }), 'unrelated-base-attributes.epub');
  expect(checkBook(book)).toEqual([error('引用的资源不存在：../Images/still-checked.png')]);
});
