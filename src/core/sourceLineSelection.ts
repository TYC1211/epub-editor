import { Transaction, type EditorState, type TransactionSpec } from '@codemirror/state';

/** One source line including its existing LF/CRLF, never a soft-wrapped row. */
export function sourceLineSelectionRange(state: EditorState): { from: number; to: number } | null {
  if (state.readOnly || state.selection.ranges.length !== 1) return null;
  const { anchor, head } = state.selection.main;
  if (anchor !== head) return null;
  const line = state.doc.lineAt(head), to = Math.min(line.to + 1, state.doc.length);
  return line.from === to ? null : { from: line.from, to };
}

export function sourceLineSelectionTransaction(state: EditorState): TransactionSpec | null {
  const range = sourceLineSelectionRange(state);
  return range ? { selection: { anchor: range.from, head: range.to }, scrollIntoView: true,
    annotations: [Transaction.addToHistory.of(false), Transaction.userEvent.of('select.sourceLine')] } : null;
}
