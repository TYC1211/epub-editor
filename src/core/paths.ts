// An absent fragment keeps the reading position. An empty fragment targets the chapter start.
export interface BookReference { path: string; fragment?: string }

export function assertArchivePath(path: string): void {
  const parts = path.replace(/\/$/, '').split('/');
  if (!path || path.startsWith('/') || path.includes('\\') || /[\u0000-\u001f\u007f]/.test(path) ||
    /^[a-zA-Z]:/.test(path) || parts.some(part => !part || part === '.' || part === '..')) {
    throw new Error(`不安全或不规范的 ZIP 路径：${path}`);
  }
}

/** Resolve URI references against the referencing file, never against the host page. */
export function resolveBookReference(base: string, href: string): BookReference | null {
  if (/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(href) || href.startsWith('//')) return null;
  const hash = href.indexOf('#');
  const beforeHash = hash < 0 ? href : href.slice(0, hash);
  const pathname = beforeHash.split('?')[0];
  const decoded = decodeURIComponent(pathname);
  const fragment = hash < 0 ? undefined : decodeURIComponent(href.slice(hash + 1));
  if (decoded.startsWith('/') || decoded.includes('\\') || /[\u0000-\u001f]/.test(decoded)) {
    throw new Error(`引用不能越过书籍根目录：${href}`);
  }
  if (!decoded) return { path: base, fragment };
  const parts = base.split('/').slice(0, -1);
  for (const segment of decoded.split('/')) {
    if (segment === '..') {
      if (!parts.length) throw new Error(`引用越过书籍根目录：${href}`);
      parts.pop();
    } else if (segment && segment !== '.') parts.push(segment);
  }
  const path = parts.join('/');
  assertArchivePath(path);
  return { path, fragment };
}
