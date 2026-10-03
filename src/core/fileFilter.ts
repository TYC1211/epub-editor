import type { BookProject, ManifestItem, SpineItem } from './project';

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
  const needle = query.trim().toLowerCase(), matches = (item: ManifestItem) => item.path.toLowerCase().includes(needle);
  const spine = allSpine.filter(row => matches(row.item)), other = allOther.filter(matches), assets = allAssets.filter(matches);
  return { spine, other, assets, total, shown: spine.length + other.length + assets.length, filtered: !!needle, error: '' };
}

interface FilterKey { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean;
  isComposing: boolean; repeat: boolean; defaultPrevented: boolean; getModifierState?: (key: string) => boolean }
export function clearsFileFilter(event: FilterKey): boolean {
  return event.key === 'Escape' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey &&
    !event.isComposing && !event.repeat && !event.defaultPrevented && !event.getModifierState?.('AltGraph');
}
