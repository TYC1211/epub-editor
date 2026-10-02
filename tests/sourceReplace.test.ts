import { expect, it } from 'vitest';
import { MAX_SOURCE_LENGTH } from '../src/core/xhtml';
import { MAX_SOURCE_MATCHES, MAX_SOURCE_QUERY_LENGTH, MAX_SOURCE_REPLACEMENT_LENGTH, sourceReplacementMatches, sourceReplacementPatch, sourceReplacementScope } from '../src/core/sourceReplace';

it('finds case-sensitive literal source including spaces, regex punctuation, tags and entities', () => {
  const source = '<p title="Alpha">Alpha alpha .*$& &amp; 😀</p><!--Alpha-->';
  expect(sourceReplacementMatches(source, 'Alpha').matches).toEqual([{ from: 10, to: 15 }, { from: 17, to: 22 }, { from: 50, to: 55 }]);
  for (const query of [' .*$& ', '&amp;', '😀', '<p', '<!--']) {
    const from = source.indexOf(query);
    expect(sourceReplacementMatches(source, query)).toEqual({ matches: [{ from, to: from + query.length }], truncated: false });
  }
  expect(sourceReplacementMatches(source, 'ALPHA').matches).toEqual([]);
  expect(sourceReplacementMatches(source, '&')).toEqual({ matches: [{ from: source.indexOf('&'), to: source.indexOf('&') + 1 },
    { from: source.indexOf('&amp;'), to: source.indexOf('&amp;') + 1 }], truncated: false });
});

it('uses non-overlapping UTF-16 ranges and allows whitespace-only queries without trimming', () => {
  expect(sourceReplacementMatches('aaaaa', 'aa')).toEqual({ matches: [{ from: 0, to: 2 }, { from: 2, to: 4 }], truncated: false });
  expect(sourceReplacementMatches('😀甲😀甲', '😀甲').matches).toEqual([{ from: 0, to: 3 }, { from: 3, to: 6 }]);
  expect(sourceReplacementMatches('\t  甲\r\n  乙', '  ').matches).toEqual([{ from: 1, to: 3 }, { from: 6, to: 8 }]);
  expect(sourceReplacementMatches('', '')).toEqual({ matches: [], truncated: false });
  expect(sourceReplacementMatches('甲', '')).toEqual({ matches: [], truncated: false });
});

it('bounds the result list and distinguishes exactly 1000 matches from a truncated list', () => {
  const exact = sourceReplacementMatches('甲'.repeat(MAX_SOURCE_MATCHES), '甲');
  expect(exact.matches).toHaveLength(MAX_SOURCE_MATCHES); expect(exact.truncated).toBe(false);
  const extra = sourceReplacementMatches('甲'.repeat(MAX_SOURCE_MATCHES + 1), '甲');
  expect(extra.matches).toHaveLength(MAX_SOURCE_MATCHES); expect(extra.truncated).toBe(true);
  expect(extra.matches.at(-1)).toEqual({ from: MAX_SOURCE_MATCHES - 1, to: MAX_SOURCE_MATCHES });
});

it.each(['\r', '\n', '\r\n', '\ud800', '\udc00', '甲\ud800乙', 'x'.repeat(MAX_SOURCE_QUERY_LENGTH + 1)])
  ('rejects unsupported queries instead of normalizing or truncating them: %j', query => {
    expect(() => sourceReplacementMatches('甲😀乙', query)).toThrow();
  });

it('enforces the source processing budget without searching a partial document', () => {
  expect(sourceReplacementMatches('甲'.repeat(MAX_SOURCE_LENGTH), '乙').matches).toEqual([]);
  expect(() => sourceReplacementMatches('甲'.repeat(MAX_SOURCE_LENGTH + 1), '乙')).toThrow('100 万');
});

it('replaces only the explicitly requested duplicate and preserves CRLF, tabs and all untouched bytes', () => {
  const source = '\ufeff<html>\r\n\t<p id="one">甲😀乙</p>\r\n\t<p id="two">甲😀乙</p></html>';
  const match = sourceReplacementMatches(source, '甲😀乙').matches[1], replacement = ' 丙😀$&<em/> ';
  const patch = sourceReplacementPatch(source, source, { ...match, query: '甲😀乙', replacement });
  expect(patch).toEqual({ ...match, insert: replacement, source: source.slice(0, match.from) + replacement + source.slice(match.to) });
  expect(patch.source.slice(0, match.from)).toBe(source.slice(0, match.from));
  expect(patch.source.slice(match.from + replacement.length)).toBe(source.slice(match.to));
  expect(patch.source).toContain('<p id="one">甲😀乙</p>'); expect(patch.source.match(/\r\n/g)).toHaveLength(2);
});

