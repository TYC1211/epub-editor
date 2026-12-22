import type { Chapter } from './xhtml';
import { navigationFilterKey as outlineFilterKey } from './navigation';
import { parseXml, xhtmlLabelText, type XmlElement } from './xml';

export { outlineFilterKey };

export interface OutlineHeading { nodeId: string; level: number; label: string; labelFallback?: true }
export interface ChapterOutline { headings: OutlineHeading[] }
export const OUTLINE_PAGE_SIZE = 500;

/** Uses the validated chapter's exact node map; text is only a display label. */
export function chapterOutline(chapter: Chapter): ChapterOutline {
  const root = parseXml(chapter.source);
  const headings: OutlineHeading[] = [];
  let index = 0;
  function visit(element: XmlElement, inBody: boolean) {
    const node = chapter.nodes[index++];
    const xhtml = element.namespace === 'http://www.w3.org/1999/xhtml';
    const body = inBody || xhtml && element.name === 'body';
    if (body && xhtml && /^h[1-6]$/.test(element.name)) {
      const label = xhtmlLabelText(element);
      headings.push({ nodeId: node.id, level: Number(element.name[1]), label: label || '空标题',
        ...(label ? {} : { labelFallback: true }) });
    }
    element.children.forEach(child => visit(child, body));
  }
  visit(root, false);
  return { headings };
}

export function matchOutlineHeadings(outline: ChapterOutline | null, query: string, fallbackLabel?: string): OutlineHeading[] {
  const headings = outline?.headings ?? [];
  const needle = outlineFilterKey(query);
  return needle ? headings.filter(heading =>
    outlineFilterKey(heading.labelFallback ? fallbackLabel ?? heading.label : heading.label).includes(needle)) : headings;
}
