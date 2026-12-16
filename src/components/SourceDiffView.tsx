import { useEffect, useMemo, useRef, useState } from 'react';
import { diffContextRows, diffHunks, type DiffRow, type SourceDiff } from '../core/sourceDiff';
import { useTranslation } from '../i18n';

export default function SourceDiffView({ diff }: { diff: SourceDiff }) {
  const { t, diagnostic } = useTranslation();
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
  return <section className="diff-panel" aria-label={t('源码逐行差异')}>
    {diff.error ? <p role="status">{diagnostic(diff.error)}</p> : <><p>{t('新增 {0} 行，删除 {1} 行；修改一行显示为删除旧行和新增新行。', diff.added, diff.removed)}</p>
      <div className="diff-controls"><button disabled={!hunks.length || active === 0} onClick={() => setActive(index => index - 1)}>{t('上一处')}</button>
        <span role="status">{hunks.length ? t('改动 {0} / {1}', active + 1, hunks.length) : t('没有改动区段')}</span>
        <button disabled={!hunks.length || active >= hunks.length - 1} onClick={() => setActive(index => index + 1)}>{t('下一处')}</button>
        <label><input type="checkbox" checked={onlyChanges} onChange={event => setOnlyChanges(event.target.checked)} />{t('仅看改动（含上下文）')}</label></div>
      <div ref={viewport} className="diff-lines" tabIndex={0} aria-label={t('可滚动的源码差异')}><table><thead><tr><th>{t('原行')}</th><th>{t('当前行')}</th><th>{t('类型')}</th><th>{t('内容')}</th></tr></thead><tbody>
        {rows.map((row, index) => {
          if (row.kind === 'skip') return <tr key={`skip-${index}`} className="diff-skip"><td colSpan={4}>{t('省略 {0} 行未变内容', row.count)}</td></tr>;
          const line = diff.lines[row.index];
          const hunk = hunks[active];
          const selected = !!hunk && row.index >= hunk.from && row.index < hunk.to;
          return <tr key={row.index} data-diff-index={row.index} data-active-change={selected || undefined} className={`diff-${line.kind}`}>
            <td>{line.originalLine ?? '—'}</td><td>{line.currentLine ?? '—'}</td><td>{line.kind === 'insert' ? '+' : line.kind === 'delete' ? '−' : '='}</td>
            <td><code>{line.text.replace(/\r\n$|\r$|\n$/, '')}</code><small>{line.text.endsWith('\r\n') ? 'CRLF' : line.text.endsWith('\n') ? 'LF' : line.text.endsWith('\r') ? 'CR' : t('无换行')}</small></td>
          </tr>;
        })}</tbody></table></div></>}
  </section>;
}
