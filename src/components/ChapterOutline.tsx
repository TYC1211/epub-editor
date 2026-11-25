import type { KeyboardEventHandler } from 'react';
import type { ChapterOutline as Outline } from '../core/outline';

interface Props { outline: Outline | null; disabled: boolean; selected: string | null; onLocate: (id: string) => void; onClose: () => void;
  onKeyDown: KeyboardEventHandler<HTMLElement> }
export default function ChapterOutline({ outline, disabled, selected, onLocate, onClose, onKeyDown }: Props) {
  return <section id="chapter-outline" className="outline-panel" aria-label="当前章节大纲" onKeyDown={onKeyDown}>
    <div className="check-title"><strong>当前章节大纲 · {outline?.headings.length ?? 0} 个标题</strong><button onClick={onClose}>关闭大纲</button></div>
    {disabled && <p role="status">请等待预览同步，并完成或取消当前文字编辑后再定位标题。</p>}
    {!outline?.headings.length && <p>当前章节没有标题。</p>}
    <ol>{outline?.headings.map(heading => <li key={heading.nodeId} style={{ paddingLeft: `${(heading.level - 1) * 12}px` }}>
      <button disabled={disabled} aria-label={`H${heading.level} ${heading.label}`} aria-current={selected === heading.nodeId ? 'location' : undefined} onClick={() => onLocate(heading.nodeId)}>
        <span>H{heading.level}</span>{heading.label}</button>
    </li>)}</ol>
    {outline?.truncated && <p>仅显示前 500 个标题，原文件内容不变。</p>}
  </section>;
}
