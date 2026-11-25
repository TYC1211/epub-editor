import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { previewBridgeScript, readPreviewEvent, type PreviewDocument, type PreviewSettings } from '../src/core/previewBridge';

const target = {} as Window;
const document: PreviewDocument = { html: '', channel: 'current-load', nodes: new Set(['node-3']), links: new Set(['next.xhtml#top']) };
const position = { type: 'position', channel: document.channel, scroll: 850, anchor: {
  block: { id: 'paragraph', text: '中文😀' }, previous: '前文', next: '后文', index: 1, count: 3, fraction: 0.3,
} };
const read = (data: unknown) => readPreviewEvent({ source: target, origin: 'null', data }, target, document);

it('accepts only the current opaque frame and load channel', () => {
  expect(read(position)).toEqual(position);
  expect(read({ type: 'ready', channel: document.channel })?.type).toBe('ready');
  expect(readPreviewEvent({ source: {} as Window, origin: 'null', data: position }, target, document)).toBeNull();
  expect(readPreviewEvent({ source: target, origin: 'https://example.com', data: position }, target, document)).toBeNull();
  expect(readPreviewEvent({ source: target, origin: 'null', data: position }, null, document)).toBeNull();
  expect(read({ ...position, channel: 'previous-load' })).toBeNull();
});

it('accepts a bounded fragment confirmation only from the current preview', () => {
  const confirmation = { type: 'fragment-applied', channel: document.channel, navigation: '2:chapter-body' };
  expect(read(confirmation)).toEqual(confirmation);
  expect(read({ ...confirmation, channel: 'previous-load' })).toBeNull();
  expect(read({ ...confirmation, navigation: 2 })).toBeNull();
  expect(read({ ...confirmation, navigation: 'x'.repeat(8193) })).toBeNull();
  expect(readPreviewEvent({ source: {} as Window, origin: 'null', data: confirmation }, target, document)).toBeNull();
});

function bridgeFixture(readyState = 'complete') {
  const handlers = new Map<string, (event?: unknown) => void>(), messages: unknown[] = [], located: string[] = [];
  const parent = { postMessage: (message: unknown) => messages.push(message) };
  const window = { parent, scrollY: 0, innerHeight: 600,
    addEventListener: (name: string, handler: (event?: unknown) => void) => handlers.set(name, handler),
    scrollTo: (leftOrOptions: number | ScrollToOptions, top = 0) => {
      window.scrollY = typeof leftOrOptions === 'number' ? top : leftOrOptions.top ?? window.scrollY;
    }, requestAnimationFrame: () => 1 };
  const elements = [0, 1800, 3600].map((y, index) => ({
    id: `block-${index}`, textContent: `段落 ${index}`, dataset: { sourceNode: `node-${index}`, selected: '' },
    getClientRects: () => [1], getBoundingClientRect: () => ({ top: y - window.scrollY, bottom: y + 100 - window.scrollY, height: 100 }),
    setAttribute: () => { elements[index].dataset.selected = 'true'; }, removeAttribute: () => { elements[index].dataset.selected = ''; },
    scrollIntoView: () => { located.push(`node-${index}`); window.scrollY = Math.max(0, y - 250); },
  }));
  const document = { readyState, documentElement: { style: { zoom: '' }, dataset: {} as Record<string, string> },
    addEventListener: window.addEventListener,
    getElementById: (id: string) => elements.find(element => element.id === id),
    querySelectorAll: (selector: string) => selector === '[data-selected]' ? elements.filter(element => element.dataset.selected) : elements };
  runInNewContext(previewBridgeScript('test-channel', 'https://editor.example'), { window, document });
  const send = (command: object) => handlers.get('message')!({ source: parent, origin: 'https://editor.example', data: { channel: 'test-channel', ...command } });
  const settings: PreviewSettings = { selected: 'node-0', scroll: 850, anchor: null, zoom: 100, navigation: '0:', appliedNavigation: null };
  return { window, document, elements, located, messages, settings, send, pointerDown: () => handlers.get('pointerdown')!(),
    load: () => { document.readyState = 'complete'; handlers.get('load')!(); } };
}

