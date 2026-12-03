import * as css from 'css-tree';
import { bookText, type BookProject, type BookIssue } from './project';
import { resolveBookReference } from './paths';

const supportedAssets = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif',
  'font/woff', 'font/woff2', 'font/ttf', 'font/otf', 'application/font-woff', 'application/vnd.ms-opentype']);

export function stylesheetRelation(rel?: string | null): 'stylesheet' | 'alternate' | null {
  const tokens = (rel ?? '').toLowerCase().split(/[\t\n\f\r ]+/);
  if (!tokens.includes('stylesheet')) return null;
  return tokens.includes('alternate') ? 'alternate' : 'stylesheet';
}

export interface BookResources {
  url: (base: string, href: string) => string | null;
  owns: (url: string) => boolean;
  dispose: () => void;
}

export const MAX_PREVIEW_RESOURCE_CHARACTERS = 16_000_000;
export class PreviewResourceError extends Error {
  constructor(message: string) { super(message); this.name = 'PreviewResourceError'; }
}

/** Bound data-URL expansion per preview, including repeated images and CSS imports. */
export function budgetPreviewResources(resources: BookResources, maximum = MAX_PREVIEW_RESOURCE_CHARACTERS): BookResources {
  let characters = 0;
  const count = (url: string | null) => {
    if (!url) return;
    if (characters + url.length > maximum) throw new PreviewResourceError('预览资源展开超过安全限制；仅停止预览，原书资源仍保留。');
    characters += url.length;
  };
  return { ...resources,
    url(base, href) { const url = resources.url(base, href); count(url); return url; },
    owns(url) { const owned = resources.owns(url); if (owned) count(url); return owned; },
  };
}

export function createBookResources(book: BookProject): BookResources {
  const urls = new Map<string, string>();
  return {
    url(base, href) {
      let ref;
      try { ref = resolveBookReference(base, href); } catch { return null; }
      if (!ref) return null;
      const item = book.manifest.find(item => item.path === ref.path);
      const bytes = book.originalEntries.get(ref.path);
      if (!item || !bytes || !supportedAssets.has(item.mediaType)) return null;
      let url = urls.get(ref.path);
      if (!url) {
        const prefix = `data:${item.mediaType};base64,`;
        if (prefix.length + Math.ceil(bytes.length / 3) * 4 > MAX_PREVIEW_RESOURCE_CHARACTERS) {
          throw new PreviewResourceError(`单个预览资源超过安全限制，原文件仍保留：${ref.path}`);
        }
        // Data URLs remain usable in an opaque-origin sandbox; parent-origin blob URLs do not.
        let binary = '';
        for (let from = 0; from < bytes.length; from += 32_768) binary += String.fromCharCode(...bytes.subarray(from, from + 32_768));
        url = prefix + btoa(binary);
        urls.set(ref.path, url);
      }
      return url;
    },
    owns(url) { return [...urls.values()].includes(url); },
    dispose() { urls.clear(); },
  };
}

function importHref(rule: css.Atrule): string | null {
  if (rule.prelude?.type !== 'AtrulePrelude') return null;
  const first = rule.prelude.children.first;
  return first?.type === 'String' || first?.type === 'Url' ? first.value : null;
}

function isNamespaceName(node: css.CssNode, rule: css.Atrule | null): boolean {
  return rule?.name.toLowerCase() === 'namespace' && rule.prelude?.type === 'AtrulePrelude' &&
    rule.prelude.children.last === node;
}

function isResourceReference(node: css.CssNode, context: css.WalkContext): node is css.Url | css.StringNode {
  if (node.type === 'Url') return !isNamespaceName(node, context.atrule);
  // Only image-set's image strings are URLs; type() and ordinary strings are metadata.
  return node.type === 'String' && context.function?.type === 'Function' &&
    ['image-set', '-webkit-image-set'].includes(context.function.name.toLowerCase());
}

