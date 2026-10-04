import { Transaction, type EditorState, type TransactionSpec } from '@codemirror/state';
import { foldedRanges, unfoldEffect } from '@codemirror/language';

/** Display metadata only: no syntax-tree lookup, source replacement or selection. */
export const sourceFoldCount = (state: EditorState) => foldedRanges(state).size;

export function sourceUnfoldTransaction(state: EditorState): TransactionSpec | null {
  if (state.readOnly || !sourceFoldCount(state)) return null;
  const effects: ReturnType<typeof unfoldEffect.of>[] = [];
  foldedRanges(state).between(0, state.doc.length, (from, to) => { effects.push(unfoldEffect.of({ from, to })); });
  return { effects, annotations: [Transaction.addToHistory.of(false), Transaction.userEvent.of('fold.unfoldAll')] };
}
