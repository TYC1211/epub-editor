import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from '../i18n';

interface Props {
  view: 'code' | 'reading';
  disabled: boolean;
  canResize: () => boolean;
  children: [ReactNode, ReactNode];
}
const constrain = (value: number) => Math.round(Math.max(30, Math.min(70, value)) * 10) / 10;

export default function ResizableSplit({ view, disabled, canResize, children }: Props) {
  const { t } = useTranslation();
  const [percent, setPercent] = useState(50);
  const [dragging, setDragging] = useState(false);
  const separator = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointer: number; x: number; width: number; initial: number } | null>(null);

  function finish(cancel = false) {
    const current = drag.current;
    if (!current) return;
    drag.current = null;
    if (cancel) setPercent(current.initial);
    setDragging(false);
    if (separator.current?.hasPointerCapture(current.pointer)) separator.current.releasePointerCapture(current.pointer);
  }
  useEffect(() => {
    if (disabled) finish(true);
  }, [disabled]);
  useEffect(() => {
    const cancel = () => finish(true);
    window.addEventListener('blur', cancel);
    window.addEventListener('resize', cancel);
    return () => { window.removeEventListener('blur', cancel); window.removeEventListener('resize', cancel); };
  }, []);

  return <div className={`split-view show-${view}`} style={{ '--source-share': `${percent}fr`, '--reading-share': `${100 - percent}fr` } as CSSProperties}>
    {children[0]}
    <div ref={separator} className="pane-separator" role="separator" aria-label={t('调整源码与阅读宽度')} aria-orientation="vertical"
      aria-valuemin={30} aria-valuemax={70} aria-valuenow={percent} aria-valuetext={t('源码 {0}%，阅读 {1}%', percent, Math.round((100 - percent) * 10) / 10)}
      aria-disabled={disabled} tabIndex={disabled ? -1 : 0} title={t('拖动调整宽度；左右方向键调整，Home/End 到边界，Enter 恢复等宽，Esc 取消拖动')}
      onPointerDown={event => {
        if (event.button !== 0 || !event.isPrimary) return;
        if (!canResize()) { event.preventDefault(); return; }
        if (drag.current) return;
        const width = event.currentTarget.parentElement!.clientWidth - event.currentTarget.offsetWidth;
        if (width <= 0) return;
        event.preventDefault(); event.currentTarget.focus();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { pointer: event.pointerId, x: event.clientX, width, initial: percent };
        setDragging(true);
      }}
      onPointerMove={event => {
        const current = drag.current;
        if (current?.pointer !== event.pointerId) return;
        if (!canResize()) { finish(true); return; }
        setPercent(constrain(current.initial + (event.clientX - current.x) / current.width * 100));
      }}
      onPointerUp={event => { if (drag.current?.pointer === event.pointerId) finish(!canResize()); }}
      onPointerCancel={event => { if (drag.current?.pointer === event.pointerId) finish(true); }}
      onLostPointerCapture={event => { if (drag.current?.pointer === event.pointerId) finish(!canResize()); }}
      onDoubleClick={() => { if (canResize() && !drag.current) setPercent(50); }}
      onKeyDown={event => {
        if (event.defaultPrevented) return;
        if (event.key === 'Escape' && drag.current) { event.preventDefault(); finish(true); return; }
        if (!canResize() || drag.current || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
        const step = event.shiftKey ? 10 : 2;
        if (event.key === 'ArrowLeft') setPercent(value => constrain(value - step));
        else if (event.key === 'ArrowRight') setPercent(value => constrain(value + step));
        else if (event.key === 'Home') setPercent(30);
        else if (event.key === 'End') setPercent(70);
        else if (event.key === 'Enter') setPercent(50);
        else return;
        event.preventDefault();
      }}><span aria-hidden="true" /></div>
    {children[1]}
    {dragging && <div className="split-drag-shield" aria-hidden="true" />}
  </div>;
}
