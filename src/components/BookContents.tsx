import { useEffect, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { TOC_PAGE_SIZE, type TocEntry, type TocReport } from '../core/navigation';
import type { BookReference } from '../core/paths';
import { revealInScrollContainer } from './revealInScrollContainer';

interface Props { report: TocReport; activePath: string; disabled: boolean; canLocate: () => boolean; onNavigate: (target: BookReference) => void }

function revealContentsEntry(button: HTMLButtonElement | null) {
  const tree = button?.closest('nav');
  const viewport = tree?.closest<HTMLElement>('.book-files, .contents-dialog');
  if (!button || !tree || !viewport) return;
  let branch = button.closest('li')?.parentElement?.closest('details');
  while (branch && tree.contains(branch)) {
    branch.open = true;
    branch = branch.parentElement?.closest('details');
  }
  button.focus({ preventScroll: true });
  revealInScrollContainer(viewport, button);
}

export default function BookContents({ report, activePath, disabled, canLocate, onNavigate }: Props) {
  const [requestedPage, setPage] = useState(0);
  const currentEntry = useRef<HTMLButtonElement>(null);
  const pendingReveal = useRef<{ report: TocReport; path: string } | null>(null);
  const currentIndex = report.firstIndexByPath.get(activePath);
  const lastPage = Math.max(0, Math.ceil(report.count / TOC_PAGE_SIZE) - 1);
  const page = Math.min(requestedPage, lastPage);
  if (page !== requestedPage) setPage(page);
  const start = page * TOC_PAGE_SIZE;
  const end = Math.min(start + TOC_PAGE_SIZE, report.count);
  useLayoutEffect(() => {
    const request = pendingReveal.current;
    pendingReveal.current = null;
    if (!disabled && request?.report === report && request.path === activePath && canLocate()) revealContentsEntry(currentEntry.current);
  }, [page, report, activePath, disabled, canLocate]);

  function stepPage(delta: -1 | 1) {
    const next = page + delta;
    if (!disabled && next >= 0 && next <= lastPage) setPage(next);
  }

  function locateCurrent() {
    if (disabled || currentIndex === undefined || !canLocate()) return;
    const destination = Math.floor(currentIndex / TOC_PAGE_SIZE);
    if (destination === page) {
      revealContentsEntry(currentEntry.current);
      return;
    }
    pendingReveal.current = { report, path: activePath };
    setPage(destination);
  }

  function item(entry: TocEntry): ReactElement | null {
    // Keep an earlier ancestor only if part of its subtree falls on this page.
    if (entry.index >= end || entry.subtreeEnd <= start) return null;
    const children = entry.children.map(item).filter(child => child !== null);
    const label = entry.target && entry.index >= start ? <button ref={entry.index === currentIndex ? currentEntry : undefined}
      disabled={disabled} className={entry.target.path === activePath ? 'current' : ''}
      title={`${entry.target.path}${entry.target.fragment === undefined ? '' : '#' + entry.target.fragment}`}
      onClick={() => onNavigate(entry.target!)}>{entry.label}</button> : <span title={entry.issue || undefined}>{entry.label}{entry.issue && <small>（链接不可用）</small>}</span>;
    return <li key={entry.index}>{children.length ? <details open><summary>{label}</summary><ol>{children}</ol></details> : label}</li>;
  }
  return <nav className="contents-tree" aria-label="书籍目录">
    {report.error && <p className="contents-warning" role="status">{report.error}</p>}
    {report.count > 0 && <div className="contents-pages" role="group" aria-label="书籍目录操作">
      {lastPage > 0 && <>
        <span role="status">第 {start + 1}–{end} 项，共 {report.count} 项</span>
        <button disabled={disabled} aria-disabled={page === 0} tabIndex={page === 0 ? -1 : undefined} onClick={() => stepPage(-1)}>上一页</button>
        <button disabled={disabled} aria-disabled={page === lastPage} tabIndex={page === lastPage ? -1 : undefined} onClick={() => stepPage(1)}>下一页</button>
      </>}
      <button disabled={disabled || currentIndex === undefined} title={currentIndex === undefined ? '当前章节不在书籍目录中' : undefined}
        onClick={locateCurrent}>定位当前章节</button>
    </div>}
    {!!report.entries.length && <ol key={page}>{report.entries.map(item)}</ol>}
    {report.depthLimited && <p className="contents-warning">目录嵌套过深，已略过更深的条目。可从阅读顺序打开章节。</p>}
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