function isSupportedImportCondition(condition: css.Condition): boolean {
  const terms = condition.children.toArray();
  function isTerm(node: css.CssNode) {
    return node.type === 'SupportsDeclaration' ||
      (node.type === 'FeatureFunction' && node.feature.toLowerCase() === 'selector' && node.value.type === 'Selector');
  }
  if (terms.length === 1) return isTerm(terms[0]);
  const [first, second] = terms;
  if (terms.length === 2) return first.type === 'Identifier' && first.name.toLowerCase() === 'not' && isTerm(second);
  if (terms.length % 2 === 0 || second.type !== 'Identifier') return false;
  const operator = second.name.toLowerCase();
  return (operator === 'and' || operator === 'or') && terms.every((node, index) => index % 2 === 0
    ? isTerm(node)
    : node.type === 'Identifier' && node.name.toLowerCase() === operator);
}

function importConditions(rule: css.Atrule) {
  if (rule.block || rule.prelude?.type !== 'AtrulePrelude') return null;
  const [href, ...qualifiers] = rule.prelude.children.toArray();
  if (href?.type !== 'String' && href?.type !== 'Url') return null;
  let layer: css.Layer | null | undefined;
  const first = qualifiers[0];
  if (first?.type === 'Identifier' && first.name.toLowerCase() === 'layer') {
    qualifiers.shift();
    layer = null;
  } else if (first?.type === 'Function' && first.name.toLowerCase() === 'layer') {
    const name = first.children.first;
    if (first.children.size !== 1 || name?.type !== 'Layer') return null;
    qualifiers.shift();
    layer = name;
  }

  let supports: css.SupportsDeclaration | css.Condition | undefined;
  const feature = qualifiers[0];
  if (feature?.type === 'Function' && feature.name.toLowerCase() === 'supports') {
    if (feature.children.size !== 1) return null;
    const condition = feature.children.first;
    if (condition?.type === 'Declaration') supports = { type: 'SupportsDeclaration', declaration: condition };
    else if (condition?.type === 'Condition' && condition.kind === 'supports' && isSupportedImportCondition(condition)) supports = condition;
    else return null;
    qualifiers.shift();
  }
  const [media] = qualifiers;
  if (qualifiers.length > 1 || (media && media.type !== 'MediaQueryList')) return null;
  return { layer, supports, media };
}

function normalizeCssNames(source: string) {
  if (!source.includes('\\')) return source;
  const parts: string[] = [];
  let copied = 0;
  css.tokenize(source, (type, start, end) => {
    const atKeyword = type === css.tokenTypes.AtKeyword;
    if (!atKeyword && type !== css.tokenTypes.Function) return;
    const name = source.slice(start + (atKeyword ? 1 : 0), end - (atKeyword ? 0 : 1));
    if (!name.includes('\\')) return;
    // Keep names needing escaped delimiters intact, including HTML delimiters.
    const normalized = css.ident.encode(css.ident.decode(name));
    if (normalized.includes('\\') || normalized === name) return;
    parts.push(source.slice(copied, start), atKeyword ? '@' + normalized : normalized + '(');
    copied = end;
  });
  return parts.length ? parts.join('') + source.slice(copied) : source;
}

function parseBookCss(source: string, context: 'stylesheet' | 'declarationList' = 'stylesheet') {
  const fallbacks = new Map<css.Condition, css.SyntaxParseError>();
  // css-tree dispatches typed grammars by the raw spelling of rule/function names.
  const tree = css.parse(normalizeCssNames(source), { context, parseCustomProperty: true, onParseError(error, fallback) {
    // css-tree tries a declaration first in import supports(), then parses a condition.
    if (fallback?.type !== 'Condition' || fallback.kind !== 'supports') throw error;
    fallbacks.set(fallback, error);
  } });
  if (fallbacks.size && tree.type === 'StyleSheet') {
    for (const rule of tree.children) {
      if (rule.type !== 'Atrule' || rule.name.toLowerCase() !== 'import') continue;
      const condition = importConditions(rule)?.supports;
      if (condition?.type === 'Condition') fallbacks.delete(condition);
    }
  }
  for (const error of fallbacks.values()) throw error;
  return tree;
}

