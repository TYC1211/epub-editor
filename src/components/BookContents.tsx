import { useEffect, useRef } from 'react';
import type { TocEntry, TocReport } from '../core/navigation';
import type { BookReference } from '../core/paths';

interface Props { report: TocReport; activePath: string; disabled: boolean; onNavigate: (target: BookReference) => void }
export default function BookContents({ report, activePath, disabled, onNavigate }: Props) {
  function item(entry: TocEntry) {
    const label = entry.target ? <button disabled={disabled} className={entry.target.path === activePath ? 'current' : ''}
      title={`${entry.target.path}${entry.target.fragment === undefined ? '' : '#' + entry.target.fragment}`}
      onClick={() => onNavigate(entry.target!)}>{entry.label}</button> : <span title={entry.issue || undefined}>{entry.label}{entry.issue && <small>（链接不可用）</small>}</span>;
    return <li key={entry.key}>{entry.children.length ? <details open><summary>{label}</summary><ol>{entry.children.map(item)}</ol></details> : label}</li>;
  }
  return <nav className="contents-tree" aria-label="书籍目录">
    {report.error && <p className="contents-warning" role="status">{report.error}</p>}
    {!!report.entries.length && <ol>{report.entries.map(item)}</ol>}
    {report.truncated && <p className="contents-warning">目录超过 500 项或 16 层，已限制显示。原文件仍保留完整内容。</p>}
  </nav>;
}

export function ContentsDialog({ open, onClose, ...props }: Props & { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open && dialog.current?.open) dialog.current?.close();
  }, [open]);
  return <dialog ref={dialog} className="draft-dialog contents-dialog" aria-labelledby="contents-title" onCancel={onClose}
    onClose={event => { if (open && !event.currentTarget.open) onClose(); }}>
    <div className="draft-header"><div><h2 id="contents-title">书籍目录</h2><p>目录与阅读顺序分别保留；点击条目定位章节。</p></div><button onClick={onClose}>关闭目录</button></div>
    <BookContents {...props} />
  </dialog>;
}
