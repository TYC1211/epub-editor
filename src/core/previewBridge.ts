import { resolveReadingAnchor, type ReadingAnchor } from './readingPosition';

const MAX_SCROLL = 10_000_000;
const text = (value: unknown, maximum = 2_000_000): value is string => typeof value === 'string' && value.length <= maximum;
function readingAnchor(value: unknown): value is ReadingAnchor | null {
  if (value === null) return true;
  if (!value || typeof value !== 'object') return false;
  const anchor = value as ReadingAnchor;
  return !!anchor.block && text(anchor.block.id) && text(anchor.block.text) && text(anchor.previous) && text(anchor.next) &&
    Number.isSafeInteger(anchor.count) && anchor.count > 0 && anchor.count <= 1_000_000 &&
    Number.isSafeInteger(anchor.index) && anchor.index >= 0 && anchor.index < anchor.count &&
    Number.isFinite(anchor.fraction) && Math.abs(anchor.fraction) <= MAX_SCROLL;
}

type PreviewPayload =
  { type: 'ready' } |
  { type: 'position'; scroll: number; anchor: ReadingAnchor | null } |
  { type: 'select'; id: string; navigation?: string } |
  { type: 'fragment-applied'; navigation: string } |
  { type: 'navigate'; href: string; focusRequest?: number };
export type PreviewEvent = PreviewPayload & { channel: string };
export interface PreviewDocument { html: string; channel: string; nodes: Set<string>; links: Set<string> }
export interface PreviewPosition { scroll: number; anchor: ReadingAnchor | null }
export interface CapturedPreviewPosition extends PreviewPosition { appliedNavigation: string | null }
export interface PreviewSettings {
  selected: string | null; scroll: number; anchor: ReadingAnchor | null; zoom: number;
  fragment?: string; navigation: string; appliedNavigation: string | null; focusRestoredPosition?: boolean;
  locale?: 'zh-CN' | 'en';
}

/** Opaque-origin frames require '*' as the destination, so authenticate source, origin and load channel. */
export function readPreviewEvent(event: Pick<MessageEvent, 'source' | 'origin' | 'data'>, target: Window | null | undefined, document: PreviewDocument): PreviewEvent | null {
  if (!target || event.source !== target || event.origin !== 'null') return null;
  const data = event.data as Partial<PreviewEvent> | null;
  if (!data || typeof data !== 'object' || data.channel !== document.channel) return null;
  if (data.type === 'ready') return data as PreviewEvent;
  if (data.type === 'position' && Number.isSafeInteger(data.scroll) && data.scroll! >= 0 && data.scroll! <= MAX_SCROLL && readingAnchor(data.anchor)) return data as PreviewEvent;
  if (data.type === 'select' && text(data.id, 128) && document.nodes.has(data.id) &&
    (data.navigation === undefined || text(data.navigation, 8192))) return data as PreviewEvent;
  if (data.type === 'fragment-applied' && text(data.navigation, 8192)) return data as PreviewEvent;
  if (data.type === 'navigate' && text(data.href) && document.links.has(data.href) &&
    (data.focusRequest === undefined || (Number.isSafeInteger(data.focusRequest) && data.focusRequest > 0))) return data as PreviewEvent;
  return null;
}

/** A solicited snapshot is metadata for this component only, never a normal preview event. */
export function readCapturedPreviewPosition(event: Pick<MessageEvent, 'source' | 'origin' | 'data'>,
  target: Window | null | undefined, document: PreviewDocument, request: string): CapturedPreviewPosition | null | undefined {
  if (!target || event.source !== target || event.origin !== 'null' || !text(request, 128) || !request) return undefined;
  const data = event.data;
  if (!data || typeof data !== 'object' || data.type !== 'captured-position' || data.channel !== document.channel || data.request !== request) return undefined;
  if (data.position === null) return null;
  const position = data.position;
  if (!position || typeof position !== 'object' || !Number.isSafeInteger(position.scroll) || position.scroll < 0 ||
    position.scroll > MAX_SCROLL || !readingAnchor(position.anchor) ||
    !(position.appliedNavigation === null || text(position.appliedNavigation, 8192))) return undefined;
  return { scroll: position.scroll, anchor: position.anchor, appliedNavigation: position.appliedNavigation };
}