function leadingCssImports(tree: css.CssNode) {
  const imports = new Set<css.CssNode>();
  if (tree.type !== 'StyleSheet') return imports;
  let seenImport = false;
  for (const node of tree.children) {
    if (node.type === 'Comment') continue;
    if (node.type !== 'Atrule') break;
    const name = node.name.toLowerCase();
    if (name === 'import') {
      imports.add(node);
      if (!node.block && importHref(node) !== null) seenImport = true;
    }
    // Empty statements are ignored by CSS parsing and do not advance the phase.
    else if (name === 'layer' && !node.prelude && !node.block) continue;
    // Layer order statements may precede all imports, but cannot separate them.
    else if (name !== 'charset' && name !== 'supports-condition' && !(name === 'layer' && !node.block && !seenImport)) break;
  }
  return imports;
}

function layerBlockedNamespaces(tree: css.CssNode) {
  const declarations = new Set<css.CssNode>();
  if (tree.type !== 'StyleSheet') return declarations;
  let seenHeader = false, blocked = false;
  for (const node of tree.children) {
    if (node.type !== 'Atrule') continue;
    const name = node.name.toLowerCase();
    if (name === 'import' && !node.block && importHref(node) !== null) seenHeader = true;
    if (name === 'namespace' && !node.block && node.prelude?.type === 'AtrulePrelude') {
      const terms = node.prelude.children.toArray(), last = terms.at(-1);
      // Empty/malformed header rules do not enter the namespace phase.
      if ((last?.type === 'String' || last?.type === 'Url') &&
        (terms.length === 1 || (terms.length === 2 && terms[0].type === 'Identifier'))) {
        if (blocked) declarations.add(node);
        seenHeader = true;
      }
    }
    if (name === 'layer' && seenHeader && (node.prelude || node.block)) blocked = true;
  }
  return declarations;
}

function wrapCssRules(name: string, prelude: css.CssNode | null, rules: css.List<css.CssNode>) {
  return new css.List<css.CssNode>().appendData({ type: 'Atrule', name,
    prelude: prelude && { type: 'AtrulePrelude', children: new css.List<css.CssNode>().appendData(prelude) },
    block: { type: 'Block', children: rules },
  });
}

function reverseFeatureRange(range: css.FeatureRange) {
  const { left, middle, right, leftComparison, rightComparison } = range;
  if ((range.kind !== 'media' && range.kind !== 'container') || (leftComparison !== '<' && leftComparison !== '<=')) return;

  const reversedLeft = leftComparison === '<' ? '>' : '>=';
  if (!right) {
    range.left = middle;
    range.middle = left;
    range.leftComparison = reversedLeft;
  } else if (rightComparison === '<' || rightComparison === '<=') {
    range.left = right;
    range.right = left;
    range.leftComparison = rightComparison === '<' ? '>' : '>=';
    range.rightComparison = reversedLeft;
  }
}

export interface CssBudget { loads: number; characters: number; embeddedCharacters?: number }
export const createCssBudget = (): CssBudget => ({ loads: 0, characters: 0 });

function isolatedCssUrl(rules: css.List<css.CssNode>, budget: CssBudget) {
  const bytes = new TextEncoder().encode(css.generate({ type: 'StyleSheet', children: rules }));
  const prefix = 'data:text/css;charset=utf-8;base64,';
  const characters = (budget.embeddedCharacters ?? 0) + prefix.length + Math.ceil(bytes.length / 3) * 4;
  if (characters > MAX_PREVIEW_RESOURCE_CHARACTERS) throw new PreviewResourceError('预览隔离样式展开超过安全限制。');
  budget.embeddedCharacters = characters;
  let binary = '';
  for (let from = 0; from < bytes.length; from += 32_768) binary += String.fromCharCode(...bytes.subarray(from, from + 32_768));
  return prefix + btoa(binary);
}

/** Parse CSS structurally; no remote @imports or raw URL tokens enter the iframe. */
export function previewCss(book: BookProject, path: string, resources: BookResources, seen = new Set<string>(), budget = createCssBudget()): string {
  return sanitizeCss(bookText(book, path), book, path, resources, seen, budget);
}

