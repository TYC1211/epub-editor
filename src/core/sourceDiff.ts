export interface DiffLine {
  kind: 'equal' | 'delete' | 'insert'; text: string;
  originalLine: number | null; currentLine: number | null;
}
export interface SourceDiff { lines: DiffLine[]; added: number; removed: number; error: string }
export interface DiffHunk { from: number; to: number }
export type DiffRow = { kind: 'line'; index: number } | { kind: 'skip'; count: number };
export const DIFF_LIMITS = { characters: 200_000, lines: 1_000, cells: 250_000 };

/** Display indices only, not source offsets. Adjacent additions/deletions share a hunk. */
export function diffHunks(lines: DiffLine[]): DiffHunk[] {
  const hunks: DiffHunk[] = [];
  lines.forEach((line, index) => {
    if (line.kind === 'equal') return;
    const last = hunks.at(-1);
    if (last?.to === index) last.to++;
    else hunks.push({ from: index, to: index + 1 });
  });
  return hunks;
}

/** Collapse unchanged stretches, retaining three context rows around each change. */
export function diffContextRows(lines: DiffLine[]): DiffRow[] {
  const spans: DiffHunk[] = [];
  for (const hunk of diffHunks(lines)) {
    const span = { from: Math.max(0, hunk.from - 3), to: Math.min(lines.length, hunk.to + 3) };
    const last = spans.at(-1);
    if (last && span.from <= last.to) last.to = span.to;
    else spans.push(span);
  }
  const rows: DiffRow[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.from > cursor) rows.push({ kind: 'skip', count: span.from - cursor });
    for (cursor = span.from; cursor < span.to; cursor++) rows.push({ kind: 'line', index: cursor });
  }
  if (cursor < lines.length) rows.push({ kind: 'skip', count: lines.length - cursor });
  return rows;
}

/** Exact, bounded line comparison for display only. Never use it to patch source. */
export function sourceDiff(original: string, current: string): SourceDiff {
  const report: SourceDiff = { lines: [], added: 0, removed: 0, error: '' };
  const fallback = (error: string) => ({ ...report, error });
  if (Math.max(original.length, current.length) > DIFF_LIMITS.characters) return fallback('文件超过 20 万字符，请使用并排源码对照。');
  const split = (text: string) => (text.match(/[^\r\n]*(?:\r\n|\r|\n|$)/g) ?? []).filter(line => line !== '');
  const before = split(original), after = split(current);
  if (Math.max(before.length, after.length) > DIFF_LIMITS.lines) return fallback('文件超过 1000 行，请使用并排源码对照。');
  let prefix = 0, suffix = 0;
  while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) prefix++;
  while (suffix < before.length - prefix && suffix < after.length - prefix && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix++;
  const a = before.slice(prefix, before.length - suffix), b = after.slice(prefix, after.length - suffix);
  const width = b.length + 1;
  if ((a.length + 1) * width > DIFF_LIMITS.cells) return fallback('变更范围较大，差异计算已达到限制，请使用并排源码对照。');
  const lcs = new Uint16Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) {
    lcs[i * width + j] = a[i] === b[j] ? 1 + lcs[(i + 1) * width + j + 1] : Math.max(lcs[(i + 1) * width + j], lcs[i * width + j + 1]);
  }
  let oldLine = 1, newLine = 1;
  const append = (kind: DiffLine['kind'], text: string) => {
    report.lines.push({ kind, text, originalLine: kind === 'insert' ? null : oldLine++, currentLine: kind === 'delete' ? null : newLine++ });
    if (kind === 'insert') report.added++;
    if (kind === 'delete') report.removed++;
  };
  before.slice(0, prefix).forEach(line => append('equal', line));
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { append('equal', a[i++]); j++; }
    else if (i < a.length && (j === b.length || lcs[(i + 1) * width + j] >= lcs[i * width + j + 1])) append('delete', a[i++]);
    else append('insert', b[j++]);
  }
  before.slice(before.length - suffix).forEach(line => append('equal', line));
  return report;
}
