import type { Chapter } from './xhtml';
import type { BookProject } from './epub';
import { budgetPreviewResources, createCssBudget, previewCss, sanitizeCss, sanitizeInlineStyle, stylesheetRelation, type BookResources } from './resources';
import { resolveBookReference } from './paths';

const xmlNamespace = 'http://www.w3.org/XML/1998/namespace';
const xhtmlNamespace = 'http://www.w3.org/1999/xhtml';
const allowed = new Set(['html', 'body', 'main', 'article', 'section', 'aside', 'nav', 'header', 'hgroup', 'footer', 'address', 'div', 'p', 'h1', 'h2', 'h3',
  'h4', 'h5', 'h6', 'span', 'bdi', 'bdo', 'ruby', 'rb', 'rt', 'rtc', 'rp', 'strong', 'em', 'b', 'i', 'u', 's', 'small', 'sup', 'sub',
  'abbr', 'dfn', 'cite', 'q', 'mark', 'kbd', 'samp', 'var', 'time', 'data', 'ins', 'del',
  'blockquote', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'br', 'wbr', 'hr', 'pre', 'code', 'a',
  'table', 'colgroup', 'col', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption', 'picture', 'img', 'figure', 'figcaption']);

function copyId(source: Element, target: Element) {
  const id = source.getAttributeNS(null, 'id') ?? source.getAttributeNS(xmlNamespace, 'id');
  if (id !== null) target.id = id;
}

function copyLanguage(source: Element, target: Element) {
  const language = source.getAttributeNS(xmlNamespace, 'lang') ?? source.getAttributeNS(null, 'lang');
  if (language !== null) target.setAttribute('lang', language);
}

export interface PreviewContext { book: BookProject; path: string; resources: BookResources }
export interface PreviewReport { html: string; unsupportedSvgCount: number }

/** Safe display document: only controlled book-local asset URLs, never book scripts. */
export function buildPreview(chapter: Chapter, context?: PreviewContext): string {
  return buildPreviewReport(chapter, context).html;
}

/** Metadata describes this derived document, not source totals or CSS visibility. */
export function buildPreviewReport(chapter: Chapter, context?: PreviewContext): PreviewReport {
  const resources = context ? budgetPreviewResources(context.resources) : null;
  const xml = new DOMParser().parseFromString(chapter.source, 'application/xhtml+xml');
  if (xml.querySelector('parsererror')) throw new Error('浏览器无法解析当前 XHTML。');
  const sourceElements = [xml.documentElement, ...xml.documentElement.querySelectorAll('*')];
  if (context && sourceElements.some(element => element.hasAttributeNS(xmlNamespace, 'base'))) {
    throw new Error('当前章节使用 xml:base，暂只支持源码编辑，不提供可能错误的资源预览。');
  }
  if (sourceElements.length !== chapter.nodes.length) throw new Error('预览节点与源码映射不一致。');
  const mapping = new Map(sourceElements.map((element, index) => [element, chapter.nodes[index]]));
  const svgContents = new Set<Element>();
  // querySelectorAll is in document order: mark the whole blocked subtree,
  // including XHTML styles/links inside foreignObject, without copying any of it.
  for (const element of sourceElements) {
    if ((element.namespaceURI === 'http://www.w3.org/2000/svg' && element.localName === 'svg') ||
      (element.parentElement && svgContents.has(element.parentElement))) svgContents.add(element);
  }
  const doc = document.implementation.createHTMLDocument('阅读预览');
  let unsupportedSvgCount = 0;
  function copy(node: Node): Node | null {
    if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
      return doc.createTextNode(node.textContent ?? '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return null;
    const element = node as Element;
    if (element.namespaceURI === 'http://www.w3.org/2000/svg' && element.localName === 'svg') {
      unsupportedSvgCount++;
      const notice = doc.createElement('span');
      notice.dataset.previewNotice = 'unsupported-svg';
      notice.className = 'preview-unsupported-svg'; notice.setAttribute('role', 'note');
      notice.textContent = 'SVG 内容暂不支持预览；原文件与导出内容仍保留。';
      return notice;
    }
    if (element.namespaceURI !== xhtmlNamespace || !allowed.has(element.localName)) return null;
    if (element.localName === 'img' && !context) return null;
    const target = doc.createElement(element.localName);
    const mapped = mapping.get(element)!;
    target.dataset.sourceNode = mapped.id;
    if (['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(mapped.name)) target.dataset.locatable = 'true';
    copyId(element, target);
    copyLanguage(element, target);
    for (const attribute of ['class', 'dir', 'title', 'alt', 'hidden']) {
      if (element.hasAttribute(attribute)) target.setAttribute(attribute, element.getAttribute(attribute)!);
    }
    if (element.localName === 'ol') {
      for (const attribute of ['start', 'reversed', 'type']) {
        if (element.hasAttribute(attribute)) target.setAttribute(attribute, element.getAttribute(attribute)!);
      }
    }
    if (['li', 'data'].includes(element.localName) && element.hasAttribute('value')) target.setAttribute('value', element.getAttribute('value')!);
    if (['time', 'ins', 'del'].includes(element.localName)) {
      const dateTime = element.getAttributeNS(null, 'datetime');
      if (dateTime !== null) target.setAttribute('datetime', dateTime);
    }
    if (element.localName === 'ins' || element.localName === 'del') {
      const cite = element.getAttributeNS(null, 'cite');
      if (cite !== null) target.setAttribute('cite', cite);
    }
    if (element.localName === 'colgroup' || element.localName === 'col') {
      const span = element.getAttributeNS(null, 'span');
      if (span !== null) target.setAttribute('span', span);
    }
    if (context) {
      const { path } = context;
      if (element.hasAttribute('style')) target.setAttribute('style', sanitizeInlineStyle(element.getAttribute('style')!, path, resources!));
      if (element.localName === 'img') {
        const url = resources!.url(path, element.getAttribute('src') ?? '');
        if (url) {
          for (const attribute of ['width', 'height']) {
            const dimension = element.getAttributeNS(null, attribute);
            if (dimension !== null) target.setAttribute(attribute, dimension);
          }
          target.setAttribute('src', url);
        } else if (!element.getAttribute('alt')) {
          target.dataset.previewFallbackAlt = 'true';
          target.setAttribute('alt', '图片格式暂不支持预览');
        }
      }
      if (element.localName === 'a' && element.hasAttribute('href')) {
        const href = element.getAttribute('href')!;
        try {
          if (href && resolveBookReference(path, href)) {
            target.dataset.bookHref = href;
            target.setAttribute('role', 'link');
            target.tabIndex = 0;
          }
        } catch { /* Malformed links remain display-only. */ }
      }
    }
    if (['td', 'th'].includes(element.localName)) {
      for (const attribute of ['colspan', 'rowspan']) {
        const span = element.getAttributeNS(null, attribute) ?? '';
        const spansRemainingRows = attribute === 'rowspan' && /^0+$/.test(span);
        if (spansRemainingRows || /^[1-9]\d{0,2}$/.test(span)) target.setAttribute(attribute, span);
      }
      const headerAttributes = element.localName === 'th' ? ['headers', 'scope', 'abbr'] : ['headers'];
      for (const attribute of headerAttributes) {
        const value = element.getAttributeNS(null, attribute);
        if (value !== null) target.setAttribute(attribute, value);
      }
    }
    // Keep the first text newline from being swallowed by either HTML parse.
    if (element.localName === 'pre') target.append(doc.createComment(''));
    for (const child of element.childNodes) {
      const result = copy(child);
      if (result) target.append(result);
    }
    return target;
  }
  const body = [...xml.documentElement.children].find(element => element.localName === 'body')!;
  const content = copy(body);
  if (content) doc.body.replaceWith(content);
  copyId(xml.documentElement, doc.documentElement);
  copyLanguage(xml.documentElement, doc.documentElement);
  if (context && xml.documentElement.hasAttribute('style')) {
    doc.documentElement.setAttribute('style', sanitizeInlineStyle(xml.documentElement.getAttribute('style')!, context.path, resources!));
  }
  for (const attr of ['class', 'dir', 'hidden']) {
    if (xml.documentElement.hasAttribute(attr)) doc.documentElement.setAttribute(attr, xml.documentElement.getAttribute(attr)!);
  }
  const policy = doc.createElement('meta');
  policy.httpEquiv = 'Content-Security-Policy';
  policy.content = "default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline' data:; base-uri 'none'; form-action 'none'";
  doc.head.append(policy);
  const style = doc.createElement('style');
  style.textContent = `
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body { margin: 0; color: #353c34; background: #fcfbf7; }
    @layer epub-preview-rendering { :where(html) { text-rendering: optimizeSpeed; } }
    body { max-width: 650px; margin: auto; padding: 44px 48px 80px; font: 17px/2.05 Georgia, "Noto Serif CJK SC", "Songti SC", serif; overflow-wrap: anywhere; }
    img { max-width: 100%; height: auto; }
    [data-preview-notice="unsupported-svg"] { display: inline-block; max-width: 100%; margin: 12px 0; padding: 10px 14px; border: 1px dashed #a9b49e; border-radius: 6px; color: #617054; background: #f3f5ed; font: 14px/1.6 sans-serif; white-space: normal; }
    h1 { margin: 0 0 28px; font-size: 32px; font-weight: 500; letter-spacing: .06em; line-height: 1.5; }
    h2 { font-size: 21px; font-weight: 500; margin-top: 36px; }
    p { margin: 16px 0; }
    a { text-decoration: underline; text-underline-offset: 4px; }
    a[data-book-href]:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
    [data-locatable] { cursor: pointer; border-radius: 3px; transition: background .15s; }
    [data-locatable]:hover { background: #eaf0e6; }
    [data-selected] { background: #e8efe2; outline: 2px solid #b4c8a5; outline-offset: 5px; }
    @media (max-width: 480px) { body { padding: 28px 24px 60px; font-size: 16px; } }
  `;
  doc.head.append(style);
  if (context) {
    const head = [...xml.documentElement.children].find(element => element.namespaceURI === xhtmlNamespace && element.localName === 'head');
    const sheets: { source: Element; title: string; path?: string }[] = [];
    let preferredTitle = '';
    const budget = createCssBudget();
    function appendBookStyle(source: Element, css: string) {
      const style = doc.createElement('style');
      const media = source.getAttribute('media');
      if (media !== null) style.setAttribute('media', media);
      style.textContent = css;
      doc.head.append(style);
    }
    for (const element of sourceElements) {
      if (svgContents.has(element) || element.namespaceURI !== xhtmlNamespace) continue;
      const tag = element.localName;
      if (tag === 'meta' && element.parentElement === head && element.getAttribute('http-equiv')?.toLowerCase() === 'default-style') {
        preferredTitle = element.getAttribute('content') || preferredTitle;
        continue;
      }
      if (tag !== 'style' && tag !== 'link') continue;
      const title = element.getAttribute('title') ?? '';
      if (tag === 'style') {
        const type = element.getAttribute('type');
        if (type && type.toLowerCase() !== 'text/css') continue;
        preferredTitle ||= title;
        sheets.push({ source: element, title });
        continue;
      }
      if (element.hasAttributeNS(null, 'disabled')) continue;
      const type = element.getAttribute('type') ?? '';
      // Retain the blank-type fallback; nonblank hints must have a CSS MIME essence.
      if (!/^[\t\n\r ]*$/.test(type) && !/^[\t\n\r ]*text\/css[\t\n\r ]*(?:;|$)/i.test(type)) continue;
      const relation = stylesheetRelation(element.getAttribute('rel'));
      if (!relation || (relation === 'alternate' && !title)) continue;
      const ref = resolveBookReference(context.path, element.getAttribute('href') ?? '');
      if (!ref || !context.book.manifest.some(item => item.path === ref.path && item.mediaType === 'text/css')) continue;
      if (relation === 'stylesheet') preferredTitle ||= title;
      sheets.push({ source: element, title, path: ref.path });
    }
    for (const { source, title, path } of sheets) {
      if (title && title !== preferredTitle) continue;
      const css = path === undefined
        ? sanitizeCss(source.textContent ?? '', context.book, context.path, resources!, new Set(), budget)
        : previewCss(context.book, path, resources!, new Set(), budget);
      appendBookStyle(source, css);
    }
  }
  return { html: '<!doctype html>' + doc.documentElement.outerHTML, unsupportedSvgCount };
}
