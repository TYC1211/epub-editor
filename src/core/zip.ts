import JSZip from 'jszip';
import { assertArchivePath } from './paths';

export const ZIP_LIMITS = { archive: 64 * 1024 * 1024, entry: 24 * 1024 * 1024,
  total: 128 * 1024 * 1024, count: 3000 };

interface ZipRecord { path: string; size: number; compressedSize: number; crc: number }
export class ZipCompressionRatioError extends Error {
  readonly paths: readonly string[];
  constructor(paths: readonly string[]) {
    super('EPUB 解压大小或压缩比例超过安全限制。'); this.name = 'ZipCompressionRatioError';
    this.paths = Object.freeze([...paths]);
  }
}
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  let value = i;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

/** Inspect the central directory before JSZip normalizes names or starts inflating. */
export function inspectZip(bytes: Uint8Array): ZipRecord[] {
  if (bytes.length > ZIP_LIMITS.archive) throw new Error('EPUB 压缩包超过 64 MiB 限制。');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50 && i + 22 + view.getUint16(i + 20, true) === bytes.length) { end = i; break; }
  }
  if (end < 0) throw new Error('不是有效的 ZIP/EPUB 文件。');
  const count = view.getUint16(end + 10, true);
  const length = view.getUint32(end + 12, true);
  const start = view.getUint32(end + 16, true);
  if (view.getUint16(end + 4, true) || view.getUint16(end + 6, true) ||
    view.getUint16(end + 8, true) !== count || count === 65535 || start === 0xffffffff || length === 0xffffffff) {
    throw new Error('暂不支持多卷 ZIP 或 ZIP64。');
  }
  if (count > ZIP_LIMITS.count || start + length !== end) throw new Error('ZIP 目录过大或结构异常。');
  const seen = new Set<string>();
  const records: ZipRecord[] = [];
  const excessiveRatios: string[] = [];
  let offset = start;
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (offset + 46 > end || view.getUint32(offset, true) !== 0x02014b50) throw new Error('ZIP 目录损坏。');
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const crc = view.getUint32(offset + 16, true);
    const size = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const next = offset + 46 + nameLength + extraLength + commentLength;
    const local = view.getUint32(offset + 42, true);
    if (flags & 0x2041 || ![0, 8].includes(method) || local + 30 > start || next > end ||
      view.getUint32(local, true) !== 0x04034b50) throw new Error('不支持加密或异常 ZIP 条目。');
    // ZIP names are literal filename payloads, never text-file BOM preambles.
    const path = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    assertArchivePath(path);
    const canonical = path.replace(/\/$/, '');
    if (seen.has(canonical)) throw new Error(`ZIP 中存在重复或冲突路径：${path}`);
    seen.add(canonical);
    const localNameLength = view.getUint16(local + 26, true);
    const dataStart = local + 30 + localNameLength + view.getUint16(local + 28, true);
    const localPath = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes.subarray(local + 30, local + 30 + localNameLength));
    if (localPath !== path || dataStart + compressedSize > start) throw new Error('ZIP 本地文件头与目录不一致。');
    total += size;
    if (size > ZIP_LIMITS.entry || total > ZIP_LIMITS.total) {
      throw new Error('EPUB 解压大小或压缩比例超过安全限制。');
    }
    if (size > 1024 * 1024 && size > Math.max(1, compressedSize) * 300) excessiveRatios.push(path);
    if (((view.getUint32(offset + 38, true) >>> 16) & 0xf000) === 0xa000) throw new Error('不支持 ZIP 符号链接条目。');
    records.push({ path, size, compressedSize, crc });
    offset = next;
  }
  if (offset !== end) throw new Error('ZIP 目录长度不一致。');
  const files = new Set(records.filter(record => !record.path.endsWith('/')).map(record => record.path));
  for (const record of records) {
    const segments = record.path.split('/');
    for (let i = 1; i < segments.length; i++) if (files.has(segments.slice(0, i).join('/'))) throw new Error('ZIP 文件与目录路径冲突。');
  }
  // Never expose a partial directory as eligible for export's compression fallback.
  if (excessiveRatios.length) throw new ZipCompressionRatioError(excessiveRatios);
  return records;
}

function readBounded(entry: JSZip.JSZipObject, expected: number, expectedCrc: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let size = 0;
    let stopped = false;
    let crc = 0xffffffff;
    // Documented JSZipObject API missing from JSZip's bundled declaration.
    const stream = (entry as JSZip.JSZipObject & {
      internalStream: (type: 'uint8array') => JSZip.JSZipStreamHelper<Uint8Array>;
    }).internalStream('uint8array');
    stream.on('data', chunk => {
      if (stopped) return;
      size += chunk.length;
      if (size > expected || size > ZIP_LIMITS.entry) {
        stopped = true; stream.pause(); reject(new Error(`解压数据超出声明大小：${entry.name}`)); return;
      }
      chunks.push(chunk);
      for (const byte of chunk) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    });
    stream.on('error', error => { stopped = true; reject(error); });
    stream.on('end', () => {
      if (stopped) return;
      if (size !== expected) { reject(new Error(`解压数据大小不一致：${entry.name}`)); return; }
      if (((crc ^ 0xffffffff) >>> 0) !== expectedCrc) { reject(new Error(`ZIP 校验和不一致：${entry.name}`)); return; }
      const result = new Uint8Array(size);
      let position = 0;
      for (const chunk of chunks) { result.set(chunk, position); position += chunk.length; }
      resolve(result);
    });
    stream.resume();
  });
}

export async function readZip(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const records = inspectZip(bytes);
  const zip = await JSZip.loadAsync(bytes, { createFolders: false });
  const files = new Map<string, Uint8Array>();
  for (const record of records) {
    const entry = zip.files[record.path];
    if (!entry || (entry.unsafeOriginalName && entry.unsafeOriginalName !== record.path)) {
      throw new Error(`ZIP 文件名解析不一致：${record.path}`);
    }
    const contents = await readBounded(entry, record.size, record.crc);
    if (!entry.dir) files.set(record.path, contents);
  }
  return files;
}
