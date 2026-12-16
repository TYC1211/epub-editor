import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Text } from '@codemirror/state';
import { sourceLocation } from '../core/sourcePosition';
import { MAX_SOURCE_QUERY_LENGTH, MAX_SOURCE_REPLACEMENT_LENGTH, sourceReplacementMatches, sourceReplacementPatch, type SourceMatch, type SourceReplacement } from '../core/sourceReplace';

interface Props {
  pathLabel: ReactNode; source: string; initialQuery: string; initialOffset: number; disabled: boolean; stale: boolean;
  selection?: SourceMatch;
  onReplace: (request: SourceReplacement) => void; onLocate: (from: number, to: number) => void; onClose: () => void;
}

export default function SourceReplace({ pathLabel, source, initialQuery, initialOffset, selection, disabled, stale, onReplace, onLocate, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null), input = useRef<HTMLInputElement>(null), cancelConfirmation = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState(initialQuery), [replacement, setReplacement] = useState('');
  const [navigation, setNavigation] = useState({ query: '', index: 0 });
  const [review, setReview] = useState<SourceReplacement | null>(null);
  const [error, setError] = useState(''), [composing, setComposing] = useState(false);
  const composingNow = useRef(false);
  const [selectionOnly, setSelectionOnly] = useState(false);
  const scope = useMemo(() => selectionOnly ? selection ?? { from: 0, to: 0 } : undefined, [selectionOnly, selection]);
  const doc = useMemo(() => Text.of(source.split('\n')), [source]);
  const report = useMemo(() => {
    try { return { ...sourceReplacementMatches(source, query, scope), error: '' }; }
    catch (failure) { return { matches: [], truncated: false, error: failure instanceof Error ? failure.message : '无法查找。' }; }
  }, [source, query, scope]);
  const searchStart = scope?.from ?? initialOffset;
  // Keep a match containing the caret, but advance at its exclusive end.
  const firstAtOrAfterCursor = report.matches.findIndex(match => match.to > searchStart);
  const index = navigation.query === query ? Math.min(navigation.index, report.matches.length - 1) : Math.max(0, firstAtOrAfterCursor);
  const match = report.matches[index], location = match ? sourceLocation(doc, match.from) : null;
  const locked = disabled || composing || stale;
  const describeScope = (range?: SourceMatch) => {
    if (!range) return '整个当前文件';
    const start = sourceLocation(doc, range.from), end = sourceLocation(doc, range.to);
    return `打开窗口时的源码选区：第 ${start.line} 行 · 第 ${start.column} 列 → 第 ${end.line} 行 · 第 ${end.column} 列（不含结束位置），${range.to - range.from} 个 UTF-16 字符`;
  };
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => { if (review) cancelConfirmation.current?.focus(); else { input.current?.focus(); input.current?.select(); } }, [!!review]);
  function act(action: () => void) {
    if (locked || composingNow.current) return;
    try { action(); setError(''); } catch (failure) { setError(failure instanceof Error ? failure.message : '无法执行，源码未改变。'); }
  }
  return <dialog ref={dialog} className="draft-dialog source-replace-dialog" aria-labelledby="source-replace-title" aria-describedby="source-replace-help"
    onCompositionStart={() => { composingNow.current = true; setComposing(true); }} onCompositionEnd={() => { composingNow.current = false; setComposing(false); }}
    onCancel={event => { if (disabled || composing || composingNow.current) event.preventDefault(); else onClose(); }} onClose={onClose}>
    <div className="draft-header"><div><h2 id="source-replace-title">当前文件源码替换</h2><p>{pathLabel}</p></div>
      <button disabled={disabled || composing} onClick={() => { if (!disabled && !composing && !composingNow.current) onClose(); }}>取消替换</button></div>
    <div className="source-replace-body"><p id="source-replace-help">仅当前文件、区分大小写、单行字面匹配；可能匹配标签、属性或实体。不会转义、修复语法或修改其他文件，不支持正则或替换全部。</p>
      {stale && <p className="source-replace-error" role="alert">当前文件或源码版本已变化，请取消后重新打开；旧替换不会执行。</p>}
      {!review ? <>
        <label className="source-replace-scope"><input type="checkbox" checked={selectionOnly} disabled={locked || !selection}
          aria-describedby="source-replace-scope-help" onChange={event => {
            if (locked || composingNow.current || !selection) return;
            setSelectionOnly(event.target.checked); setNavigation({ query: '', index: 0 }); setError('');
          }} />仅在打开窗口时的源码选区内查找</label>
        <p id="source-replace-scope-help" className="source-replace-scope-info">{selection ? describeScope(selection) : '没有可用的单一非空源码选区；不能启用选区范围。'}
          {selection && '。范围已冻结，不随光标移动；默认仍查找整个文件。'}</p>
        <label htmlFor="source-replace-query">查找源码（区分大小写）</label>
        <input id="source-replace-query" ref={input} type="text" value={query} maxLength={MAX_SOURCE_QUERY_LENGTH} disabled={disabled || stale}
          autoComplete="off" spellCheck={false} onChange={event => { setQuery(event.target.value); setError(''); }} />
        <label htmlFor="source-replace-value">替换为（留空则删除）</label>
        <input id="source-replace-value" type="text" value={replacement} maxLength={MAX_SOURCE_REPLACEMENT_LENGTH} disabled={disabled || stale}
          autoComplete="off" spellCheck={false} onChange={event => { setReplacement(event.target.value); setError(''); }} />
        <p className="source-replace-status" role="status">{report.error || (!query ? '请输入查找内容；普通空格与特殊字符按原样匹配。' :
          !match ? selectionOnly ? '冻结的源码选区内没有匹配。' : '当前文件没有匹配。' : `第 ${index + 1} / ${report.matches.length} 处 · 第 ${location!.line} 行 · 第 ${location!.column} 列（UTF-16）`)}
          {report.truncated && '（当前范围仅显示前 1000 处，请缩小查询）'}</p>
        {match && <pre aria-label="匹配上下文"><code>{source.slice(Math.max(0, match.from - 60), match.from)}<mark>{query}</mark>{source.slice(match.to, match.to + 60)}</code></pre>}
        <div className="source-replace-actions"><button disabled={locked || report.matches.length < 2} onClick={() => act(() => { if (report.matches.length > 1) setNavigation({ query, index: (index + report.matches.length - 1) % report.matches.length }); })}>上一处匹配</button>
          <button disabled={locked || report.matches.length < 2} onClick={() => act(() => { if (report.matches.length > 1) setNavigation({ query, index: (index + 1) % report.matches.length }); })}>下一处匹配</button>
          <button disabled={locked || !match} onClick={() => act(() => { if (match) onLocate(match.from, match.to); })}>定位此处（不替换）</button>
          <button disabled={locked || !match || query === replacement} onClick={() => act(() => {
            if (!match || query === replacement) return;
            const request = { ...match, query, replacement, ...(scope ? { scope: { ...scope } } : {}) };
            sourceReplacementPatch(source, source, request); setReview(request);
          })}>预览此处替换</button></div>
      </> : <>
        <h3>确认只替换当前一处</h3><p>第 {sourceLocation(doc, review.from).line} 行 · 第 {sourceLocation(doc, review.from).column} 列；只替换下列字面源码，不影响其他相同内容。</p>
        <p className="source-replace-scope-info">查找范围：{describeScope(review.scope)}。</p>
        <p>原片段 {review.query.length} 个 UTF-16 字符 → 替换片段 {review.replacement.length} 个 UTF-16 字符（空格按原样保留）。</p>
        <div className="source-replace-preview"><div><strong>原源码片段</strong><pre aria-label="替换前源码"><code>{review.query}</code></pre></div>
          <div><strong>替换后源码片段</strong><pre aria-label="替换后源码"><code>{review.replacement || '（删除此片段）'}</code></pre></div></div>
        <p>确认后选中替换后的源码（删除时折叠为光标），可独立一次撤销；照常保存草稿。替换可以使 XHTML/CSS 暂时无效，请手动检查。</p>
        <div className="source-replace-actions"><button ref={cancelConfirmation} disabled={disabled || composing} onClick={() => { if (!disabled && !composing && !composingNow.current) { setReview(null); setError(''); } }}>返回查找</button>
          <button disabled={locked} onClick={() => act(() => onReplace(review))}>确认替换此处</button></div>
      </>}
      {error && <p className="source-replace-error" role="alert">{error}</p>}
    </div>
  </dialog>;
}
