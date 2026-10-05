import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import ReadingPreview from '../src/components/ReadingPreview';

it('does not create a blank iframe before effect-owned document preparation has produced an authenticated display load', () => {
  const html = renderToStaticMarkup(createElement(ReadingPreview, {
    html: '<!doctype html><html><body><p>仅派生显示😀</p></body></html>', selected: null, onSelect() { throw new Error('No render-time callback'); },
  }));
  expect(html).toBe('');
});
