import { inflateSync } from 'node:zlib';
import JSZip from 'jszip';
import { expect, it } from 'vitest';
import { createFixture, paths } from './fixtures/book';

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
it('demo PNG has valid chunk CRCs and zlib data rather than depending on decoder tolerance', async () => {
  const zip = await JSZip.loadAsync(await createFixture());
  const bytes = Buffer.from(await zip.file(paths.image)!.async('uint8array'));
  expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  const types: string[] = [];
  for (let offset = 8; offset < bytes.length;) {
    const size = bytes.readUInt32BE(offset), type = bytes.toString('ascii', offset + 4, offset + 8);
    types.push(type);
    expect(bytes.readUInt32BE(offset + 8 + size)).toBe(crc32(bytes.subarray(offset + 4, offset + 8 + size)));
    if (type === 'IHDR') { expect(bytes.readUInt32BE(offset + 8)).toBe(1); expect(bytes.readUInt32BE(offset + 12)).toBe(1); }
    if (type === 'IDAT') expect(inflateSync(bytes.subarray(offset + 8, offset + 8 + size))).toEqual(Buffer.from([0, 45, 110, 70, 255]));
    offset += size + 12;
  }
  expect(types).toEqual(['IHDR', 'IDAT', 'IEND']);
});
