import { EditorSelection, EditorState, Transaction } from '@codemirror/state';
import { history, redo, redoDepth, undo, undoDepth } from '@codemirror/commands';
import { expect, it, vi } from 'vitest';
import { sourceLineSelectionRange, sourceLineSelectionTransaction } from '../src/core/sourceLineSelection';
import { sourceSelectionSummary } from '../src/core/sourceSelection';

const state = (doc: string, head = 0) => EditorState.create({ doc, selection: { anchor: head },
  extensions: [EditorState.lineSeparator.of('\n')] });

it('selects exactly the source line including CRLF, whitespace, tags and emoji without normalization', () => {
  const source = '首\r\n  <p>甲😀&amp;\t</p>\r\n末', from = 3, to = source.indexOf('末');
  for (const head of [from, from + 9, to - 2, to - 1]) {
    const before = state(source, head), spec = sourceLineSelectionTransaction(before)!;
    const after = before.update(spec).state;
    expect(sourceLineSelectionRange(before)).toEqual({ from, to });
    expect(after.selection.main.anchor).toBe(from); expect(after.selection.main.head).toBe(to);
    expect(after.doc.toString()).toBe(source); expect(sourceSelectionSummary(after)).toMatchObject({ units: to - from, lines: 1 });
  }
});

it('selects an empty interior line by its real LF or CRLF, not the following line', () => {
  for (const source of ['甲\n\n乙', '甲\r\n\r\n乙']) {
    const from = source.indexOf('\n') + 1, to = source.lastIndexOf('\n') + 1;
    const after = state(source, from).update(sourceLineSelectionTransaction(state(source, from))!).state;
    expect(after.selection.main.from).toBe(from); expect(after.selection.main.to).toBe(to);
    expect(sourceSelectionSummary(after)).toMatchObject({ units: to - from, lines: 1 });
  }
});

it('uses the last line without inventing a newline, and treats lone CR as original content', () => {
  for (const source of ['甲\n  末😀', '甲\r乙']) {
    const before = state(source, source.length), after = before.update(sourceLineSelectionTransaction(before)!).state;
    expect(after.selection.main.to).toBe(source.length); expect(after.doc).toBe(before.doc);
    expect(after.selection.main.from).toBe(source.indexOf('\n') + 1);
  }
});

it('refuses empty documents and the empty last line after a trailing newline without dispatching a no-op', () => {
  for (const source of ['', '甲\n', '甲\r\n']) {
    const before = state(source, source.length);
    expect(sourceLineSelectionRange(before)).toBeNull(); expect(sourceLineSelectionTransaction(before)).toBeNull();
  }
});

it('refuses read-only, any nonempty selection and multiple cursors rather than replacing user ranges', () => {
  const base = state('甲\n乙');
  for (const before of [base.update({ selection: { anchor: 0, head: 1 } }).state,
    EditorState.create({ doc: '甲', extensions: EditorState.readOnly.of(true) }),
    EditorState.create({ doc: '甲\n乙', selection: EditorSelection.create([EditorSelection.cursor(0), EditorSelection.cursor(2)]),
      extensions: EditorState.allowMultipleSelections.of(true) })]) {
    const selection = before.selection;
    expect(sourceLineSelectionTransaction(before)).toBeNull(); expect(before.selection).toBe(selection);
  }
});

it('creates a pure selection transaction with no source changes or added history annotation', () => {
  const before = state('<invalid\r\n源码', 2), spec = sourceLineSelectionTransaction(before)!;
  expect(spec.changes).toBeUndefined(); expect(spec.effects).toBeUndefined();
  const transaction = before.update(spec);
  expect(transaction.docChanged).toBe(false); expect(transaction.newDoc).toBe(before.doc);
  expect(transaction.annotation(Transaction.addToHistory)).toBe(false);
  expect(transaction.annotation(Transaction.userEvent)).toBe('select.sourceLine');
});

it('preserves a real undo/redo branch through the selection operation', () => {
  const source = '甲😀\r\n乙';
  let current = EditorState.create({ doc: source, extensions: [history(), EditorState.lineSeparator.of('\n')] });
  const target = { get state() { return current; }, dispatch: (transaction: Transaction) => { current = transaction.state; } };
  current = current.update({ changes: { from: 1, insert: '新' }, annotations: Transaction.userEvent.of('input') }).state;
  expect(undo(target)).toBe(true); expect(undoDepth(current)).toBe(0); expect(redoDepth(current)).toBe(1);
  current = current.update(sourceLineSelectionTransaction(current)!).state;
  expect(undoDepth(current)).toBe(0); expect(redoDepth(current)).toBe(1); expect(current.doc.toString()).toBe(source);
  expect(redo(target)).toBe(true); expect(current.doc.toString()).toBe('甲新😀\r\n乙');
  expect(undo(target)).toBe(true); expect(current.doc.toString()).toBe(source);
});

it('looks up only the current indexed source line, without copying or slicing the document', () => {
  const before = state('首\n' + '甲'.repeat(100_000) + '\r\n末', 50_000);
  const string = vi.spyOn(before.doc, 'toString').mockImplementation(() => { throw new Error('no source copy'); });
  const slice = vi.spyOn(before.doc, 'sliceString').mockImplementation(() => { throw new Error('no source slice'); });
  try { expect(sourceLineSelectionRange(before)).toEqual({ from: 2, to: 100_004 }); }
  finally { string.mockRestore(); slice.mockRestore(); }
});

it('uses current source offsets after a genuine edit and does not reuse another cached document range', () => {
  const before = state('甲\n乙', 2), current = before.update({ changes: { from: 0, insert: '前😀\r\n' } }).state;
  expect(sourceLineSelectionRange(before)).toEqual({ from: 2, to: 3 });
  expect(sourceLineSelectionRange(current)).toEqual({ from: 7, to: 8 });
  expect(sourceLineSelectionRange(state('p {\r\n color: red;\r\n}', 10))).toEqual({ from: 5, to: 19 });
});