it('duplicate selection after initialization does not override the restored position', () => {
  const bridge = bridgeFixture(); bridge.send({ type: 'init', settings: bridge.settings });
  expect(bridge.window.scrollY).toBe(850); expect(bridge.elements[0].dataset.selected).toBe('true');
  bridge.send({ type: 'select', id: 'node-0' });
  expect(bridge.window.scrollY).toBe(850); expect(bridge.located).toEqual([]);
});

it('selection pending before load and repeated init/selection after load remain idempotent', () => {
  const bridge = bridgeFixture('loading'); bridge.send({ type: 'init', settings: bridge.settings });
  bridge.send({ type: 'select', id: 'node-1' }); bridge.load();
  expect(bridge.window.scrollY).toBe(850); expect(bridge.elements[1].dataset.selected).toBe('true');
  bridge.send({ type: 'select', id: 'node-1' }); bridge.send({ type: 'init', settings: { ...bridge.settings, scroll: 0 } });
  expect(bridge.window.scrollY).toBe(850); expect(bridge.located).toEqual([]);
});

it('a genuinely changed selection still locates, but replay after manual scrolling does not', () => {
  const bridge = bridgeFixture(); bridge.send({ type: 'init', settings: bridge.settings });
  bridge.send({ type: 'select', id: 'node-2' });
  expect(bridge.located).toEqual(['node-2']); expect(bridge.window.scrollY).toBe(3350);
  bridge.window.scrollTo(0, 850); bridge.send({ type: 'select', id: 'node-2' });
  expect(bridge.window.scrollY).toBe(850); expect(bridge.located).toEqual(['node-2']);
  bridge.send({ type: 'select', id: null }); bridge.send({ type: 'select', id: 'node-2' });
  expect(bridge.window.scrollY).toBe(3350); expect(bridge.located).toEqual(['node-2', 'node-2']);
});

it('explicit fragment navigation remains independent of duplicate selection and zoom preserves position', () => {
  const bridge = bridgeFixture(); bridge.send({ type: 'init', settings: bridge.settings });
  bridge.send({ type: 'zoom', zoom: 125 }); expect(bridge.window.scrollY).toBe(850);
  bridge.send({ type: 'locate', fragment: 'block-0', navigation: '1:block-0' });
  expect(bridge.window.scrollY).toBe(0); expect(bridge.located).toEqual(['node-0']);
  bridge.window.scrollTo(0, 850); bridge.send({ type: 'locate', fragment: 'block-0', navigation: '1:block-0' });
  expect(bridge.window.scrollY).toBe(850);
  bridge.send({ type: 'locate', fragment: 'block-0', navigation: '2:block-0' }); expect(bridge.window.scrollY).toBe(0);
});

it('an explicit empty fragment scrolls to the start once and preserves selection', () => {
  const bridge = bridgeFixture(); bridge.send({ type: 'init', settings: bridge.settings });
  expect(bridge.window.scrollY).toBe(850);
  bridge.send({ type: 'locate', fragment: '', navigation: '1#' });
  expect(bridge.window.scrollY).toBe(0);
  expect(bridge.elements[0].dataset.selected).toBe('true');
  expect(bridge.messages).toContainEqual({ type: 'fragment-applied', navigation: '1#', channel: 'test-channel' });
  bridge.window.scrollTo(0, 850);
  bridge.send({ type: 'locate', navigation: '1:' });
  bridge.send({ type: 'locate', fragment: '', navigation: '1#' });
  expect(bridge.window.scrollY).toBe(850);
});

