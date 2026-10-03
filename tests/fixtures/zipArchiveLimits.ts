import JSZip from 'jszip';
import { chapterOne, createFixture, paths } from './book';
import { repeatedPng } from './zipRatioLimits';

// Pin compressed package bytes independently of the other ZIP/source budgets.
export const zipArchiveByteLimit = 64 * 1024 * 1024;
export const archiveAssetPaths = [1, 2, 3].map(index => `OPS/Images/archive-${index}.png`);
export const archiveOriginalText = 'ZIP 压缩包边界原文。';
// The equal-length wording below compresses to one extra byte at this exact package boundary.
export const archiveOversizeExportText = 'ZIP 压缩包边界新文。';
export const archiveEditedText = 'ZIP 压缩包新文。';
export const archiveSource = chapterOne.replace('<p class="accent">第一章的原始文字。</p>', `<p id="zip-archive" class="accent">${archiveOriginalText}</p>`).replaceAll('\n', '\r\n');

/** Real complete STORE resources, not ZIP comments, trailing junk or declared sizes. */
export async function createZipArchiveFixture(extra = 0) {
  if (extra !== 0 && extra !== 1) throw new Error('合成 ZIP 压缩包边界只接受原大小或下一字节。');
  const base = await JSZip.loadAsync(await createFixture());
  const opf = (await base.file('OPS/book.opf')!.async('string')).replace('<dc:title>页间示例</dc:title>', '<dc:title>ZIP 压缩包边界合成书籍</dc:title>')
    .replace('</manifest>', archiveAssetPaths.map((path, index) => `<item id="archive-${index + 1}" href="${path.slice(4)}" media-type="image/png"/>`).join('') + '</manifest>');
  const zip = await JSZip.loadAsync(await createFixture({ 'OPS/book.opf': opf, [paths.one]: archiveSource }));
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE', createFolders: false });
  for (const path of archiveAssetPaths) zip.file(path, new Uint8Array(), { compression: 'STORE', createFolders: false });
  const generate = () => zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  // Empty placeholders measure only fixed headers and the actual small-file compression.
  // They are never exposed as an input; all returned archives contain complete PNGs.
  const overhead = (await generate()).length, firstBytes = 22 * 1024 * 1024;
  const image = repeatedPng(firstBytes), tail = repeatedPng(zipArchiveByteLimit + extra - overhead - firstBytes * 2);
  const images = [image, image, tail];
  archiveAssetPaths.forEach((path, index) => zip.file(path, images[index], { compression: 'STORE', createFolders: false }));
  const bytes = await generate();
  if (bytes.length !== zipArchiveByteLimit + extra) throw new Error('合成 ZIP 压缩包实际长度不符。');
  return { bytes, images, overhead };
}
