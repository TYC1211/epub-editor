import { EditorState } from '@codemirror/state';
import { expect, it } from 'vitest';
import { sourceLocation, sourceTarget } from '../src/core/sourcePosition';

const document = (source: string) => EditorState.create({ doc: source, extensions: [EditorState.lineSeparator.of('\n')] }).doc;

it('resolves 1-based LF/CRLF lines and UTF-16 columns without changing original source', () => {
  const source = '甲😀乙\r\n\tABC\n\n尾😀', doc = document(source);
  expect(doc.lines).toBe(4);
  expect(sourceTarget(doc, '1')).toEqual({ line: 1, column: 1, offset: 0 });
  expect(sourceTarget(doc, '1:5')).toEqual({ line: 1, column: 5, offset: 4 });
  expect(sourceTarget(doc, ' 02 : 03 ')).toEqual({ line: 2, column: 3, offset: 8 });
  expect(sourceTarget(doc, '3:1')).toEqual({ line: 3, column: 1, offset: 11 });
  expect(sourceTarget(doc, '4:4')).toEqual({ line: 4, column: 4, offset: source.length });
  expect(sourceLocation(doc, 5)).toEqual({ line: 1, column: 5 });
  expect(sourceLocation(doc, 7)).toEqual({ line: 2, column: 2 });
  expect(doc.toString()).toBe(source);
});
it('supports empty source and a final empty line without accepting a nonexistent column', () => {
  expect(sourceTarget(document(''), '1:1').offset).toBe(0);
  expect(sourceTarget(document('A\r\n'), '2:1').offset).toBe(3);
  expect(() => sourceTarget(document(''), '1:2')).toThrow('列号范围');
});
it('accepts fullwidth digits and colon in coordinates typed with a Chinese input method', () => {
  const doc = document('甲😀乙\r\nAB');
  expect(sourceTarget(doc, '　２：１　').offset).toBe(6);
  expect(sourceTarget(doc, '１:４').offset).toBe(3);
  expect(sourceTarget(doc, '2：２').offset).toBe(7);
  expect(sourceTarget(doc, '２').offset).toBe(6);
  expect(() => sourceTarget(doc, '１：３')).toThrow('Unicode 字符内部');
  expect(() => sourceTarget(doc, '３')).toThrow('行号范围');
  expect(() => sourceTarget(doc, '①：１')).toThrow('请输入行号');
  expect(() => sourceTarget(doc, '１'.repeat(65))).toThrow('请输入行号');
});
it('refuses a column inside a surrogate pair while accepting both actual character boundaries', () => {
  const doc = document('甲😀乙');
  expect(() => sourceTarget(doc, '1:3')).toThrow('Unicode 字符内部');
  expect(sourceTarget(doc, '1:2').offset).toBe(1);
  expect(sourceTarget(doc, '1:4').offset).toBe(3);
});
it.each(['', ' ', '-1', '+2', '1.5', '1:2:3', '50%', '1:'])('rejects ambiguous or unsupported syntax: %s', input => {
  expect(() => sourceTarget(document('AB\nCD'), input)).toThrow('请输入行号');
});
it.each(['0', '3', '9999999999999999999999', '1:0', '1:4', '2:9999999999999999999999'])('does not silently clamp an out-of-range target: %s', input => {
  expect(() => sourceTarget(document('AB\r\nCD'), input)).toThrow('范围');
});
it('uses the current editor document, including invalid XHTML, rather than the old preview', () => {
  const old = document('<p>old</p>'), current = document('<p>new\ninvalid');
  expect(() => sourceTarget(old, '2:4')).toThrow('行号范围');
  expect(sourceTarget(current, '2:4').offset).toBe(10);
  expect(current.toString()).toBe('<p>new\ninvalid');
});
it('keeps standalone CR as a source character, consistently with the editor LF line separator', () => {
  const doc = document('甲\r乙');
  expect(doc.lines).toBe(1); expect(sourceTarget(doc, '1:3').offset).toBe(2);
});
it('round-trips every safe position and rejects excessively long requests', () => {
  const doc = document('A😀B\r\n\tC\n');
  for (const input of ['1:1', '1:2', '1:4', '1:5', '2:1', '2:2', '2:3', '3:1']) {
    const target = sourceTarget(doc, input);
    expect(sourceLocation(doc, target.offset)).toEqual({ line: target.line, column: target.column });
  }
  expect(() => sourceTarget(doc, '1'.repeat(65))).toThrow('请输入行号');
});
