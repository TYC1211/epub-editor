import { crc32 } from 'node:zlib';
import JSZip from 'jszip';
import { chapterOne, createFixture, paths } from './book';

export const plainCssPath = 'names.css', prefixCssPath = '\uFEFFnames.css';
export const plainCss = '.accent { color: rgb(50, 60, 70); }';
export const prefixCss = '.accent { color: rgb(70, 80, 90); }';
export const prefixCssEdited = '.accent { color: rgb(70, 80, 91); }';
export const nameSource = chapterOne.replace('第一章的原始文字。', '甲😀乙原文。').replace('</head>',
  '<link rel="stylesheet" href="../../names.css" /><link rel="stylesheet" href="../../%EF%BB%BFnames.css" /></head>').replaceAll('\n', '\r\n');

export async function createZipNameBookFixture() {
  const zip = await JSZip.loadAsync(await createFixture({ [paths.one]: nameSource, [paths.css]: 'p {\r\n  color: rgb(45, 110, 70);\r\n}' }));
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE', createFolders: false });
  zip.file(plainCssPath, plainCss, { createFolders: false }); zip.file(prefixCssPath, prefixCss, { createFolders: false });
  const opf = await zip.file('OPS/book.opf')!.async('string');
  zip.file('OPS/book.opf', opf.replace('</manifest>', '<item id="plain-name" href="../names.css" media-type="text/css"/>' +
    '<item id="prefix-name" href="../%EF%BB%BFnames.css" media-type="text/css"/></manifest>'), { createFolders: false });
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

interface NameEntry { central: string | Uint8Array; local?: string | Uint8Array; contents?: Uint8Array }

/** Small complete STORE records: filenames are payload, not text-file encoding preambles. */
export function createZipNameFixture(entries: NameEntry[]) {
  const locals: Buffer[] = [], centrals: Buffer[] = [];
  let offset = 0;
  for (const { central, local = central, contents = new TextEncoder().encode('甲😀原bytes') } of entries) {
    const localName = Buffer.from(local), centralName = Buffer.from(central), data = Buffer.from(contents), crc = crc32(data);
    const head = Buffer.alloc(30); head.writeUInt32LE(0x04034b50); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x800, 6);
    head.writeUInt32LE(crc, 14); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(localName.length, 26);
    locals.push(head, localName, data);
    const directory = Buffer.alloc(46); directory.writeUInt32LE(0x02014b50); directory.writeUInt16LE(20, 4); directory.writeUInt16LE(20, 6);
    directory.writeUInt16LE(0x800, 8); directory.writeUInt32LE(crc, 16); directory.writeUInt32LE(data.length, 20);
    directory.writeUInt32LE(data.length, 24); directory.writeUInt16LE(centralName.length, 28); directory.writeUInt32LE(offset, 42);
    centrals.push(directory, centralName); offset += head.length + localName.length + data.length;
  }
  const directory = Buffer.concat(centrals), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, directory, end]));
}

/** Complete valid input: integer-like keys cannot reorder its physical records. */
export async function createNumericNameBookFixture(): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(await createFixture());
  const packageSource = (await zip.file('OPS/book.opf')!.async('string')).replace('</manifest>',
    '<item id="numeric-image" href="../7" media-type="image/png"/></manifest>');
  const entries = await Promise.all(Object.values(zip.files).map(async entry => ({ central: entry.name,
    contents: entry.name === 'OPS/book.opf' ? new TextEncoder().encode(packageSource) : await entry.async('uint8array') })));
  entries.push({ central: '7', contents: await zip.file(paths.image)!.async('uint8array') });
  return createZipNameFixture(entries);
}
