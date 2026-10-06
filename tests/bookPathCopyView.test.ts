import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import BookPathCopy from '../src/components/BookPathCopy';

it('renders only an explicit real-path action without requesting browser APIs during render', () => {
  const html = renderToStaticMarkup(createElement(BookPathCopy, { path: '\uFEFFnames.css', disabled: false }));
  expect(html).toContain('复制当前书内实际路径'); expect(html).toContain('aria-busy="false"');
  expect(html).not.toContain('已复制'); expect(html).not.toContain('disabled'); expect(html).not.toContain('<textarea');
});

it('has no clickable path action when the caller is paused or no actual path is known', () => {
  for (const props of [{ path: 'OPS/one.xhtml', disabled: true }, { path: '', disabled: false }]) {
    expect(renderToStaticMarkup(createElement(BookPathCopy, props))).toContain('disabled=""');
  }
});

it('never calls the caller composition guard during rendering', () => {
  const isPaused = vi.fn(() => { throw new Error('Event-only composition guard'); });
  expect(renderToStaticMarkup(createElement(BookPathCopy, { path: 'OPS/one.xhtml', disabled: false, isPaused }))).toContain('复制当前书内实际路径');
  expect(isPaused).not.toHaveBeenCalled();
});
