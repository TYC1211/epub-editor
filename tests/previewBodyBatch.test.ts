import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { previewBridgeScript, type PreviewSettings } from '../src/core/previewBridge';

function fixture(deferred = true, failure = '') {
  const stages: string[] = [], messages: unknown[] = [], handlers = new Map<string, (event?: unknown) => void>();
  const fragment = {}, body = { id: 'book-body', lang: 'zh-CN', className: 'book-class', style: 'color:green',
    get offsetWidth() { stages.push('layout'); if (failure === 'layout') throw new Error('controlled layout failure'); return 600; } };
  const template = { content: fragment, replaceWith(content: unknown) {
    expect(content).toBe(fragment); stages.push('batch'); if (failure === 'batch') throw new Error('controlled batch failure');
  } };
  const parent = { postMessage(message: unknown) { stages.push('message'); messages.push(message); } };
  const window = { parent, scrollY: 0, innerHeight: 600,
    addEventListener(name: string, handler: (event?: unknown) => void) { handlers.set(name, handler); },
    scrollTo(_x: number, y: number) { window.scrollY = y; }, requestAnimationFrame: () => 1 };
  const document = { body, readyState: 'loading', documentElement: { style: { zoom: '' }, dataset: {} },
    addEventListener: window.addEventListener, querySelector: (selector: string) => {
      expect(selector).toBe('body > template[data-preview-content]'); return failure === 'missing' ? null : template;
    }, querySelectorAll: () => [], getElementById: () => null };
  const run = () => runInNewContext(previewBridgeScript('current-load', 'https://editor.example', deferred), { window, document });
  const send = (command: object) => handlers.get('message')!({ source: parent, origin: 'https://editor.example', data: { channel: 'current-load', ...command } });
  return { stages, messages, body, window, document, handlers, run, send };
}

it('connects the complete inert fragment once before layout and readiness without replacing the original body or attributes', () => {
  const bridge = fixture(); bridge.run();
  expect(bridge.stages).toEqual(['batch', 'layout', 'message']);
  expect(bridge.messages).toEqual([{ type: 'ready', channel: 'current-load' }]);
  expect(bridge.body).toMatchObject({ id: 'book-body', lang: 'zh-CN', className: 'book-class', style: 'color:green' });
  expect([...bridge.handlers.keys()]).toEqual(['message', 'click', 'keydown', 'scroll', 'load']);
  const settings: PreviewSettings = { selected: null, scroll: 850, anchor: null, zoom: 125, navigation: '0:', appliedNavigation: null };
  bridge.send({ type: 'init', settings }); expect(bridge.messages).toHaveLength(1);
  bridge.document.readyState = 'complete'; bridge.handlers.get('load')!();
  expect(bridge.window.scrollY).toBe(850); expect(bridge.document.documentElement.style.zoom).toBe('125%');
  expect(bridge.messages[1]).toEqual({ type: 'position', channel: 'current-load', scroll: 850, anchor: null });
  bridge.send({ type: 'init', settings: { ...settings, scroll: 0 } }); bridge.handlers.get('load')!();
  expect(bridge.window.scrollY).toBe(850); expect(bridge.stages.filter(stage => stage === 'batch')).toHaveLength(1);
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
