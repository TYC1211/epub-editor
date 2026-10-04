import type { EditorState } from '@codemirror/state';

export interface SourceSelectionSummary { ranges: number; selectedRanges: number; units: number; lines: number }
export const emptySourceSelection: SourceSelectionSummary = { ranges: 1, selectedRanges: 0, units: 0, lines: 0 };

/** Original UTF-16 units and distinct source lines, not rendered text or soft-wrap rows. */
export function sourceSelectionSummary(state: EditorState): SourceSelectionSummary {
  let units = 0, lines = 0, selectedRanges = 0, lastLine = 0;
  const intervals: { from: number; to: number }[] = [];
  // History can map a replaced range to inverted internal from/to values.
  // Measure its actual anchor/head without repairing or changing the selection.
  for (const range of state.selection.ranges) {
    const from = Math.min(range.anchor, range.head), to = Math.max(range.anchor, range.head);
    if (from === to) continue;
    units += to - from; selectedRanges++;
    intervals.push({ from: state.doc.lineAt(from).number, to: state.doc.lineAt(to - 1).number });
  }
  for (const { from, to } of intervals.sort((a, b) => a.from - b.from || a.to - b.to)) {
    lines += Math.max(0, to - Math.max(from, lastLine + 1) + 1); lastLine = Math.max(lastLine, to);
  }
  return { ranges: state.selection.ranges.length, selectedRanges, units, lines };
}
