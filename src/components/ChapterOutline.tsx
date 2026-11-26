import { useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type KeyboardEventHandler } from 'react';
import type { ChapterOutline as Outline } from '../core/outline';
import { revealInScrollContainer } from './revealInScrollContainer';

interface Props { outline: Outline | null; disabled: boolean; selected: string | null; onLocate: (id: string) => void; onClose: () => void;
  onKeyDown: KeyboardEventHandler<HTMLElement> }
export default function ChapterOutline({ outline, disabled, selected, onLocate, onClose, onKeyDown }: Props) {
  const list = useRef<HTMLOListElement>(null);
  const [focusedHeading, setFocusedHeading] = useState<string | null>(null);
  const headings = outline?.headings ?? [];
  const selectedHeading = headings.find(heading => heading.nodeId === selected)?.nodeId;
  const tabHeading = headings.some(heading => heading.nodeId === focusedHeading) ? focusedHeading : selectedHeading ?? headings[0]?.nodeId;
  useLayoutEffect(() => {
    const container = list.current;
    if (!container || !selectedHeading) return;
    const item = container.querySelector<HTMLButtonElement>('button[aria-current="location"]');
    if (item) revealInScrollContainer(container, item);
  }, [selectedHeading]);

  function browseHeadings(event: ReactKeyboardEvent<HTMLButtonElement>, index: number) {
    const container = list.current;
    if (!container || disabled || event.currentTarget !== event.currentTarget.ownerDocument.activeElement ||
      event.defaultPrevented || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
      event.shiftKey || event.getModifierState('AltGraph')) return;
    let next: number;
    switch (event.key) {
      case 'ArrowUp': next = Math.max(0, index - 1); break;
      case 'ArrowDown': next = Math.min(headings.length - 1, index + 1); break;
      case 'Home': next = 0; break;
      case 'End': next = headings.length - 1; break;
      default: return;
    }
    const target = container.querySelectorAll<HTMLButtonElement>('button')[next];
    if (!target) return;
    event.preventDefault();
    if (target !== event.currentTarget) target.focus({ preventScroll: true });
    revealInScrollContainer(container, target);
  }

  return <section id="chapter-outline" className="outline-panel" aria-label="当前章节大纲" onKeyDown={onKeyDown}>
    <div className="check-title"><strong>当前章节大纲 · {outline?.headings.length ?? 0} 个标题</strong><button onClick={onClose}>关闭大纲</button></div>
    {disabled && <p role="status">请等待预览同步，并完成或取消当前文字编辑后再定位标题。</p>}
    {!outline?.headings.length && <p>当前章节没有标题。</p>}
    <ol ref={list} tabIndex={!disabled && headings.length ? -1 : undefined}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocusedHeading(null); }}>
      {headings.map((heading, index) => <li key={heading.nodeId} style={{ paddingLeft: `${(heading.level - 1) * 12}px` }}>
        <button disabled={disabled} tabIndex={!disabled && tabHeading === heading.nodeId ? 0 : -1} aria-label={`H${heading.level} ${heading.label}`}
          aria-current={selected === heading.nodeId ? 'location' : undefined} onFocus={() => setFocusedHeading(heading.nodeId)}
          onKeyDown={event => browseHeadings(event, index)} onClick={() => onLocate(heading.nodeId)}>
          <span>H{heading.level}</span>{heading.label}</button>
      </li>)}
    </ol>
    {outline?.truncated && <p>仅显示前 500 个标题，原文件内容不变。</p>}
  </section>;
}
