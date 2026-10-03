import { crc32, deflateRawSync } from 'node:zlib';
import JSZip from 'jszip';
import { chapterOne, createFixture, paths } from './book';
import { fixtureZipEnd } from './zipEntryLimits';

export const zipTotalByteLimit = 128 * 1024 * 1024;
export const totalAssetPaths = Array.from({ length: 6 }, (_, index) => `OPS/Images/total-${index + 1}.png`);
export const totalOriginalText = 'ZIP 累计解压边界原文。';
export const totalEditedText = 'ZIP 累计解压边界新文。';
export const totalSource = chapterOne.replace('<p class="accent">第一章的原始文字。</p>', `<p id="zip-total" class="accent">${totalOriginalText}</p>`).replaceAll('\n', '\r\n');
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGPQzXP7DwADjgHhloKFrwAAAABJRU5ErkJggg==', 'base64');

/** Real 1x1 PNG with moderate, deterministic compression, not an exempt bomb. */
export function moderatePng(length: number) {
  const data = Buffer.alloc(length - pixel.length - 12); data.write('Synthetic\0', 'ascii'); let seed = 0x1211;
  for (let i = 10; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; data[i] = 65 + ((seed >>> 16) & 3);
  }
  const chunk = Buffer.alloc(data.length + 12); chunk.writeUInt32BE(data.length); chunk.write('tEXt', 4, 'ascii'); data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, chunk.length - 4)), chunk.length - 4);
  return new Uint8Array(Buffer.concat([pixel.subarray(0, -12), chunk, pixel.subarray(-12)]));
}

/** Pack complete native DEFLATE streams; repeated assets share fixture compression only. */
function appendDeflatedFiles(base: Uint8Array, images: Uint8Array[]) {
  const { end } = fixtureZipEnd(base), original = new DataView(base.buffer, base.byteOffset, base.byteLength);
  const start = original.getUint32(end + 16, true), count = original.getUint16(end + 10, true);
  const locals: Buffer[] = [], central: Buffer[] = [], cache = new Map<Uint8Array, { bytes: Buffer; crc: number }>();
  let offset = start;
  for (const [index, image] of images.entries()) {
    const name = Buffer.from(totalAssetPaths[index]); let compressed = cache.get(image);
    if (!compressed) { compressed = { bytes: deflateRawSync(image, { level: 6 }), crc: crc32(image) }; cache.set(image, compressed); }
    const local = Buffer.alloc(30 + name.length), record = Buffer.alloc(46 + name.length);
    local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8); local.writeUInt16LE(0x4a21, 12);
    local.writeUInt32LE(compressed.crc, 14); local.writeUInt32LE(compressed.bytes.length, 18); local.writeUInt32LE(image.length, 22);
    local.writeUInt16LE(name.length, 26); name.copy(local, 30);
    record.writeUInt32LE(0x02014b50); record.writeUInt16LE(20, 4); record.writeUInt16LE(20, 6); record.writeUInt16LE(8, 10);
    record.writeUInt16LE(0x4a21, 14); record.writeUInt32LE(compressed.crc, 16); record.writeUInt32LE(compressed.bytes.length, 20);
    record.writeUInt32LE(image.length, 24); record.writeUInt16LE(name.length, 28); record.writeUInt32LE(offset, 42); name.copy(record, 46);
    locals.push(local, compressed.bytes); central.push(record); offset += local.length + compressed.bytes.length;
  }
  const last = Buffer.from(base.subarray(end)), centralLength = end - start + central.reduce((sum, record) => sum + record.length, 0);
  last.writeUInt16LE(count + images.length, 8); last.writeUInt16LE(count + images.length, 10);
  last.writeUInt32LE(centralLength, 12); last.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([base.subarray(0, start), ...locals, base.subarray(start, end), ...central, last]));
}

/** All files' actual uncompressed bytes sum to 128 MiB or the genuine next byte. */
export async function createZipTotalFixture(extra = 0) {
  if (extra !== 0 && extra !== 1) throw new Error('合成 ZIP 累计边界只接受原大小或下一字节。');
  const base = await JSZip.loadAsync(await createFixture());
  const opf = (await base.file('OPS/book.opf')!.async('string')).replace('<dc:title>页间示例</dc:title>', '<dc:title>ZIP 累计解压边界合成书籍</dc:title>')
    .replace('</manifest>', totalAssetPaths.map((path, index) => `<item id="total-${index + 1}" href="${path.slice(4)}" media-type="image/png"/>`).join('') + '</manifest>');
  const zip = await JSZip.loadAsync(await createFixture({ 'OPS/book.opf': opf, [paths.one]: totalSource }));
  const otherBytes = (await Promise.all(Object.values(zip.files).map(async entry => (await entry.async('uint8array')).length))).reduce((sum, size) => sum + size, 0);
  const first = moderatePng(22 * 1024 * 1024), tail = moderatePng(zipTotalByteLimit + extra - otherBytes - first.length * 5);
  const images = [...Array.from({ length: 5 }, () => first), tail];
  const smallBook = await createFixture({ 'OPS/book.opf': opf, [paths.one]: totalSource });
  const bytes = appendDeflatedFiles(smallBook, images);
  return { bytes, images, otherBytes };
}

/** Only both last-entry size declarations change; payload/CRC stay complete. */
export function understateLastTotalEntry(bytes: Uint8Array) {
  const changed = new Uint8Array(bytes), { last, local } = fixtureZipEnd(changed), view = new DataView(changed.buffer);
  const actual = view.getUint32(last + 24, true), nameLength = view.getUint16(last + 28, true);
  if (new TextDecoder().decode(changed.subarray(last + 46, last + 46 + nameLength)) !== totalAssetPaths.at(-1) || actual < 100) {
    throw new Error('合成 ZIP 累计末条目不符。');
  }
  view.setUint32(last + 24, actual - 1, true); view.setUint32(local + 22, actual - 1, true); return changed;
}
