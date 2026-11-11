import { bookText, type BookProject } from './project';
import { descendants, parseXml, xhtmlLabelText, type XmlElement } from './xml';
import { resolveBookReference, type BookReference } from './paths';

export interface TocEntry { key: string; label: string; target: BookReference | null; issue: string; children: TocEntry[] }
export interface TocReport { entries: TocEntry[]; error: string; truncated: boolean }
const XHTML = 'http://www.w3.org/1999/xhtml';
const is = (element: XmlElement, name: string) => element.namespace === XHTML && element.name === name;
const normalizeLabel = (value = '') => value.replace(/\s+/g, ' ').trim();

function tocLabel(node: XmlElement): string {
  const text = xhtmlLabelText(node);
  if (text) return text;
  const images = descendants(node, 'img').filter(image => image.namespace === XHTML);
  const alternatives = images.map(image => normalizeLabel(image.attributes.alt) || normalizeLabel(image.attributes.title));
  return alternatives.filter(Boolean).join(' ') || normalizeLabel(node.attributes.title);
}

export function readNavigation(book: BookProject): TocReport {
  try {
    const root = parseXml(bookText(book, book.navigationPath));
    const all: XmlElement[] = [];
    function visit(node: XmlElement) { all.push(node); node.children.forEach(visit); }
    visit(root);
    const navs = descendants(root, 'nav').filter(element => is(element, 'nav') &&
      (element.namespacedAttributes['http://www.idpf.org/2007/ops|type'] ?? '').split(/\s+/).includes('toc'));
    if (navs.length !== 1) throw new Error('导航文件需要一个 epub:type="toc" 目录，当前只能显示阅读顺序。');
    if (all.some(element => element.namespacedAttributes['http://www.w3.org/XML/1998/namespace|base'] !== undefined)) {
      throw new Error('目录使用 xml:base，暂不提供可能错误的跳转，请在源码或阅读器中查看。');
    }
    const list = navs[0].children.find(element => is(element, 'ol'));
    if (!list) throw new Error('目录缺少有序列表 ol。');
    let count = 0;
    let truncated = false;
    function entries(list: XmlElement, depth: number): TocEntry[] {
      if (depth > 16) { truncated = true; return []; }
      const result: TocEntry[] = [];
      for (const li of list.children.filter(element => is(element, 'li'))) {
        if (count >= 500) { truncated = true; break; }
        const key = `toc-${count++}`;
        const labelNode = li.children.find(element => is(element, 'a') || is(element, 'span'));
        const label = (labelNode && tocLabel(labelNode)) || '未命名目录项';
        let target: BookReference | null = null;
        let issue = '';
        if (labelNode && is(labelNode, 'a')) {
          try {
            const href = labelNode.attributes.href;
            if (href === undefined) throw new Error('缺少链接');
            target = resolveBookReference(book.navigationPath, href);
            if (!target) issue = '外部链接不在编辑器中打开。';
            else if (!book.manifest.some(item => item.path === target!.path && item.mediaType === 'application/xhtml+xml') || !book.originalEntries.has(target.path)) {
              issue = '目标不是可打开的书内 XHTML 文件。'; target = null;
            }
          } catch { issue = '目录链接缺失或路径无效。'; target = null; }
        }
        const children = li.children.filter(element => is(element, 'ol')).flatMap(list => entries(list, depth + 1));
        result.push({ key, label, target, issue, children });
      }
      return result;
    }
    const result = entries(list, 0);
    return { entries: result, error: result.length ? '' : '目录为空，请使用阅读顺序打开章节。', truncated };
  } catch (failure) { return { entries: [], error: failure instanceof Error ? failure.message : '目录解析失败。', truncated: false }; }
}
