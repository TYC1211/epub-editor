import JSZip from 'jszip';
import { chapterOne, createFixture, paths } from './book';
import { sizedPng } from './resourceLimits';
import { fixtureZipEnd } from './zipEntryLimits';

// Independent pinned byte contract, not the source/URL or total-inflation budget.
export const zipEntryByteLimit = 24 * 1024 * 1024;
export const largeAssetPath = 'OPS/Images/entry-size.png';
export const zipSizeOriginalText = 'ZIP 单条目边界原文。';
export const zipSizeEditedText = 'ZIP 单条目边界新文。';
export const zipSizeSource = chapterOne.replace('<p class="accent">第一章的原始文字。</p>', `<p id="zip-size" class="accent">${zipSizeOriginalText}</p>`).replaceAll('\n', '\r\n');

export async function createZipSizeFixture(length = zipEntryByteLimit, compression: 'DEFLATE' | 'STORE' = 'DEFLATE', image = sizedPng(length)) {
  if (image.length !== length) throw new Error('合成 ZIP 单条目载荷长度不符。');
  const base = await JSZip.loadAsync(await createFixture());
  const opf = (await base.file('OPS/book.opf')!.async('string'))
    .replace('<dc:title>页间示例</dc:title>', '<dc:title>ZIP 单条目边界合成书籍</dc:title>')
    .replace('</manifest>', '<item id="entry-size" href="Images/entry-size.png" media-type="image/png"/></manifest>');
  // Declare but do not reference the big PNG in preview: 24 MiB cannot fit the 16m URL budget.
  const zip = await JSZip.loadAsync(await createFixture({ 'OPS/book.opf': opf, [paths.one]: zipSizeSource }));
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE', createFolders: false });
  zip.file(largeAssetPath, image, { compression, createFolders: false });
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  return { bytes, image, source: zipSizeSource, length, compression };
}

/** Both declared sizes change, while compressed payload, declared CRC and ZIP lengths stay intact. */
export function understateLastEntrySize(bytes: Uint8Array, declared = zipEntryByteLimit) {
  const changed = new Uint8Array(bytes), { last, local } = fixtureZipEnd(changed), view = new DataView(changed.buffer);
  const nameLength = view.getUint16(last + 28, true);
  if (new TextDecoder().decode(changed.subarray(last + 46, last + 46 + nameLength)) !== largeAssetPath || view.getUint32(last + 24, true) <= declared) {
    throw new Error('夹具末条目或缩小声明条件不符。');
  }
  view.setUint32(last + 24, declared, true); view.setUint32(local + 22, declared, true); return changed;
}
