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

export class XhtmlSyntaxError extends Error {
  readonly offset: number | undefined;
  constructor(message: string, offset?: number) {
    super(message);
    this.name = 'XhtmlSyntaxError';
    this.offset = offset;
  }
}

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
  xml.on('error', error => {
    // Saxes position is a raw UTF-16 index, unlike its Unicode-based message columns.
    // Keep only trustworthy indices: some malformed trailing surrogates report past EOF.
    const offset = xml.position;
    throw new XhtmlSyntaxError(error.message, Number.isSafeInteger(offset) && offset >= 0 && offset <= source.length &&
      utf16Boundary(source, offset) ? offset : undefined);
  });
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

/** Format-only feedback; source/version and XML validity are still checked at commit. */
export function readingTextProblem(text: string): string | null {
  if (!text) return '文字不能为空；如需删除段落，请在源码侧操作。';
  if (/[\r\n]/.test(text)) return '暂不支持多行文字；请在源码侧编辑或拆分段落。';
  if (/\t/.test(text)) return '暂不支持制表符；如需保留，请在源码侧编辑。';
  if (text.trim() !== text) return '暂不支持首尾空白；不会自动删去，请自行调整或在源码侧编辑。';
  if (/ {2}/.test(text)) return '暂不支持连续空格；不会自动合并，请自行调整或在源码侧编辑。';
  return null;
}

export function applyTextEdit(current: string, revision: number, chapter: Chapter, id: string, text: string) {
  if (revision !== chapter.revision || current !== chapter.source) {
    throw new Error('源码已变化，无法提交到旧版本。请取消后重新选择段落；输入内容仍保留在这里。');
  }
  const node = chapter.nodes.find(item => item.id === id);
  if (!node?.editable) throw new Error('此段落不支持安全的阅读侧编辑。');
  if (readingTextProblem(text)) {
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

function utf16Boundary(source: string, offset: number): boolean {
  return !(offset > 0 && offset < source.length && /[\uD800-\uDBFF]/.test(source[offset - 1]) && /[\uDC00-\uDFFF]/.test(source[offset]));
}

export function inlineSelectionNode(chapter: Chapter, anchor: number, head: number): SourceNode | undefined {
  const from = Math.min(anchor, head), to = Math.max(anchor, head);
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to > chapter.source.length || from === to ||
    !utf16Boundary(chapter.source, from) || !utf16Boundary(chapter.source, to) || !chapter.source.slice(from, to).trim()) return;
  const body = chapter.nodes.find(node => node.name === 'body' && node.namespace === XHTML);
  return chapter.nodes.find(node => node.editable && body && body.from < node.from && node.to < body.to && from >= node.textFrom && to <= node.textTo);
}

/** Insert a matching pair of XHTML inline tags around a validated source selection. */
export function wrapInlineText(current: string, revision: number, chapter: Chapter, anchor: number, head: number, target: string) {
  if (revision !== chapter.revision || current !== chapter.source) throw new Error('源码已变化，请等待同步后重新选择文字。');
  if (!['strong', 'em'].includes(target)) throw new Error('只支持 strong 和 em 内联格式。');
  const node = inlineSelectionNode(chapter, anchor, head);
  if (!node) throw new Error('请仅选中一个纯文本段落或标题内的完整文字，不跨标签、实体或 Unicode 字符。');
  const from = Math.min(anchor, head), to = Math.max(anchor, head);
  const name = current.slice(node.tagFrom, node.tagTo);
  const prefix = name.includes(':') ? name.slice(0, name.lastIndexOf(':') + 1) : '';
  const changes = [{ from, to: from, insert: `<${prefix}${target}>` }, { from: to, to, insert: `</${prefix}${target}>` }];
  const source = current.slice(0, from) + changes[0].insert + current.slice(from, to) + changes[1].insert + current.slice(to);
  parseChapter(source, revision + 1);
  return { changes, source };
}

export function removableInlineNode(chapter: Chapter, anchor: number, head: number): SourceNode | undefined {
  const from = Math.min(anchor, head), to = Math.max(anchor, head);
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to > chapter.source.length ||
    !utf16Boundary(chapter.source, from) || !utf16Boundary(chapter.source, to)) return;
  const body = chapter.nodes.find(node => node.name === 'body' && node.namespace === XHTML);
  return chapter.nodes.find(node => body && body.from < node.from && node.to < body.to && node.namespace === XHTML &&
    ['strong', 'em'].includes(node.name) && node.closeTagFrom !== undefined && node.closeTagTo !== undefined &&
    node.from <= from && (from === to ? to < node.to : to <= node.to) && node.text && !/[<&]/.test(node.text) &&
    /^\s*>$/.test(chapter.source.slice(node.tagTo, node.textFrom)));
}

