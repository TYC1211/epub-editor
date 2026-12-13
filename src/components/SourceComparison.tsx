import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { sourceDiff } from '../core/sourceDiff';
import SourceDiffView from './SourceDiffView';

interface Props { pathLabel: ReactNode; original: string; current: string; pending: boolean; onClose: () => void }
function endings(text: string) {
  const crlf = (text.match(/\r\n/g) ?? []).length;
  const lf = (text.match(/\n/g) ?? []).length - crlf;
  const cr = (text.match(/\r/g) ?? []).length - crlf;
  return `CRLF ${crlf} · LF ${lf} · CR ${cr}`;
}
export default function SourceComparison({ pathLabel, original, current, pending, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [showDiff, setShowDiff] = useState(false);
  const diff = useMemo(() => showDiff ? sourceDiff(original, current) : null, [showDiff, original, current]);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="draft-dialog comparison-dialog" aria-labelledby="comparison-title" onCancel={onClose} onClose={onClose}>
    <div className="draft-header"><div><h2 id="comparison-title">原文对照</h2><p>{pathLabel} · {original === current ? '内容与原始文件一致' : '当前源码已修改'}</p></div><button onClick={onClose}>关闭对照</button></div>
    <p className="comparison-note">只读查看，不自动格式化或还原。文本框显示换行可能归一化；逐行差异保留实际换行并标明 CRLF/LF/CR。</p>
    <div className="comparison-tabs" aria-label="选择对照模式"><button aria-pressed={!showDiff} onClick={() => setShowDiff(false)}>并排源码</button><button aria-pressed={showDiff} onClick={() => setShowDiff(true)}>逐行差异</button></div>
    {pending && <p className="comparison-note">未提交的阅读侧文字不包含在当前源码中。</p>}
    {diff ? <SourceDiffView diff={diff} /> : <div className="comparison-columns">{[{ label: '原始源码', text: original }, { label: '当前源码', text: current }].map(({ label, text }) => <section key={label}>
      <h3>{label}</h3><p>{text.length.toLocaleString()} 个 UTF-16 字符 · {endings(text)}</p>
      <textarea aria-label={label} value={text} readOnly spellCheck={false} wrap="off" />
    </section>)}</div>}
  </dialog>;
}