// Serialized into the iframe after TypeScript compilation. Keep this function self-contained:
// no imports, captured constants, book code, eval, network access or source-edit commands.
function runPreviewBridge(resolveAnchor: typeof resolveReadingAnchor, channel: string, parentOrigin: string, deferredBody = false) {
  if (deferredBody) {
    const content = document.querySelector<HTMLTemplateElement>('body > template[data-preview-content]');
    if (!content) throw new Error('预览正文未完成准备');
    content.replaceWith(content.content);
    // Connect the whole body once, not incrementally during HTML parsing. Force
    // its first layout while the document is loading so local fonts/images keep
    // their normal load lifecycle before the existing initialization handshake.
    void document.body.offsetWidth;
  }
  let initialized = false;
  let pending: PreviewSettings | null = null;
  let appliedNavigation: string | null = null;
  let navigationFocus: { navigation: string; element: HTMLElement } | null = null;
  let deferredNavigationFocus: HTMLElement | null = null;
  let selectedId: string | null = null;
  let positionFrame = 0;
  let focusKey = 0;
  let keyboardLink: { key: number; element: HTMLAnchorElement } | null = null;
  const send = (event: PreviewPayload | { type: 'captured-position'; request: string; position: CapturedPreviewPosition | null }) =>
    window.parent.postMessage({ ...event, channel }, parentOrigin);
  // Plain list items, glossary entries, table rows, captions and preformatted blocks can anchor reading.
  // Skip containers that overlap a more precise nested anchor.
  const blocks = () => [...document.querySelectorAll<HTMLElement>(
    '[data-locatable], :is(li, dt, dd, tr, pre, figcaption, caption):not(:has(li, dt, dd, tr, pre, figcaption, caption, [data-locatable]))',
  )]
    .filter(element => element.getClientRects().length && element.getBoundingClientRect().height > 0);
  function capture() {
    const elements = blocks();
    const index = elements.findIndex(element => element.getBoundingClientRect().bottom > 0);
    const element = elements[index];
    const rect = element?.getBoundingClientRect();
    const anchor: ReadingAnchor | null = element && rect ? {
      block: { id: element.id, text: element.textContent ?? '' }, index, count: elements.length,
      previous: elements[index - 1]?.textContent ?? '', next: elements[index + 1]?.textContent ?? '',
      fraction: -rect.top / Math.max(1, rect.height),
    } : null;
    return { scroll: Math.min(10_000_000, Math.max(0, Math.round(window.scrollY))), anchor };
  }
  function reportPosition() { if (initialized) send({ type: 'position', ...capture() }); }
  function restorePosition(position: { scroll: number; anchor: ReadingAnchor | null }) {
    const elements = blocks();
    const index = position.anchor ? resolveAnchor(position.anchor, elements.map(element => ({ id: element.id, text: element.textContent ?? '' }))) : null;
    const target = index === null ? null : elements[index];
    const y = target && position.anchor ? target.getBoundingClientRect().top + window.scrollY + position.anchor.fraction * target.getBoundingClientRect().height : position.scroll;
    window.scrollTo(0, y);
  }
  function highlight(id: string | null, locate: boolean, explicit = false) {
    const changed = selectedId !== id;
    selectedId = id;
    document.querySelectorAll('[data-selected]').forEach(node => node.removeAttribute('data-selected'));
    if (!id) return;
    const target = [...document.querySelectorAll<HTMLElement>('[data-source-node]')].find(element => element.dataset.sourceNode === id);
    target?.setAttribute('data-selected', 'true');
    // A late/repeated initial selection must not override a restored or manually scrolled position.
    if (target && locate && (changed || explicit)) {
      const rect = target.getBoundingClientRect();
      if (rect.top < 16 || rect.bottom > window.innerHeight - 16) target.scrollIntoView({ block: 'center' });
    }
  }
  function focusReadingTarget(element: HTMLElement) {
    if (document.activeElement === element) return true;
    const temporary = !element.hasAttribute('tabindex');
    if (temporary) element.tabIndex = -1;
    element.focus({ preventScroll: true });
    const focused = document.activeElement === element;
    if (temporary) {
      const restore = () => element.removeAttribute('tabindex');
      if (focused) element.addEventListener('blur', restore, { once: true });
      else restore();
    }
    return focused;
  }
  const hasViewportFocus = () => document.hasFocus() && (document.activeElement === document.body || document.activeElement === document.documentElement);
  function locateFragment(fragment: string | undefined, navigation: string, focusRequest?: number) {
    // Only the originating, still-focused link can hand off focus in this frame.
    const origin = keyboardLink?.key === focusRequest ? keyboardLink : null;
    if (origin) keyboardLink = null;
    if (appliedNavigation === navigation) return;
    navigationFocus = null;
    deferredNavigationFocus = null;
    if (fragment === undefined) return;
    const element = fragment === '' ? document.documentElement : document.getElementById(fragment);
    if (!element) return;
    appliedNavigation = navigation;
    navigationFocus = { navigation, element };
    if (origin && document.hasFocus() && document.activeElement === origin.element) focusReadingTarget(element);
    if (element === document.documentElement || element === document.body) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      send({ type: 'fragment-applied', navigation });
      return;
    }
    element.scrollIntoView({ block: 'center' });
    if (element.dataset.sourceNode) send({ type: 'select', id: element.dataset.sourceNode, navigation });
  }
  function localizePreview(locale: 'zh-CN' | 'en') {
    const english = locale === 'en';
    document.title = english ? 'Reading preview' : '阅读预览';
    for (const notice of document.querySelectorAll<HTMLElement>('[data-preview-notice="unsupported-svg"]')) {
      notice.lang = locale;
      notice.textContent = english ? 'SVG preview is unavailable. The original and exported files retain the SVG.'
        : 'SVG 内容暂不支持预览；原文件与导出内容仍保留。';
    }
    for (const image of document.querySelectorAll<HTMLImageElement>('[data-preview-fallback-alt]')) {
      // The image may already declare a book language, so leave that attribute alone.
      image.alt = english ? 'Image format unavailable in preview' : '图片格式暂不支持预览';
    }
  }
  function initialize(settings: PreviewSettings) {
    if (initialized) return;
    initialized = true;
    appliedNavigation = settings.appliedNavigation;
    if (settings.locale) localizePreview(settings.locale);
    document.documentElement.style.zoom = `${settings.zoom}%`;
    restorePosition(settings);
    highlight(settings.selected, false);
    locateFragment(settings.fragment, settings.navigation);
    if (settings.focusRestoredPosition && settings.fragment === undefined) {
      // Keep the saved scroll. Give native Tab a starting point in the restored viewport.
      const block = window.scrollY > 0
        ? [...document.querySelectorAll<HTMLElement>('[data-locatable], li, dt, dd, td, th, pre, figcaption')].find(element => {
          const rect = element.getBoundingClientRect();
          return rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
        }) : null;
      navigationFocus = { navigation: settings.navigation, element: block ?? document.body };
    }
    document.documentElement.dataset.previewReady = 'true';
    reportPosition();
  }
  window.addEventListener('message', event => {
    if (event.source !== window.parent || event.origin !== parentOrigin || event.data?.channel !== channel) return;
    const command = event.data;
    if (command.type === 'capture-position') {
      if (typeof command.request === 'string' && command.request.length > 0 && command.request.length <= 128)
        send({ type: 'captured-position', request: command.request, position: initialized ? { ...capture(), appliedNavigation } : null });
    } else if (command.type === 'init') {
      pending = command.settings;
      if (document.readyState === 'complete' && pending) initialize(pending);
    } else if (command.type === 'locale' && (command.locale === 'en' || command.locale === 'zh-CN')) {
      if (pending) pending.locale = command.locale;
      if (initialized) localizePreview(command.locale);
    } else if (command.type === 'select') {
      if (pending) pending.selected = command.id;
      if (initialized) { highlight(command.id, command.locate !== false); reportPosition(); }
    } else if (command.type === 'locate-selection') {
      // Only an explicit parent request may locate an unchanged selection.
      // Never queue it in the bridge across initialization or another load.
      if (initialized) { highlight(command.id, true, true); reportPosition(); }
    } else if (command.type === 'zoom') {
      if (pending) pending.zoom = command.zoom;
      if (initialized) {
        const position = capture();
        document.documentElement.style.zoom = `${command.zoom}%`;
        restorePosition(position); reportPosition();
      }
    } else if (command.type === 'locate') {
      if (pending) {
        if (pending.navigation !== command.navigation) pending.focusRestoredPosition = false;
        pending.fragment = command.fragment; pending.navigation = command.navigation;
      }
      if (initialized) { locateFragment(command.fragment, command.navigation, command.focusRequest); reportPosition(); }
    } else if (command.type === 'focus-navigation' && initialized && navigationFocus && command.navigation === navigationFocus.navigation) {
      // A user who has advanced into or left the frame keeps the new focus.
      const { element } = navigationFocus;
      navigationFocus = null;
      if (hasViewportFocus() && !focusReadingTarget(element) && element.getClientRects().length) deferredNavigationFocus = element;
    }
  });
  document.addEventListener('click', event => {
    event.preventDefault();
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('[data-preview-notice]')) return;
    const link = target?.closest<HTMLElement>('a[data-book-href]');
    if (link?.dataset.bookHref) { keyboardLink = null; send({ type: 'navigate', href: link.dataset.bookHref }); return; }
    const block = target?.closest<HTMLElement>('[data-locatable]');
    if (block?.dataset.sourceNode) send({ type: 'select', id: block.dataset.sourceNode });
  });
  document.addEventListener('keydown', event => {
    if (deferredNavigationFocus && event.key === 'Tab' && event.isTrusted && !event.defaultPrevented && !event.isComposing &&
      !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const element = deferredNavigationFocus;
      deferredNavigationFocus = null;
      // Some engines accept the anchor focus only during real keyboard input.
      if (hasViewportFocus()) focusReadingTarget(element);
    }
    if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing || event.repeat ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.getModifierState('AltGraph')) return;
    const link = event.target;
    if (!(link instanceof HTMLAnchorElement) || !link.dataset.bookHref) return;
    event.preventDefault();
    keyboardLink = { key: ++focusKey, element: link };
    send({ type: 'navigate', href: link.dataset.bookHref, focusRequest: keyboardLink.key });
  });
  const clearDeferredFocus = () => { deferredNavigationFocus = null; };
  const cancelNavigationFocus = () => { navigationFocus = null; clearDeferredFocus(); };
  document.addEventListener('pointerdown', cancelNavigationFocus);
  document.addEventListener('focusin', clearDeferredFocus);
  window.addEventListener('blur', cancelNavigationFocus);
  window.addEventListener('scroll', () => {
    if (!initialized || positionFrame) return;
    positionFrame = window.requestAnimationFrame(() => { positionFrame = 0; reportPosition(); });
  });
  window.addEventListener('load', () => { if (pending) initialize(pending); });
  send({ type: 'ready' });
}

