import { expect, it } from 'vitest';
import { editorShortcut } from '../src/core/shortcuts';
const event = { key: 's', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, isComposing: false, repeat: false };
it('recognizes Windows/Linux and macOS save and search shortcuts', () => {
  expect(editorShortcut(event)).toBe('save');
  expect(editorShortcut({ ...event, key: 'F', shiftKey: true })).toBe('search');
  expect(editorShortcut({ ...event, ctrlKey: false, metaKey: true })).toBe('save');
  for (const change of [{ isComposing: true }, { repeat: true }, { altKey: true }, { shiftKey: true }, { ctrlKey: false }]) {
    expect(editorShortcut({ ...event, ...change })).toBeNull();
  }
  expect(editorShortcut({ ...event, key: 'f' })).toBeNull();
});
it('recognizes the source-line shortcut without stealing find-next or AltGr input', () => {
  const jump = { ...event, key: 'g', altKey: true };
  expect(editorShortcut(jump)).toBe('goto');
  expect(editorShortcut({ ...jump, ctrlKey: false, metaKey: true, key: '©', code: 'KeyG' })).toBe('goto');
  expect(editorShortcut({ ...jump, getModifierState: key => key === 'AltGraph' })).toBeNull();
  for (const change of [{ isComposing: true }, { repeat: true }, { shiftKey: true }, { ctrlKey: false }, { altKey: false }]) {
    expect(editorShortcut({ ...jump, ...change })).toBeNull();
  }
});
