import { constants, crc32, deflateRawSync } from 'node:zlib';
import JSZip from 'jszip';
import { chapterOne, createFixture, paths } from './book';
import { fixtureZipEnd } from './zipEntryLimits';

// Pin the existing ratio and >1 MiB exemption independently of product code.
export const zipRatioLimit = 300;
export const zipRatioThreshold = 1024 * 1024;
export const ratioCompressedBytes = 4001;
export const ratioEntryBytes = 1_200_300;
export const ratioAssetPath = 'OPS/Images/ratio.png';
export const ratioOriginalText = 'ZIP 压缩比边界原文。';
export const ratioEditedText = 'ZIP 压缩比边界新文。';
export const ratioSource = chapterOne.replace('<p class="accent">第一章的原始文字。</p>', `<p id="zip-ratio" class="accent">${ratioOriginalText}</p>`).replaceAll('\n', '\r\n');
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGPQzXP7DwADjgHhloKFrwAAAABJRU5ErkJggg==', 'base64');

/** Valid 1x1 PNG, with repeated ASCII in a CRC-correct tEXt chunk before IEND. */
export function repeatedPng(length: number) {
  const data = Buffer.alloc(length - pixel.length - 12, 65); data.write('Synthetic\0', 'ascii');
  const chunk = Buffer.alloc(data.length + 12); chunk.writeUInt32BE(data.length, 0); chunk.write('tEXt', 4, 'ascii');
  data.copy(chunk, 8); chunk.writeUInt32BE(crc32(chunk.subarray(4, chunk.length - 4)), chunk.length - 4);
  return new Uint8Array(Buffer.concat([pixel.subarray(0, -12), chunk, pixel.subarray(-12)]));
}

/** Empty DEFLATE blocks are actually parsed, not trailing junk or forged sizes. */
export function paddedDeflate(data: Uint8Array, requested?: number) {
  const prefix = deflateRawSync(data, { level: 9, finishFlush: constants.Z_SYNC_FLUSH });
  const size = requested ?? Math.max(Math.ceil(data.length / zipRatioLimit), prefix.length + 29);
  const extra = size - prefix.length, pairs = extra % 5;
  if (extra < pairs * 6 + 5) throw new Error('夹具真实DEFLATE空块长度不符。');
  const result = new Uint8Array(size); result.set(prefix);
  let offset = prefix.length;
  // An empty fixed-Huffman block followed by an aligned empty stored block is
  // six bytes. At most four such pairs bridge zlib-version length differences.
  for (let pair = 0; pair < pairs; pair++, offset += 6) result.set([2, 0, 0, 0, 255, 255], offset);
  for (; offset < size; offset += 5) result.set([offset + 5 === size ? 1 : 0, 0, 0, 255, 255], offset);
  return result;
}

/** Replace this fixture's last STORE payload with a complete raw DEFLATE stream. */
function replaceLastPayload(bytes: Uint8Array, path: string, compressed: Uint8Array) {
  const { end, last, local } = fixtureZipEnd(bytes), before = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const central = before.getUint32(end + 16, true), start = local + 30 + before.getUint16(local + 26, true) + before.getUint16(local + 28, true);
  const oldSize = before.getUint32(last + 20, true), nameLength = before.getUint16(last + 28, true);
  if (new TextDecoder().decode(bytes.subarray(last + 46, last + 46 + nameLength)) !== path || start + oldSize !== central ||
    before.getUint16(last + 10, true) !== 0 || before.getUint16(local + 8, true) !== 0 || before.getUint16(local + 6, true) & 8) {
    throw new Error('夹具末尾STORE资源/非流式文件头不符。');
  }
  const delta = compressed.length - oldSize, changed = new Uint8Array(bytes.length + delta);
  changed.set(bytes.subarray(0, start)); changed.set(compressed, start); changed.set(bytes.subarray(central), start + compressed.length);
  const view = new DataView(changed.buffer);
  view.setUint16(local + 8, 8, true); view.setUint32(local + 18, compressed.length, true);
  view.setUint16(last + delta + 10, 8, true); view.setUint32(last + delta + 20, compressed.length, true);
  view.setUint32(end + delta + 16, central + delta, true); return changed;
}

export async function createZipRatioFixture(length = ratioEntryBytes, padded = true, count = 1) {
  const image = repeatedPng(length), fixedPair = length === ratioEntryBytes || length === ratioEntryBytes + 1;
  const compressed = padded ? paddedDeflate(image, fixedPair ? ratioCompressedBytes : undefined) : new Uint8Array(deflateRawSync(image, { level: 6 }));
  const assetPaths = Array.from({ length: count }, (_, index) => index ? `OPS/Images/ratio-${index + 1}.png` : ratioAssetPath);
  const base = await JSZip.loadAsync(await createFixture());
  const opf = (await base.file('OPS/book.opf')!.async('string')).replace('<dc:title>页间示例</dc:title>', '<dc:title>ZIP 压缩比边界合成书籍</dc:title>')
    .replace('</manifest>', assetPaths.map((path, index) => `<item id="ratio-${index + 1}" href="${path.slice(4)}" media-type="image/png"/>`).join('') + '</manifest>');
  let bytes = await createFixture({ 'OPS/book.opf': opf, [paths.one]: ratioSource });
  for (const path of assetPaths) {
    const zip = await JSZip.loadAsync(bytes);
    zip.file('mimetype', 'application/epub+zip', { compression: 'STORE', createFolders: false });
    zip.file(path, image, { compression: 'STORE', createFolders: false });
    bytes = replaceLastPayload(await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } }), path, compressed);
  }
  return { bytes, image, compressed, assetPaths };
}
