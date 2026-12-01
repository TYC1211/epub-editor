import { expect, it } from 'vitest';
import { editorShortcut, isUnmodifiedEscape, isUnmodifiedKey } from '../src/core/shortcuts';
const event = { key: 's', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, isComposing: false, repeat: false };
it('recognizes a plain input key without stealing modifiers, composition or previously handled keys', () => {
  const down = { ...event, key: 'ArrowDown', ctrlKey: false, defaultPrevented: false };
  expect(isUnmodifiedKey(down, 'ArrowDown')).toBe(true);
  expect(isUnmodifiedEscape({ ...down, key: 'Escape' })).toBe(true);
  expect(isUnmodifiedEscape(down)).toBe(false);
  for (const change of [{ key: 'ArrowUp' }, { ctrlKey: true }, { metaKey: true }, { altKey: true }, { shiftKey: true },
    { isComposing: true }, { repeat: true }, { defaultPrevented: true }, { getModifierState: (key: string) => key === 'AltGraph' }]) {
    expect(isUnmodifiedKey({ ...down, ...change }, 'ArrowDown')).toBe(false);
  }
});
it('recognizes Windows/Linux and macOS save and search shortcuts', () => {
  expect(editorShortcut(event)).toBe('save');
  expect(editorShortcut({ ...event, key: 'F', shiftKey: true })).toBe('search');
  expect(editorShortcut({ ...event, ctrlKey: false, metaKey: true })).toBe('save');
  for (const change of [{ isComposing: true }, { repeat: true }, { altKey: true }, { shiftKey: true }, { ctrlKey: false }]) {
    expect(editorShortcut({ ...event, ...change })).toBeNull();
  }
  expect(editorShortcut({ ...event, key: 'f' })).toBeNull();
});
it('recognizes explicit source replacement on PC and macOS Option layouts', () => {
  const replace = { ...event, key: 'H', altKey: true };
  expect(editorShortcut(replace)).toBe('replace');
  expect(editorShortcut({ ...replace, ctrlKey: false, metaKey: true })).toBe('replace');
  expect(editorShortcut({ ...replace, ctrlKey: false, metaKey: true, key: '˙', code: 'KeyH' })).toBe('replace');
  expect(editorShortcut({ ...replace, key: 'h', code: 'KeyH', getModifierState: key => key === 'AltGraph' })).toBeNull();
  for (const change of [{ isComposing: true }, { repeat: true }, { shiftKey: true }, { ctrlKey: false }, { altKey: false }]) {
    expect(editorShortcut({ ...replace, ...change })).toBeNull();
  }
  for (const candidate of [{ ...event, key: 'h' }, { ...event, key: 'h', shiftKey: true }, { ...replace, key: 'x', code: 'KeyX' }]) {
    expect(editorShortcut(candidate)).toBeNull();
  }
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

it('recognizes explicit reading location, including macOS Option, without stealing ordinary L or AltGr', () => {
  const locate = { ...event, key: 'L', code: 'KeyL', altKey: true };
  expect(editorShortcut(locate)).toBe('locate-reading');
  expect(editorShortcut({ ...locate, ctrlKey: false, metaKey: true, key: '¬' })).toBe('locate-reading');
  for (const change of [{ isComposing: true }, { repeat: true }, { shiftKey: true }, { ctrlKey: false }, { altKey: false },
    { getModifierState: (key: string) => key === 'AltGraph' }, { key: 'x', code: 'KeyX' }]) {
    expect(editorShortcut({ ...locate, ...change })).toBeNull();
  }
});
