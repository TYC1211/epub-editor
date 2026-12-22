import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type KeyboardEventHandler } from 'react';
import { matchOutlineHeadings, outlineFilterKey, OUTLINE_PAGE_SIZE, type ChapterOutline as Outline } from '../core/outline';
import { isUnmodifiedEscape } from '../core/shortcuts';
import { revealInScrollContainer } from './revealInScrollContainer';
import { useTranslation } from '../i18n';

interface Props { outline: Outline | null; disabled: boolean; selected: string | null; inFilterComposition: boolean;
  onFilterComposition: (active: boolean) => void; onLocate: (id: string) => void; onClose: () => void;
  onKeyDown: KeyboardEventHandler<HTMLElement> }

function focusHeading(container: HTMLOListElement, index: number) {
  const target = container.querySelectorAll<HTMLButtonElement>('button')[index];
  if (!target) return;
  if (target !== target.ownerDocument.activeElement) target.focus({ preventScroll: true });
  revealInScrollContainer(container, target);
}

export default function ChapterOutline({ outline, disabled, selected, inFilterComposition, onFilterComposition, onLocate, onClose, onKeyDown }: Props) {
  const { t } = useTranslation();
  const fallbackLabel = t('空标题');
  const list = useRef<HTMLOListElement>(null);
  const filterInput = useRef<HTMLInputElement>(null);
  const filterComposing = useRef(false);
  const keyboardPageFocus = useRef<string | null>(null);
  const [filterValue, setFilterValue] = useState('');
  const [view, setView] = useState<{ needle: string; page: number; selection: string | null }>({ needle: '', page: 0, selection: null });
  const { needle } = view;
  const [focusedHeading, setFocusedHeading] = useState<string | null>(null);
  useEffect(() => () => onFilterComposition(false), [onFilterComposition]);
  const headingsDisabled = disabled || inFilterComposition;
  const total = outline?.headings.length ?? 0;
  const matches = useMemo(() => matchOutlineHeadings(outline, needle, fallbackLabel), [outline, needle, fallbackLabel]);
  const lastPage = Math.max(0, Math.ceil(matches.length / OUTLINE_PAGE_SIZE) - 1);
  const selection = inFilterComposition ? view.selection : outline ? selected : null;
  // A new selection can reveal its page. Repeated selections leave manual paging in place.
  const selectedIndex = selection && selection !== view.selection ? matches.findIndex(heading => heading.nodeId === selection) : -1;
  const page = selectedIndex < 0 ? Math.min(view.page, lastPage) : Math.floor(selectedIndex / OUTLINE_PAGE_SIZE);
  if (selection !== view.selection || page !== view.page) setView({ needle, page, selection });
  const start = page * OUTLINE_PAGE_SIZE;
  const headings = matches.slice(start, start + OUTLINE_PAGE_SIZE);
  const selectedHeading = headings.find(heading => heading.nodeId === selected)?.nodeId;
  const tabHeading = headings.some(heading => heading.nodeId === focusedHeading) ? focusedHeading : selectedHeading ?? headings[0]?.nodeId;
  useLayoutEffect(() => { if (list.current) list.current.scrollTop = 0; }, [needle, page]);
  useLayoutEffect(() => {
    const container = list.current;
    if (!container || !selectedHeading) return;
    const item = container.querySelector<HTMLButtonElement>('button[aria-current="location"]');
    if (item) revealInScrollContainer(container, item);
  }, [selectedHeading, needle, page]);
  useLayoutEffect(() => {
    const nodeId = keyboardPageFocus.current;
    keyboardPageFocus.current = null;
    if (!nodeId || !list.current || headingsDisabled) return;
    // Keyboard paging reveals its new focus after any automatic selection reveal.
    const start = page * OUTLINE_PAGE_SIZE;
    const index = matches.slice(start, start + OUTLINE_PAGE_SIZE).findIndex(heading => heading.nodeId === nodeId);
    if (index >= 0) focusHeading(list.current, index);
  }, [headingsDisabled, matches, page]);

  function updateQuery(value: string) {
    const nextNeedle = outlineFilterKey(value);
    setView(current => current.needle === nextNeedle ? current : { needle: nextNeedle, page: 0, selection: outline ? selected : null });
  }

  function clearFilter() {
    if (filterComposing.current) return;
    setFilterValue('');
    setView({ ...view, needle: '', page: 0 });
    filterInput.current?.focus({ preventScroll: true });
  }

  function stepPage(delta: -1 | 1, focusNodeId: string | null = null) {
    const next = page + delta;
    if (filterComposing.current || inFilterComposition || next < 0 || next > lastPage) return;
    keyboardPageFocus.current = focusNodeId;
    setView({ ...view, page: next });
  }

  function handlePanelKeyDown(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape' && filterComposing.current) return;
    if (event.target === filterInput.current && filterValue && isUnmodifiedEscape(event.nativeEvent)) {
      event.preventDefault();
      clearFilter();
      return;
    }
    onKeyDown(event);
  }

  function browseHeadings(event: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    const container = list.current;
    if (!container || headingsDisabled || filterComposing.current || event.currentTarget !== event.currentTarget.ownerDocument.activeElement ||
      event.defaultPrevented || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
      event.shiftKey || event.getModifierState('AltGraph')) return;
    let next: number;
    switch (event.key) {
      case 'ArrowUp': next = index - 1; break;
      case 'ArrowDown': next = index + 1; break;
      case 'Home': next = 0; break;
      case 'End': next = headings.length - 1; break;
      default: return;
    }
    event.preventDefault();
    if (next < 0 || next >= headings.length) {
      const adjacent = matches[start + next];
      if (adjacent) {
        stepPage(next < 0 ? -1 : 1, adjacent.nodeId);
        return;
      }
    }
    focusHeading(container, Math.max(0, Math.min(headings.length - 1, next)));
  }

  return <section id="chapter-outline" className="outline-panel" aria-label={t('当前章节大纲')} onKeyDown={handlePanelKeyDown}>
    <div className="check-title">
      <strong aria-live="polite">{t('当前章节大纲 · {0} 个标题', needle ? `${matches.length} / ${total}` : total)}</strong>
      <div className="outline-filter">
        <input ref={filterInput} aria-label={t('筛选章节标题')} placeholder={t('筛选标题')} value={filterValue}
          onChange={event => {
            const value = event.currentTarget.value;
            setFilterValue(value);
            if (!filterComposing.current) updateQuery(value);
          }}
          onCompositionStart={() => { filterComposing.current = true; onFilterComposition(true); }}
          onCompositionEnd={event => {
            filterComposing.current = false;
            setFilterValue(event.currentTarget.value);
            updateQuery(event.currentTarget.value);
            onFilterComposition(false);
          }} />
        <button aria-label={t('清空标题筛选')} disabled={inFilterComposition || !filterValue} onClick={clearFilter}>{t('清空')}</button>
      </div>
      <button disabled={inFilterComposition} onClick={onClose}>{t('关闭大纲')}</button>
    </div>
    {disabled && <p role="status">{t('请等待预览同步，并完成或取消当前文字编辑后再定位标题。')}</p>}
    {total === 0 && <p>{t('当前章节没有标题。')}</p>}
    {total > 0 && matches.length === 0 && <p>{t('没有匹配的标题。')}</p>}
    {lastPage > 0 && <nav className="outline-pages" aria-label={t('大纲分页')}>
      <button disabled={inFilterComposition} aria-disabled={page === 0} tabIndex={page === 0 ? -1 : undefined}
        onClick={() => stepPage(-1)}>{t('上一页')}</button>
      <span aria-live="polite">{t('第 {0}–{1} 项，共 {2} 项', start + 1, start + headings.length, matches.length)}</span>
      <button disabled={inFilterComposition} aria-disabled={page === lastPage} tabIndex={page === lastPage ? -1 : undefined}
        onClick={() => stepPage(1)}>{t('下一页')}</button>
    </nav>}
    <ol ref={list} tabIndex={!headingsDisabled && headings.length ? -1 : undefined}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocusedHeading(null); }}>
      {headings.map((heading, index) => <li key={heading.nodeId} style={{ paddingLeft: `${(heading.level - 1) * 12}px` }}>
        <button disabled={headingsDisabled} tabIndex={!headingsDisabled && tabHeading === heading.nodeId ? 0 : -1} aria-label={`H${heading.level} ${heading.labelFallback ? fallbackLabel : heading.label}`}
          aria-current={selected === heading.nodeId ? 'location' : undefined} onFocus={() => setFocusedHeading(heading.nodeId)}
          onKeyDown={event => browseHeadings(event, index)} onClick={() => { if (!filterComposing.current) onLocate(heading.nodeId); }}>
          <span>H{heading.level}</span>{heading.labelFallback ? fallbackLabel : heading.label}</button>
      </li>)}
    </ol>
  </section>;
}
