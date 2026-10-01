import { EditorState } from '@codemirror/state';
import { expect, it } from 'vitest';
import { sourceOffsetTarget } from '../src/core/sourcePosition';
import { MAX_SOURCE_LENGTH, parseChapter, XhtmlSyntaxError } from '../src/core/xhtml';

const html = (body: string) => `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>甲😀</title></head><body>${body}</body></html>`;
const document = (source: string) => EditorState.create({ doc: source, extensions: [EditorState.lineSeparator.of('\n')] }).doc;
function diagnostic(source: string): XhtmlSyntaxError {
  try { parseChapter(source, 17); }
  catch (failure) { expect(failure).toBeInstanceOf(XhtmlSyntaxError); return failure as XhtmlSyntaxError; }
  throw new Error('Expected invalid XML.');
}

it.each([
  ['<p>甲😀&bad;</p>', '&bad;'], ['<p>甲&#xD800;</p>', '&#xD800;'],
  ['<p a="1" a="2">甲</p>', '<p a="1" a="2">'], ['<x:p>甲</x:p>', '<x:p>'],
  ['<p>甲😀</div>', '</div>'], ['<p>甲\u0000乙</p>', '\u0000'],
])('captures the first parser-reported UTF-16 index without guessing the offending token: %s', (body, consumed) => {
  const source = html(body), error = diagnostic(source);
  expect(error.message).toMatch(/^\d+:\d+: /);
  expect(error.offset).toBe(source.indexOf(consumed) + consumed.length);
  const doc = document(source), target = sourceOffsetTarget(doc, error.offset!);
  expect(target).toEqual({ line: 1, column: error.offset! + 1, offset: error.offset });
  expect(doc.toString()).toBe(source);
});

it.each(['\n', '\r\n', '\r', '\u0085', '\u2028'])('derives editor coordinates from raw indices, not parser newline rules: %j', separator => {
  const source = '<?xml version="1.1"?>' + html(`<p>前😀${separator}后😀&bad;</p>`), error = diagnostic(source);
  const offset = source.indexOf('&bad;') + '&bad;'.length, target = sourceOffsetTarget(document(source), error.offset!);
  const lf = source.lastIndexOf('\n', offset - 1);
  expect(error.offset).toBe(offset);
  expect(target).toEqual({ offset, line: lf < 0 ? 1 : 2, column: offset - lf });
});

it('retains source BOMs and counts astral characters as two UTF-16 units', () => {
  const source = '\ufeff' + html('<p>甲😀&bad;</p>'), error = diagnostic(source);
  expect(error.offset).toBe(source.indexOf('&bad;') + '&bad;'.length);
  const target = sourceOffsetTarget(document(source), error.offset!);
  expect(target.column).toBe(error.offset! + 1);
  expect(target.column).toBeGreaterThan(Number(error.message.match(/^\d+:(\d+):/)![1]) + 1);
});

it.each(['', '<html', '<html xmlns="http://www.w3.org/1999/xhtml"><body><p>甲😀', '<html xmlns="http://www.w3.org/1999/xhtml"><body>\n<p>甲'])
  ('can report the actual EOF including an empty document: %s', source => {
    const error = diagnostic(source);
    expect(error.offset).toBe(source.length);
    expect(sourceOffsetTarget(document(source), error.offset!).offset).toBe(source.length);
  });

it('does not turn semantic or safety limits into syntax locations', () => {
  const sources = ['<html><body/></html>', '<html xmlns="http://www.w3.org/1999/xhtml"><head/></html>',
    '<?xml version="1.0" encoding="UTF-16"?>' + html('<p>甲</p>'),
    '<!DOCTYPE html SYSTEM "https://example.com/never-loaded.dtd">' + html('<p>甲</p>'),
    ' '.repeat(MAX_SOURCE_LENGTH + 1)];
  for (const source of sources) {
    let failure: unknown;
    try { parseChapter(source, 0); } catch (caught) { failure = caught; }
    expect(failure).toBeInstanceOf(Error); expect(failure).not.toBeInstanceOf(XhtmlSyntaxError);
  }
});

it('withholds a malformed trailing surrogate location when the parser reports beyond the source', () => {
  const error = diagnostic('<html xmlns="http://www.w3.org/1999/xhtml"><body><p>甲\ud800');
  expect(error.offset).toBeUndefined(); expect(error.message).toContain('unclosed');
});

it('stops at the first XML error rather than matching similar error text later in the source', () => {
  const source = html('<p>甲&first;乙&second;</p>'), error = diagnostic(source);
  expect(error.offset).toBe(source.indexOf('&first;') + '&first;'.length);
});

it.each([-1, 5, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])('refuses invalid raw offsets rather than clamping: %s', offset => {
  expect(() => sourceOffsetTarget(document('甲😀乙'), offset)).toThrow('源码位置无效');
});

it('refuses surrogate interiors and preserves the actual CRLF boundary index', () => {
  const source = '甲😀乙\r\n尾', doc = document(source);
  expect(() => sourceOffsetTarget(doc, 2)).toThrow('Unicode 字符内部');
  expect(sourceOffsetTarget(doc, 1)).toEqual({ line: 1, column: 2, offset: 1 });
  expect(sourceOffsetTarget(doc, 3)).toEqual({ line: 1, column: 4, offset: 3 });
  expect(sourceOffsetTarget(doc, 5)).toEqual({ line: 1, column: 5, offset: 5 });
  expect(sourceOffsetTarget(doc, 6)).toEqual({ line: 2, column: 1, offset: 6 });
  expect(doc.toString()).toBe(source);
});