export function sanitizeCss(source: string, book: BookProject, path: string, resources: BookResources, seen = new Set<string>(), budget = createCssBudget()): string {
  if (source.length > 1_000_000) throw new Error(`CSS 超过 100 万字符的处理限制：${path}`);
  if (seen.has(path) || seen.size >= 12) return '';
  budget.characters += source.length;
  if (++budget.loads > 64 || budget.characters > 4_000_000) throw new PreviewResourceError('预览样式数量或导入展开大小超过安全限制。');
  const nextSeen = new Set(seen).add(path);
  const tree = parseBookCss(source);
  const leadingImports = leadingCssImports(tree);
  // Preserve the original phase before removing restricted or missing imports.
  const blockedNamespaces = layerBlockedNamespaces(tree);
  const imports: { node: css.Atrule; item: css.ListItem<css.CssNode>; list: css.List<css.CssNode>;
    rules: css.List<css.CssNode>; conditions: NonNullable<ReturnType<typeof importConditions>> }[] = [];
  css.walk(tree, {
    visit: 'Atrule',
    enter(node, item, list) {
      if (blockedNamespaces.has(node) && item && list) { list.remove(item); return; }
      if (node.name.toLowerCase() !== 'import' && node.name.toLowerCase() !== 'charset') return;
      if (node.name.toLowerCase() === 'import') {
        const href = importHref(node);
        let ref;
        try { ref = href ? resolveBookReference(path, href) : null; } catch { ref = null; }
        const imported = ref && book.manifest.find(item => item.path === ref.path && item.mediaType === 'text/css');
        const conditions = tree.type === 'StyleSheet' && list === tree.children ? importConditions(node) : null;
        const layer = conditions?.layer;
        if (item && list && leadingImports.has(node) && conditions && (imported || layer !== undefined)) {
          let rules = new css.List<css.CssNode>();
          if (imported && (layer === undefined || book.originalEntries.has(imported.path))) {
            // Keep the same structural parsing rules when reparsing sanitized imports.
            const stylesheet = parseBookCss(previewCss(book, imported.path, resources, nextSeen, budget));
            if (stylesheet.type === 'StyleSheet') rules = stylesheet.children;
          }
          imports.push({ node, item, list, rules, conditions });
          return;
        }
      }
      if (item && list) list.remove(item);
    },
  });
  const hasNamespace = (node: css.CssNode) => node.type === 'Atrule' && node.name.toLowerCase() === 'namespace';
  // Decide for the whole sheet before inserting rules: a flattened sibling must
  // not put an ordinary rule before a later, isolated native import.
  const isolate = tree.type === 'StyleSheet' && (tree.children.some(hasNamespace) || imports.some(({ rules }) =>
    rules.some(node => hasNamespace(node) || (node.type === 'Atrule' && node.name.toLowerCase() === 'import'))));
  const isolatedUrls = new Set<css.CssNode>();
  for (const { node, item, list, conditions, rules: importedRules } of imports) {
    if (isolate && node.prelude?.type === 'AtrulePrelude') {
      const href = node.prelude.children.first!;
      if (href.type === 'String' || href.type === 'Url') {
        href.value = isolatedCssUrl(importedRules, budget);
        isolatedUrls.add(href);
      }
    } else {
      let rules = importedRules;
      const { layer, media, supports } = conditions;
      if (layer !== undefined) {
        const names: css.LayerList | null = layer ? { type: 'LayerList', children: new css.List<css.CssNode>().appendData(layer) } : null;
        rules = wrapCssRules('layer', names, rules);
      }
      if (media) rules = wrapCssRules('media', media, rules);
      if (supports) rules = wrapCssRules('supports', supports, rules);
      list.replace(item, rules);
    }
  }
  css.walk(tree, {
    enter(this: css.WalkContext, node: css.CssNode) {
      if (node.type === 'Raw') throw new Error(`样式包含无法安全解析的内容：${path}`);
      if (!isolatedUrls.has(node) && isResourceReference(node, this) && !resources.owns(node.value)) {
        node.value = resources.url(path, node.value) ?? 'about:blank';
      }
      // Reverse size comparisons before escaping '<' for the HTML style element.
      if (node.type === 'FeatureRange') reverseFeatureRange(node);
    },
  });
  const output = css.generate(tree);
  return output.replace(/</g, (_match, at: number) => {
    let from = at;
    while (from > 0 && output[from - 1] === '\\') from--;
    // Reuse an existing escape; doubling it would change selector/function names.
    return (at - from) % 2 ? '3c ' : '\\3c ';
  });
}