it('allows raw edits to invalid source and inserts replacement metacharacters without regex expansion or XML escaping', () => {
  const source = '<broken attr="甲&unknown;';
  const from = source.indexOf('甲'), query = '甲&unknown;', replacement = "$& $` $' < & 😀";
  expect(sourceReplacementPatch(source, source, { from, to: from + query.length, query, replacement }).source).toBe('<broken attr="' + replacement);
});

it('allows explicit deletion and rescans offsets from the resulting source rather than reusing old ranges', () => {
  const source = '甲😀乙甲😀乙', match = sourceReplacementMatches(source, '甲😀乙').matches[0];
  const patch = sourceReplacementPatch(source, source, { ...match, query: '甲😀乙', replacement: '' });
  expect(patch.source).toBe('甲😀乙');
  expect(sourceReplacementMatches(patch.source, '甲😀乙').matches).toEqual([{ from: 0, to: 4 }]);
  expect(() => sourceReplacementPatch(patch.source, source, { ...match, query: '甲😀乙', replacement: '丙' })).toThrow('源码已变化');
});

it('rejects a same-length newer document even if the old matching fragment still exists', () => {
  const source = '甲相同乙', current = '丙相同乙';
  expect(() => sourceReplacementPatch(current, source, { from: 1, to: 3, query: '相同', replacement: '新' })).toThrow('源码已变化');
});

it.each([{ from: -1, to: 1 }, { from: 0.5, to: 1.5 }, { from: 0, to: Infinity }, { from: 0, to: 99 },
  { from: 1, to: 0 }, { from: 0, to: 0 }, { from: 0, to: 2 }, { from: 1, to: 2 }])
  ('rejects stale, malformed or nonmatching ranges: %j', match => {
    expect(() => sourceReplacementPatch('甲乙', '甲乙', { ...match, query: '甲', replacement: '丙' })).toThrow('匹配范围');
  });

it.each(['\r', '\n', '\r\n', '\ud800', '\udc00', '😀\ud800', 'x'.repeat(MAX_SOURCE_REPLACEMENT_LENGTH + 1)])
  ('rejects unsupported replacement input rather than normalizing it: %j', replacement => {
    expect(() => sourceReplacementPatch('甲', '甲', { from: 0, to: 1, query: '甲', replacement })).toThrow();
  });

it('rejects empty queries, no-op edits and post-edit length overflow', () => {
  expect(() => sourceReplacementPatch('甲', '甲', { from: 0, to: 1, query: '', replacement: '乙' })).toThrow('不能为空');
  expect(() => sourceReplacementPatch('甲', '甲', { from: 0, to: 1, query: '甲', replacement: '甲' })).toThrow('内容相同');
  const source = '甲' + '乙'.repeat(MAX_SOURCE_LENGTH - 1);
  expect(() => sourceReplacementPatch(source, source, { from: 0, to: 1, query: '甲', replacement: '丙丁' })).toThrow('超过 100 万');
  expect(sourceReplacementPatch(source, source, { from: 0, to: 1, query: '甲', replacement: '丙' }).source).toHaveLength(MAX_SOURCE_LENGTH);
  expect(() => sourceReplacementPatch(source + '乙', source + '乙', { from: 0, to: 1, query: '甲', replacement: '' })).toThrow('100 万');
});

it('does not create a selection inside a surrogate pair when deleting between existing malformed surrogates', () => {
  const source = '\ud800甲\udc00';
  expect(() => sourceReplacementPatch(source, source, { from: 1, to: 2, query: '甲', replacement: '' })).toThrow('Unicode 字符内部');
});

it('searches only wholly contained scoped matches while retaining full-document UTF-16 indices', () => {
  const source = '外😀甲\r\n内😀甲\r\n内😀甲\r\n外😀甲';
  const from = source.indexOf('内'), to = source.lastIndexOf('外'), scope = { from, to };
  const report = sourceReplacementMatches(source, '😀甲', scope);
  expect(report.matches).toEqual([{ from: from + 1, to: from + 4 }, { from: from + 7, to: from + 10 }]);
  expect(report.truncated).toBe(false);
  const patch = sourceReplacementPatch(source, source, { ...report.matches[1], query: '😀甲', replacement: '😁乙', scope });
  expect(patch.source).toBe('外😀甲\r\n内😀甲\r\n内😁乙\r\n外😀甲');
  expect(patch.source.slice(0, from)).toBe(source.slice(0, from)); expect(patch.source.slice(to)).toBe(source.slice(to));
});

