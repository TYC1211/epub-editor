import { bookText, type BookProject } from './project';
import { parseChapter } from './xhtml';
import { parseXml, rubyBaseText, type XmlElement } from './xml';

export interface SearchFile { path: string; source: string; unreadable?: true }
export interface SearchHit { path: string; from: number; to: number; text: string; nodeId: string | null; source: string }
export interface SearchReport { hits: SearchHit[]; skipped: string[]; unreadable: string[]; truncated: boolean }
/** Navigation can rebuild the file array without changing the searched content. */
export function sameSearchFiles(left: SearchFile[], right: SearchFile[]): boolean {
  return left.length === right.length && left.every((file, index) =>
    file.path === right[index].path && file.source === right[index].source && file.unreadable === right[index].unreadable);
}
const blocks = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'dt', 'dd', 'blockquote', 'figcaption', 'caption', 'th', 'td', 'pre']);
const XHTML = 'http://www.w3.org/1999/xhtml';

export function searchFiles(book: BookProject | null, filename: string, source: string): SearchFile[] {
  if (!book) return [{ path: filename, source }];
  const ordered = [...new Set([...book.spine.map(item => item.path), ...book.manifest.filter(item => item.mediaType === 'application/xhtml+xml').map(item => item.path)])];
  return ordered.map(path => {
    try { return { path, source: path === filename ? source : bookText(book, path) }; }
    catch { return { path, source: '', unreadable: true }; }
  });
}

/** Search display text but locate whole source blocks. Never use text matching to make edits. */
export function searchText(files: SearchFile[], query: string, caseSensitive = false, sourceMode = false): SearchReport {
  const report: SearchReport = { hits: [], skipped: [], unreadable: [], truncated: false };
  if (!query.trim()) return report;
  if (query.length > 256) throw new Error('搜索内容最多 256 个字符。');
  let scanned = 0;
  const key = (text: string) => {
    if (!sourceMode) text = text.normalize('NFC');
    if (caseSensitive) return text;
    const lower = text.toLowerCase();
    return sourceMode ? lower : lower.normalize('NFC');
  };
  const needle = key(query);
  const matches = (text: string) => key(text).includes(needle);
  const foldHtmlSpaces = (text: string) => text.replace(/[\t\n\f\r ]+/g, ' ');
  const spacedNeedle = sourceMode ? '' : foldHtmlSpaces(needle);
  for (const file of files) {
    scanned += file.source.length;
    if (scanned > 16_000_000 || report.hits.length >= 200) { report.truncated = true; break; }
    if (file.unreadable) { report.unreadable.push(file.path); continue; }
    try {
      if (sourceMode) {
        // Search line ranges rather than transformed-string offsets (Unicode folding may change length).
        let offset = 0;
        while (offset <= file.source.length) {
          const newline = file.source.indexOf('\n', offset);
          const end = newline < 0 ? file.source.length : newline;
          const line = file.source.slice(offset, end);
          if (matches(line)) report.hits.push({ path: file.path, from: offset, to: offset + line.length, text: line, nodeId: null, source: file.source });
          if (report.hits.length >= 200) { report.truncated = true; break; }
          if (newline < 0) break;
          offset = newline + 1;
        }
      } else {
        const chapter = parseChapter(file.source, 0);
        const root = parseXml(file.source);
        let index = 0;
        function visit(element: XmlElement, inBody: boolean, hidden: boolean): boolean {
          const node = chapter.nodes[index++];
          const body = inBody || element.name === 'body' && element.namespace === XHTML;
          const excluded = hidden || ['script', 'style'].includes(element.name);
          const hasNestedBlock = (element: XmlElement): boolean => element.children.some(child =>
            child.namespace === XHTML && blocks.has(child.name) || hasNestedBlock(child));
          if (body && !excluded && element.namespace === XHTML && blocks.has(element.name) && !hasNestedBlock(element)) {
            let text = rubyBaseText(element);
            if (text === undefined || !matches(text)) text = matches(element.text) ? element.text : undefined;
            if (text === undefined) {
              const separated = rubyBaseText(element, true);
              if (separated !== undefined && (matches(separated) || element.name !== 'pre' &&
                key(foldHtmlSpaces(separated)).includes(spacedNeedle))) text = separated;
            }
            if (text !== undefined) {
              if (report.hits.length === 200) { report.truncated = true; return false; }
              report.hits.push({ path: file.path, from: node.from, to: node.to, text, nodeId: node.id, source: file.source });
            }
          }
          return element.children.every(child => visit(child, body, excluded));
        }
        visit(root, false, false);
      }
    } catch { report.skipped.push(file.path); }
  }
  return report;
}
