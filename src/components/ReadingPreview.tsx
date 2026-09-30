import { useEffect, useRef } from 'react';

interface Props { html: string; selected: string | null; onSelect: (id: string) => void;
  onNavigate?: (href: string) => void; fragment?: string; navigationKey?: number;
  initialScroll?: number; onScroll?: (position: number) => void }

export default function ReadingPreview({ html, selected, onSelect, onNavigate, fragment, navigationKey, initialScroll = 0, onScroll }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const callbacks = useRef({ selected, onSelect, onNavigate, fragment, onScroll });
  const scroll = useRef(initialScroll);
  callbacks.current = { selected, onSelect, onNavigate, fragment, onScroll };

  function highlight(id: string | null, locate: boolean) {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    doc.querySelectorAll('[data-selected]').forEach(node => node.removeAttribute('data-selected'));
    if (!id) return;
    const target = doc.querySelector<HTMLElement>(`[data-source-node="${id}"]`);
    target?.setAttribute('data-selected', 'true');
    if (target && locate) {
      const rect = target.getBoundingClientRect();
      if (rect.top < 16 || rect.bottom > (frame.current?.clientHeight ?? 0) - 16) {
        target.scrollIntoView({ block: 'center' });
      }
    }
  }

  useEffect(() => { highlight(selected, true); }, [selected]);
  function locateFragment() {
    const id = callbacks.current.fragment;
    if (!id) return;
    const element = frame.current?.contentDocument?.getElementById(id);
    element?.scrollIntoView({ block: 'center' });
    if (element?.dataset.sourceNode) callbacks.current.onSelect(element.dataset.sourceNode);
  }
  useEffect(() => { locateFragment(); }, [fragment, html, navigationKey]);
  return <iframe ref={frame} title="阅读预览" className="reading-frame"
    sandbox="allow-same-origin" referrerPolicy="no-referrer" srcDoc={html}
    onLoad={() => {
      const doc = frame.current?.contentDocument;
      if (!doc) return;
      frame.current?.contentWindow?.scrollTo(0, scroll.current);
      highlight(callbacks.current.selected, false);
      locateFragment();
      doc.addEventListener('click', event => {
        event.preventDefault();
        const target = event.target as Element;
        const link = target.closest<HTMLElement>('a[data-book-href]');
        if (link?.dataset.bookHref) { callbacks.current.onNavigate?.(link.dataset.bookHref); return; }
        const block = target.closest<HTMLElement>('[data-locatable]');
        if (block?.dataset.sourceNode) callbacks.current.onSelect(block.dataset.sourceNode);
      });
      doc.defaultView?.addEventListener('scroll', () => {
        scroll.current = doc.defaultView?.scrollY ?? 0;
        callbacks.current.onScroll?.(Math.min(10_000_000, Math.max(0, Math.round(scroll.current))));
      });
    }} />;
}
