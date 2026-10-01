interface ShortcutEvent { key: string; code?: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; isComposing: boolean; repeat: boolean;
  getModifierState?: (key: string) => boolean }
export function editorShortcut(event: ShortcutEvent): 'search' | 'save' | 'goto' | null {
  if (event.isComposing || event.repeat || event.getModifierState?.('AltGraph') || !(event.ctrlKey || event.metaKey)) return null;
  const key = event.key.toLowerCase();
  if (event.altKey) return !event.shiftKey && (key === 'g' || event.code === 'KeyG') ? 'goto' : null;
  if (key === 'f' && event.shiftKey) return 'search';
  if (key === 's' && !event.shiftKey) return 'save';
  return null;
}
