import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { filePathDisplay } from '../core/filePathDisplay';
import { sameSearchFiles, searchText, type SearchFile, type SearchHit, type SearchReport } from '../core/search';
import { revealInScrollContainer } from './revealInScrollContainer';

interface Props { files: SearchFile[]; isEpub: boolean; focusKey: number; disabled: boolean; onComposition: (active: boolean) => void;
  onLocate: (hit: SearchHit) => boolean; onClose: () => void }
interface Results { files: SearchFile[]; query: string; scope: string; caseSensitive: boolean; sourceMode: boolean; report: SearchReport }
const emptyReport: SearchReport = { hits: [], skipped: [], unreadable: [], truncated: false };
export default function SearchPanel({ files, isEpub, focusKey, disabled, onComposition, onLocate, onClose }: Props) {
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
  const pending = !current;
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
    if (current || composing) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (composingNow.current) return;
      const next = searchText(scopedFiles, query, caseSensitive, sourceMode);
      if (!cancelled) setResults({ files: scopedFiles, query, scope, caseSensitive, sourceMode, report: next });
    }, 200);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [scopedFiles, query, caseSensitive, sourceMode, scope, current, composing]);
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
  function pathLabel(path: string) { return bookPathLabels?.get(path) ?? path; }
  function renderPath(path: string) { return isEpub ? <bdi dir="ltr">{pathLabel(path)}</bdi> : path; }
  function renderPathList(paths: string[]) {
    return paths.map((path, index) => <Fragment key={path}>{index > 0 && '、'}{renderPath(path)}</Fragment>);
  }
  return <section id="book-search" className="search-panel" aria-label="全书搜索结果" data-has-query={hasQuery || undefined}
    onKeyDown={event => {
      if (event.key !== 'Escape' || event.shiftKey || !acceptsSearchKey(event) ||
        (event.target instanceof Element && event.target.closest('select'))) return;
      event.preventDefault(); onClose();
    }}>
    <div className="search-controls"><input ref={input} autoFocus aria-label="搜索内容" placeholder="查找章节与目录文字…" maxLength={256} value={query} onChange={event => { setQuery(event.target.value); setActive(null); }}
      onCompositionStart={() => { composingNow.current = true; setComposing(true); onComposition(true); }} onCompositionEnd={() => { composingNow.current = false; setComposing(false); onComposition(false); }}
      onKeyDown={event => {
        if (event.key !== 'Enter' || blocked || !acceptsSearchKey(event)) return;
        event.preventDefault(); step(event.shiftKey ? -1 : 1);
      }} />
      <select aria-label="搜索文件范围" value={scope} disabled={composing} onChange={event => { if (composingNow.current) return; setScope(event.target.value); setActive(null); }}>
        <option value="">全部 XHTML（{files.length} 个文件）</option>
        {files.map(({ path }) => <option key={path} value={path}>{pathLabel(path)}</option>)}
      </select>
      <label><input type="checkbox" checked={caseSensitive} disabled={composing} onChange={event => { if (composingNow.current) return; setCaseSensitive(event.target.checked); setActive(null); }} />区分大小写</label>
      <label><input type="checkbox" checked={sourceMode} disabled={composing} onChange={event => { if (composingNow.current) return; setSourceMode(event.target.checked); setActive(null); }} />源码模式</label>
      <button disabled={composing} onClick={() => { if (!composingNow.current) onClose(); }}>关闭搜索</button></div>
    <p role="status">{pending ? '正在查找…' : !hasQuery ? '文字模式匹配段落，源码模式匹配整行；点击结果定位，不修改文件。' : `${report.hits.length} 个匹配${sourceMode ? '行' : '段落'}`} {report.truncated && '（结果/扫描大小达到限制，请缩小查询或选择单个文件）'}</p>
    <div className="search-navigation"><button disabled={blocked} onClick={() => step(-1)} title="搜索框内 Shift+Enter">上一结果</button>
      <span aria-live="polite">{activeIndex < 0 ? 0 : activeIndex + 1} / {report.hits.length}</span>
      <button disabled={blocked} onClick={() => step(1)} title="搜索框内 Enter">下一结果</button><small>搜索框内 Enter 下一处 · Shift+Enter 上一处</small></div>
    {!!report.skipped.length && <p className="search-warning">跳过 {report.skipped.length} 个无法解析的文件，可切换源码模式：{renderPathList(report.skipped)}</p>}
    {!!report.unreadable.length && <p className="search-warning">跳过 {report.unreadable.length} 个无法读取的文件：{renderPathList(report.unreadable)}</p>}
    <div ref={resultList} className="search-results">{!pending && report.hits.map((hit, index) => <button key={`${hit.path}:${hit.from}:${index}`} disabled={disabled || composing} aria-current={activeIndex === index ? 'true' : undefined} onClick={() => locate(index)}>
      <strong>{renderPath(hit.path)}</strong><span>{hit.text.length > 180 ? hit.text.slice(0, 180) + '…' : hit.text}</span></button>)}</div>
  </section>;
}
