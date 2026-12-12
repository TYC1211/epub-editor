import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { previewBridgeScript, type PreviewSettings } from '../src/core/previewBridge';

type Listener = (event?: unknown) => void;

function fixture(deferred = true, failure = '') {
  const stages: string[] = [], messages: unknown[] = [];
  const windowHandlers = new Map<string, Listener>(), documentHandlers = new Map<string, Listener>();
  const fragment = {}, body = { id: 'book-body', lang: 'zh-CN', className: 'book-class', style: 'color:green',
    get offsetWidth() { stages.push('layout'); if (failure === 'layout') throw new Error('controlled layout failure'); return 600; } };
  const template = { content: fragment, replaceWith(content: unknown) {
    expect(content).toBe(fragment); stages.push('batch'); if (failure === 'batch') throw new Error('controlled batch failure');
  } };
  const parent = { postMessage(message: unknown) { stages.push('message'); messages.push(message); } };
  const window = { parent, scrollY: 0, innerHeight: 600,
    addEventListener(name: string, handler: Listener) { windowHandlers.set(name, handler); },
    scrollTo(_x: number, y: number) { window.scrollY = y; }, requestAnimationFrame: () => 1 };
  const document = { body, readyState: 'loading', documentElement: { style: { zoom: '' }, dataset: {} },
    addEventListener(name: string, handler: Listener) { documentHandlers.set(name, handler); },
    querySelector: (selector: string) => {
      expect(selector).toBe('body > template[data-preview-content]'); return failure === 'missing' ? null : template;
    }, querySelectorAll: () => [], getElementById: () => null };
  const run = () => runInNewContext(previewBridgeScript('current-load', 'https://editor.example', deferred), { window, document });
  const send = (command: object) => windowHandlers.get('message')!({ source: parent, origin: 'https://editor.example', data: { channel: 'current-load', ...command } });
  return { stages, messages, body, window, document, windowHandlers, documentHandlers, run, send };
}

it('connects the complete inert fragment once before layout and readiness without replacing the original body or attributes', () => {
  const bridge = fixture(); bridge.run();
  expect(bridge.stages).toEqual(['batch', 'layout', 'message']);
  expect(bridge.messages).toEqual([{ type: 'ready', channel: 'current-load' }]);
  expect(bridge.document.body).toBe(bridge.body);
  expect(bridge.body).toMatchObject({ id: 'book-body', lang: 'zh-CN', className: 'book-class', style: 'color:green' });
  expect([...bridge.windowHandlers.keys()]).toEqual(expect.arrayContaining(['message', 'scroll', 'load']));
  expect([...bridge.documentHandlers.keys()]).toEqual(expect.arrayContaining(['click', 'keydown']));

  const settings: PreviewSettings = { selected: null, scroll: 850, anchor: null, zoom: 125, navigation: '0:', appliedNavigation: null };
  const { dataset, style } = bridge.document.documentElement;
  bridge.send({ type: 'init', settings });
  expect(bridge.messages).toHaveLength(1);
  expect(dataset).not.toHaveProperty('previewReady');
  expect(style.zoom).toBe('');
  expect(bridge.window.scrollY).toBe(0);

  bridge.document.readyState = 'complete';
  const load = bridge.windowHandlers.get('load')!;
  load();
  expect(dataset).toHaveProperty('previewReady', 'true');
  expect(bridge.window.scrollY).toBe(850);
  expect(style.zoom).toBe('125%');
  expect(bridge.messages[1]).toEqual({ type: 'position', channel: 'current-load', scroll: 850, anchor: null });

  bridge.send({ type: 'init', settings: { ...settings, scroll: 0, zoom: 100 } });
  load();
  expect(bridge.window.scrollY).toBe(850);
  expect(style.zoom).toBe('125%');
  expect(bridge.messages).toHaveLength(2);
  expect(bridge.stages).toEqual(['batch', 'layout', 'message', 'message']);
});

it('keeps the independent raw bridge mode without template or extra layout dependencies', () => {
  const bridge = fixture(false, 'missing'); bridge.run(); expect(bridge.stages).toEqual(['message']);
  expect(bridge.messages).toEqual([{ type: 'ready', channel: 'current-load' }]);
});

it.each(['missing', 'batch', 'layout'])('fails before any readiness message instead of publishing a partial deferred body: %s', failure => {
  const bridge = fixture(true, failure);
  expect(bridge.run).toThrow(failure === 'missing' ? '预览正文未完成准备' : `controlled ${failure} failure`);
  expect(bridge.messages).toEqual([]);
});
