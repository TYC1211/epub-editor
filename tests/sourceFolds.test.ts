import { EditorSelection, EditorState, Transaction } from '@codemirror/state';
import { codeFolding, foldEffect, foldedRanges } from '@codemirror/language';
import { history, redo, redoDepth, undo, undoDepth } from '@codemirror/commands';
import { expect, it } from 'vitest';
import { sourceFoldCount, sourceUnfoldTransaction } from '../src/core/sourceFolds';

const source = '<html>\r\n<body>\r\n<p>甲😀乙</p>\r\n<p>尾文</p>\r\n</body>\r\n</html>';
const state = (text = source, readOnly = false) => EditorState.create({ doc: text,
  selection: EditorSelection.create([EditorSelection.range(0, 1), EditorSelection.range(8, 9)], 1),
  extensions: [codeFolding(), history(), EditorState.allowMultipleSelections.of(true), EditorState.readOnly.of(readOnly), EditorState.lineSeparator.of('\n')] });
const fold = (current: EditorState) => current.update({ effects: [foldEffect.of({ from: 14, to: 27 }), foldEffect.of({ from: 29, to: 38 })],
  annotations: Transaction.addToHistory.of(false) }).state;

it('unfolds all existing display ranges without document changes, newline normalization or multi-selection movement', () => {
  const before = fold(state()), spec = sourceUnfoldTransaction(before)!;
  expect(sourceFoldCount(before)).toBe(2);
  const transaction = before.update(spec);
  expect(transaction.docChanged).toBe(false); expect(transaction.selection).toBeUndefined();
  expect(transaction.annotation(Transaction.addToHistory)).toBe(false);
  expect(transaction.state.doc).toBe(before.doc); expect(transaction.state.doc.toString()).toBe(source);
  expect(transaction.state.selection.eq(before.selection)).toBe(true);
  expect(sourceFoldCount(transaction.state)).toBe(0); expect(sourceFoldCount(before)).toBe(2);
});

it('does not add, consume or invalidate a real source undo/redo branch', () => {
  let current = state().update({ changes: { from: 0, insert: '!' }, annotations: Transaction.userEvent.of('input') }).state;
  const target = { get state() { return current; }, dispatch: (transaction: Transaction) => { current = transaction.state; } };
  expect(undoDepth(current)).toBe(1); expect(undo(target)).toBe(true); expect(redoDepth(current)).toBe(1);
  current = fold(current); const selection = current.selection;
  current = current.update(sourceUnfoldTransaction(current)!).state;
  expect(undoDepth(current)).toBe(0); expect(redoDepth(current)).toBe(1); expect(current.selection.eq(selection)).toBe(true);
  expect(redo(target)).toBe(true); expect(current.doc.toString()).toBe('!' + source);
  expect(undo(target)).toBe(true); expect(current.doc.toString()).toBe(source);
});

it('uses stored fold metadata for CSS and invalid XML, not a current preview or a new parse', () => {
  for (const text of ['body {\r\n color: red;\r\n}\r\nh1 { color: blue; }', source.replace('</html>', '')]) {
    const before = fold(state(text)), after = before.update(sourceUnfoldTransaction(before)!).state;
    expect(sourceFoldCount(after)).toBe(0); expect(after.doc).toBe(before.doc); expect(after.selection.eq(before.selection)).toBe(true);
  }
});

it('refuses read-only state and avoids a no-op transaction when no folds exist or the field is absent', () => {
  expect(sourceUnfoldTransaction(fold(state(source, true)))).toBeNull();
  expect(sourceUnfoldTransaction(state())).toBeNull();
  const plain = EditorState.create({ doc: 'plain' });
  expect(sourceFoldCount(plain)).toBe(0); expect(foldedRanges(plain).size).toBe(0); expect(sourceUnfoldTransaction(plain)).toBeNull();
});

it('operates only on the supplied file state and never clears another cached file', () => {
  const one = fold(state()), two = fold(state(source + '\r\n<!--other-->'));
  const opened = one.update(sourceUnfoldTransaction(one)!).state;
  expect(sourceFoldCount(opened)).toBe(0); expect(sourceFoldCount(two)).toBe(2); expect(two.doc.toString()).toContain('<!--other-->');
});

it('clears hidden nested folds too and reads current mapped ranges after a genuine source change', () => {
  const before = state().update({ effects: [foldEffect.of({ from: 6, to: 45 }), foldEffect.of({ from: 14, to: 27 })] }).state;
  expect(sourceFoldCount(before)).toBe(2);
  const mapped = before.update({ changes: { from: 0, insert: '<!--前😀-->\r\n' }, annotations: Transaction.userEvent.of('input') }).state;
  expect(sourceFoldCount(mapped)).toBe(2);
  const opened = mapped.update(sourceUnfoldTransaction(mapped)!).state;
  expect(sourceFoldCount(opened)).toBe(0); expect(opened.doc).toBe(mapped.doc); expect(opened.selection.eq(mapped.selection)).toBe(true);
  expect(undoDepth(opened)).toBe(1); expect(redoDepth(opened)).toBe(0); expect(sourceFoldCount(before)).toBe(2);
});
