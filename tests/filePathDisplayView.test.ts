import { expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import BookFileList from '../src/components/BookFileList';
import type { BookProject, ManifestItem } from '../src/core/project';

function metadataBook() {
  const plain: ManifestItem = { id: 'plain', path: 'names.css', mediaType: 'text/css', properties: [] };
  const marked: ManifestItem = { ...plain, id: 'marked', path: '\uFEFFnames.css' };
  const asset: ManifestItem = { ...plain, id: 'image', path: 'Ghost/\u200Bdir/pixel.png', mediaType: 'image/png' };
  const markup: ManifestItem = { ...plain, id: 'markup', path: 'literal/<img onerror="not-code">.css' };
  const book = { filename: 'metadata.epub', title: 'metadata', packagePath: 'OPS/book.opf', navigationPath: '',
    spine: [], manifest: [plain, marked, asset, markup], changes: new Map<string, string>() } as unknown as BookProject;
  Object.defineProperty(book, 'originalEntries', { get() { throw new Error('Display must not read original bytes'); } });
  book.changes.get = () => { throw new Error('Display must not read edited source text'); };
  return book;
}

it('renders flagged raw identities and escaped labels from metadata without book bytes, markup execution or a parent callback', () => {
  const book = metadataBook(), open = vi.fn(), html = renderToStaticMarkup(createElement(BookFileList, { book, activePath: '\uFEFFnames.css', disabled: false, onOpenFile: open }));
  expect(html).toContain('title="\uFEFFnames.css"'); expect(html).toContain('<bdi>\\uFEFFnames.css</bdi>');
  expect(html).toContain('<bdi>names.css</bdi>'); expect(html).toContain('可视路径：Ghost/\\u200Bdir/pixel.png');
  expect(html).toContain('已标示 1 处'); expect(html).toContain('<code dir="ltr">\\uFEFFnames.css</code>');
  expect(html).toContain('&lt;img onerror='); expect(html).not.toContain('<img'); expect(html).not.toContain('已标示 2 处');
  expect(open).not.toHaveBeenCalled(); expect(book.manifest[1].path).toBe('\uFEFFnames.css'); expect(book.changes.size).toBe(0);
});

it('retains disabled controls including the explicit copy action and never shows a stale note for a plain active file', () => {
  const book = metadataBook(), open = vi.fn();
  const paused = renderToStaticMarkup(createElement(BookFileList, { book, activePath: '\uFEFFnames.css', disabled: true, onOpenFile: open }));
  expect(paused).toContain('file-path-note'); expect(paused).toContain('<code dir="ltr">\\uFEFFnames.css</code>');
  expect((paused.match(/disabled=""/g) ?? []).length).toBe(6);
  expect(paused).toContain('aria-label="复制当前书内实际路径" disabled=""');
  const plain = renderToStaticMarkup(createElement(BookFileList, { book, activePath: 'names.css', disabled: false, onOpenFile: open }));
  expect(plain).not.toContain('file-path-note'); expect(plain).toContain('file-path-marker'); expect(open).not.toHaveBeenCalled();
});
