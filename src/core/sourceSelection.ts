import type { EditorState } from '@codemirror/state';

export interface SourceSelectionSummary { ranges: number; selectedRanges: number; units: number; lines: number }
export const emptySourceSelection: SourceSelectionSummary = { ranges: 1, selectedRanges: 0, units: 0, lines: 0 };

/** Original UTF-16 units and distinct source lines, not rendered text or soft-wrap rows. */
export function sourceSelectionSummary(state: EditorState): SourceSelectionSummary {
  let units = 0, lines = 0, selectedRanges = 0, lastLine = 0;
  // CodeMirror ranges are ordered and non-overlapping. Line intervals may still overlap.
  for (const range of state.selection.ranges) {
    if (range.empty) continue;
    units += range.to - range.from; selectedRanges++;
    const from = state.doc.lineAt(range.from).number, to = state.doc.lineAt(range.to - 1).number;
    lines += Math.max(0, to - Math.max(from, lastLine + 1) + 1); lastLine = Math.max(lastLine, to);
  }
  return { ranges: state.selection.ranges.length, selectedRanges, units, lines };
}
