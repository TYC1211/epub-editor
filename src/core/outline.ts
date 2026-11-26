import type { Chapter } from './xhtml';
import { parseXml, xhtmlLabelText, type XmlElement } from './xml';

export interface OutlineHeading { nodeId: string; level: number; label: string }
export interface ChapterOutline { headings: OutlineHeading[] }
export const OUTLINE_DISPLAY_LIMIT = 500;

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
      headings.push({ nodeId: node.id, level: Number(element.name[1]),
        label: xhtmlLabelText(element) || '空标题' });
    }
    element.children.forEach(child => visit(child, body));
  }
  visit(root, false);
  return { headings };
}

/** Count every match, keeping only the records that can be displayed. */
export function matchOutlineHeadings(outline: ChapterOutline | null, needle: string) {
  const allHeadings = outline?.headings ?? [];
  if (!needle) return { headings: allHeadings.slice(0, OUTLINE_DISPLAY_LIMIT), matched: allHeadings.length };
  const headings: OutlineHeading[] = [];
  let matched = 0;
  for (const heading of allHeadings) {
    if (!heading.label.toLowerCase().includes(needle)) continue;
    matched++;
    if (headings.length < OUTLINE_DISPLAY_LIMIT) headings.push(heading);
  }
  return { headings, matched };
}
