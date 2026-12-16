import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactElement } from 'react';
import { filterNavigation, navigationFilterKey, TOC_PAGE_SIZE, type TocEntry, type TocReport } from '../core/navigation';
import type { BookReference } from '../core/paths';
import { isUnmodifiedEscape, isUnmodifiedKey } from '../core/shortcuts';
import { revealInScrollContainer } from './revealInScrollContainer';
import { useTranslation } from '../i18n';

interface Props { report: TocReport; activePath: string; disabled: boolean; canLocate: () => boolean;
  onFilterComposition: (id: string, active: boolean) => void; navigationError?: string;
  onNavigate: (target: BookReference, onReadFailure?: (message: string) => void) => void }

type ContentsReveal = {
  report: TocReport;
  path: string;
  page: number;
  target: 'currentChapter' | 'firstEntry';
};
const contentsKeyboardControls = 'button:enabled, details > summary';
const targetStatusLabels = { unregistered: '未在 manifest 登记', missing: '目标文件不存在',
  'missing-href': '缺少 href', 'invalid-reference': '路径或编码无效', 'xml-base': '使用 xml:base' };

function revealContentsControl(control: HTMLElement | null): boolean {
  const tree = control?.closest('nav');
  const viewport = tree?.closest<HTMLElement>('.book-files, .contents-dialog');
  if (!control || !tree || !viewport) return false;
  let branch = control.closest('li')?.parentElement?.closest('details');
  while (branch && tree.contains(branch)) {
    branch.open = true;
    branch = branch.parentElement?.closest('details');
  }
  control.focus({ preventScroll: true });
  if (control.ownerDocument.activeElement !== control) return false;
  revealInScrollContainer(viewport, control);
  return true;
}

function handleGroupKey(list: HTMLOListElement, target: HTMLElement, key: 'ArrowLeft' | 'ArrowRight'): boolean {
  const group = target.closest('details');
  if (!group || !list.contains(group)) return false;
  const isHeading = target.matches('details > summary');
  const open = key === 'ArrowRight';
  if (isHeading && group.open !== open) {
    group.open = open;
    return true;
  }
  if (open) return false;
  const parentGroup = isHeading ? group.parentElement?.closest('details') : group;
  return !!parentGroup && list.contains(parentGroup) &&
    revealContentsControl(parentGroup.querySelector<HTMLElement>(':scope > summary'));
}

