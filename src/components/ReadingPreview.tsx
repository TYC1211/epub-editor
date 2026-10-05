import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReadingAnchor } from '../core/readingPosition';
import { createPreviewDocument, readPreviewEvent, type PreviewDocument, type PreviewSettings } from '../core/previewBridge';

interface Props { html: string; selected: string | null; onSelect: (id: string) => void;
  onNavigate?: (href: string) => void; fragment?: string; navigationKey?: number;
  initialScroll?: number; onScroll?: (position: number) => void; zoom?: number;
  locateRequest?: { key: number; id: string } | null }

export default function ReadingPreview({ html, selected, onSelect, onNavigate, fragment, navigationKey, initialScroll = 0, onScroll, zoom = 100, locateRequest }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const callbacks = useRef({ selected, onSelect, onNavigate, fragment, navigationKey, onScroll, zoom });
  const [prepared, setPrepared] = useState<{ input: string; document: PreviewDocument } | null>(null);
  const document = prepared?.input === html ? prepared.document : null;
  const [readyChannel, setReadyChannel] = useState<string | null>(null);
  const scroll = useRef(initialScroll);
  const anchor = useRef<ReadingAnchor | null>(null);
  const appliedNavigation = useRef<string | null>(null);
  const loading = useRef(true);
  const locatedRequest = useRef<number | null>(null);
  callbacks.current = { selected, onSelect, onNavigate, fragment, navigationKey, onScroll, zoom };
  // DOMParser may reenter window message handlers. Never prepare a document during
  // render; retire the previous load's listener before parsing the next one.
  useLayoutEffect(() => {
    setPrepared({ input: html, document: createPreviewDocument(html, window.location.origin) });
  }, [html]);
  function send(command: object) {
    // The sandbox has an opaque origin, never allow-same-origin. Channel and Window checks protect replies.
    if (document) frame.current?.contentWindow?.postMessage({ ...command, channel: document.channel }, '*');
  }
  function initialize() {
    const current = callbacks.current;
    const settings: PreviewSettings = { selected: current.selected, scroll: scroll.current, anchor: anchor.current,
      zoom: current.zoom, fragment: current.fragment, navigation: `${current.navigationKey ?? 0}:${current.fragment ?? ''}`,
      appliedNavigation: appliedNavigation.current };
    send({ type: 'init', settings });
  }
  useLayoutEffect(() => {
    loading.current = true;
    if (!document) return;
    const receive = (event: MessageEvent) => {
      const message = readPreviewEvent(event, frame.current?.contentWindow, document);
      if (!message) return;
      if (message.type === 'ready') initialize();
      else if (message.type === 'position') {
        if (loading.current) setReadyChannel(document.channel);
        loading.current = false;
        scroll.current = message.scroll; anchor.current = message.anchor;
        callbacks.current.onScroll?.(message.scroll);
      } else if (message.type === 'select') {
        if (message.navigation !== undefined) {
          const current = callbacks.current;
          if (message.navigation !== `${current.navigationKey ?? 0}:${current.fragment ?? ''}`) return;
          appliedNavigation.current = message.navigation;
        }
        callbacks.current.onSelect(message.id);
      } else if (message.type === 'navigate') callbacks.current.onNavigate?.(message.href);
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [document]);
  useEffect(() => { send({ type: 'select', id: selected }); }, [selected]);
  useEffect(() => {
    if (!document || !locateRequest || loading.current || readyChannel !== document.channel ||
      locatedRequest.current === locateRequest.key || !document.nodes.has(locateRequest.id)) return;
    locatedRequest.current = locateRequest.key;
    send({ type: 'locate-selection', id: locateRequest.id });
  }, [locateRequest, readyChannel, document]);
  useEffect(() => { send({ type: 'locate', fragment, navigation: `${navigationKey ?? 0}:${fragment ?? ''}` }); }, [fragment, navigationKey]);
  useLayoutEffect(() => {
    if (!loading.current) send({ type: 'zoom', zoom });
  }, [zoom]);
  // Retire authentication while preparing, without an intermediate blank navigation.
  return !prepared ? null : <iframe ref={frame} title="阅读预览" className="reading-frame"
    aria-busy={!document || readyChannel !== document.channel} style={{ visibility: document && readyChannel === document.channel ? 'visible' : 'hidden' }}
    sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={prepared.document.html} onLoad={initialize} />;
}