/** Remove only the tags of a plain, attribute-free XHTML strong/em source node. */
export function unwrapInlineText(current: string, revision: number, chapter: Chapter, anchor: number, head: number) {
  if (revision !== chapter.revision || current !== chapter.source) throw new Error('源码已变化，请等待同步后重新选择文字。');
  const node = removableInlineNode(chapter, anchor, head);
  if (!node) throw new Error('仅可移除无属性、无实体或嵌套结构的普通 strong/em 格式。');
  const changes = [{ from: node.from, to: node.textFrom, insert: '' }, { from: node.textTo, to: node.to, insert: '' }];
  const source = current.slice(0, node.from) + current.slice(node.textFrom, node.textTo) + current.slice(node.to);
  parseChapter(source, revision + 1);
  return { changes, source };
}

export function splittableParagraph(chapter: Chapter, anchor: number, head: number): SourceNode | undefined {
  if (anchor !== head || !Number.isInteger(anchor) || !utf16Boundary(chapter.source, anchor)) return;
  const body = chapter.nodes.find(node => node.name === 'body' && node.namespace === XHTML);
  return chapter.nodes.find(node => body && body.from < node.from && node.to < body.to && node.name === 'p' && node.editable &&
    node.textFrom < anchor && anchor < node.textTo && /^\s*>$/.test(chapter.source.slice(node.tagTo, node.textFrom)) &&
    !/\s/.test(chapter.source[anchor - 1]) && !/\s/.test(chapter.source[anchor]));
}

/** Split an attribute-free plain paragraph by inserting tags, not rewriting text. */
export function splitParagraph(current: string, revision: number, chapter: Chapter, anchor: number, head: number) {
  if (revision !== chapter.revision || current !== chapter.source) throw new Error('源码已变化，请等待同步后重新定位光标。');
  const node = splittableParagraph(chapter, anchor, head);
  if (!node) throw new Error('请将单一光标放在无属性纯文本 p 的文字中间，不靠近空白或切断 Unicode 字符。');
  const name = current.slice(node.tagFrom, node.tagTo);
  const lineStart = Math.max(current.lastIndexOf('\n', node.from - 1), current.lastIndexOf('\r', node.from - 1)) + 1;
  const indentation = /^[\t ]*/.exec(current.slice(lineStart, node.from))![0];
  const newline = /\r\n|\r|\n/.exec(current)?.[0] ?? '\n';
  const insert = `</${name}>${newline}${indentation}<${name}>`;
  const source = current.slice(0, anchor) + insert + current.slice(anchor);
  parseChapter(source, revision + 1);
  return { from: anchor, to: anchor, insert, source };
}

export function mergeableParagraphs(chapter: Chapter, anchor: number, head: number): { first: SourceNode; next: SourceNode } | undefined {
  if (anchor !== head || !Number.isInteger(anchor) || !utf16Boundary(chapter.source, anchor)) return;
  const body = chapter.nodes.find(node => node.name === 'body' && node.namespace === XHTML);
  const plain = (node: SourceNode) => body && body.from < node.from && node.to < body.to && node.name === 'p' && node.editable &&
    /^\s*>$/.test(chapter.source.slice(node.tagTo, node.textFrom));
  const first = chapter.nodes.find(node => plain(node) && node.textFrom <= anchor && anchor <= node.textTo);
  if (!first) return;
  const next = chapter.nodes.find(node => node.from >= first.to && node.name === 'p');
  if (!next || !plain(next) || !/^[\t\r\n ]*$/.test(chapter.source.slice(first.to, next.from)) ||
    chapter.source.slice(first.tagFrom, first.tagTo) !== chapter.source.slice(next.tagFrom, next.tagTo)) return;
  return { first, next };
}

