import JSZip from 'jszip';
import { chapterOne, createFixture, paths } from './book';

// Physical ZIP records, not manifest resources or file-only counts.
export const zipEntryLimit = 3000;
export const baseEntryCount = 9;
export const zipOriginalText = 'ZIP 条目边界原文。';
export const zipEditedText = 'ZIP 条目边界新文。';
export const zipSource = chapterOne.replace('<p class="accent">第一章的原始文字。</p>', `<p id="zip-count" class="accent">${zipOriginalText}</p>`).replaceAll('\n', '\r\n');
export const extraCssPath = (index: number) => `OPS/Styles/entry-limits/entry-${String(index).padStart(4, '0')}.css`;
export const extraCssText = (index: number) => `:root { --entry-proof: "${String(index).padStart(4, '0')}"; }`;
export const directoryPaths = ['OPS/Empty/', 'OPS/Empty/unused/'];

export async function createZipEntryFixture(count = zipEntryLimit, directories = false) {
  const directoryCount = directories ? directoryPaths.length : 0, extraCount = count - baseEntryCount - directoryCount;
  if (!Number.isSafeInteger(extraCount) || extraCount < 1 || count > 65534) throw new Error('合成 ZIP 条目数量无效。');
  const zip = await JSZip.loadAsync(await createFixture({ [paths.one]: zipSource }));
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE', createFolders: false });
  const originalOpf = await zip.file('OPS/book.opf')!.async('string');
  const items: string[] = [];
  if (directories) for (const path of directoryPaths) zip.file(path, '', { dir: true, createFolders: false });
  for (let i = 1; i <= extraCount; i++) {
    const path = extraCssPath(i);
    zip.file(path, extraCssText(i), { createFolders: false });
    items.push(`<item id="entry-proof-${i}" href="${path.slice(4)}" media-type="text/css"/>`);
  }
  zip.file('OPS/book.opf', originalOpf.replace('<dc:title>页间示例</dc:title>', '<dc:title>ZIP 条目边界合成书籍</dc:title>').replace('</manifest>', items.join('') + '</manifest>'), { createFolders: false });
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  return { bytes, count, directoryCount, extraCount, fileCount: count - directoryCount, lastPath: extraCssPath(extraCount) };
}

/** Locate the last real central record in this no-comment, non-ZIP64 fixture, not a signature search inside payloads. */
export function fixtureZipEnd(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), end = bytes.length - 22;
  if (view.getUint32(end, true) !== 0x06054b50 || view.getUint16(end + 20, true) !== 0) throw new Error('夹具 ZIP 结束目录不符。');
  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true), last = offset;
  for (let i = 0; i < count; i++) {
    if (view.getUint32(offset, true) !== 0x02014b50) throw new Error('夹具 ZIP 中央目录不符。');
    last = offset; offset += 46 + view.getUint16(offset + 28, true) + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
  }
  if (offset !== end) throw new Error('夹具 ZIP 中央目录长度不符。');
  return { end, last, local: view.getUint32(last + 42, true), count };
}

/** Keep compressed payloads and sizes intact; only the last entry's two declared CRCs become wrong. */
export function corruptLastEntryCrc(bytes: Uint8Array) {
  const changed = new Uint8Array(bytes), { last, local } = fixtureZipEnd(changed), view = new DataView(changed.buffer);
  const crc = (view.getUint32(last + 16, true) ^ 1) >>> 0;
  view.setUint32(last + 16, crc, true); view.setUint32(local + 14, crc, true); return changed;
}
