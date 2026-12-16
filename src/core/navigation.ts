import { bookText, type BookProject } from './project';
import { parseXml, xhtmlLabelText, type XmlElement } from './xml';
import { resolveBookReference, type BookReference } from './paths';

export interface TocEntry { index: number; subtreeEnd: number; label: string; labelFallback?: true; target: BookReference | null; issue: string; children: TocEntry[]; contextOnly?: boolean; targetStatus?: 'unregistered' | 'missing' | 'missing-href' | 'invalid-reference' | 'xml-base' }
export interface TocReport { entries: TocEntry[]; count: number; firstIndexByPath: ReadonlyMap<string, number>; error: string; depthLimited: boolean }
export const TOC_PAGE_SIZE = 500;
const XHTML = 'http://www.w3.org/1999/xhtml';
const is = (element: XmlElement, name: string) => element.namespace === XHTML && element.name === name;
const hasXmlBase = (element: XmlElement) => element.namespacedAttributes['http://www.w3.org/XML/1998/namespace|base'] !== undefined;
const normalizeLabel = (value = '') => value.replace(/\s+/g, ' ').trim();

function tocLabel(node: XmlElement): string {
  return xhtmlLabelText(node, { imageTitleFallback: true }) || normalizeLabel(node.attributes.title);
}

function findTocSections(root: XmlElement) {
  const sections: { element: XmlElement; hasBase: boolean }[] = [];
  function visit(element: XmlElement, inheritedBase: boolean) {
    const hasBase = inheritedBase || hasXmlBase(element);
    if (is(element, 'nav') && (element.namespacedAttributes['http://www.idpf.org/2007/ops|type'] ?? '').split(/\s+/).includes('toc')) {
      sections.push({ element, hasBase });
    }
    for (const child of element.children) visit(child, hasBase);
  }
  visit(root, false);
  return sections;
}

function tocItemLabel(item: XmlElement) {
  return item.children.find(element => is(element, 'a') || is(element, 'span'));
}

export function tocLinkElements(root: XmlElement): Set<XmlElement> {
  const sections = findTocSections(root);
  const links = new Set<XmlElement>();
  if (sections.length !== 1) return links;
  function visit(list: XmlElement) {
    for (const li of list.children.filter(element => is(element, 'li'))) {
      const label = tocItemLabel(li);
      if (label && is(label, 'a')) links.add(label);
      li.children.filter(element => is(element, 'ol')).forEach(visit);
    }
  }
  const list = sections[0].element.children.find(element => is(element, 'ol'));
  if (list) visit(list);
  return links;
}

/** Compare canonically equivalent spellings and fold whitespace only for matching. */
export function navigationFilterKey(value: string): string {
  return normalizeLabel(value).normalize('NFC').toLowerCase().normalize('NFC');
}

/** Give matching entries consecutive positions, with nonmatching ancestors as context. */
export function filterNavigation(report: TocReport, query: string, fallbackLabel?: string): TocReport {
  const needle = navigationFilterKey(query);
  if (!needle) return report;
  let count = 0;
  const firstIndexByPath = new Map<string, number>();
  function match(entry: TocEntry): TocEntry[] {
    const index = count;
    const label = entry.labelFallback ? fallbackLabel ?? entry.label : entry.label;
    const matches = navigationFilterKey(label).includes(needle);
    if (matches) {
      count++;
      if (entry.target && !firstIndexByPath.has(entry.target.path)) firstIndexByPath.set(entry.target.path, index);
    }
    const children = entry.children.flatMap(match);
    if (!matches && children.length === 0) return [];
    return [{ ...entry, index, subtreeEnd: count, children, contextOnly: !matches }];
  }
  const entries = report.entries.flatMap(match);
  return { ...report, entries, count, firstIndexByPath };
}

export function readNavigation(book: BookProject): TocReport {
  try {
    const root = parseXml(bookText(book, book.navigationPath));
    const navs = findTocSections(root);
    if (navs.length !== 1) throw new Error('导航文件需要一个 epub:type="toc" 目录，当前只能显示阅读顺序。');
    const section = navs[0];
    const list = section.element.children.find(element => is(element, 'ol'));
    if (section.hasBase || (list && hasXmlBase(list))) {
      throw new Error('目录使用 xml:base，暂不提供可能错误的跳转，请在源码或阅读器中查看。');
    }
    if (!list) throw new Error('目录缺少有序列表 ol。');
    const mediaTypes = new Map(book.manifest.map(item => [item.path, item.mediaType]));
    const firstIndexByPath = new Map<string, number>();
    let count = 0;
    let depthLimited = false;
    function entries(list: XmlElement, depth: number, inheritedBase: boolean): TocEntry[] {
      if (depth > 16) { depthLimited = true; return []; }
      const listHasBase = inheritedBase || hasXmlBase(list);
      const result: TocEntry[] = [];
      for (const li of list.children.filter(element => is(element, 'li'))) {
        const itemHasBase = listHasBase || hasXmlBase(li);
        const index = count++;
        const labelNode = tocItemLabel(li);
        const sourceLabel = labelNode && tocLabel(labelNode);
        let target: BookReference | null = null;
        let issue = '';
        let targetStatus: TocEntry['targetStatus'];
        if (labelNode && is(labelNode, 'a')) {
          const href = labelNode.attributes.href;
          if (itemHasBase || hasXmlBase(labelNode)) {
            targetStatus = 'xml-base';
            issue = '此目录链接使用或继承 xml:base，请在源码或阅读器中查看。';
          } else if (href === undefined) {
            targetStatus = 'missing-href';
            issue = '目录链接缺少 href 属性。';
          } else {
            try {
              target = resolveBookReference(book.navigationPath, href);
              if (!target) issue = '外部链接不在编辑器中打开。';
              else {
                const mediaType = mediaTypes.get(target.path);
                const exists = book.originalEntries.has(target.path);
                if (!exists) {
                  targetStatus = 'missing';
                  issue = `目录目标文件不存在：${target.path}`; target = null;
                } else if (mediaType === undefined) {
                  targetStatus = 'unregistered';
                  issue = `目录目标未在 manifest 中登记：${target.path}`; target = null;
                } else if (mediaType !== 'application/xhtml+xml') {
                  issue = '目标不是可打开的书内 XHTML 文件。'; target = null;
                }
              }
            } catch (error) {
              targetStatus = 'invalid-reference';
              issue = `目录链接路径或编码无效：${href} — ${error instanceof Error ? error.message : '无效的书内路径。'}`;
              target = null;
            }
          }
        }
        if (target && !firstIndexByPath.has(target.path)) firstIndexByPath.set(target.path, index);
        const children = li.children.filter(element => is(element, 'ol')).flatMap(list => entries(list, depth + 1, itemHasBase));
        result.push({ index, subtreeEnd: count, label: sourceLabel || '未命名目录项',
          ...(sourceLabel ? {} : { labelFallback: true }), target, issue, children, ...(targetStatus ? { targetStatus } : {}) });
      }
      return result;
    }
    const result = entries(list, 0, false);
    return { entries: result, count, firstIndexByPath, error: result.length ? '' : '目录为空，请使用阅读顺序打开章节。', depthLimited };
  } catch (failure) { return { entries: [], count: 0, firstIndexByPath: new Map(), error: failure instanceof Error ? failure.message : '目录解析失败。', depthLimited: false }; }
}
