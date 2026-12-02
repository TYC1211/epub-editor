const decoder = new TextDecoder('utf-8', { fatal: true });

export function decodeBookUtf8(bytes: Uint8Array, path: string): string {
  try { return decoder.decode(bytes); }
  catch (cause) { throw new Error(`EPUB 文件 ${path} 不是有效的 UTF-8。`, { cause }); }
}

export function hasUtf8Bom(bytes?: Uint8Array): boolean {
  return !!bytes && bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
}

/** Source is already decoded: any leading U+FEFF is payload, not the hidden preamble. */
export function encodeSourceUtf8(source: string, original?: Uint8Array) {
  const bytes = new TextEncoder().encode(source);
  if (!hasUtf8Bom(original)) return bytes;
  const result = new Uint8Array(bytes.length + 3);
  result.set([0xef, 0xbb, 0xbf]); result.set(bytes, 3);
  return result;
}
