import { useEffect, useMemo, useRef, useState } from 'react';
import { diffContextRows, diffHunks, type DiffRow, type SourceDiff } from '../core/sourceDiff';

export default function SourceDiffView({ diff }: { diff: SourceDiff }) {
  const [onlyChanges, setOnlyChanges] = useState(true);
  const [active, setActive] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  const hunks = useMemo(() => diffHunks(diff.lines), [diff.lines]);
  const rows = useMemo<DiffRow[]>(() => onlyChanges ? diffContextRows(diff.lines) : diff.lines.map((_, index) => ({ kind: 'line', index })), [diff.lines, onlyChanges]);
  useEffect(() => { setActive(0); }, [diff]);
  useEffect(() => {
    const container = viewport.current;
    const hunk = hunks[active];
    const row = hunk && container?.querySelector<HTMLElement>(`[data-diff-index="${hunk.from}"]`);
    if (!container || !row) return;
    container.scrollTop += row.getBoundingClientRect().top - container.getBoundingClientRect().top - container.clientHeight / 2 + row.getBoundingClientRect().height / 2;
  }, [active, hunks, onlyChanges]);
  return <section className="diff-panel" aria-label="源码逐行差异">
    {diff.error ? <p role="status">{diff.error}</p> : <><p>新增 {diff.added} 行，删除 {diff.removed} 行；修改一行显示为删除旧行和新增新行。</p>
      <div className="diff-controls"><button disabled={!hunks.length || active === 0} onClick={() => setActive(index => index - 1)}>上一处</button>
        <span role="status">{hunks.length ? `改动 ${active + 1} / ${hunks.length}` : '没有改动区段'}</span>
        <button disabled={!hunks.length || active >= hunks.length - 1} onClick={() => setActive(index => index + 1)}>下一处</button>
        <label><input type="checkbox" checked={onlyChanges} onChange={event => setOnlyChanges(event.target.checked)} />仅看改动（含上下文）</label></div>
      <div ref={viewport} className="diff-lines" tabIndex={0} aria-label="可滚动的源码差异"><table><thead><tr><th>原行</th><th>当前行</th><th>类型</th><th>内容</th></tr></thead><tbody>
        {rows.map((row, index) => {
          if (row.kind === 'skip') return <tr key={`skip-${index}`} className="diff-skip"><td colSpan={4}>省略 {row.count} 行未变内容</td></tr>;
          const line = diff.lines[row.index];
          const hunk = hunks[active];
          const selected = !!hunk && row.index >= hunk.from && row.index < hunk.to;
          return <tr key={row.index} data-diff-index={row.index} data-active-change={selected || undefined} className={`diff-${line.kind}`}>
            <td>{line.originalLine ?? '—'}</td><td>{line.currentLine ?? '—'}</td><td>{line.kind === 'insert' ? '+' : line.kind === 'delete' ? '−' : '='}</td>
            <td><code>{line.text.replace(/\r\n$|\r$|\n$/, '')}</code><small>{line.text.endsWith('\r\n') ? 'CRLF' : line.text.endsWith('\n') ? 'LF' : line.text.endsWith('\r') ? 'CR' : '无换行'}</small></td>
          </tr>;
        })}</tbody></table></div></>}
  </section>;
}
