import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { clearsFileFilter, filterBookFiles } from '../core/fileFilter';
import { filePathDisplay } from '../core/filePathDisplay';
import BookPathCopy from './BookPathCopy';
import type { BookProject, ManifestItem } from '../core/project';
import { useTranslation } from '../i18n';

interface Props { book: BookProject; activePath: string; disabled: boolean; onOpenFile: (path: string) => void }

export default function BookFileList({ book, activePath, disabled, onOpenFile }: Props) {
  const { t, diagnostic } = useTranslation();
  const id = useId(), input = useRef<HTMLInputElement>(null), composing = useRef(false);
  const [value, setValue] = useState(''), [query, setQuery] = useState(''), [inComposition, setInComposition] = useState(false);
  // A composition can end after a modal/loading state disables this input. Publish
  // the committed value when controls resume, not during the blocked interval.
  useEffect(() => { if (!disabled && !inComposition) setQuery(value); }, [disabled, inComposition, value]);
  const groups = useMemo(() => filterBookFiles(book, query), [book.spine, book.manifest, query]);
  const { displayPaths, basenameCounts } = useMemo(() => {
    const displayPaths = new Map([...book.spine, ...book.manifest].map(item => [item.path, filePathDisplay(item.path)]));
    const basenameCounts = new Map<string, number>();
    // The manifest already includes the spine. Count each editable path once, independent of the filter.
    for (const item of book.manifest) {
      if (item.mediaType !== 'application/xhtml+xml' && item.mediaType !== 'text/css') continue;
      const { basename } = displayPaths.get(item.path)!;
      basenameCounts.set(basename, (basenameCounts.get(basename) ?? 0) + 1);
    }
    return { displayPaths, basenameCounts };
  }, [book.spine, book.manifest]);
  const activeDisplay = displayPaths.get(activePath);
  const paused = disabled || inComposition;
  const currentHidden = groups.filtered && !groups.error && ![...groups.spine.map(row => row.item), ...groups.other].some(item => item.path === activePath);
  function clear() {
    if (disabled || composing.current) return;
    setValue(''); setQuery(''); input.current?.focus();
  }
  function label(item: ManifestItem, editable = true) {
    const display = displayPaths.get(item.path)!;
    const fullPath = editable && (basenameCounts.get(display.basename) ?? 0) > 1;
    return <>{display.markedCharacters > 0 && <small className="file-path-marker" title={t('可视路径：{0}', display.path)}
      aria-label={t('路径含 {0} 个已标示的不可见或方向字符', display.markedCharacters)}>{t('特殊')}</small>}<bdi
      dir={fullPath ? 'ltr' : undefined} style={fullPath ? { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } : undefined}>{fullPath ? display.path : display.basename}</bdi></>;
  }
  function file(item: ManifestItem, icon: string) {
    return <button key={item.id} type="button" className={`file-item ${activePath === item.path ? 'active' : ''}`} title={item.path}
      aria-current={activePath === item.path || undefined}
      disabled={paused} onClick={() => { if (!disabled && !composing.current) onOpenFile(item.path); }}>
      <span className="file-icon" aria-hidden="true">{icon}</span><span>{label(item)}</span>{book.changes.has(item.path) && <i title={t('内容已修改')} />}
    </button>;
  }
  return <>
    <div className="book-file-filter">
      <label htmlFor={`${id}-query`}>{t('文件路径筛选')}</label>
      <div className="book-file-filter-controls"><input ref={input} id={`${id}-query`} type="text" value={value} disabled={disabled}
        placeholder={t('路径或文件名')} aria-describedby={`${id}-help ${id}-status`} aria-invalid={!!groups.error}
        onChange={event => { if (!disabled) { setValue(event.target.value); if (!composing.current) setQuery(event.target.value); } }}
        onCompositionStart={() => { if (!disabled) { composing.current = true; setInComposition(true); } }}
        onCompositionEnd={event => { composing.current = false; setInComposition(false); if (!disabled) setQuery(event.currentTarget.value); }}
        onKeyDown={event => { if (!disabled && !composing.current && clearsFileFilter(event.nativeEvent)) { event.preventDefault(); clear(); } }} />
        <button type="button" aria-label={t('清空文件筛选')} disabled={paused || !value} onClick={clear}>{t('清空')}</button></div>
      <p id={`${id}-help`}>{t('可按原始或可视路径筛选，不搜索正文；忽略大小写，Esc 清空。')}</p>
      <p id={`${id}-status`} role="status">{inComposition ? t('输入中，文件筛选暂未更新。') : groups.error ? diagnostic(groups.error) : t('显示 {0} / {1} 条文件项', groups.shown, groups.total)}</p>
      {!!activeDisplay?.markedCharacters && <p className="file-path-note" role="note">{t('当前路径含不可见或方向字符，已标示 {0} 处：', activeDisplay.markedCharacters)}
        <code dir="ltr">{activeDisplay.path}</code>{t('可用此写法筛选，实际路径不变。')}</p>}
      {currentHidden && <p className="file-filter-note">{t('当前文件不在筛选列表中，仍保持打开；清空可重新显示。')}</p>}
      {!groups.error && groups.filtered && !groups.shown && <p className="file-filter-note">{t('没有匹配的文件路径；这不是正文搜索结果。')}</p>}
    </div>
    <BookPathCopy path={activeDisplay ? activePath : ''} disabled={paused} isPaused={() => disabled || composing.current} />
    <p className="resource-heading">{t('阅读顺序')}</p>
    {groups.spine.map(({ item, index }) => <button key={`${item.id}-${index}`} type="button"
      className={`file-item ${activePath === item.path ? 'active' : ''}`} title={item.path} disabled={paused}
      aria-current={activePath === item.path || undefined}
      onClick={() => { if (!disabled && !composing.current) onOpenFile(item.path); }}>
      <span className="file-icon">{String(index + 1).padStart(2, '0')}</span><span>{label(item)}{!item.linear && t(' · 非主线')}</span>
      {book.changes.has(item.path) && <i title={t('内容已修改')} />}</button>)}
    <p className="resource-heading">{t('其他正文、样式与导航')}</p>
    {groups.other.map(item => file(item, item.mediaType === 'text/css' ? '#' : item.path === book.navigationPath ? '≡' : '〈/〉'))}
    <p className="resource-heading">{t('资源 · {0}', groups.assets.length)}</p>
    {groups.assets.map(item => <p className="asset-item" key={item.id} title={item.path}>{label(item, false)}</p>)}
  </>;
}
