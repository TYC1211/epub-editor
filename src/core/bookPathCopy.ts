export type BookPathCopyResult = 'copied' | 'unavailable' | 'failed' | 'empty';
interface ClipboardWriter { writeText?: (path: string) => Promise<unknown> }

/** Explicit user action only. The actual path is not a URI or a display escape. */
export async function copyBookPath(path: string, clipboard: ClipboardWriter | null | undefined): Promise<BookPathCopyResult> {
  if (!path) return 'empty';
  try {
    if (typeof clipboard?.writeText !== 'function') return 'unavailable';
    await clipboard.writeText(path);
    return 'copied';
  } catch {
    return 'failed';
  }
}
