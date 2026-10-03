// Fixed contract values: these fixtures must not silently grow with product limits.
export const characterLimit = 1_000_000;
export const elementLimit = 50_000;
export const depthLimit = 96;
export const fillerParagraphs = 2_000;
export const originalText = '边界编辑😀';
export const editedText = '界内编辑😀';
export const searchMarker = '边界标记';
const head = '<?xml version="1.0" encoding="UTF-8"?>\r\n<!DOCTYPE html>\r\n<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN" xml:lang="zh-CN">\r\n<head><title>合成单章边界</title><link rel="stylesheet" href="../Styles/book.css"/></head>\r\n<body>\r\n';
const end = '\r\n</body>\r\n</html>';

/** All padding is visible paragraph text, not a giant comment or blank string. */
export function largeChapter(length = characterLimit): string {
  const prefix = head + `<h1 id="start">合成单章边界</h1>\r\n<p id="limit-edit">${originalText}</p>\r\n<p>${searchMarker}开头。</p>\r\n`;
  const suffix = `<p id="limit-end">${searchMarker}末尾😀。</p>` + end;
  let remaining = length - prefix.length - suffix.length, seed = 0x1211;
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const rows: string[] = [];
  for (let i = 0; i < fillerParagraphs; i++) {
    const open = `<p id="filler-${i}">合成段落${i}：`, close = '</p>\r\n';
    const size = Math.floor(remaining / (fillerParagraphs - i)), textLength = size - open.length - close.length;
    if (!Number.isSafeInteger(textLength) || textLength < 1) throw new Error('合成样本长度不足或无效。');
    const text: string[] = [];
    for (let j = 0; j < textLength; j++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      text.push(alphabet[(seed >>> 16) % alphabet.length]);
    }
    rows.push(open + text.join('') + close); remaining -= size;
  }
  return prefix + rows.join('') + suffix;
}

const structure = (body: string) => `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>结构边界</title></head><body>${body}</body></html>`;
export const nodeChapter = (count: number) => structure('<p/>'.repeat(count - 4));
export const deepChapter = (depth: number) => structure('<div>'.repeat(depth - 2) + '嵌套边界' + '</div>'.repeat(depth - 2));