it('hands focus to the applied fragment once, without scrolling or reusing a cleared target', () => {
  const bridge = bridgeFixture();
  const body = {};
  const document = Object.assign(bridge.document, { body, activeElement: body, hasFocus: () => true });
  const target = Object.assign(bridge.elements[1], {
    hasAttribute: () => true,
    focus: () => { document.activeElement = target; },
  });
  bridge.send({ type: 'init', settings: bridge.settings });
  bridge.send({ type: 'locate', fragment: 'block-1', navigation: '1:block-1' });
  bridge.send({ type: 'focus-navigation', navigation: '0:block-1' });
  expect(document.activeElement).toBe(body);
  bridge.send({ type: 'locate', navigation: '2:' });
  bridge.send({ type: 'focus-navigation', navigation: '1:block-1' });
  expect(document.activeElement).toBe(body);

  bridge.send({ type: 'locate', fragment: 'block-1', navigation: '3:block-1' });
  bridge.pointerDown();
  bridge.send({ type: 'focus-navigation', navigation: '3:block-1' });
  expect(document.activeElement).toBe(body);
  bridge.send({ type: 'locate', fragment: 'block-1', navigation: '4:block-1' });
  bridge.window.scrollTo(0, 850);
  bridge.send({ type: 'focus-navigation', navigation: '4:block-1' });
  expect(document.activeElement).toBe(target);
  expect(bridge.window.scrollY).toBe(850);
  document.activeElement = body;
  bridge.send({ type: 'focus-navigation', navigation: '4:block-1' });
  expect(document.activeElement).toBe(body);
});

it('starts keyboard navigation at the restored block without recording a fragment jump', () => {
  const bridge = bridgeFixture();
  const body = {};
  const document = Object.assign(bridge.document, { body, activeElement: body, hasFocus: () => true });
  const target = Object.assign(bridge.elements[1], {
    hasAttribute: () => true,
    focus: () => { document.activeElement = target; },
  });
  const navigation = '1:';
  bridge.send({ type: 'init', settings: { ...bridge.settings, selected: null, navigation, scroll: 1850, focusRestoredPosition: true } });
  bridge.send({ type: 'focus-navigation', navigation });
  expect(document.activeElement).toBe(target);
  expect(bridge.located).toEqual([]);
  expect(bridge.elements.every(element => !element.dataset.selected)).toBe(true);
  bridge.send({ type: 'capture-position', request: 'retire-restore' });
  expect(bridge.messages.at(-1)).toMatchObject({ type: 'captured-position', request: 'retire-restore',
    position: { scroll: 1850, appliedNavigation: null } });
});

it('captures an executed fragment navigation together with the subsequent manual reading position', () => {
  const bridge = bridgeFixture(); bridge.send({ type: 'init', settings: bridge.settings });
  bridge.send({ type: 'locate', fragment: 'block-0', navigation: '1:block-0' });
  bridge.window.scrollTo(0, 850);
  bridge.send({ type: 'capture-position', request: 'retire-1' });
  expect(bridge.messages.at(-1)).toMatchObject({ type: 'captured-position', request: 'retire-1',
    position: { scroll: 850, appliedNavigation: '1:block-0' } });
});

it('an accepted preview-click acknowledgement highlights without relocating and makes its later echo idempotent', () => {
  const bridge = bridgeFixture(); bridge.send({ type: 'init', settings: bridge.settings });
  bridge.send({ type: 'select', id: 'node-2', locate: false });
  expect(bridge.elements[2].dataset.selected).toBe('true');
  expect(bridge.window.scrollY).toBe(850); expect(bridge.located).toEqual([]);
  bridge.send({ type: 'select', id: 'node-2' });
  expect(bridge.window.scrollY).toBe(850); expect(bridge.located).toEqual([]);
  bridge.send({ type: 'locate-selection', id: 'node-2' });
  expect(bridge.window.scrollY).toBe(3350); expect(bridge.located).toEqual(['node-2']);
});

