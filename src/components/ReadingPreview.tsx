import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReadingAnchor } from '../core/readingPosition';
import { createPreviewDocument, readCapturedPreviewPosition, readPreviewEvent, type PreviewDocument, type PreviewSettings } from '../core/previewBridge';
import { useTranslation } from '../i18n';

interface Props { html: string; selected: string | null; onSelect: (id: string) => boolean;
  onNavigate?: (href: string, focusRequest?: number) => void; fragment?: string; navigationKey?: number; navigationFocus?: number;
  claimChapterFocus?: () => boolean;
  initialScroll?: number; onScroll?: (position: number) => void; zoom?: number;
  locateRequest?: { key: number; id: string } | null }

export default function ReadingPreview({ html, selected, onSelect, onNavigate, fragment, navigationKey, navigationFocus,
  claimChapterFocus, initialScroll = 0, onScroll, zoom = 100, locateRequest }: Props) {
  const { t, locale } = useTranslation();
  const frame = useRef<HTMLIFrameElement>(null);
  const key = navigationKey ?? 0;
  const navigation = fragment === '' ? `${key}#` : `${key}:${fragment ?? ''}`;
  const callbacks = useRef({ selected, onSelect, onNavigate, fragment, navigation, onScroll, zoom, claimChapterFocus, locale });
  const [prepared, setPrepared] = useState<{ input: string; document: PreviewDocument } | null>(null);
  const document = prepared?.input === html ? prepared.document : null;
  const [readyChannel, setReadyChannel] = useState<string | null>(null);
  const [anchorAcknowledgement, setAnchorAcknowledgement] = useState<{ channel: string; navigation: string } | null>(null);
  const scroll = useRef(initialScroll);
  const anchor = useRef<ReadingAnchor | null>(null);
  const appliedNavigation = useRef<string | null>(null);
  const loading = useRef(true);
  const previousSelection = useRef(selected);
  const pendingSelection = useRef<string | null>(null);
  const locatedRequest = useRef<number | null>(null);
  const captureSequence = useRef(0);
  callbacks.current = { selected, onSelect, onNavigate, fragment, navigation, onScroll, zoom, claimChapterFocus, locale };
  // DOMParser may reenter window message handlers. Never prepare a document during
  // render; retire the previous load's listener before parsing the next one.
  useLayoutEffect(() => {
    let active = true, settled = false;
    let timer: number | undefined, receive: ((event: MessageEvent) => void) | undefined;
    const retire = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      if (receive) window.removeEventListener('message', receive);
    };
    const prepare = () => {
      if (!active || settled) return;
      settled = true; retire();
      const next = createPreviewDocument(html, window.location.origin);
      if (active) setPrepared({ input: html, document: next });
    };
    const previous = prepared?.document, target = frame.current?.contentWindow;
    if (!previous || !target) prepare();
    else {
      // Normal old-frame listeners are already retired. Read only an exact,
      // solicited position before replacing the browsing context; a queued rAF
      // scroll report may not have reached us yet. Never call parent callbacks.
      const request = String(++captureSequence.current);
      receive = event => {
        if (!active || settled) return;
        const position = readCapturedPreviewPosition(event, target, previous, request);
        if (position === undefined) return;
        if (position) {
          scroll.current = position.scroll; anchor.current = position.anchor;
          const current = callbacks.current;
          // The old frame may have navigated before its selection acknowledgement
          // arrived. Do not replay that navigation over the captured manual scroll.
          if (position.appliedNavigation === current.navigation)
            appliedNavigation.current = position.appliedNavigation;
        }
        prepare();
      };
      window.addEventListener('message', receive);
      // A gone/unresponsive old bridge must not block a new complete display.
      // Fall back once to the last authenticated metadata, never retry or accept
      // a late reply after this input/component has retired.
      timer = window.setTimeout(prepare, 1000);
      target.postMessage({ type: 'capture-position', channel: previous.channel, request }, '*');
    }
    return () => { active = false; retire(); };
  }, [html]);
  function send(command: object) {
    // The sandbox has an opaque origin, never allow-same-origin. Channel and Window checks protect replies.
    if (document) frame.current?.contentWindow?.postMessage({ ...command, channel: document.channel }, '*');
  }
  function initialize() {
    // Resolve the embedding frame's layout before the child restores scroll.
    // Firefox can deliver its ready message before the new frame has a viewport.
    frame.current?.getBoundingClientRect();
    const current = callbacks.current;
    const settings: PreviewSettings = { selected: current.selected, scroll: scroll.current, anchor: anchor.current,
      zoom: current.zoom, fragment: current.fragment, navigation: current.navigation,
      appliedNavigation: appliedNavigation.current, focusRestoredPosition: current.fragment === undefined && !!current.claimChapterFocus,
      locale: current.locale };
    send({ type: 'init', settings });
  }
  useLayoutEffect(() => {
    loading.current = true;
    if (!document) return;
    const recordNavigation = (navigation: string) => {
      if (navigation !== callbacks.current.navigation) return false;
      appliedNavigation.current = navigation;
      if (callbacks.current.claimChapterFocus) setAnchorAcknowledgement({ channel: document.channel, navigation });
      return true;
    };
    const receive = (event: MessageEvent) => {
      const message = readPreviewEvent(event, frame.current?.contentWindow, document);
      if (!message) return;
      if (message.type === 'ready') initialize();
      else if (message.type === 'position') {
        if (loading.current) setReadyChannel(document.channel);
        loading.current = false;
        scroll.current = message.scroll; anchor.current = message.anchor;
        callbacks.current.onScroll?.(message.scroll);
      } else if (message.type === 'fragment-applied') {
        recordNavigation(message.navigation);
      } else if (message.type === 'select') {
        if (message.navigation !== undefined && !recordNavigation(message.navigation)) return;
        // The user already chose a visible block in this frame. A delayed
        // acceptance must not locate it again after subsequent manual scrolling.
        // Rejected clicks (for example during pending editing) stay unchanged.
        if (callbacks.current.onSelect(message.id)) send({ type: 'select', id: message.id, locate: false });
      } else if (message.type === 'navigate') {
        const fromFocusedFrame = window.document.hasFocus() && window.document.activeElement === frame.current;
        callbacks.current.onNavigate?.(message.href, fromFocusedFrame ? message.focusRequest : undefined);
      }
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [document]);
  useEffect(() => {
    const ready = document !== null && !loading.current && readyChannel === document.channel;
    if (previousSelection.current !== selected) {
      previousSelection.current = selected;
      pendingSelection.current = ready ? null : selected;
    }
    if (!ready) return;
    // Initialization may already highlight a new selection without locating it.
    // Carry only a selection change across readiness, never the initial draft selection.
    const locate = pendingSelection.current !== null && pendingSelection.current === selected;
    pendingSelection.current = null;
    send({ type: locate ? 'locate-selection' : 'select', id: selected });
  }, [selected, readyChannel, document]);
  useEffect(() => {
    if (!document || !locateRequest || loading.current || readyChannel !== document.channel ||
      locatedRequest.current === locateRequest.key || !document.nodes.has(locateRequest.id)) return;
    locatedRequest.current = locateRequest.key;
    send({ type: 'locate-selection', id: locateRequest.id });
  }, [locateRequest, readyChannel, document]);
  useEffect(() => { send({ type: 'locate', fragment, navigation, focusRequest: navigationFocus }); }, [fragment, navigation, navigationFocus]);
  useEffect(() => {
    const target = frame.current;
    if (!document || !target || loading.current || readyChannel !== document.channel) return;
    if (fragment !== undefined && (anchorAcknowledgement?.channel !== document.channel || anchorAcknowledgement.navigation !== navigation)) return;
    if (!claimChapterFocus?.()) return;
    target.focus({ preventScroll: true });
    if (window.document.activeElement === target) send({ type: 'focus-navigation', navigation });
  }, [anchorAcknowledgement, claimChapterFocus, document, fragment, navigation, readyChannel]);
  useLayoutEffect(() => {
    // The bridge can apply zoom before its first position report reaches us.
    send({ type: 'zoom', zoom });
  }, [zoom]);
  useEffect(() => { send({ type: 'locale', locale }); }, [locale, document]);
  // Retire authentication while preparing, without an intermediate blank navigation.
  // A new complete document gets a new browsing context; selection/zoom keep it.
  return !prepared ? null : <iframe key={prepared.document.channel} ref={frame} title={t('阅读预览')} className="reading-frame"
    aria-busy={!document || readyChannel !== document.channel} style={{ visibility: document && readyChannel === document.channel ? 'visible' : 'hidden' }}
    sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={prepared.document.html} onLoad={initialize} />;
}
