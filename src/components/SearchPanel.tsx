import { useEffect, useMemo, useRef, useState } from 'react';
import { searchText, type SearchFile, type SearchHit, type SearchReport } from '../core/search';

interface Props { files: SearchFile[]; focusKey: number; disabled: boolean; onLocate: (hit: SearchHit) => void; onClose: () => void }
export default function SearchPanel({ files, focusKey, disabled, onLocate, onClose }: Props) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, [focusKey]);
  const [query, setQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [sourceMode, setSourceMode] = useState(false);
  const [scope, setScope] = useState('');
  const scopedFiles = useMemo(() => scope ? files.filter(file => file.path === scope) : files, [files, scope]);
  useEffect(() => { if (scope && !files.some(file => file.path === scope)) setScope(''); }, [files, scope]);
  const [report, setReport] = useState<SearchReport>({ hits: [], skipped: [], truncated: false });
  const [pending, setPending] = useState(false);
  useEffect(() => {
    setPending(true);
    const timer = window.setTimeout(() => { setReport(searchText(scopedFiles, query, caseSensitive, sourceMode)); setPending(false); }, 200);
    return () => window.clearTimeout(timer);
  }, [scopedFiles, query, caseSensitive, sourceMode]);
  return <section className="search-panel" aria-label="全书搜索结果">
    <div className="search-controls"><input ref={input} autoFocus aria-label="搜索内容" placeholder="查找章节与目录文字…" maxLength={256} value={query} onChange={event => setQuery(event.target.value)}
      onKeyDown={event => { if (event.key === 'Escape' && !event.nativeEvent.isComposing) { event.preventDefault(); onClose(); } }} />
      <select aria-label="搜索文件范围" value={scope} onChange={event => { setScope(event.target.value); setPending(true); }}>
        <option value="">全部 XHTML（{files.length} 个文件）</option>
        {files.map(file => <option key={file.path} value={file.path}>{file.path}</option>)}
      </select>
      <label><input type="checkbox" checked={caseSensitive} onChange={event => setCaseSensitive(event.target.checked)} />区分大小写</label>
      <label><input type="checkbox" checked={sourceMode} onChange={event => setSourceMode(event.target.checked)} />源码模式</label>
      <button onClick={onClose}>关闭搜索</button></div>
    <p role="status">{pending ? '正在查找…' : !query.trim() ? '文字模式匹配段落，源码模式匹配整行；点击结果定位，不修改文件。' : `${report.hits.length} 个匹配${sourceMode ? '行' : '段落'}`} {report.truncated && '（结果/扫描大小达到限制，请缩小查询或选择单个文件）'}</p>
    {!!report.skipped.length && <p className="search-warning">跳过 {report.skipped.length} 个无法解析的文件，可切换源码模式：{report.skipped.join('、')}</p>}
    <div className="search-results">{!pending && report.hits.map((hit, index) => <button key={`${hit.path}:${hit.from}:${index}`} disabled={disabled} onClick={() => onLocate(hit)}>
      <strong>{hit.path}</strong><span>{hit.text.length > 180 ? hit.text.slice(0, 180) + '…' : hit.text}</span></button>)}</div>
  </section>;
}