it('explicit source-location requests can locate an unchanged selection without weakening automatic deduplication', () => {
  const bridge = bridgeFixture(); bridge.send({ type: 'init', settings: bridge.settings });
  bridge.send({ type: 'locate-selection', id: 'node-0' }); expect(bridge.window.scrollY).toBe(0);
  bridge.window.scrollTo(0, 850); bridge.send({ type: 'select', id: 'node-0' }); expect(bridge.window.scrollY).toBe(850);
  bridge.send({ type: 'locate-selection', id: 'node-0' }); expect(bridge.window.scrollY).toBe(0);
  expect(bridge.located).toEqual(['node-0', 'node-0']);
});

it('explicit source-location requests before initialization are discarded, never replayed after load', () => {
  const bridge = bridgeFixture('loading');
  bridge.send({ type: 'locate-selection', id: 'node-0' }); bridge.send({ type: 'init', settings: bridge.settings });
  bridge.send({ type: 'locate-selection', id: 'node-0' }); bridge.load();
  expect(bridge.window.scrollY).toBe(850); expect(bridge.located).toEqual([]);
});
it('allows only mapped node ids and sanitized book links, never edit messages', () => {
  expect(read({ type: 'select', channel: document.channel, id: 'node-3' })?.type).toBe('select');
  expect(read({ type: 'navigate', channel: document.channel, href: 'next.xhtml#top' })?.type).toBe('navigate');
  for (const data of [null, 'not an event', { type: 'select', id: 'node-4' }, { type: 'navigate', href: 'https://example.com' },
    { type: 'navigate', href: 'javascript:alert(1)' }, { type: 'edit', source: 'overwrite' }, { type: 'locate-selection', id: 'node-3' }, { type: 'select', id: 'node-3', navigation: 12 }]) {
    expect(read(typeof data === 'object' && data ? { ...data, channel: document.channel } : data)).toBeNull();
  }
});
it('accepts an optional positive integer focus request on a current book link', () => {
  const jump = { type: 'navigate', channel: document.channel, href: 'next.xhtml#top' };
  expect(read({ ...jump, focusRequest: 1 })?.type).toBe('navigate');
  expect(read({ ...jump, channel: 'old-load', focusRequest: 1 })).toBeNull();
  for (const focusRequest of [0, -1, 0.5, '1', null, Number.MAX_SAFE_INTEGER + 1]) {
    expect(read({ ...jump, focusRequest })).toBeNull();
  }
});
it.each([-1, 10_000_001, 0.5, Infinity, NaN, '850', undefined])('rejects invalid scroll data: %s', scroll => {
  expect(read({ ...position, scroll })).toBeNull();
});
it('rejects corrupt reading anchors rather than using them for display recovery', () => {
  for (const anchor of [undefined, {}, { ...position.anchor, index: -1 }, { ...position.anchor, index: 3 },
    { ...position.anchor, fraction: Infinity }, { ...position.anchor, block: null }, { ...position.anchor, next: 5 }]) {
    expect(read({ ...position, anchor })).toBeNull();
  }
  expect(read({ ...position, anchor: null })?.type).toBe('position');
});
it('serializes an independently executable bridge with no module-closure dependencies', () => {
  const messages: unknown[] = [], handlers = new Map<string, unknown>();
  const window = { parent: { postMessage: (data: unknown, origin: string) => messages.push({ data, origin }) },
    addEventListener: (name: string, handler: unknown) => handlers.set(name, handler) };
  const script = previewBridgeScript('test-channel', 'https://editor.example');
  expect(script).not.toContain('</script');
  runInNewContext(script, { window, document: { addEventListener: window.addEventListener } });
  expect(messages).toEqual([{ data: { type: 'ready', channel: 'test-channel' }, origin: 'https://editor.example' }]);
  expect([...handlers.keys()]).toEqual(['message', 'click', 'keydown', 'pointerdown', 'focusin', 'blur', 'scroll', 'load']);
});
