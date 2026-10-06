import { expect, it, vi } from 'vitest';
import { copyBookPath } from '../src/core/bookPathCopy';

it('writes the exact real path once, without trimming, Unicode normalization, URI encoding or visible escape conversion', async () => {
  for (const path of ['\uFEFFnames.css', 'Ghost/\u200Fdir/附注😀.xhtml', 'OPS/e\u0301.css', ' leading .css', '%EF%BB%BFnames.css', '\\uFEFFnames.css']) {
    const writeText = vi.fn(async () => undefined);
    expect(await copyBookPath(path, { writeText })).toBe('copied');
    expect(writeText).toHaveBeenCalledExactlyOnceWith(path);
  }
});

it('preserves the writer method receiver rather than invoking an unbound platform function', async () => {
  const clipboard = { calls: [] as string[], async writeText(path: string) { this.calls.push(path); } };
  expect(await copyBookPath('OPS/one.xhtml', clipboard)).toBe('copied'); expect(clipboard.calls).toEqual(['OPS/one.xhtml']);
});

it('never copies an empty identity or claims success from an absent write API', async () => {
  const writeText = vi.fn(async () => undefined);
  expect(await copyBookPath('', { writeText })).toBe('empty'); expect(writeText).not.toHaveBeenCalled();
  for (const clipboard of [undefined, null, {}]) expect(await copyBookPath('OPS/one.xhtml', clipboard)).toBe('unavailable');
});

it('does not claim a clipboard success while the actual write is unresolved', async () => {
  let complete!: () => void; const gate = new Promise<void>(resolve => { complete = resolve; });
  const finish = vi.fn(); const result = copyBookPath('OPS/one.xhtml', { writeText: () => gate }).then(finish);
  await Promise.resolve(); expect(finish).not.toHaveBeenCalled();
  complete(); await result; expect(finish).toHaveBeenCalledExactlyOnceWith('copied');
});

it('handles denied and synchronous write failures without retrying, reading the clipboard or throwing', async () => {
  for (const writeText of [vi.fn(async () => { throw new Error('denied'); }), vi.fn(() => { throw new Error('sync'); })]) {
    expect(await copyBookPath('OPS/one.xhtml', { writeText })).toBe('failed'); expect(writeText).toHaveBeenCalledTimes(1);
  }
});

it('handles an unavailable platform method getter without escaping the explicit action', async () => {
  expect(await copyBookPath('OPS/one.xhtml', { get writeText(): never { throw new Error('blocked API'); } })).toBe('failed');
});
