import { expect, it } from 'vitest';
import { bookText, checkBook, exportEpub, importEpub, updateBookText } from '../src/core/epub';
import { checkCssTextReferences } from '../src/core/resources';
import { chapterOne, createFixture, paths } from './fixtures/book';

const declarations = 'background-image: url("bad%"), url("../Images/absent.png"), url("https://example.com/pixel.png"), url("bad%"), url("../../../outside.png"), url("../Images/pixel.png"); content: "ordinary%";';

for (const context of ['linked stylesheet', 'embedded stylesheet', 'inline declarations'] as const) {
  it(`continues after each invalid CSS reference in ${context}, preserving order and blocking export`, async () => {
    const path = context === 'linked stylesheet' ? paths.css : paths.one;
    const sheet = `@import "bad%"; p { ${declarations} }`;
    const source = context === 'linked stylesheet' ? sheet : context === 'embedded stylesheet'
      ? chapterOne.replace('</head>', `<style>${sheet}</style></head>`)
      : chapterOne.replace('<body>', `<body style='${declarations}'>`);
    const initial = await importEpub(await createFixture({ [path]: source }), 'invalid-css-references.epub');
    const original = initial.originalEntries.get(path)!.slice();
    const expected = [
      { level: 'error', path, message: '无法解析 CSS 引用：bad% — URI malformed' },
      { level: 'error', path, message: 'CSS 引用的资源不存在：../Images/absent.png' },
      { level: 'warning', path, message: '预览不加载外部样式资源：https://example.com/pixel.png' },
      { level: 'error', path, message: '无法解析 CSS 引用：../../../outside.png — 引用越过书籍根目录：../../../outside.png' },
    ];
    for (const book of [initial, updateBookText(initial, path, source + '\n')]) {
      expect(checkBook(book)).toEqual(expected);
      await expect(exportEpub(book)).rejects.toThrow('导出被阻止');
      expect(book.originalEntries.get(path)).toEqual(original);
    }
    expect(bookText(initial, path)).toBe(source);
    expect(initial.changes.size).toBe(0);
  });
}

it('deduplicates original href strings while keeping distinct aliases and malformed fragment diagnostics', async () => {
  const book = await importEpub(await createFixture(), 'css-reference-identity.epub');
  const source = 'p { background-image: url("missing.png"), url("./missing.png"), url("missing.png"), url("../Images/pixel.png#bad%"), url("../Images/pixel.png#bad%"), url("https://example.com/pixel.png"), url("https://example.com/pixel.png"); }';
  expect(checkCssTextReferences(book, paths.css, source)).toEqual([
    { level: 'error', path: paths.css, message: 'CSS 引用的资源不存在：missing.png' },
    { level: 'error', path: paths.css, message: 'CSS 引用的资源不存在：./missing.png' },
    { level: 'error', path: paths.css, message: '无法解析 CSS 引用：../Images/pixel.png#bad% — URI malformed' },
    { level: 'warning', path: paths.css, message: '预览不加载外部样式资源：https://example.com/pixel.png' },
  ]);
});
