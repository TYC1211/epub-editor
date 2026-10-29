import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { previewBridgeScript, readCapturedPreviewPosition, readPreviewEvent, type PreviewDocument, type PreviewSettings } from '../src/core/previewBridge';

const target = {} as Window;
const document: PreviewDocument = { html: '', channel: 'old-load', nodes: new Set(), links: new Set() };
const position = { scroll: 420, anchor: { block: { id: 'paragraph', text: '中文😀' }, previous: '前', next: '后', index: 0, count: 1, fraction: 0.25 }, appliedNavigation: null };
const reply = { type: 'captured-position', channel: document.channel, request: 'request-2', position };
const event = (data: unknown) => ({ data, source: target, origin: 'null' });
const read = (data: unknown) => readCapturedPreviewPosition(event(data), target, document, 'request-2');

it('accepts only a valid solicited reading position or an explicit uninitialized null snapshot', () => {
  expect(read(reply)).toEqual(position);
  expect(read({ ...reply, position: null })).toBeNull();
});

it('never interprets a captured position as a normal preview event or source-edit command', () => {
  expect(readPreviewEvent(event(reply), target, document)).toBeNull();
  for (const type of ['position', 'select', 'ready', 'navigate', 'edit']) expect(read({ ...reply, type })).toBeUndefined();
});

it('requires the exact retiring window, opaque origin, channel and nonempty bounded request', () => {
  for (const value of [undefined, {}, { ...reply, channel: 'new-load' }, { ...reply, request: 'request-1' }, { ...reply, request: undefined }]) expect(read(value)).toBeUndefined();
  expect(readCapturedPreviewPosition({ ...event(reply), source: {} as Window }, target, document, 'request-2')).toBeUndefined();
  expect(readCapturedPreviewPosition({ ...event(reply), origin: 'https://example.com' }, target, document, 'request-2')).toBeUndefined();
  expect(readCapturedPreviewPosition(event(reply), null, document, 'request-2')).toBeUndefined();
  for (const request of ['', 'x'.repeat(129)]) expect(readCapturedPreviewPosition(event({ ...reply, request }), target, document, request)).toBeUndefined();
});

it('rejects incomplete, out-of-budget or invalid scroll and reading anchor metadata', () => {
  for (const value of [undefined, {}, { ...position, scroll: -1 }, { ...position, scroll: 1.5 }, { ...position, scroll: 10_000_001 },
    { ...position, anchor: undefined }, { ...position, anchor: { ...position.anchor, count: 0 } },
    { ...position, anchor: { ...position.anchor, fraction: Infinity } },
    { ...position, anchor: { ...position.anchor, block: { id: 'p', text: 'x'.repeat(2_000_001) } } }]) expect(read({ ...reply, position: value })).toBeUndefined();
});

it('accepts a bounded navigation identity only as authenticated capture metadata', () => {
  const captured = { ...position, appliedNavigation: '2:start' };
  expect(read({ ...reply, position: captured })).toEqual(captured);
  expect(readPreviewEvent(event({ ...reply, position: captured }), target, document)).toBeNull();
});

it('rejects missing, non-string or oversized captured navigation identities', () => {
  for (const appliedNavigation of [undefined, 2, {}, 'x'.repeat(8193)])
    expect(read({ ...reply, position: { ...position, appliedNavigation } })).toBeUndefined();
});

function bridge() {
  const messages: unknown[] = [], handlers = new Map<string, (event: unknown) => void>();
  const parent = { postMessage(message: unknown) { messages.push(message); } };
  const window = { parent, scrollY: 0, innerHeight: 600, addEventListener(name: string, handler: (event: unknown) => void) { handlers.set(name, handler); },
    scrollTo(_x: number, y: number) { window.scrollY = y; } };
  const document = { readyState: 'complete', documentElement: { style: { zoom: '' }, dataset: {} },
    querySelectorAll() { return []; }, getElementById() { return null; }, addEventListener() {} };
  runInNewContext(previewBridgeScript('old-load', 'http://localhost'), { window, document });
  const command = (data: unknown, source: unknown = parent, origin = 'http://localhost') => handlers.get('message')!({ data, source, origin });
  return { messages, command, window, document };
}

it('returns no fabricated position before initialization and ignores unauthenticated or unbounded capture requests', () => {
  const fixture = bridge();
  const command = { type: 'capture-position', channel: 'old-load', request: 'request-2' };
  fixture.command(command);
  expect(fixture.messages).toEqual([{ type: 'ready', channel: 'old-load' }, { ...reply, position: null }]);
  for (const request of ['', 'x'.repeat(129), 2]) fixture.command({ ...command, request });
  fixture.command({ ...command, channel: 'other-load' }); fixture.command(command, {}); fixture.command(command, undefined, 'https://example.com');
  expect(fixture.messages).toHaveLength(2);
});

it('captures the actual current scroll immediately rather than replaying a previously reported value', () => {
  const fixture = bridge();
  const settings: PreviewSettings = { selected: null, scroll: 20, anchor: null, zoom: 100, navigation: '0:', appliedNavigation: null };
  fixture.command({ type: 'init', channel: 'old-load', settings });
  fixture.window.scrollY = 420;
  fixture.command({ type: 'capture-position', channel: 'old-load', request: 'request-2' });
  expect(fixture.messages).toEqual([{ type: 'ready', channel: 'old-load' }, { type: 'position', channel: 'old-load', scroll: 20, anchor: null },
    { ...reply, position: { scroll: 420, anchor: null, appliedNavigation: null } }]);
});
