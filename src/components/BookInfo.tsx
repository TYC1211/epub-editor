import { useEffect, useMemo, useRef } from 'react';
import type { BookProject } from '../core/project';
import { readBookMetadata } from '../core/bookInfo';
import { useTranslation } from '../i18n';

export default function BookInfo({ book, open, onClose }: { book: BookProject; open: boolean; onClose: () => void }) {
  const { t, diagnostic } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const report = useMemo(() => {
    if (!open) return { metadata: null, error: '' };
    try { return { metadata: readBookMetadata(book), error: '' }; }
    catch (failure) { return { metadata: null, error: failure instanceof Error ? failure.message : '无法读取书籍信息。' }; }
  }, [open, book.originalEntries, book.packagePath]);
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open && dialog.current?.open) dialog.current?.close();
  }, [open]);
  const metadata = report.metadata;
  const row = (label: string, value: string | string[]) => <div><dt>{t(label)}</dt><dd>{Array.isArray(value) ? value.length ? value.map((text, index) => <p key={index}>{text}</p>) : t('未提供') : value || t('未提供')}</dd></div>;
  const count = (type: string) => book.manifest.filter(item => item.mediaType === type).length;
  return <dialog ref={dialog} className="draft-dialog book-info-dialog" aria-labelledby="book-info-title" onCancel={onClose}
    onClose={event => { if (open && !event.currentTarget.open) onClose(); }}>
    <div className="draft-header"><div><h2 id="book-info-title">{t('书籍信息')}</h2><p>{t('只读显示原始 OPF 元数据与当前项目概况，不修改书籍。')}</p></div><button onClick={onClose}>{t('关闭信息')}</button></div>
    {report.error && <p className="draft-alert" role="alert">{diagnostic(report.error)}</p>}
    <dl className="book-info-list">
      {row('文件名', book.filename)}
      {metadata && <>{row('书名', metadata.titles)}{row('作者', metadata.creators)}{row('语言', metadata.languages)}
        {row('主标识符', metadata.primaryIdentifier)}{row('全部标识符', metadata.identifiers)}{row('EPUB 版本', metadata.version)}{row('OPF 修改时间', metadata.modified)}</>}
      {row('包文件', book.packagePath)}{row('导航文件', book.navigationPath)}
      {row('阅读顺序', t('{0} 个条目（{1} 个非主线）', book.spine.length, book.spine.filter(item => !item.linear).length))}
      {row('内容与资源', t('{0} 个 XHTML · {1} 个 CSS · {2} 个图片 · manifest 共 {3} 项', count('application/xhtml+xml'), count('text/css'), book.manifest.filter(item => item.mediaType.startsWith('image/')).length, book.manifest.length))}
      {row('当前修改', t('{0} 个文件；不改变 OPF 修改时间', book.changes.size))}
    </dl>
  </dialog>;
}
