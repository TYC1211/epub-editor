import { useMemo, type KeyboardEvent } from 'react';
import type { BookProject } from '../core/project';

interface Props { book: BookProject; disabled: boolean; onOpenFile: (path: string, trigger?: HTMLButtonElement) => void; onClose: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void }
export default function BookChanges({ book, disabled, onOpenFile, onClose, onKeyDown }: Props) {
  const rows = useMemo(() => {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const ordered = [...new Set([...book.spine.map(item => item.path), ...book.manifest.map(item => item.path)])].filter(path => book.changes.has(path));
    return ordered.map(path => {
      const original = book.originalEntries.get(path);
      return { path, before: original ? decoder.decode(original).length : null, after: book.changes.get(path)!.length };
    });
  }, [book.spine, book.manifest, book.originalEntries, book.changes]);
  return <section id="book-changes" className="changes-panel" aria-label="修改清单" onKeyDown={onKeyDown}>
    <div className="check-title"><strong>修改清单 · {book.changes.size} 个文件</strong>
      <button aria-keyshortcuts="Escape" title="修改清单内 Esc" onClick={onClose}>关闭清单</button></div>
    <p>仅列出与原始文件内容不同的文件，字符数按 UTF-16 计数，不等于字数或文件字节数。</p>
    {!rows.length && <p>暂无修改。预览缩放、定位与草稿保存不改变书籍内容。</p>}
    <ul>{rows.map(({ path, before, after }) => {
      return <li key={path}><button disabled={disabled} onClick={event => onOpenFile(path, event.detail === 0 ? event.currentTarget : undefined)} aria-label={`打开修改文件 ${path}`}>{path}</button>
        <span>原始 {before?.toLocaleString() ?? '未知'} → 当前 {after.toLocaleString()} 字符</span></li>;
    })}</ul>
  </section>;
}
