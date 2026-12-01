interface ShortcutEvent { key: string; code?: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; isComposing: boolean; repeat: boolean;
  getModifierState?: (key: string) => boolean }

export function isUnmodifiedKey(event: ShortcutEvent & { defaultPrevented: boolean }, key: string): boolean {
  return event.key === key && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey &&
    !event.isComposing && !event.repeat && !event.defaultPrevented && !event.getModifierState?.('AltGraph');
}

export function isUnmodifiedEscape(event: ShortcutEvent & { defaultPrevented: boolean }): boolean {
  return isUnmodifiedKey(event, 'Escape');
}

export function editorShortcut(event: ShortcutEvent): 'search' | 'save' | 'goto' | 'replace' | 'locate-reading' | null {
  if (event.isComposing || event.repeat || event.getModifierState?.('AltGraph') || !(event.ctrlKey || event.metaKey)) return null;
  const key = event.key.toLowerCase();
  if (event.altKey) {
    if (event.shiftKey) return null;
    if (key === 'g' || event.code === 'KeyG') return 'goto';
    if (key === 'h' || event.code === 'KeyH') return 'replace';
    if (key === 'l' || event.code === 'KeyL') return 'locate-reading';
    return null;
  }
  if (key === 'f' && event.shiftKey) return 'search';
  if (key === 's' && !event.shiftKey) return 'save';
  return null;
}
