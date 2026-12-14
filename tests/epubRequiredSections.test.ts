import { expect, it } from 'vitest';
import JSZip from 'jszip';
import { checkBook, exportEpub, importEpub } from '../src/core/epub';
import { createFixture, paths } from './fixtures/book';

const requiredSections = ['metadata', 'manifest', 'spine'] as const;
type Section = typeof requiredSections[number];

async function fixture(packagePath: string, missing: readonly Section[] = [], foreign?: Section, fullPath = packagePath) {
  const zip = await JSZip.loadAsync(await createFixture());
  let source = await zip.file('OPS/book.opf')!.async('string');
  for (const name of missing) source = source.replace(new RegExp(`<${name}\\b[^>]*>[\\s\\S]*?</${name}>`), '');
  if (foreign) source = source.replace(`<${foreign}`, `<other:${foreign} xmlns:other="urn:other-package"`)
    .replace(`</${foreign}>`, `</other:${foreign}>`);
  zip.remove('OPS/book.opf');
  zip.file(packagePath, source, { createFolders: false });
  const container = (await zip.file('META-INF/container.xml')!.async('string')).replace('OPS/book.opf', fullPath);
  zip.file('META-INF/container.xml', container, { createFolders: false });
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

for (const packagePath of ['OPS/book.opf', 'OPS/书 包.opf']) {
  for (const name of requiredSections) {
    it(`identifies the actual OPF path when ${name} is absent in ${packagePath}`, async () => {
      const bytes = await fixture(packagePath, [name]);
      await expect(importEpub(bytes, 'missing-section.epub')).rejects.toThrow(`EPUB 包文件 ${packagePath} 缺少 ${name} 节点。`);
    });
  }
}

for (const name of requiredSections) {
  it(`keeps a foreign-namespace ${name} from satisfying the required OPF section`, async () => {
    const packagePath = 'OPS/书 包.opf';
    await expect(importEpub(await fixture(packagePath, [], name), 'foreign-section.epub'))
      .rejects.toThrow(`EPUB 包文件 ${packagePath} 缺少 ${name} 节点。`);
  });
}

it('preserves required-section rejection priority when several sections are absent', async () => {
  const packagePath = 'OPS/书 包.opf';
  for (const [index, name] of requiredSections.entries()) {
    await expect(importEpub(await fixture(packagePath, requiredSections.slice(index)), 'missing-sections.epub'))
      .rejects.toThrow(`EPUB 包文件 ${packagePath} 缺少 ${name} 节点。`);
  }
});

it('continues importing a complete renamed OPF with Chinese characters and spaces', async () => {
  const packagePath = 'OPS/书 包.opf';
  const book = await importEpub(await fixture(packagePath), 'complete-sections.epub');
  expect(book.packagePath).toBe(packagePath);
  expect(book.title).toBe('页间示例');
  expect(book.spine.map(item => item.path)).toEqual([paths.one, paths.two]);
});

it.each(['OPS/书%20包.opf', 'OPS/%E4%B9%A6%20%E5%8C%85.opf'])('round-trips a URL-encoded rootfile full-path %s', async fullPath => {
  const packagePath = 'OPS/书 包.opf';
  const book = await importEpub(await fixture(packagePath, [], undefined, fullPath), 'encoded-rootfile.epub');
  expect(book.packagePath).toBe(packagePath);
  expect(book.spine.map(item => item.path)).toEqual([paths.one, paths.two]);
  expect(checkBook(book)).toEqual([]);

  const reopened = await importEpub(await exportEpub(book), 'exported-rootfile.epub');
  expect(reopened.packagePath).toBe(packagePath);
  expect(reopened.originalEntries).toEqual(book.originalEntries);
});
