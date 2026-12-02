import { decodeBookUtf8 } from './sourceEncoding';

export interface ManifestItem { id: string; path: string; mediaType: string; properties: string[] }
export interface SpineItem extends ManifestItem { linear: boolean }
export interface BookProject {
  filename: string;
  title: string;
  originalEntries: Map<string, Uint8Array>;
  changes: Map<string, string>;
  manifest: ManifestItem[];
  spine: SpineItem[];
  packagePath: string;
  navigationPath: string;
}
export interface BookIssue { level: 'error' | 'warning'; path: string; message: string }

export function bookText(book: BookProject, path: string): string {
  const changed = book.changes.get(path);
  if (changed !== undefined) return changed;
  const bytes = book.originalEntries.get(path);
  if (!bytes) throw new Error(`资源不存在：${path}`);
  return decodeBookUtf8(bytes, path);
}

export function updateBookText(book: BookProject, path: string, text: string): BookProject {
  if (!book.manifest.some(item => item.path === path && ['application/xhtml+xml', 'text/css'].includes(item.mediaType))) {
    throw new Error('当前仅允许编辑现有 XHTML 和 CSS；其他资源与包元数据保持原样。');
  }
  const original = book.originalEntries.get(path);
  if (!original) throw new Error('第一版不允许新增或移动书内文件。');
  const changes = new Map(book.changes);
  if (decodeBookUtf8(original, path) === text) changes.delete(path);
  else changes.set(path, text);
  return { ...book, changes };
}
