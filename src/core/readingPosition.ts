export interface ReadingBlock { id: string; text: string }
export interface ReadingAnchor {
  block: ReadingBlock;
  index: number;
  count: number;
  previous: string;
  next: string;
  fraction: number;
}

/** This is a display-only heuristic, never a source edit mapping. Ambiguity falls back to pixels. */
export function resolveReadingAnchor(anchor: ReadingAnchor, blocks: ReadingBlock[]): number | null {
  const unique = (indices: number[]) => indices.length === 1 ? indices[0] : null;
  if (anchor.block.id) {
    const match = unique(blocks.flatMap((block, index) => block.id === anchor.block.id ? [index] : []));
    if (match !== null) return match;
  }
  const matches = blocks.flatMap((block, index) => block.text === anchor.block.text ? [index] : []);
  if (matches.length === 1) return matches[0];
  const contextual = matches.filter(index => (blocks[index - 1]?.text ?? '') === anchor.previous &&
    (blocks[index + 1]?.text ?? '') === anchor.next);
  const match = unique(contextual);
  if (match !== null) return match;
  if (blocks.length === anchor.count && matches.includes(anchor.index)) return anchor.index;
  return null;
}
