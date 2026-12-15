import type { Text } from '@codemirror/state';

export interface SourceLocation { line: number; column: number }

function lineContent(doc: Text, line: ReturnType<Text['line']>) {
  // The editor preserves CRLF by using LF as its separator. CR is not a displayed column.
  return line.to < doc.length && line.text.endsWith('\r') ? line.text.slice(0, -1) : line.text;
}

export function sourceLocation(doc: Text, offset: number): SourceLocation {
  const line = doc.lineAt(offset);
  return { line: line.number, column: Math.min(offset - line.from, lineContent(doc, line).length) + 1 };
}

/** Validate a parser's raw UTF-16 index without converting or guessing its message coordinates. */
export function sourceOffsetTarget(doc: Text, offset: number): SourceLocation & { offset: number } {
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > doc.length) throw new Error('源码位置无效，请等待最新诊断。');
  const before = doc.sliceString(Math.max(0, offset - 1), offset).charCodeAt(0);
  const after = doc.sliceString(offset, Math.min(doc.length, offset + 1)).charCodeAt(0);
  if (before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff) {
    throw new Error('该位置位于 Unicode 字符内部，不能直接定位。');
  }
  return { ...sourceLocation(doc, offset), offset };
}

/** Resolve a display-only, 1-based line[:UTF-16 column] against the current editor document. */
export function sourceTarget(doc: Text, input: string): SourceLocation & { offset: number } {
  const coordinates = input.length <= 64 ? input.trim().replace(/[０-９：]/g, character =>
    character === '：' ? ':' : String(character.charCodeAt(0) - '０'.charCodeAt(0))) : '';
  const match = /^(\d+)\s*(?::\s*(\d+))?$/.exec(coordinates);
  if (!match) throw new Error('请输入行号或“行号:列号”，例如 12 或 12:5。');
  const line = Number(match[1]), column = match[2] ? Number(match[2]) : 1;
  if (!Number.isSafeInteger(line) || line < 1 || line > doc.lines) throw new Error(`行号范围是 1–${doc.lines}。`);
  const row = doc.line(line), content = lineContent(doc, row);
  if (!Number.isSafeInteger(column) || column < 1 || column > content.length + 1) {
    throw new Error(`第 ${line} 行的列号范围是 1–${content.length + 1}（UTF-16）。`);
  }
  const index = column - 1, before = content.charCodeAt(index - 1), after = content.charCodeAt(index);
  if (before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff) {
    throw new Error('该列位于 Unicode 字符内部，请选择前一列或后一列。');
  }
  return { line, column, offset: row.from + index };
}