export function sanitizeInlineStyle(source: string, path: string, resources: BookResources): string {
  const tree = parseBookCss(source, 'declarationList');
  css.walk(tree, function(node) {
    if (node.type === 'Raw') throw new Error('内联样式含无法安全解析的内容。');
    if (isResourceReference(node, this)) node.value = resources.url(path, node.value) ?? 'about:blank';
  });
  return css.generate(tree);
}

export function checkCssReferences(book: BookProject): BookIssue[] {
  const issues: BookIssue[] = [];
  for (const item of book.manifest.filter(item => item.mediaType === 'text/css')) {
    if (!book.originalEntries.has(item.path)) continue;
    try { issues.push(...checkCssTextReferences(book, item.path, bookText(book, item.path))); }
    catch (error) {
      issues.push({ level: 'error', path: item.path, message: error instanceof Error ? error.message : 'CSS 解析失败。' });
    }
  }
  return issues;
}

export function checkCssTextReferences(book: BookProject, path: string, source: string, context: 'stylesheet' | 'declarationList' = 'stylesheet'): BookIssue[] {
  const issues: BookIssue[] = [];
  try {
    if (source.length > 1_000_000) throw new Error('CSS 超过 100 万字符的处理限制。');
    const tree = parseBookCss(source, context);
    const leadingImports = leadingCssImports(tree);
    const blockedNamespaces = layerBlockedNamespaces(tree);
    const hrefs: string[] = [];
    let raw = false;
    css.walk(tree, function(node, _item, list) {
      if (node.type === 'Raw') raw = true;
      if (isResourceReference(node, this)) hrefs.push(node.value);
      if (blockedNamespaces.has(node)) {
        issues.push({ level: 'warning', path, message: 'CSS @namespace 位置无效；前面的层规则已结束声明区，预览忽略此声明。' });
      }
      if (node.type === 'Atrule' && node.name.toLowerCase() === 'import') {
        const href = importHref(node);
        if (href) hrefs.push(href);
        if (!leadingImports.has(node)) {
          issues.push({ level: 'warning', path, message: 'CSS @import 位置无效；请放在样式表开头，预览忽略此导入。' });
        } else if (node.prelude?.type === 'AtrulePrelude' && node.prelude.children.size > 1 &&
          !(tree.type === 'StyleSheet' && list === tree.children && importConditions(node))) {
          issues.push({ level: 'warning', path, message: '此 CSS @import 条件暂不参与预览，导出保留原内容。' });
        }
      }
      if (node.type === 'Atrule' && node.name.toLowerCase() === 'charset' && node.prelude?.type === 'AtrulePrelude') {
        const encoding = node.prelude.children.first;
        if (book.changes.has(path) && encoding?.type === 'String' && !/^utf-?8$/i.test(encoding.value)) {
          throw new Error('修改后的 CSS 编码声明必须为 UTF-8。');
        }
      }
    });
    if (raw) issues.push({ level: book.changes.has(path) ? 'error' : 'warning', path,
      message: '样式包含当前解析器无法可靠处理的语法；预览可能不可用。' });
    for (const href of new Set(hrefs)) {
      try {
        const ref = resolveBookReference(path, href);
        if (!ref) issues.push({ level: 'warning', path, message: `预览不加载外部样式资源：${href}` });
        else if (!book.originalEntries.has(ref.path)) issues.push({ level: 'error', path, message: `CSS 引用的资源不存在：${href}` });
      } catch (error) {
        issues.push({ level: 'error', path, message: `无法解析 CSS 引用：${href} — ${error instanceof Error ? error.message : '无效的书内路径。'}` });
      }
    }
  } catch (error) {
    issues.push({ level: 'error', path, message: error instanceof Error ? error.message : 'CSS 解析失败。' });
  }
  return issues;
}
