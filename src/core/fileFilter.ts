import type { BookProject, ManifestItem, SpineItem } from './project';
export { isUnmodifiedEscape as clearsFileFilter } from './shortcuts';

export const MAX_FILE_FILTER_LENGTH = 128;
export interface SpineFileRow { item: SpineItem; index: number }
export interface BookFileGroups {
  spine: SpineFileRow[];
  other: ManifestItem[];
  assets: ManifestItem[];
  shown: number;
  total: number;
  filtered: boolean;
  error: string;
}

/** Normalize only comparison keys; paths remain exact EPUB identifiers. */
function fileFilterKey(value: string): string {
  return value.normalize('NFC').toLowerCase().normalize('NFC');
}

/** File paths only. Never decode book text, rank results or mutate the spine/manifest. */
export function filterBookFiles(book: BookProject, query: string): BookFileGroups {
  const spinePaths = new Set(book.spine.map(item => item.path));
  const allSpine = book.spine.map((item, index) => ({ item, index }));
  const allOther = book.manifest.filter(item => item.mediaType === 'text/css' ||
    item.mediaType === 'application/xhtml+xml' && !spinePaths.has(item.path));
  const allAssets = book.manifest.filter(item => !['application/xhtml+xml', 'text/css'].includes(item.mediaType));
  const total = allSpine.length + allOther.length + allAssets.length;
  if (query.length > MAX_FILE_FILTER_LENGTH) return { spine: [], other: [], assets: [], shown: 0, total, filtered: true,
    error: '文件筛选最多 128 个 UTF-16 字符，请缩短或清空；未执行筛选。' };
  const needle = fileFilterKey(query.trim());
  const matches = (item: ManifestItem) => !needle || fileFilterKey(item.path).includes(needle);
  const spine = allSpine.filter(row => matches(row.item)), other = allOther.filter(matches), assets = allAssets.filter(matches);
  return { spine, other, assets, total, shown: spine.length + other.length + assets.length, filtered: !!needle, error: '' };
}
