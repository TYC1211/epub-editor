import { EditorSelection, EditorState } from '@codemirror/state';
import { expect, it, vi } from 'vitest';
import { emptySourceSelection, sourceSelectionSummary } from '../src/core/sourceSelection';

const make = (doc: string, ranges = [EditorSelection.cursor(0)]) => EditorState.create({ doc,
  selection: EditorSelection.create(ranges), extensions: [EditorState.allowMultipleSelections.of(true), EditorState.lineSeparator.of('\n')] });

it('reports an empty document or only carets without counting phantom lines', () => {
  expect(sourceSelectionSummary(make(''))).toEqual(emptySourceSelection);
  expect(sourceSelectionSummary(make('甲\n乙', [EditorSelection.cursor(0), EditorSelection.cursor(2)]))).toEqual({ ranges: 2, selectedRanges: 0, units: 0, lines: 0 });
});

it('counts original UTF-16 including tags, CRLF, tabs, entities and emoji rather than codepoints or decoded text', () => {
  const text = '<p>甲😀&amp;\t</p>\r\n尾';
  expect(sourceSelectionSummary(make(text, [EditorSelection.range(0, text.length)]))).toEqual({ ranges: 1, selectedRanges: 1, units: text.length, lines: 2 });
});

it('has the same half-open line contract for forward/backward ranges and excludes a trailing empty line', () => {
  const text = '甲\r\n😀乙\n末\r\n';
  for (const [anchor, head] of [[0, 3], [3, 0]]) {
    expect(sourceSelectionSummary(make(text, [EditorSelection.range(anchor, head)]))).toEqual({ ranges: 1, selectedRanges: 1, units: 3, lines: 1 });
  }
  expect(sourceSelectionSummary(make(text, [EditorSelection.range(0, text.length)]))).toMatchObject({ units: 10, lines: 3 });
  expect(sourceSelectionSummary(make(text, [EditorSelection.range(1, 3)]))).toMatchObject({ units: 2, lines: 1 });
});

it('deduplicates source lines across disjoint nonempty ranges and does not count carets as selected text', () => {
  const state = make('abcdef\r\n第二行\n尾', [EditorSelection.range(0, 1), EditorSelection.range(5, 6), EditorSelection.cursor(9), EditorSelection.range(10, 11)]);
  expect(sourceSelectionSummary(state)).toEqual({ ranges: 4, selectedRanges: 3, units: 3, lines: 2 });
});

it('merges partially overlapping line intervals, not just matching start line numbers', () => {
  const state = make('abc\ndef\nghi\njkl', [EditorSelection.range(0, 5), EditorSelection.range(6, 9), EditorSelection.range(11, 15)]);
  expect(sourceSelectionSummary(state)).toEqual({ ranges: 3, selectedRanges: 3, units: 12, lines: 4 });
});

it('reads the current immutable document/selection after real change mapping without changing either', () => {
  const original = make('甲\n乙\n丙', [EditorSelection.range(0, 3)]);
  const current = original.update({ changes: { from: 1, insert: '😀\r\n' } }).state;
  const document = current.doc, selection = current.selection;
  expect(sourceSelectionSummary(current)).toMatchObject({ units: 7, lines: 3 });
  expect(current.doc).toBe(document); expect(current.selection).toBe(selection); expect(sourceSelectionSummary(original)).toMatchObject({ units: 3, lines: 2 });
});

it('never decodes or copies source text while measuring many selections on one long line', () => {
  const state = make('甲 '.repeat(1000), Array.from({ length: 1000 }, (_, index) => EditorSelection.range(index * 2, index * 2 + 1)));
  const string = vi.spyOn(state.doc, 'toString').mockImplementation(() => { throw new Error('full source forbidden'); });
  const slice = vi.spyOn(state.doc, 'sliceString').mockImplementation(() => { throw new Error('source slices forbidden'); });
  try { expect(sourceSelectionSummary(state)).toEqual({ ranges: 1000, selectedRanges: 1000, units: 1000, lines: 1 }); }
  finally { string.mockRestore(); slice.mockRestore(); }
});

it('is display-only even for invalid XML, CSS or read-only state and does not treat a count as valid editing permission', () => {
  for (const text of ['<p>甲😀', 'p { color: red;', '😀']) {
    const state = make(text, [EditorSelection.range(0, 1)]).update({ effects: [] }).state;
    const before = state.selection;
    expect(sourceSelectionSummary(state)).toMatchObject({ units: 1, lines: 1 }); expect(state.selection).toBe(before);
  }
  const readOnly = EditorState.create({ doc: '甲😀', selection: { anchor: 0, head: 3 }, extensions: [EditorState.readOnly.of(true)] });
  expect(sourceSelectionSummary(readOnly)).toMatchObject({ units: 3, lines: 1 }); expect(readOnly.readOnly).toBe(true);
});
