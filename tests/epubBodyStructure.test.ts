import { expect, it } from 'vitest';
import JSZip from 'jszip';
import { bookText, checkBook, exportEpub, importEpub, updateBookText } from '../src/core/epub';
import { parseChapter } from '../src/core/xhtml';
import { chapterTwo, createFixture, paths } from './fixtures/book';

const message = '文档需要一个直接位于 html 下的 body。';
const bodyError = { level: 'error', path: paths.two, message };
const missing = chapterTwo.replace('<body>', '<section>').replace('</body>', '</section>');
const invalidBodies = [
  { kind: 'missing', source: missing },
  { kind: 'duplicate', source: chapterTwo.replace('</html>', '<body/></html>') },
  { kind: 'nested only', source: chapterTwo.replace('<body>', '<section><body>').replace('</body>', '</body></section>') },
  { kind: 'foreign namespace', source: chapterTwo.replace('<body>', '<body xmlns="urn:foreign">') },
  { kind: 'no namespace', source: chapterTwo.replace('<body>', '<body xmlns="">') },
];

it.each(invalidBodies)('reports an unedited $kind body and blocks export after allowing import', async ({ source }) => {
  const book = await importEpub(await createFixture({ [paths.two]: source }), 'unedited-body.epub');
  expect(book.changes.size).toBe(0);
  expect(bookText(book, paths.two)).toBe(source);
  expect(() => parseChapter(source, 0)).toThrow(message);
  expect(checkBook(book)).toEqual([bodyError]);
  await expect(exportEpub(book)).rejects.toThrow(`导出被阻止：${paths.two} — ${message}`);
});

it.each([
  { kind: 'a prefixed direct body', source: chapterTwo.replace('<body>', '<x:body xmlns:x="http://www.w3.org/1999/xhtml">').replace('</body>', '</x:body>') },
  { kind: 'an additional foreign body', source: chapterTwo.replace('</html>', '<f:body xmlns:f="urn:foreign"/></html>') },
  { kind: 'an additional nested body', source: chapterTwo.replace('</body>', '<section><body/></section></body>') },
  { kind: 'an empty direct body', source: '<html xmlns="http://www.w3.org/1999/xhtml"><body id="second"/></html>' },
])('keeps the existing body-count acceptance of $kind', async ({ source }) => {
  const book = await importEpub(await createFixture({ [paths.two]: source }), 'body-count-control.epub');
  expect(() => parseChapter(source, 0)).not.toThrow();
  expect(checkBook(book)).toEqual([]);
});

it('reports body structure before duplicate IDs and references while retaining anchors in the parsed document', async () => {
  const source = missing.replace('</section>', '<p id="second">重复</p><a href="one.xhtml#missing">缺失链接</a></section>');
  const book = await importEpub(await createFixture({ [paths.two]: source }), 'body-issue-order.epub');
  expect(checkBook(book)).toEqual([
    bodyError,
    { level: 'error', path: paths.two, message: '重复的元素 id：second' },
    { level: 'error', path: paths.two, message: '链接目标 id 不存在：one.xhtml#missing' },
  ]);
});

it('allows source repair and exports only the repaired body without changing other book bytes', async () => {
  const book = await importEpub(await createFixture({ [paths.two]: missing }), 'repair-body.epub');
  const repaired = updateBookText(book, paths.two, chapterTwo);
  expect(checkBook(repaired)).toEqual([]);
  const output = await JSZip.loadAsync(await exportEpub(repaired));
  expect(await output.file(paths.two)!.async('string')).toBe(chapterTwo);
  for (const [path, original] of book.originalEntries) {
    if (path !== paths.two) expect(await output.file(path)!.async('uint8array')).toEqual(original);
  }
  expect(book.changes.size).toBe(0);
  expect(bookText(book, paths.two)).toBe(missing);
});

it('still imports malformed XML for repair and reports the original parser error', async () => {
  const source = chapterTwo.replace('</html>', '');
  const book = await importEpub(await createFixture({ [paths.two]: source }), 'malformed-body.epub');
  expect(bookText(book, paths.two)).toBe(source);
  const issues = checkBook(book);
  expect(issues).toHaveLength(1);
  expect(issues[0]).toMatchObject({ level: 'error', path: paths.two });
  expect(issues[0].message).toContain('unclosed tag: html');
});
