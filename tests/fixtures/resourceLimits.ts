import JSZip from 'jszip';
import { createFixture, paths } from './book';

// Pin the contract independently of product constants. PNG base64 grows in groups of four.
export const resourceCharacterLimit = 16_000_000;
export const imageUrlCharacters = 160_002;
export const tailUrlCharacters = 159_802;
export const imageBytes = 119_985;
export const tailBytes = 119_835;
export const repeatedImages = 99;
export const tailPath = 'OPS/Images/tail.png';
export const originalResourceText = '资源边界原文。';
export const editedResourceText = '资源边界新文。';
export const resourceCss = '@import "parts/type.css"; .accent { color: rgb(45, 110, 70); }';
export const plainImportedCss = 'body { font-size: 18px; }';
export const imageRule = '.css-paint { background-image: url("../../Images/pixel.png"); }';
export const mixedImportedCss = plainImportedCss + imageRule;
const pixel = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGPQzXP7DwADjgHhloKFrwAAAABJRU5ErkJggg==', 'base64'));

/** A real 1x1 PNG, sized with a valid ancillary tEXt chunk before IEND, not trailing junk. */
export function sizedPng(length: number): Uint8Array {
  const keyword = new TextEncoder().encode('Synthetic\0'), dataLength = length - pixel.length - 12;
  if (!Number.isSafeInteger(length) || dataLength <= keyword.length) throw new Error('合成 PNG 长度无效。');
  const result = new Uint8Array(length), view = new DataView(result.buffer), start = pixel.length - 12;
  result.set(pixel.subarray(0, start)); view.setUint32(start, dataLength);
  result.set(new TextEncoder().encode('tEXt'), start + 4); result.set(keyword, start + 8);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let seed = 0x1211;
  for (let i = start + 8 + keyword.length; i < start + 8 + dataLength; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    result[i] = alphabet.charCodeAt((seed >>> 16) % alphabet.length);
  }
  let crc = 0xffffffff;
  for (let i = start + 4; i < start + 8 + dataLength; i++) {
    crc ^= result[i];
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  view.setUint32(start + 8 + dataLength, (crc ^ 0xffffffff) >>> 0);
  result.set(pixel.subarray(start), length - 12); return result;
}

export const imageElement = (index: number) => `<img id="resource-${index}" src="../Images/pixel.png" alt="合成图片${index}"/>\r\n`;
export function resourceChapter(count = repeatedImages, mixed = false): string {
  return '<?xml version="1.0" encoding="UTF-8"?>\r\n<!DOCTYPE html>\r\n' +
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN" xml:lang="zh-CN"><head><title>合成资源边界</title>' +
    '<link rel="stylesheet" href="../Styles/book.css"/></head><body>\r\n<h1 id="start">合成资源边界</h1>\r\n' +
    `<p id="resource-edit" class="accent">${originalResourceText}</p>\r\n` +
    Array.from({ length: count }, (_, i) => imageElement(i)).join('') +
    '<img id="resource-tail" src="../Images/tail.png" alt="合成尾图片"/>\r\n' +
    (mixed ? '<p id="inline-paint" style="background-image: url(\'../Images/pixel.png\')">内联样式图片。</p><p class="css-paint">导入样式图片。</p>\r\n' : '') +
    '<p><a href="two.xhtml#second">前往安全章节</a></p>\r\n</body></html>';
}

export async function createResourceFixture(count = repeatedImages, mixed = false) {
  const base = await JSZip.loadAsync(await createFixture());
  const packageSource = (await base.file('OPS/book.opf')!.async('string')).replace('</manifest>', '<item id="tail" href="Images/tail.png" media-type="image/png"/></manifest>');
  const source = resourceChapter(count, mixed), image = sizedPng(imageBytes), tail = sizedPng(tailBytes);
  const importedCss = mixed ? mixedImportedCss : plainImportedCss;
  const bytes = await createFixture({ 'OPS/book.opf': packageSource, [paths.one]: source, [paths.css]: resourceCss,
    [paths.importedCss]: importedCss, [paths.image]: image, [tailPath]: tail });
  return { source, bytes, image, tail, importedCss };
}