it('does not match across either scope boundary or infer global non-overlapping positions', () => {
  expect(sourceReplacementMatches('abc abc', 'abc', { from: 1, to: 6 }).matches).toEqual([]);
  expect(sourceReplacementMatches('abc abc', 'abc', { from: 1, to: 7 }).matches).toEqual([{ from: 4, to: 7 }]);
  expect(sourceReplacementMatches('aaaaa', 'aa', { from: 1, to: 5 }).matches).toEqual([{ from: 1, to: 3 }, { from: 3, to: 5 }]);
  expect(sourceReplacementMatches('甲乙甲乙', '甲乙', { from: 1, to: 2 })).toEqual({ matches: [], truncated: false });
  expect(sourceReplacementMatches('甲乙', '', { from: 0, to: 1 })).toEqual({ matches: [], truncated: false });
});

it('allows multiline/large scopes without allowing multiline queries or changing source CRLF/Tab content', () => {
  const outside = '<p>标记</p>\r\n', inside = '\t<p>标记</p>\r\n' + ' '.repeat(300) + '<p>标记</p>\r\n';
  const source = outside + inside + outside, scope = { from: outside.length, to: outside.length + inside.length };
  const matches = sourceReplacementMatches(source, '标记', scope).matches;
  expect(matches).toHaveLength(2);
  const patch = sourceReplacementPatch(source, source, { ...matches[0], scope, query: '标记', replacement: '$&' });
  expect(patch.source).toBe(outside + inside.replace('标记', () => '$&') + outside);
  expect(() => sourceReplacementMatches(source, '标记\r\n', scope)).toThrow('单行');
});

it.each([{ from: -1, to: 1 }, { from: 0, to: 5 }, { from: 1, to: 1 }, { from: 3, to: 2 },
  { from: 0.5, to: 3 }, { from: NaN, to: 3 }, { from: 0, to: Infinity }, { from: 0, to: Number.MAX_SAFE_INTEGER + 1 }])
  ('rejects invalid selection scopes for matching and patching, even for empty queries: %j', scope => {
    const source = '甲😀乙';
    expect(() => sourceReplacementScope(source, scope)).toThrow('选区范围无效');
    expect(() => sourceReplacementMatches(source, '', scope)).toThrow('选区范围无效');
    expect(() => sourceReplacementPatch(source, source, { from: 0, to: 1, query: '甲', replacement: '丙', scope })).toThrow('选区范围无效');
  });

it.each([{ from: 2, to: 3 }, { from: 0, to: 2 }])('rejects a scope cutting an astral character: %j', scope => {
  expect(() => sourceReplacementMatches('甲😀乙', '甲', scope)).toThrow('Unicode 字符内部');
  expect(() => sourceReplacementPatch('甲😀乙', '甲😀乙', { from: 0, to: 1, query: '甲', replacement: '丙', scope })).toThrow('Unicode 字符内部');
});

it('refuses valid matching ranges outside or straddling a chosen scope, rather than broadening it', () => {
  const source = 'abcdabcd';
  for (const scope of [{ from: 2, to: 4 }, { from: 0, to: 2 }, { from: 4, to: 8 }]) {
    expect(() => sourceReplacementPatch(source, source, { from: 1, to: 3, query: 'bc', replacement: 'X', scope })).toThrow('超出冻结');
  }
  expect(sourceReplacementPatch(source, source, { from: 4, to: 8, query: 'abcd', replacement: '', scope: { from: 4, to: 8 } }).source).toBe('abcd');
});

it('counts the result cap within the scope, including matches beyond the full-file list cap', () => {
  const source = '甲'.repeat(MAX_SOURCE_MATCHES + 20);
  expect(sourceReplacementMatches(source, '甲').truncated).toBe(true);
  const report = sourceReplacementMatches(source, '甲', { from: MAX_SOURCE_MATCHES, to: source.length });
  expect(report.matches).toHaveLength(20); expect(report.truncated).toBe(false);
  expect(report.matches[0]).toEqual({ from: MAX_SOURCE_MATCHES, to: MAX_SOURCE_MATCHES + 1 });
});

it('clones a validated scope and does not bypass document budgets or snapshot checks for scoped operations', () => {
  const source = '甲😀乙', input = { from: 1, to: 3 }, scope = sourceReplacementScope(source, input);
  input.from = 0; expect(scope).toEqual({ from: 1, to: 3 });
  expect(sourceReplacementMatches(source, '😀', scope).matches).toEqual([{ from: 1, to: 3 }]);
  expect(() => sourceReplacementPatch('丙😀乙', source, { from: 1, to: 3, query: '😀', replacement: '😁', scope })).toThrow('源码已变化');
  expect(() => sourceReplacementMatches('甲'.repeat(MAX_SOURCE_LENGTH + 1), '甲', { from: 0, to: 1 })).toThrow('100 万');
});
