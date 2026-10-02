import { MAX_SOURCE_LENGTH } from './xhtml';

export const MAX_SOURCE_QUERY_LENGTH = 256;
export const MAX_SOURCE_REPLACEMENT_LENGTH = 4096;
export const MAX_SOURCE_MATCHES = 1000;
export interface SourceMatch { from: number; to: number }
export interface SourceReplacement extends SourceMatch { query: string; replacement: string; scope?: SourceMatch }

function boundary(source: string, offset: number): boolean {
  const before = source.charCodeAt(offset - 1), after = source.charCodeAt(offset);
  return !(before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff);
}

function inlineInput(value: string, max: number) {
  if (value.length > max) throw new Error(`输入超过 ${max} 个 UTF-16 字符的限制。`);
  if (/[\r\n]/.test(value)) throw new Error('当前仅支持单行字面查找和替换，不处理换行。');
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(++index);
      if (next >= 0xdc00 && next <= 0xdfff) continue;
    } else if (code < 0xdc00 || code > 0xdfff) continue;
    throw new Error('输入含不完整的 Unicode 字符，不能查找或替换。');
  }
}

/** A chosen source scope is non-empty and exact; never clamp or fall back to the whole file. */
export function sourceReplacementScope(source: string, scope: SourceMatch): SourceMatch {
  if (!scope || !Number.isSafeInteger(scope.from) || !Number.isSafeInteger(scope.to) || scope.from < 0 ||
    scope.to > source.length || scope.from >= scope.to) throw new Error('源码选区范围无效，请重新选择一个非空选区。');
  if (!boundary(source, scope.from) || !boundary(source, scope.to)) throw new Error('源码选区边界位于 Unicode 字符内部，不能使用。');
  return { from: scope.from, to: scope.to };
}

/** Raw, case-sensitive, non-overlapping matches. No XML, regex or display-text inference. */
export function sourceReplacementMatches(source: string, query: string, scope?: SourceMatch): { matches: SourceMatch[]; truncated: boolean } {
  if (source.length > MAX_SOURCE_LENGTH) throw new Error('当前源码超过 100 万字符的查找限制，请先在源码中缩小文档。');
  const range = scope === undefined ? { from: 0, to: source.length } : sourceReplacementScope(source, scope);
  inlineInput(query, MAX_SOURCE_QUERY_LENGTH);
  const matches: SourceMatch[] = [];
  if (!query) return { matches, truncated: false };
  let offset = range.from;
  while (offset <= range.to - query.length) {
    const from = source.indexOf(query, offset);
    if (from < 0) break;
    const to = from + query.length;
    if (to > range.to) break;
    if (!boundary(source, from) || !boundary(source, to)) throw new Error('匹配位置位于 Unicode 字符内部，不能定位。');
    if (matches.length === MAX_SOURCE_MATCHES) return { matches, truncated: true };
    matches.push({ from, to }); offset = to;
  }
  return { matches, truncated: false };
}

/** Bind the exact source and exact range again immediately before an explicit source edit. */
export function sourceReplacementPatch(current: string, expected: string, request: SourceReplacement) {
  if (current !== expected) throw new Error('源码已变化，请取消后重新查找；旧替换未执行。');
  if (current.length > MAX_SOURCE_LENGTH) throw new Error('当前源码超过 100 万字符的替换限制。');
  const { from, to, query, replacement } = request;
  inlineInput(query, MAX_SOURCE_QUERY_LENGTH); inlineInput(replacement, MAX_SOURCE_REPLACEMENT_LENGTH);
  if (!query) throw new Error('查找内容不能为空。');
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 0 || to > current.length || from >= to ||
    to - from !== query.length || current.slice(from, to) !== query) throw new Error('匹配范围已失效，请重新查找。');
  if (request.scope !== undefined) {
    const scope = sourceReplacementScope(current, request.scope);
    if (from < scope.from || to > scope.to) throw new Error('匹配超出冻结的源码选区，未执行替换。');
  }
  if (!boundary(current, from) || !boundary(current, to)) throw new Error('匹配范围位于 Unicode 字符内部，不能替换。');
  if (query === replacement) throw new Error('查找与替换内容相同，源码未改变。');
  const length = current.length - query.length + replacement.length;
  if (length > MAX_SOURCE_LENGTH) throw new Error('替换后的源码将超过 100 万字符限制，请缩短替换内容。');
  const source = current.slice(0, from) + replacement + current.slice(to);
  if (!boundary(source, from) || !boundary(source, from + replacement.length)) throw new Error('替换后选区位于 Unicode 字符内部，不能执行。');
  return { from, to, insert: replacement, source };
}
