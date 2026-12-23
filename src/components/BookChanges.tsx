import { useMemo, type KeyboardEvent } from 'react';
import { filePathDisplay } from '../core/filePathDisplay';
import type { BookProject } from '../core/project';
import { useTranslation } from '../i18n';

interface Props { book: BookProject; activePath: string; disabled: boolean; onOpenFile: (path: string, trigger?: HTMLButtonElement) => void; onClose: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void }
export default function BookChanges({ book, activePath, disabled, onOpenFile, onClose, onKeyDown }: Props) {
  const { t, locale } = useTranslation();
  const rows = useMemo(() => {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const ordered = [...new Set([...book.spine.map(item => item.path), ...book.manifest.map(item => item.path)])].filter(path => book.changes.has(path));
    return ordered.map(path => {
      const original = book.originalEntries.get(path);
      return { path, before: original ? decoder.decode(original).length : null, after: book.changes.get(path)!.length };
    });
  }, [book.spine, book.manifest, book.originalEntries, book.changes]);
  return <section id="book-changes" className="changes-panel" aria-label={t('修改清单')} onKeyDown={onKeyDown}>
    <div className="check-title"><strong>{t('修改清单 · {0} 个文件', book.changes.size)}</strong>
      <button aria-keyshortcuts="Escape" title={t('修改清单内 Esc')} onClick={onClose}>{t('关闭清单')}</button></div>
    <p>{t('仅列出与原始文件内容不同的文件，字符数按 UTF-16 计数，不等于字数或文件字节数。')}</p>
    {!rows.length && <p>{t('暂无修改。预览缩放、定位与草稿保存不改变书籍内容。')}</p>}
    <ul>{rows.map(({ path, before, after }) => {
      const pathLabel = filePathDisplay(path).path;
      return <li key={path}><button disabled={disabled} onClick={event => onOpenFile(path, event.detail === 0 ? event.currentTarget : undefined)}
        aria-label={t('打开修改文件 {0}', pathLabel)} aria-current={path === activePath || undefined}><bdi dir="ltr">{pathLabel}</bdi></button>
        <span>{t('原始 {0} → 当前 {1} 字符', before?.toLocaleString(locale) ?? t('未知'), after.toLocaleString(locale))}</span></li>;
    })}</ul>
  </section>;
}
