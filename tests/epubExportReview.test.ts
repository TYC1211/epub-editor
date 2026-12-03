import { afterEach, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import { exportEpub, importEpub, type BookIssue, type BookProject } from '../src/core/epub';
import { chapterOne, createFixture, paths } from './fixtures/book';

afterEach(() => vi.restoreAllMocks());

const warning = { level: 'warning' as const, path: paths.one, message: '外部样式不会在预览中加载，导出保留原链接。' };
const blocking = { level: 'error' as const, path: paths.one, message: '链接目标 id 不存在：two.xhtml#missing-anchor' };

function observe(book: BookProject) {
  return {
    reads: vi.spyOn(book.originalEntries, 'get'),
    files: vi.spyOn(JSZip.prototype, 'file'),
    generates: vi.spyOn(JSZip.prototype, 'generateAsync'),
  };
}

function expectSingleCheck(reads: ReturnType<typeof observe>['reads']) {
  for (const path of [paths.one, paths.two, paths.nav, paths.css, paths.importedCss]) {
    expect(reads.mock.calls.filter(([readPath]) => readPath === path)).toHaveLength(1);
  }
}

for (const withWarning of [false, true]) {
  it(`reviews one complete check synchronously and exports original bytes after acceptance (${withWarning ? 'warnings' : 'clean'})`, async () => {
    const source = withWarning ? chapterOne.replace('href="../Styles/book.css"', 'href="https://example.com/book.css"') : chapterOne;
    const book = await importEpub(await createFixture({ [paths.one]: source }), 'review.epub');
    const { reads, generates } = observe(book);
    const review = vi.fn((issues: readonly Readonly<BookIssue>[]) => {
      expect(issues).toEqual(withWarning ? [warning] : []);
      return true;
    });
    const exporting = exportEpub(book, review);
    expect(review).toHaveBeenCalledTimes(1);
    const bytes = await exporting;
    expectSingleCheck(reads);
    expect(generates).toHaveBeenCalledTimes(1);
    expect(bytes).toBeInstanceOf(Uint8Array);
    const zip = await JSZip.loadAsync(bytes!);
    expect(Object.keys(zip.files)).toEqual([...book.originalEntries.keys()]);
    for (const [path, original] of book.originalEntries) expect(await zip.file(path)!.async('uint8array')).toEqual(original);
    expect(book.changes.size).toBe(0);
  });
}

it('returns null when warnings are declined, before assembling or generating a ZIP', async () => {
  const source = chapterOne.replace('href="../Styles/book.css"', 'href="https://example.com/book.css"');
  const book = await importEpub(await createFixture({ [paths.one]: source }), 'cancelled.epub');
  const { reads, files, generates } = observe(book);
  const review = vi.fn((issues: readonly Readonly<BookIssue>[]) => { expect(issues).toEqual([warning]); return false; });
  await expect(exportEpub(book, review)).resolves.toBeNull();
  expectSingleCheck(reads);
  expect(review).toHaveBeenCalledTimes(1);
  expect(files).not.toHaveBeenCalled();
  expect(generates).not.toHaveBeenCalled();
  expect(book.changes.size).toBe(0);
});

for (const accepted of [false, true]) {
  it(`retains the original blocking error despite report mutation and review returning ${accepted}`, async () => {
    const source = chapterOne.replace('href="../Styles/book.css"', 'href="https://example.com/book.css"')
      .replace('two.xhtml#second', 'two.xhtml#missing-anchor');
    const book = await importEpub(await createFixture({ [paths.one]: source }), 'blocked.epub');
    const { reads, files, generates } = observe(book);
    let reported: BookIssue[] | undefined;
    const review = vi.fn((issues: readonly Readonly<BookIssue>[]) => {
      reported = issues.map(issue => ({ ...issue }));
      const mutable = issues as BookIssue[];
      for (const issue of mutable) { issue.level = 'warning'; issue.path = 'forged.xhtml'; issue.message = 'forged reason'; }
      mutable.length = 0;
      return accepted;
    });
    await expect(exportEpub(book, review)).rejects.toThrow(`导出被阻止：${paths.one} — ${blocking.message}`);
    expect(reported).toEqual([warning, blocking]);
    expectSingleCheck(reads);
    expect(review).toHaveBeenCalledTimes(1);
    expect(files).not.toHaveBeenCalled();
    expect(generates).not.toHaveBeenCalled();
    expect(book.changes.size).toBe(0);
  });
}

it('keeps the single-argument API typed as bytes and rejects errors without caller review', async () => {
  const source = chapterOne.replace('two.xhtml#second', 'two.xhtml#missing-anchor');
  const book = await importEpub(await createFixture({ [paths.one]: source }), 'direct.epub');
  const { reads, files, generates } = observe(book);
  const exporting: Promise<Uint8Array> = exportEpub(book);
  await expect(exporting).rejects.toThrow(`导出被阻止：${paths.one} — ${blocking.message}`);
  expectSingleCheck(reads);
  expect(files).not.toHaveBeenCalled();
  expect(generates).not.toHaveBeenCalled();
});

it('propagates a synchronous review failure without packaging or generating a ZIP', async () => {
  const book = await importEpub(await createFixture(), 'review-failure.epub');
  const { reads, files, generates } = observe(book);
  const failure = new Error('review failed');
  await expect(exportEpub(book, () => { throw failure; })).rejects.toBe(failure);
  expectSingleCheck(reads);
  expect(files).not.toHaveBeenCalled();
  expect(generates).not.toHaveBeenCalled();
});
