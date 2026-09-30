import { parser } from '@lezer/xml';
import { SaxesParser } from 'saxes';

export interface SourceNode {
  id: string;
  name: string;
  from: number;
  to: number;
  textFrom: number;
  textTo: number;
  text: string;
  editable: boolean;
  reason: string;
  namespace: string;
  tagFrom: number;
  tagTo: number;
  closeTagFrom?: number;
  closeTagTo?: number;
}

export interface Chapter {
  source: string;
  revision: number;
  nodes: SourceNode[];
}

const editableTags = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const XHTML = 'http://www.w3.org/1999/xhtml';
export const MAX_SOURCE_LENGTH = 1_000_000;

/** Validate XML semantics first, then use a concrete syntax tree for UTF-16 offsets. */
export function parseChapter(source: string, revision: number): Chapter {
  if (source.length > MAX_SOURCE_LENGTH) throw new Error('原型支持不超过 100 万字符的单章 XHTML。');
  const xml = new SaxesParser({ xmlns: true });
  const xmlNames: string[] = [];
  const namespaces: string[] = [];
  let bodyCount = 0;
  let depth = 0;
  xml.on('xmldecl', declaration => {
    if (declaration.encoding && !/^utf-?8$/i.test(declaration.encoding)) {
      throw new Error('原型仅支持 UTF-8 编码声明，避免下载时与实际编码不一致。');
    }
  });
  xml.on('doctype', value => {
    if (value.trim() !== 'html') throw new Error('原型只支持简单的 <!DOCTYPE html>，不加载 DTD 或自定义实体。');
  });
  xml.on('opentag', tag => {
    if (depth >= 96 || xmlNames.length >= 50_000) throw new Error('XHTML 节点数或嵌套深度超过处理限制。');
    if (depth === 0 && (tag.local !== 'html' || tag.uri !== XHTML)) {
      throw new Error('请使用带 XHTML 命名空间的完整 html 文档。');
    }
    if (tag.local === 'body' && tag.uri === XHTML && depth === 1) bodyCount++;
    xmlNames.push(tag.name);
    namespaces.push(tag.uri);
    depth++;
  });
  xml.on('closetag', () => depth--);
  xml.on('error', error => { throw error; });
  xml.write(source).close();
  if (bodyCount !== 1) throw new Error('文档需要一个直接位于 html 下的 body。');

  const tree = parser.parse(source);
  const nodes: SourceNode[] = [];
  const names: string[] = [];
  tree.iterate({ enter(node) {
    if (node.type.isError) throw new Error('无法可靠建立源码映射，请在代码视图调整此处结构。');
    if (node.name !== 'Element') return;
    const element = node.node;
    const open = element.getChild('OpenTag') ?? element.getChild('SelfClosingTag');
    const tagName = open?.getChild('TagName');
    if (!open || !tagName) throw new Error('标签位置映射失败。');
    const fullName = source.slice(tagName.from, tagName.to);
    const name = fullName.split(':').at(-1)!;
    const id = `node-${names.length}`;
    names.push(fullName);
    const close = element.getChild('CloseTag');
    const closeName = close?.getChild('TagName');
    const textFrom = open.to;
    const textTo = close?.from ?? open.to;
    const text = source.slice(textFrom, textTo);
    let plain = !!close;
    for (let child = element.firstChild; child; child = child.nextSibling) {
      if (!['OpenTag', 'CloseTag', 'Text'].includes(child.name)) plain = false;
    }
    let reason = '';
    if (!editableTags.has(name) || namespaces[names.length - 1] !== XHTML) reason = '此结构仅支持源码编辑。';
    else if (!plain) reason = '包含内联标签、实体或特殊结构，请在代码中编辑。';
    else if (!text || text.trim() !== text || /[\r\n\t]| {2}/.test(text)) {
      reason = '包含空白排版或为空，请在代码中编辑。';
    }
    nodes.push({ id, name, from: node.from, to: node.to, textFrom, textTo, text, editable: !reason, reason,
      namespace: namespaces[names.length - 1], tagFrom: tagName.from, tagTo: tagName.to,
      closeTagFrom: closeName?.from, closeTagTo: closeName?.to });
  } });
  if (names.length !== xmlNames.length || names.some((name, index) => name !== xmlNames[index])) {
    throw new Error('XML 结构与源码位置不一致，已停止生成可编辑预览。');
  }
  return { source, revision, nodes };
}