/** Join adjacent attribute-free paragraphs, without adding or rewriting text. */
export function mergeNextParagraph(current: string, revision: number, chapter: Chapter, anchor: number, head: number) {
  if (revision !== chapter.revision || current !== chapter.source) throw new Error('源码已变化，请等待同步后重新定位光标。');
  const nodes = mergeableParagraphs(chapter, anchor, head);
  if (!nodes) throw new Error('仅可合并紧邻、无属性、同前缀的纯文本 p，中间不能有注释或其他内容。');
  const from = nodes.first.textTo, to = nodes.next.textFrom;
  const source = current.slice(0, from) + current.slice(to);
  parseChapter(source, revision + 1);
  return { from, to, insert: '', source };
}

export type ParagraphDirection = 'up' | 'down';

export function movableParagraphs(chapter: Chapter, anchor: number, head: number, direction: ParagraphDirection):
  { paragraph: SourceNode; neighbor: SourceNode } | undefined {
  if (!['up', 'down'].includes(direction) || anchor !== head || !Number.isInteger(anchor) || anchor < 0 || anchor > chapter.source.length ||
    !utf16Boundary(chapter.source, anchor)) return;
  const body = chapter.nodes.find(node => node.name === 'body' && node.namespace === XHTML);
  const plain = (node: SourceNode) => body && body.from < node.from && node.to < body.to && node.name === 'p' && node.editable &&
    /^[\t\r\n ]*>$/.test(chapter.source.slice(node.tagTo, node.textFrom));
  const paragraph = chapter.nodes.find(node => plain(node) && node.textFrom <= anchor && anchor <= node.textTo);
  if (!paragraph) return;
  let neighbor: SourceNode | undefined;
  if (direction === 'down') neighbor = chapter.nodes.find(node => node.from >= paragraph.to);
  else for (const node of chapter.nodes) {
    if (node.to <= paragraph.from && (!neighbor || node.to > neighbor.to)) neighbor = node;
  }
  if (!neighbor || !plain(neighbor)) return;
  const first = direction === 'up' ? neighbor : paragraph, next = direction === 'up' ? paragraph : neighbor;
  // An XML-whitespace-only gap proves adjacency without crossing parent tags, comments or text.
  if (!/^[\t\r\n ]*$/.test(chapter.source.slice(first.to, next.from)) ||
    chapter.source.slice(first.tagFrom, first.tagTo) !== chapter.source.slice(next.tagFrom, next.tagTo) ||
    chapter.source.slice(first.from, first.to) === chapter.source.slice(next.from, next.to)) return;
  return { paragraph, neighbor };
}

/** Swap two exact source nodes while leaving the intervening layout whitespace in place. */
export function moveParagraph(current: string, revision: number, chapter: Chapter, anchor: number, head: number, direction: ParagraphDirection) {
  if (revision !== chapter.revision || current !== chapter.source) throw new Error('源码已变化，请等待同步后重新定位光标。');
  const nodes = movableParagraphs(chapter, anchor, head, direction);
  if (!nodes) throw new Error('仅可移动紧邻、无属性、同前缀且源码不同的纯文本 p，请在段落文字中放置一个光标。');
  const first = direction === 'up' ? nodes.neighbor : nodes.paragraph, next = direction === 'up' ? nodes.paragraph : nodes.neighbor;
  const from = first.from, to = next.to, gap = current.slice(first.to, next.from);
  const insert = current.slice(next.from, next.to) + gap + current.slice(first.from, first.to);
  const source = current.slice(0, from) + insert + current.slice(to);
  const destination = direction === 'up' ? from : from + (next.to - next.from) + gap.length;
  const validated = parseChapter(source, revision + 1);
  const moved = validated.nodes.find(node => node.from === destination && node.name === 'p');
  if (!moved) throw new Error('移动后的段落位置无法验证，源码未改变。');
  return { from, to, insert, source, cursor: destination + anchor - nodes.paragraph.from, nodeId: moved.id };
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
