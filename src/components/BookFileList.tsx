import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { clearsFileFilter, filterBookFiles } from '../core/fileFilter';
import { filePathDisplay } from '../core/filePathDisplay';
import BookPathCopy from './BookPathCopy';
import type { BookProject, ManifestItem } from '../core/project';

interface Props { book: BookProject; activePath: string; disabled: boolean; onOpenFile: (path: string) => void }

export default function BookFileList({ book, activePath, disabled, onOpenFile }: Props) {
  const id = useId(), input = useRef<HTMLInputElement>(null), composing = useRef(false);
  const [value, setValue] = useState(''), [query, setQuery] = useState(''), [inComposition, setInComposition] = useState(false);
  // A composition can end after a modal/loading state disables this input. Publish
  // the committed value when controls resume, not during the blocked interval.
  useEffect(() => { if (!disabled && !inComposition) setQuery(value); }, [disabled, inComposition, value]);
  const groups = useMemo(() => filterBookFiles(book, query), [book.spine, book.manifest, query]);
  const displayPaths = useMemo(() => new Map([...book.spine, ...book.manifest].map(item => [item.path, filePathDisplay(item.path)])), [book.spine, book.manifest]);
  const activeDisplay = displayPaths.get(activePath);
  const paused = disabled || inComposition;
  const currentHidden = groups.filtered && !groups.error && ![...groups.spine.map(row => row.item), ...groups.other].some(item => item.path === activePath);
  function clear() {
    if (disabled || composing.current) return;
    setValue(''); setQuery(''); input.current?.focus();
  }
  function label(item: ManifestItem) {
    const display = displayPaths.get(item.path)!;
    return <>{display.markedCharacters > 0 && <small className="file-path-marker" title={`可视路径：${display.path}`}
      aria-label={`路径含 ${display.markedCharacters} 个已标示的不可见或方向字符`}>特殊</small>}<bdi>{display.basename}</bdi></>;
  }
  function file(item: ManifestItem, icon: string) {
    return <button key={item.id} type="button" className={`file-item ${activePath === item.path ? 'active' : ''}`} title={item.path}
      disabled={paused} onClick={() => { if (!disabled && !composing.current) onOpenFile(item.path); }}>
      <span className="file-icon">{icon}</span><span>{label(item)}</span>{book.changes.has(item.path) && <i title="内容已修改" />}
    </button>;
  }
  return <>
    <div className="book-file-filter">
      <label htmlFor={`${id}-query`}>文件路径筛选</label>
      <div className="book-file-filter-controls"><input ref={input} id={`${id}-query`} type="text" value={value} disabled={disabled}
        placeholder="路径或文件名" aria-describedby={`${id}-help ${id}-status`} aria-invalid={!!groups.error}
        onChange={event => { if (!disabled) { setValue(event.target.value); if (!composing.current) setQuery(event.target.value); } }}
        onCompositionStart={() => { if (!disabled) { composing.current = true; setInComposition(true); } }}
        onCompositionEnd={event => { composing.current = false; setInComposition(false); if (!disabled) setQuery(event.currentTarget.value); }}
        onKeyDown={event => { if (!disabled && !composing.current && clearsFileFilter(event.nativeEvent)) { event.preventDefault(); clear(); } }} />
        <button type="button" aria-label="清空文件筛选" disabled={paused || !value} onClick={clear}>清空</button></div>
      <p id={`${id}-help`}>仅筛选左侧文件路径，不搜索正文；忽略大小写，Esc 清空。</p>
      <p id={`${id}-status`} role="status">{inComposition ? '输入中，文件筛选暂未更新。' : groups.error || `显示 ${groups.shown} / ${groups.total} 条文件项`}</p>
      {!!activeDisplay?.markedCharacters && <p className="file-path-note" role="note">当前路径含不可见或方向字符，已标示 {activeDisplay.markedCharacters} 处：
        <code dir="ltr">{activeDisplay.path}</code>仅作显示；实际名字与路径筛选不变。</p>}
      {currentHidden && <p className="file-filter-note">当前文件不在筛选列表中，仍保持打开；清空可重新显示。</p>}
      {!groups.error && groups.filtered && !groups.shown && <p className="file-filter-note">没有匹配的文件路径；这不是正文搜索结果。</p>}
    </div>
    <BookPathCopy path={activeDisplay ? activePath : ''} disabled={paused} isPaused={() => disabled || composing.current} />
    <p className="resource-heading">阅读顺序</p>
    {groups.spine.map(({ item, index }) => <button key={`${item.id}-${index}`} type="button"
      className={`file-item ${activePath === item.path ? 'active' : ''}`} title={item.path} disabled={paused}
      onClick={() => { if (!disabled && !composing.current) onOpenFile(item.path); }}>
      <span className="file-icon">{String(index + 1).padStart(2, '0')}</span><span>{label(item)}{!item.linear && ' · 非主线'}</span>
      {book.changes.has(item.path) && <i title="内容已修改" />}</button>)}
    <p className="resource-heading">其他正文、样式与导航</p>
    {groups.other.map(item => file(item, item.mediaType === 'text/css' ? '#' : item.path === book.navigationPath ? '≡' : '〈/〉'))}
    <p className="resource-heading">资源 · {groups.assets.length}</p>
    {groups.assets.map(item => <p className="asset-item" key={item.id} title={item.path}>{label(item)}</p>)}
  </>;
}
