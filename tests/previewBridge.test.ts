import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { previewBridgeScript, readPreviewEvent, type PreviewDocument } from '../src/core/previewBridge';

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
it('allows only mapped node ids and sanitized book links, never edit messages', () => {
  expect(read({ type: 'select', channel: document.channel, id: 'node-3' })?.type).toBe('select');
  expect(read({ type: 'navigate', channel: document.channel, href: 'next.xhtml#top' })?.type).toBe('navigate');
  for (const data of [null, 'not an event', { type: 'select', id: 'node-4' }, { type: 'navigate', href: 'https://example.com' },
    { type: 'navigate', href: 'javascript:alert(1)' }, { type: 'edit', source: 'overwrite' }, { type: 'select', id: 'node-3', navigation: 12 }]) {
    expect(read(typeof data === 'object' && data ? { ...data, channel: document.channel } : data)).toBeNull();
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
  expect([...handlers.keys()]).toEqual(['message', 'click', 'scroll', 'load']);
});