export function previewBridgeScript(channel: string, parentOrigin: string, deferredBody = false) {
  return `(${runPreviewBridge.toString()})(${resolveReadingAnchor.toString()},${JSON.stringify(channel)},${JSON.stringify(parentOrigin)},${deferredBody});`;
}

/** Add only our nonce-authorized bridge to the already sanitized, display-only document. */
export function createPreviewDocument(html: string, parentOrigin: string): PreviewDocument {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const channel = [...crypto.getRandomValues(new Uint8Array(24))].map(byte => byte.toString(16).padStart(2, '0')).join('');
  const policy = doc.querySelector<HTMLMetaElement>('meta[http-equiv="Content-Security-Policy"]')!;
  policy.content = `default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline' data:; script-src 'nonce-${channel}'; base-uri 'none'; form-action 'none'`;
  // Capture identities from the complete sanitized tree before making its body
  // inert for the iframe parser. Never derive these sets from template wrappers.
  const nodes = new Set([...doc.querySelectorAll<HTMLElement>('[data-source-node]')].map(element => element.dataset.sourceNode!));
  const links = new Set([...doc.querySelectorAll<HTMLElement>('a[data-book-href]')].map(element => element.dataset.bookHref!));
  const content = doc.createElement('template'); content.dataset.previewContent = 'true';
  while (doc.body.firstChild) content.content.appendChild(doc.body.firstChild);
  doc.body.append(content);
  const script = doc.createElement('script');
  script.setAttribute('nonce', channel);
  script.dataset.previewBridge = 'true';
  script.textContent = previewBridgeScript(channel, parentOrigin, true);
  doc.body.append(script);
  return { html: '<!doctype html>' + doc.documentElement.outerHTML, channel, nodes, links };
}