export function escapeText(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function applyTextEdit(current: string, revision: number, chapter: Chapter, id: string, text: string) {
  if (revision !== chapter.revision || current !== chapter.source) {
    throw new Error('源码已变化，无法提交到旧版本。请取消后重新选择段落；输入内容仍保留在这里。');
  }
  const node = chapter.nodes.find(item => item.id === id);
  if (!node?.editable) throw new Error('此段落不支持安全的阅读侧编辑。');
  if (!text || text.trim() !== text || /[\r\n\t]| {2}/.test(text)) {
    throw new Error('当前仅支持非空的单行文字，不支持首尾空白、制表符或连续空格。');
  }
  const replacement = escapeText(text);
  const original = current.slice(node.textFrom, node.textTo);
  let prefix = 0;
  while (prefix < original.length && prefix < replacement.length && original[prefix] === replacement[prefix]) prefix++;
  // Never cut a surrogate pair in half when constructing the CodeMirror transaction.
  if (prefix > 0 && /[\uD800-\uDBFF]/.test(original[prefix - 1])) prefix--;
  let suffix = 0;
  while (suffix < original.length - prefix && suffix < replacement.length - prefix &&
    original[original.length - suffix - 1] === replacement[replacement.length - suffix - 1]) suffix++;
  if (suffix > 0 && /[\uDC00-\uDFFF]/.test(original[original.length - suffix])) suffix--;
  const from = node.textFrom + prefix;
  const to = node.textTo - suffix;
  const insert = replacement.slice(prefix, replacement.length - suffix);
  const source = current.slice(0, from) + insert + current.slice(to);
  parseChapter(source, revision + 1); // Reject invalid XML before modifying the editor.
  return { from, to, insert, source };
}

export function nodeAtOffset(chapter: Chapter, offset: number): SourceNode | undefined {
  return chapter.nodes.filter(node => node.from <= offset && offset <= node.to)
    .sort((a, b) => (a.to - a.from) - (b.to - b.from))[0];
}

export function canConvertBlock(node: SourceNode): boolean {
  return node.namespace === XHTML && editableTags.has(node.name) && node.closeTagFrom !== undefined && node.closeTagTo !== undefined;
}

/** Rename both tag names in one transaction, without serializing any surrounding DOM. */
export function convertBlock(current: string, revision: number, chapter: Chapter, id: string, target: string) {
  if (revision !== chapter.revision || current !== chapter.source) throw new Error('源码已变化，请等待同步后重新选择段落。');
  if (!editableTags.has(target)) throw new Error('只支持段落及 h1–h6 标题转换。');
  const node = chapter.nodes.find(item => item.id === id);
  if (!node || !canConvertBlock(node)) throw new Error('此节点不支持安全的段落/标题转换。');
  if (node.name === target) return { changes: [], source: current };
  const fullName = current.slice(node.tagFrom, node.tagTo);
  const prefix = fullName.includes(':') ? fullName.slice(0, fullName.lastIndexOf(':') + 1) : '';
  const changes = [
    { from: node.tagFrom, to: node.tagTo, insert: prefix + target },
    { from: node.closeTagFrom!, to: node.closeTagTo!, insert: prefix + target },
  ];
  let source = current;
  for (const change of [...changes].reverse()) source = source.slice(0, change.from) + change.insert + source.slice(change.to);
  parseChapter(source, revision + 1);
  return { changes, source };
}
