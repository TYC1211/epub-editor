import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { filePathDisplay } from '../core/filePathDisplay';
import { sameSearchFiles, searchText, type SearchFile, type SearchHit, type SearchReport } from '../core/search';
import { revealInScrollContainer } from './revealInScrollContainer';
import { useTranslation } from '../i18n';

interface Props { files: SearchFile[]; isEpub: boolean; focusKey: number; disabled: boolean; onComposition: (active: boolean) => void;
  onLocate: (hit: SearchHit) => boolean; onClose: () => void }
interface Results { files: SearchFile[]; query: string; scope: string; caseSensitive: boolean; sourceMode: boolean; report: SearchReport }
const emptyReport: SearchReport = { hits: [], skipped: [], unreadable: [], truncated: false };
function resultExcerpt(text: string) {
  const limit = 180;
  if (text.length <= limit) return text;
  const crossesLimit = (text.codePointAt(limit - 1) ?? 0) > 0xffff;
  return text.slice(0, crossesLimit ? limit - 1 : limit) + '…';
}
export default function SearchPanel({ files, isEpub, focusKey, disabled, onComposition, onLocate, onClose }: Props) {
  const { t, locale } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const resultList = useRef<HTMLDivElement>(null);
  useEffect(() => { input.current?.focus(); }, [focusKey]);
  const [query, setQuery] = useState('');
  const hasQuery = !!query.trim();
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [sourceMode, setSourceMode] = useState(false);
  const [scope, setScope] = useState('');
  const [composing, setComposing] = useState(false);
  const composingNow = useRef(false);
  // The parent callback is stable; retiring this panel must release its input gate.
  useEffect(() => () => onComposition(false), [onComposition]);
  const scopedFiles = useMemo(() => scope ? files.filter(file => file.path === scope) : files, [files, scope]);
  const bookPathLabels = useMemo(() => isEpub
    ? new Map(files.map(({ path }) => [path, filePathDisplay(path).path])) : null, [files, isEpub]);
  useEffect(() => { if (scope && !files.some(file => file.path === scope)) setScope(''); }, [files, scope]);
  const [results, setResults] = useState<Results | null>(null);
  const current = !!results && results.query === query && results.scope === scope && results.caseSensitive === caseSensitive &&
    results.sourceMode === sourceMode && sameSearchFiles(results.files, scopedFiles);
  const report = current ? results!.report : emptyReport;
  const pending = hasQuery && !current;
  const [active, setActive] = useState<{ report: SearchReport; index: number } | null>(null);
  const activeIndex = active?.report === report ? active.index : -1;
  const blocked = disabled || composing || pending || !report.hits.length;
  useLayoutEffect(() => {
    const list = resultList.current;
    if (!list || !active || active.report !== report) return;
    const item = list.querySelector<HTMLButtonElement>('button[aria-current="true"]');
    if (item) revealInScrollContainer(list, item);
  }, [active, report]);
  useEffect(() => {
    if (!hasQuery || current || composing) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (composingNow.current) return;
      const next = searchText(scopedFiles, query, caseSensitive, sourceMode);
      if (!cancelled) setResults({ files: scopedFiles, query, scope, caseSensitive, sourceMode, report: next });
    }, 200);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [scopedFiles, query, caseSensitive, sourceMode, scope, hasQuery, current, composing]);
  function locate(index: number) {
    if (blocked || composingNow.current || !report.hits[index] || !onLocate(report.hits[index])) return;
    setActive({ report, index });
  }
  function step(direction: -1 | 1) {
    if (blocked) return;
    locate(activeIndex < 0 ? direction === 1 ? 0 : report.hits.length - 1 : (activeIndex + direction + report.hits.length) % report.hits.length);
  }
  function acceptsSearchKey(event: ReactKeyboardEvent<HTMLElement>) {
    return !event.defaultPrevented && !event.nativeEvent.isComposing && !composingNow.current && !composing &&
      !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey && !event.nativeEvent.getModifierState('AltGraph');
  }
  function handleQueryKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (blocked || !acceptsSearchKey(event)) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      step(event.shiftKey ? -1 : 1);
    } else if (event.key === 'ArrowDown' && !event.shiftKey && event.currentTarget === event.currentTarget.ownerDocument.activeElement) {
      const first = resultList.current?.querySelector<HTMLButtonElement>('button:enabled');
      first?.focus();
      if (first && first === first.ownerDocument.activeElement) event.preventDefault();
    }
  }
  function handleResultKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const { key, currentTarget, target } = event;
    if ((key !== 'ArrowUp' && key !== 'ArrowDown' && key !== 'Home' && key !== 'End') ||
      blocked || event.shiftKey || !acceptsSearchKey(event) || !(target instanceof HTMLButtonElement) ||
      target !== currentTarget.ownerDocument.activeElement) return;
    const buttons = [...currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled')];
    const index = buttons.indexOf(target);
    if (index < 0) return;
    const destination = key === 'Home' ? buttons[0] : key === 'End' ? buttons.at(-1) :
      key === 'ArrowUp' ? buttons[index - 1] ?? input.current : buttons[index + 1];
    destination?.focus();
    if (destination && destination === currentTarget.ownerDocument.activeElement) event.preventDefault();
  }
  function pathLabel(path: string) { return bookPathLabels?.get(path) ?? path; }
  function renderPath(path: string) { return isEpub ? <bdi dir="ltr">{pathLabel(path)}</bdi> : path; }
  function renderPathList(paths: string[]) {
    return paths.map((path, index) => <Fragment key={path}>{index > 0 && (locale === 'en' ? ', ' : '、')}{renderPath(path)}</Fragment>);
  }
  return <section id="book-search" className="search-panel" aria-label={t('全书搜索结果')} data-has-query={hasQuery || undefined}
    onKeyDown={event => {
      if (event.key !== 'Escape' || event.shiftKey || !acceptsSearchKey(event) ||
        (event.target instanceof Element && event.target.closest('select'))) return;
      event.preventDefault(); onClose();
    }}>
    <div className="search-controls"><input ref={input} autoFocus aria-label={t('搜索内容')} aria-keyshortcuts="Enter Shift+Enter ArrowDown" placeholder={t('查找章节与目录文字…')} maxLength={256} value={query} onChange={event => { setQuery(event.target.value); setActive(null); }}
      onCompositionStart={() => { composingNow.current = true; setComposing(true); onComposition(true); }} onCompositionEnd={() => { composingNow.current = false; setComposing(false); onComposition(false); }}
      onKeyDown={handleQueryKeyDown} />
      <select aria-label={t('搜索文件范围')} value={scope} disabled={composing} onChange={event => { if (composingNow.current) return; setScope(event.target.value); setActive(null); }}>
        <option value="">{t('全部 XHTML（{0} 个文件）', files.length)}</option>
        {files.map(({ path }) => <option key={path} value={path}>{pathLabel(path)}</option>)}
      </select>
      <label><input type="checkbox" checked={caseSensitive} disabled={composing} onChange={event => { if (composingNow.current) return; setCaseSensitive(event.target.checked); setActive(null); }} />{t('区分大小写')}</label>
      <label><input type="checkbox" checked={sourceMode} disabled={composing} onChange={event => { if (composingNow.current) return; setSourceMode(event.target.checked); setActive(null); }} />{t('源码模式')}</label>
      <button disabled={composing} onClick={() => { if (!composingNow.current) onClose(); }}>{t('关闭搜索')}</button>
      <button type="button" disabled={!query || disabled || composing} onClick={() => {
        if (disabled || composing || composingNow.current || !query) return;
        setQuery(''); setActive(null); input.current?.focus();
      }}>{t('清空搜索词')}</button></div>
    <p role="status">{pending ? t('正在查找…') : !hasQuery ? t('文字模式查找标题、段落、列表项和表格单元格等文字；源码模式按行匹配。点击结果定位，不修改文件。') : t(sourceMode ? '{0} 个匹配行' : '{0} 个文字匹配结果', report.hits.length)} {report.truncated && t('（结果/扫描大小达到限制，请缩小查询或选择单个文件）')}</p>
    <div className="search-navigation"><button disabled={blocked} onClick={() => step(-1)} title={t('搜索框内 Shift+Enter')}>{t('上一结果')}</button>
      <span aria-live="polite">{activeIndex < 0 ? 0 : activeIndex + 1} / {report.hits.length}</span>
      <button disabled={blocked} onClick={() => step(1)} title={t('搜索框内 Enter')}>{t('下一结果')}</button><small>{t('搜索框内 Enter 下一处 · Shift+Enter 上一处')}</small></div>
    {!!report.skipped.length && <p className="search-warning">{t('跳过 {0} 个无法解析的文件，可切换源码模式：', report.skipped.length)}{renderPathList(report.skipped)}</p>}
    {!!report.unreadable.length && <p className="search-warning">{t('跳过 {0} 个无法读取的文件：', report.unreadable.length)}{renderPathList(report.unreadable)}</p>}
    <div ref={resultList} className="search-results" onKeyDown={handleResultKeyDown}>{!pending && report.hits.map((hit, index) => <button key={`${hit.path}:${hit.from}:${index}`} disabled={disabled || composing} aria-current={activeIndex === index ? 'true' : undefined} aria-keyshortcuts="ArrowUp ArrowDown Home End" onClick={() => locate(index)}>
      <strong>{renderPath(hit.path)}</strong><span>{resultExcerpt(hit.text)}</span></button>)}</div>
  </section>;
}
