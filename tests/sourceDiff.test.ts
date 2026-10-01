import { expect, it } from 'vitest';
import { DIFF_LIMITS, diffContextRows, diffHunks, sourceDiff } from '../src/core/sourceDiff';

it('shows separated line edits with original/current line numbers and unchanged context', () => {
  const diff = sourceDiff('a\nb\nc\nd\ne\n', 'a\nB\nc\nD\ne\n');
  expect(diff.error).toBe(''); expect(diff.added).toBe(2); expect(diff.removed).toBe(2);
  expect(diff.lines.filter(line => line.kind === 'equal').map(line => line.text)).toEqual(['a\n', 'c\n', 'e\n']);
  expect(diff.lines.filter(line => line.kind === 'delete').map(line => line.originalLine)).toEqual([2, 4]);
  expect(diff.lines.filter(line => line.kind === 'insert').map(line => line.currentLine)).toEqual([2, 4]);
});
it('retains exact newline types, empty lines, Unicode and missing final newline', () => {
  for (const [before, after] of [['甲😀\r\n\r\n乙\r尾', '甲😁\n\n乙\n尾\n'], ['', '\n'], ['a\n', 'a'], ['同\n同\n同\n', '同\n新\n同\n']]) {
    const diff = sourceDiff(before, after);
    expect(diff.error).toBe('');
    expect(diff.lines.filter(line => line.kind !== 'insert').map(line => line.text).join('')).toBe(before);
    expect(diff.lines.filter(line => line.kind !== 'delete').map(line => line.text).join('')).toBe(after);
  }
  expect(sourceDiff('a\r\n', 'a\n').added).toBe(1);
  expect(sourceDiff('', '').lines).toEqual([]);
});
it('bounds character, line and comparison budgets rather than producing approximate changes', () => {
  expect(sourceDiff('a'.repeat(DIFF_LIMITS.characters + 1), '').error).toContain('20 万');
  expect(sourceDiff('a\n'.repeat(DIFF_LIMITS.lines + 1), '').error).toContain('1000 行');
  expect(sourceDiff('a\n'.repeat(600), 'b\n'.repeat(600)).error).toContain('计算已达到限制');
  const identical = 'a\n'.repeat(1000);
  expect(sourceDiff(identical, identical).error).toBe('');
  expect(sourceDiff(identical, identical).removed).toBe(0);
});
it('exactly reconstructs both inputs across deterministic repeated-line cases', () => {
  let seed = 17;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed; };
  const text = () => Array.from({ length: random() % 15 }, () => ['a\n', 'b\r\n', '😀\r', '\n'][random() % 4]).join('');
  for (let index = 0; index < 100; index++) {
    const before = text(), after = text(), diff = sourceDiff(before, after);
    expect(diff.lines.filter(line => line.kind !== 'insert').map(line => line.text).join('')).toBe(before);
    expect(diff.lines.filter(line => line.kind !== 'delete').map(line => line.text).join('')).toBe(after);
  }
});

it('groups adjacent additions/deletions and keeps separated changes independently navigable', () => {
  const diff = sourceDiff('a\nb\nc\n', 'A\nb\nC\n');
  expect(diffHunks(diff.lines)).toEqual([{ from: 0, to: 2 }, { from: 3, to: 5 }]);
  expect(diffHunks(sourceDiff('a\n', 'a\n').lines)).toEqual([]);
});
it('collapses only unchanged stretches and preserves every changed row with context', () => {
  const before = Array.from({ length: 40 }, (_, index) => `line ${index}\n`).join('');
  const diff = sourceDiff(before, before.replace('line 10\n', 'new 10\n').replace('line 30\n', 'new 30\n'));
  const rows = diffContextRows(diff.lines);
  const visible = new Set(rows.flatMap(row => row.kind === 'line' ? [row.index] : []));
  expect(rows.filter(row => row.kind === 'skip')).toHaveLength(3);
  diff.lines.forEach((line, index) => { if (line.kind !== 'equal') expect(visible.has(index)).toBe(true); });
  expect(rows.reduce((count, row) => count + (row.kind === 'skip' ? row.count : 1), 0)).toBe(diff.lines.length);
  expect(diffContextRows(sourceDiff('same\n', 'same\n').lines)).toEqual([{ kind: 'skip', count: 1 }]);
});
