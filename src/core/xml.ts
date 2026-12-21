import { SaxesParser } from 'saxes';

const XHTML = 'http://www.w3.org/1999/xhtml';

export interface XmlElement {
  name: string;
  namespace: string;
  attributes: Record<string, string>;
  namespacedAttributes: Record<string, string>;
  children: XmlElement[];
  text: string;
  /** UTF-16 offset in the parent's decoded text. */
  textOffsetInParent: number;
}

/** Strict, non-fetching XML parser for package/navigation metadata. */
export function parseXml(source: string): XmlElement {
  if (source.length > 2_000_000) throw new Error('XML 超过 200 万字符的处理限制。');
  const parser = new SaxesParser({ xmlns: true });
  const stack: XmlElement[] = [];
  let root: XmlElement | undefined;
  let count = 0;
  parser.on('error', error => { throw error; });
  parser.on('xmldecl', declaration => {
    if (declaration.encoding && !/^utf-?8$/i.test(declaration.encoding)) throw new Error('仅支持 UTF-8 XML。');
  });
  parser.on('doctype', value => {
    if (value.trim() !== 'html') throw new Error('不加载 DTD 或自定义实体。');
  });
  parser.on('opentag', tag => {
    if (stack.length >= 96 || ++count > 50_000) throw new Error('XML 节点数或嵌套深度超过处理限制。');
    const parent = stack.at(-1);
    const node: XmlElement = { name: tag.local, namespace: tag.uri,
      attributes: Object.fromEntries(Object.values(tag.attributes).map(attribute => [attribute.name, attribute.value])),
      namespacedAttributes: Object.fromEntries(Object.values(tag.attributes).map(attribute => [`${attribute.uri}|${attribute.local}`, attribute.value])),
      children: [], text: '', textOffsetInParent: parent?.text.length ?? 0 };
    if (parent) parent.children.push(node);
    else root = node;
    stack.push(node);
  });
  const text = (value: string) => { for (const node of stack) node.text += value; };
  parser.on('text', text);
  parser.on('cdata', text);
  parser.on('closetag', () => { stack.pop(); });
  parser.write(source).close();
  if (!root) throw new Error('XML 缺少根节点。');
  return root;
}

export function descendants(root: XmlElement, name: string): XmlElement[] {
  const result: XmlElement[] = [];
  function visit(node: XmlElement) {
    if (node.name === name) result.push(node);
    node.children.forEach(visit);
  }
  visit(root);
  return result;
}

function projectXhtmlText(element: XmlElement, separateLines: boolean): string | undefined {
  const parts: string[] = [];
  let previousEnd = 0;
  function visit(node: XmlElement, start: number) {
    const ruby = node.namespace === XHTML && node.name === 'ruby';
    for (const child of node.children) {
      const childStart = start + child.textOffsetInParent;
      if (ruby && child.namespace === XHTML && ['rt', 'rp', 'rtc'].includes(child.name)) {
        parts.push(element.text.slice(previousEnd, childStart));
        previousEnd = childStart + child.text.length;
        continue;
      }
      if (separateLines && child.namespace === XHTML && child.name === 'br') {
        parts.push(element.text.slice(previousEnd, childStart), ' ');
        previousEnd = childStart;
      }
      visit(child, childStart);
    }
  }
  visit(element, 0);
  if (!parts.length) return undefined;
  parts.push(element.text.slice(previousEnd));
  return parts.join('');
}

export function rubyBaseText(element: XmlElement, separateLines = false): string | undefined {
  return projectXhtmlText(element, separateLines);
}

export function xhtmlLabelText(element: XmlElement, { imageTitleFallback = false } = {}): string {
  const normalize = (text = '') => text.replace(/\s+/g, ' ').trim();
  const label = projectXhtmlText(element, true);
  const text = normalize(label) || normalize(element.text);
  if (text) return text;
  return descendants(element, 'img')
    .filter(image => image.namespace === XHTML)
    .map(image => normalize(image.attributes.alt) || (imageTitleFallback ? normalize(image.attributes.title) : ''))
    .filter(Boolean)
    .join(' ');
}
