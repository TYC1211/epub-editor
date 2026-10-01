import type { Chapter } from './xhtml';
import { parseXml, type XmlElement } from './xml';

export interface OutlineHeading { nodeId: string; level: number; label: string }
export interface ChapterOutline { headings: OutlineHeading[]; truncated: boolean }

/** Uses the validated chapter's exact node map; text is only a display label. */
export function chapterOutline(chapter: Chapter): ChapterOutline {
  const root = parseXml(chapter.source);
  const report: ChapterOutline = { headings: [], truncated: false };
  let index = 0;
  function visit(element: XmlElement, inBody: boolean) {
    const node = chapter.nodes[index++];
    const xhtml = element.namespace === 'http://www.w3.org/1999/xhtml';
    const body = inBody || xhtml && element.name === 'body';
    if (body && xhtml && /^h[1-6]$/.test(element.name)) {
      if (report.headings.length >= 500) report.truncated = true;
      else report.headings.push({ nodeId: node.id, level: Number(element.name[1]),
        label: element.text.replace(/\s+/g, ' ').trim() || '空标题' });
    }
    element.children.forEach(child => visit(child, body));
  }
  visit(root, false);
  return report;
}
