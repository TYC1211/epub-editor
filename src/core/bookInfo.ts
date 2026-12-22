import { bookText, type BookProject } from './project';
import { parseXml } from './xml';

export interface BookMetadata {
  titles: string[]; creators: string[]; languages: string[]; identifiers: string[];
  primaryIdentifier: string; modified: string; version: string;
}

/** EPUB metadata processing strips and collapses only ASCII whitespace. */
export function normalizeEpubTitle(text: string): string {
  return text.replace(/[\t\n\f\r ]+/g, ' ').replace(/^ | $/g, '');
}

export function readBookMetadata(book: BookProject): BookMetadata {
  const root = parseXml(bookText(book, book.packagePath));
  const metadata = root.children.find(node => node.name === 'metadata' && node.namespace === 'http://www.idpf.org/2007/opf');
  if (!metadata) throw new Error('OPF 缺少 metadata。');
  const dc = metadata.children.filter(node => node.namespace === 'http://purl.org/dc/elements/1.1/');
  const values = (name: string, normalize = (text: string) => text.trim()) =>
    dc.filter(node => node.name === name).map(node => normalize(node.text)).filter(Boolean);
  return { titles: values('title', normalizeEpubTitle), creators: values('creator'), languages: values('language'), identifiers: values('identifier'),
    primaryIdentifier: dc.find(node => node.name === 'identifier' && node.attributes.id === root.attributes['unique-identifier'])?.text.trim() ?? '',
    modified: metadata.children.find(node => node.namespace === root.namespace && node.name === 'meta' && node.attributes.property === 'dcterms:modified')?.text.trim() ?? '',
    version: root.attributes.version ?? '' };
}