export default function BookContents({ report: originalReport, activePath, disabled, canLocate, onFilterComposition, onNavigate, navigationError }: Props) {
  const { t, diagnostic } = useTranslation();
  const fallbackLabel = t('未命名目录项');
  const id = useId();
  const filterInput = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const filterComposing = useRef(false);
  const [inFilterComposition, setFilterComposition] = useState(false);
  const [filterValue, setFilterValue] = useState('');
  const [view, setView] = useState({ needle: '', page: 0 });
  const { needle } = view;
  const report = useMemo(() => filterNavigation(originalReport, needle, fallbackLabel), [originalReport, needle, fallbackLabel]);
  const groupOpenState = useMemo(() => new WeakMap<TocEntry, boolean>(), [report]);
  const actionsDisabled = disabled || inFilterComposition;
  const currentEntry = useRef<HTMLButtonElement>(null);
  const pendingReveal = useRef<ContentsReveal | null>(null);
  const currentIndex = report.firstIndexByPath.get(activePath);
  const locateIndex = currentIndex ?? originalReport.firstIndexByPath.get(activePath);
  const clearToLocate = currentIndex === undefined && locateIndex !== undefined;
  const lastPage = Math.max(0, Math.ceil(report.count / TOC_PAGE_SIZE) - 1);
  const page = Math.min(view.page, lastPage);
  if (page !== view.page) setView({ needle, page });
  const start = page * TOC_PAGE_SIZE;
  const end = Math.min(start + TOC_PAGE_SIZE, report.count);
  const hasPageGroups = report.entries.some(entry =>
    entry.children.length > 0 && entry.children[0].index < end && entry.subtreeEnd > start);
  const pageCurrentIndex = currentIndex !== undefined && currentIndex >= start && currentIndex < end ? currentIndex : undefined;
  const currentChapterPage = currentIndex !== undefined && pageCurrentIndex === undefined
    ? Math.floor(currentIndex / TOC_PAGE_SIZE) + 1 : undefined;
  const currentPageHintId = currentChapterPage === undefined ? undefined : `${id}-current-page`;
  useEffect(() => () => onFilterComposition(id, false), [id, onFilterComposition]);
  useLayoutEffect(() => {
    const request = pendingReveal.current;
    pendingReveal.current = null;
    if (actionsDisabled || filterComposing.current || request?.report !== report ||
      request.path !== activePath || request.page !== page || !canLocate()) return;
    const control = request.target === 'currentChapter'
      ? currentEntry.current
      : list.current?.querySelector<HTMLButtonElement>('button:enabled') ?? filterInput.current;
    revealContentsControl(control);
  }, [page, report, activePath, actionsDisabled, canLocate]);

  function updateQuery(value: string) {
    pendingReveal.current = null;
    const nextNeedle = navigationFilterKey(value);
    setView(current => current.needle === nextNeedle ? current : { needle: nextNeedle, page: 0 });
  }

  function clearFilter() {
    if (disabled || filterComposing.current || !canLocate()) return;
    pendingReveal.current = null;
    setFilterValue('');
    setView({ needle: '', page: 0 });
    filterInput.current?.focus({ preventScroll: true });
  }

  function handleFilterKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (filterComposing.current) return;
    const { key, currentTarget, nativeEvent } = event;
    if (filterValue && isUnmodifiedEscape(nativeEvent)) {
      event.preventDefault();
      clearFilter();
      return;
    }
    if ((key !== 'ArrowDown' && key !== 'PageUp' && key !== 'PageDown') ||
      !isUnmodifiedKey(nativeEvent, key) || actionsDisabled ||
      currentTarget !== currentTarget.ownerDocument.activeElement || !canLocate()) return;
    const entry = list.current?.querySelector<HTMLButtonElement>('button:enabled') ?? null;
    if (key === 'ArrowDown') {
      if (revealContentsControl(entry)) event.preventDefault();
      return;
    }
    if (!entry && stepPage(key === 'PageUp' ? -1 : 1, true)) event.preventDefault();
  }

  function handleListKeyDown(event: ReactKeyboardEvent<HTMLOListElement>) {
    const { key, currentTarget, target } = event;
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(key) ||
      !isUnmodifiedKey(event.nativeEvent, key) ||
      actionsDisabled || filterComposing.current || !(target instanceof HTMLElement) ||
      target !== currentTarget.ownerDocument.activeElement || !target.matches(contentsKeyboardControls) ||
      target.closest('details:not([open]) > ol') || !canLocate()) return;
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      if (handleGroupKey(currentTarget, target, key)) event.preventDefault();
      return;
    }
    if (key === 'PageUp' || key === 'PageDown') {
      if (stepPage(key === 'PageUp' ? -1 : 1, true)) event.preventDefault();
      return;
    }
    const controls = [...currentTarget.querySelectorAll<HTMLElement>(contentsKeyboardControls)]
      .filter(control => !control.closest('details:not([open]) > ol'));
    const index = controls.indexOf(target);
    if (index < 0) return;
    let candidates: HTMLElement[];
    switch (key) {
      case 'ArrowUp': candidates = controls.slice(0, index).reverse(); break;
      case 'ArrowDown': candidates = controls.slice(index + 1); break;
      case 'Home': candidates = controls; break;
      default: candidates = controls.reverse();
    }
    const entry = candidates.find(control => control instanceof HTMLButtonElement);
    if (revealContentsControl(entry ?? (key === 'ArrowUp' ? filterInput.current : null))) event.preventDefault();
  }

  function stepPage(delta: -1 | 1, focusFirstEntry = false): boolean {
    return changePage(page + delta, focusFirstEntry);
  }

  function changePage(next: number, focusFirstEntry = false): boolean {
    if (actionsDisabled || filterComposing.current || next === page || next < 0 || next > lastPage) return false;
    pendingReveal.current = focusFirstEntry ? { report, path: activePath, page: next, target: 'firstEntry' } : null;
    setView({ needle, page: next });
    return true;
  }

  function locateCurrent() {
    if (actionsDisabled || filterComposing.current || locateIndex === undefined || !canLocate()) return;
    const destination = Math.floor(locateIndex / TOC_PAGE_SIZE);
    if (!clearToLocate && destination === page) {
      pendingReveal.current = null;
      revealContentsControl(currentEntry.current);
      return;
    }
    pendingReveal.current = {
      report: clearToLocate ? originalReport : report,
      path: activePath,
      page: destination,
      target: 'currentChapter',
    };
    if (clearToLocate) setFilterValue('');
    setView({ needle: clearToLocate ? '' : needle, page: destination });
  }

  function setPageGroups(button: HTMLButtonElement, open: boolean) {
    if (actionsDisabled || filterComposing.current || !canLocate()) return;
    button.focus({ preventScroll: true });
    list.current?.querySelectorAll('details').forEach(group => { group.open = open; });
  }

  function restoreGroup(entry: TocEntry, details: HTMLDetailsElement | null) {
    if (!details) return;
    details.open = groupOpenState.get(entry) ?? true;
    // Save the native disclosure state before the page unmounts.
    return () => { groupOpenState.set(entry, details.open); };
  }

  function item(entry: TocEntry): ReactElement | null {
    // Keep an earlier ancestor only if part of its subtree falls on this page.
    if (entry.index >= end || entry.subtreeEnd <= start) return null;
    const children = entry.children.map(item).filter(child => child !== null);
    const isCurrent = entry.index === pageCurrentIndex;
    const entryLabel = entry.labelFallback ? fallbackLabel : entry.label;
    const label = entry.target && !entry.contextOnly && entry.index >= start ? <button ref={isCurrent ? currentEntry : undefined}
      disabled={actionsDisabled} className={isCurrent ? 'current' : ''} aria-current={isCurrent ? 'page' : undefined}
      title={`${entry.target.path}${entry.target.fragment === undefined ? '' : '#' + entry.target.fragment}`}
      onClick={() => { if (!filterComposing.current) onNavigate(entry.target!); }}>{entryLabel}</button> : <span title={entry.issue ? diagnostic(entry.issue) : undefined}>{entryLabel}{entry.issue && <small>{t('（{0}）', t(entry.targetStatus ? targetStatusLabels[entry.targetStatus] : '链接不可用'))}</small>}</span>;
    if (!children.length) return <li key={entry.index}>{label}</li>;
    // A context-only heading shares its index with its first matching descendant.
    const firstDescendantIndex = entry.index + (entry.contextOnly ? 0 : 1);
    const containsCurrent = pageCurrentIndex !== undefined &&
      pageCurrentIndex >= firstDescendantIndex && pageCurrentIndex < entry.subtreeEnd;
    return <li key={entry.index}><details ref={details => restoreGroup(entry, details)}>
      <summary>{label}{containsCurrent && <small className="contents-current-group">{t('含当前章节')}</small>}</summary><ol>{children}</ol>
    </details></li>;
  }
  return <nav className="contents-tree" aria-label={t('书籍目录')}>
    {navigationError && <p className="contents-warning" role="alert">{diagnostic(navigationError)}</p>}
    {report.error && <p className="contents-warning" role="status">{diagnostic(report.error)}</p>}
    {originalReport.count > 0 && <div className="contents-filter">
      <input ref={filterInput} aria-label={t('筛选书籍目录标题')} aria-keyshortcuts="ArrowDown" placeholder={t('筛选目录标题')} value={filterValue} disabled={disabled}
        onChange={event => {
          const value = event.currentTarget.value;
          setFilterValue(value);
          if (!filterComposing.current) updateQuery(value);
        }}
        onKeyDown={handleFilterKeyDown}
        onCompositionStart={() => {
          filterComposing.current = true;
          pendingReveal.current = null;
          setFilterComposition(true);
          onFilterComposition(id, true);
        }}
        onCompositionEnd={event => {
          filterComposing.current = false;
          setFilterValue(event.currentTarget.value);
          updateQuery(event.currentTarget.value);
          setFilterComposition(false);
          onFilterComposition(id, false);
        }} />
      <button aria-label={t('清空书籍目录筛选')} disabled={actionsDisabled || !filterValue} onClick={clearFilter}>{t('清空')}</button>
    </div>}
    {needle && originalReport.count > 0 && <p className="contents-filter-count" role="status">{t('{0} / {1} 个目录项', report.count, originalReport.count)}</p>}
    {needle && originalReport.count > 0 && report.count === 0 && <p className="contents-warning">{t('没有匹配的目录项。')}</p>}
    {originalReport.count > 0 && <div className="contents-pages" role="group" aria-label={t('书籍目录操作')}>
      {lastPage > 0 && <>
        <span role="status">{t('第 {0}–{1} 项，共 {2} 项', start + 1, end, report.count)}</span>
        <button disabled={actionsDisabled} aria-disabled={page === 0} tabIndex={page === 0 ? -1 : undefined} onClick={() => stepPage(-1)}>{t('上一页')}</button>
        <button disabled={actionsDisabled} aria-disabled={page === lastPage} tabIndex={page === lastPage ? -1 : undefined} onClick={() => stepPage(1)}>{t('下一页')}</button>
      </>}
      {lastPage >= 2 && <select aria-label={t('跳到书籍目录页')} value={page} disabled={actionsDisabled}
        onChange={event => { if (canLocate()) changePage(event.currentTarget.selectedIndex); }}>
        {Array.from({ length: lastPage + 1 }, (_, index) => <option key={index} value={index}>{t('第 {0} 页', index + 1)}</option>)}
      </select>}
      <button disabled={actionsDisabled || locateIndex === undefined}
        aria-describedby={currentPageHintId}
        title={locateIndex === undefined ? t('当前章节不在书籍目录中') : undefined}
        onClick={locateCurrent}>{t(clearToLocate ? '清空筛选并定位' : '定位当前章节')}</button>
      {currentChapterPage !== undefined && <span id={currentPageHintId}>{t('当前章节在第 {0} 页', currentChapterPage)}</span>}
      {hasPageGroups && <>
        <button disabled={actionsDisabled} onClick={event => setPageGroups(event.currentTarget, true)}>{t('展开本页分组')}</button>
        <button disabled={actionsDisabled} onClick={event => setPageGroups(event.currentTarget, false)}>{t('折叠本页分组')}</button>
      </>}
    </div>}
    {!!report.entries.length && <ol ref={list} key={`${needle}:${page}`} onKeyDown={handleListKeyDown}>{report.entries.map(item)}</ol>}
    {report.depthLimited && <p className="contents-warning">{t('目录嵌套过深，已略过更深的条目。可从阅读顺序打开章节。')}</p>}
  </nav>;
}

export function ContentsDialog({ open, onClose, canClose, ...props }: Props & { open: boolean; onClose: () => void; canClose: () => boolean }) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [navigationError, setNavigationError] = useState('');
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open) {
      setNavigationError('');
      if (dialog.current?.open) dialog.current.close();
    }
  }, [open]);
  return <dialog ref={dialog} className="draft-dialog contents-dialog" aria-labelledby="contents-title"
    onCancel={event => { if (canClose()) onClose(); else event.preventDefault(); }}
    onClose={event => { if (open && !event.currentTarget.open) onClose(); }}>
    <div className="draft-header"><div><h2 id="contents-title">{t('书籍目录')}</h2><p>{t('目录与阅读顺序分别保留；点击条目定位章节。')}</p></div><button onClick={() => { if (canClose()) onClose(); }}>{t('关闭目录')}</button></div>
    <BookContents {...props} navigationError={open ? navigationError : ''}
      onNavigate={target => props.onNavigate(target, setNavigationError)} />
  </dialog>;
}
