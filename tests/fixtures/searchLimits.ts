import { createFixture, paths } from './book';

// Fixed search contracts, independent of product constants and expected reports.
export const searchScanLimit = 16_000_000;
export const searchFillerCount = 20;
export const searchFillerLength = 800_000;
export const scanQuery = '扫描边界共同';
export const scanParagraph = `<p id="scan-hit">${scanQuery} &amp; 月<strong>😀</strong>。</p>`;
export const scanCss = `:root { --fixture-label: "${scanQuery}"; }`;
export const fillerPaths = Array.from({ length: searchFillerCount }, (_, index) => `OPS/Text/fill-${String(index + 1).padStart(2, '0')}.xhtml`);
const chapter = (title: string, body: string) => `<?xml version="1.0" encoding="UTF-8"?>\r\n<!DOCTYPE html>\r\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="zh-CN">\r\n<head><title>${title}</title></head>\r\n<body>\r\n${body}\r\n</body>\r\n</html>`;
export const firstScanSource = chapter('扫描起始章节', '<h1>扫描起始章节</h1>\r\n' + scanParagraph);
export const navScanSource = chapter('扫描目录', '<nav epub:type="toc" id="toc"><h1>目录</h1><ol>' +
  [paths.one, ...fillerPaths].map((path, index) => `<li><a href="${path.slice(4)}">章节 ${index + 1}</a></li>`).join('') + '</ol></nav>\r\n' + scanParagraph);

let payload: string | undefined;
function randomText() {
  if (payload) return payload;
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', bytes = new Uint8Array(searchFillerLength);
  let seed = 0x1211;
  for (let i = 0; i < bytes.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    bytes[i] = alphabet.charCodeAt((seed >>> 16) % alphabet.length);
  }
  return payload = new TextDecoder().decode(bytes);
}

/** Real text in 200 paragraphs, not comments or an oversized individual chapter. */
function fillerChapter(index: number, length: number) {
  const title = `扫描填充章节 ${index + 1}`;
  const heading = `<h1>${title}</h1>\r\n`;
  const wraps = Array.from({ length: 200 }, (_, i) => [`<p id="fill-${i}">`, '</p>\r\n']);
  const shell = chapter(title, heading + wraps.map(([open, close]) => open + close).join(''));
  const units = length - shell.length, part = Math.floor(units / wraps.length), text = randomText();
  if (units < 1 || units > text.length) throw new Error('合成扫描章节长度无效。');
  let offset = 0;
  return chapter(title, heading + wraps.map(([open, close], i) => {
    const size = i === wraps.length - 1 ? units - offset : part;
    const value = open + text.slice(offset, offset + size) + close; offset += size; return value;
  }).join(''));
}

export function searchLimitSources(overflow = false) {
  const remainder = searchScanLimit - firstScanSource.length - navScanSource.length - (searchFillerCount - 1) * searchFillerLength;
  const files = [{ path: paths.one, source: firstScanSource + (overflow ? ' ' : '') },
    ...fillerPaths.map((path, index) => ({ path, source: fillerChapter(index, index === searchFillerCount - 1 ? remainder : searchFillerLength) })),
    { path: paths.nav, source: navScanSource }];
  return { files, totalCharacters: files.reduce((sum, file) => sum + file.source.length, 0) };
}

export async function createSearchLimitFixture(overflow = false) {
  const { files, totalCharacters } = searchLimitSources(overflow);
  const manifest = files.map((file, index) => `<item id="scan-${index}" href="${file.path.slice(4)}" media-type="application/xhtml+xml"${file.path === paths.nav ? ' properties="nav"' : ''}/>`).join('');
  const spine = files.slice(0, -1).map((_, index) => `<itemref idref="scan-${index}"/>`).join('');
  const opf = `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="zh-CN"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:bd870ed7-1211-4ed1-9986-f73a27676719</dc:identifier><dc:title>扫描边界合成书籍</dc:title><dc:language>zh-CN</dc:language><dc:description>${scanQuery}：仅元数据，不参与搜索。</dc:description><meta property="dcterms:modified">2026-10-03T00:00:00Z</meta></metadata><manifest>${manifest}<item id="css" href="Styles/book.css" media-type="text/css"/><item id="image" href="Images/pixel.png" media-type="image/png"/></manifest><spine>${spine}</spine></package>`;
  const bytes = await createFixture({ ...Object.fromEntries(files.map(file => [file.path, file.source])),
    'OPS/book.opf': opf, [paths.two]: null, [paths.importedCss]: null, [paths.css]: scanCss });
  return { bytes, files, totalCharacters, overflow };
}
