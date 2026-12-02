export type ClipboardCopyResult = 'copied' | 'unavailable' | 'failed' | 'empty';
interface ClipboardWriter { writeText?: (text: string) => Promise<unknown> }

export async function copyTextToClipboard(text: string, clipboard: ClipboardWriter | null | undefined): Promise<ClipboardCopyResult> {
  if (!text) return 'empty';
  try {
    if (typeof clipboard?.writeText !== 'function') return 'unavailable';
    await clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
