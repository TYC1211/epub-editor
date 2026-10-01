import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { expect, it } from 'vitest';
import { bookText, checkBook, exportEpub, importEpub, updateBookText } from '../src/core/epub';
import { readNavigation } from '../src/core/navigation';
import { searchFiles, searchText } from '../src/core/search';

const bytes = readFileSync(new URL('../public/latest-test.epub', import.meta.url));
it('imports the comprehensive manual EPUB with nested navigation and cross-chapter search', async () => {
  const book = await importEpub(bytes, 'latest-test.epub');
  expect(book.spine.map(item => item.path)).toEqual(['EPUB/Text/main.xhtml', 'EPUB/Text/resources.xhtml', 'EPUB/Text/附录 A.xhtml']);
  expect(checkBook(book)).toEqual([]);
  const toc = readNavigation(book);
  expect(toc.error).toBe(''); expect(toc.entries).toHaveLength(2);
  expect(toc.entries[1].children[1].target).toEqual({ path: 'EPUB/Text/附录 A.xhtml', fragment: '附录目标' });
  expect(searchText(searchFiles(book, 'EPUB/Text/main.xhtml', bookText(book, 'EPUB/Text/main.xhtml')), '跨章节共同标记-EPUB-TEST').hits).toHaveLength(2);
});
it('exports an edited chapter while retaining every other resource byte', async () => {
  const book = await importEpub(bytes, 'latest-test.epub');
  const path = 'EPUB/Text/resources.xhtml';
  const edited = updateBookText(book, path, bookText(book, path).replace('资源章原始文字', '资源章修改文字'));
  const exported = await JSZip.loadAsync(await exportEpub(edited));
  expect(await exported.file(path)!.async('string')).toContain('资源章修改文字');
  for (const [name, original] of book.originalEntries) {
    if (name !== path) expect(await exported.file(name)!.async('uint8array')).toEqual(original);
  }
});
