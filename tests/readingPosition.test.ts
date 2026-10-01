import { expect, it } from 'vitest';
import { resolveReadingAnchor, type ReadingAnchor } from '../src/core/readingPosition';
const anchor: ReadingAnchor = { block: { id: '', text: '当前' }, index: 1, count: 3,
  previous: '前', next: '后', fraction: .2 };
const blocks = (...texts: string[]) => texts.map(text => ({ id: '', text }));
it('finds unchanged text after preceding blocks are inserted', () => {
  expect(resolveReadingAnchor(anchor, blocks('新增', '前', '当前', '后'))).toBe(2);
});
it('uses explicit ids even if the text or heading changes', () => {
  expect(resolveReadingAnchor({ ...anchor, block: { id: 'stable', text: '旧' } }, [{ id: 'stable', text: '新' }])).toBe(0);
});
it('disambiguates repeated paragraphs with surrounding content', () => {
  expect(resolveReadingAnchor(anchor, blocks('当前', '前', '当前', '后'))).toBe(2);
});
it('falls back for deleted or ambiguous blocks rather than guessing a different paragraph', () => {
  expect(resolveReadingAnchor(anchor, blocks('前', '后'))).toBeNull();
  expect(resolveReadingAnchor(anchor, blocks('当前', '当前', '当前', '当前'))).toBeNull();
});
