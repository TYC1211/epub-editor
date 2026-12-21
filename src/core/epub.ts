import JSZip from 'jszip';
import { inspectZip, readZip, ZipCompressionRatioError } from './zip';
import { resolveBookReference, type BookReference } from './paths';
import { descendants, parseXml, type XmlElement } from './xml';
import { parseChapter } from './xhtml';
import { tocLinkElements } from './navigation';
import { checkCssReferences, checkCssTextReferences, stylesheetRelation } from './resources';
import { bookText, type BookProject, type BookIssue } from './project';
import { decodeBookUtf8, encodeSourceUtf8 } from './sourceEncoding';
export { bookText, updateBookText } from './project';
export type { BookProject, BookIssue } from './project';

const OPF = 'http://www.idpf.org/2007/opf';
const CONTAINER = 'urn:oasis:names:tc:opendocument:xmlns:container';

function requiredPackageSection(root: XmlElement, name: string, packagePath: string): XmlElement {
  const node = root.children.find(node => node.name === name && node.namespace === OPF);
  if (!node) throw new Error(`EPUB 包文件 ${packagePath} 缺少 ${name} 节点。`);
  return node;
}

export async function importEpub(bytes: Uint8Array, filename: string): Promise<BookProject> {
  const originalEntries = await readZip(bytes);
  const raw = (path: string) => {
    const entry = originalEntries.get(path);
    if (!entry) throw new Error(`EPUB 缺少 ${path}`);
    return decodeBookUtf8(entry, path);
  };
  const readXml = (path: string) => {
    const source = raw(path);
    try { return parseXml(source); }
    catch (cause) {
      const detail = cause instanceof Error ? `：${cause.message}` : '。';
      throw new Error(`EPUB 无法解析 ${path}${detail}`, { cause });
    }
  };
  if (raw('mimetype') !== 'application/epub+zip' || originalEntries.get('mimetype')!.length !== 20) throw new Error('mimetype 必须为 application/epub+zip，不能包含 BOM 或额外空白。');
  if (originalEntries.has('META-INF/encryption.xml')) {
    throw new Error('第一版不支持 DRM、加密资源或字体混淆；原文件未被修改。');
  }
  const containerPath = 'META-INF/container.xml';
  const container = readXml(containerPath);
  if (container.name !== 'container' || container.namespace !== CONTAINER) {
    throw new Error(`EPUB 容器 ${containerPath} 根节点必须是容器命名空间下的 container。`);
  }
  const rootfiles = descendants(container, 'rootfile').filter(node => node.namespace === CONTAINER);
  if (!rootfiles.length) throw new Error(`EPUB 容器 ${containerPath} 缺少 rootfile 节点。`);
  if (rootfiles.length > 1) throw new Error(`EPUB 容器 ${containerPath} 声明了多个 rootfile。仅支持单一 rendition 的 EPUB。`);
  const rootfile = `EPUB 容器 ${containerPath} 的 rootfile`;
  const { 'media-type': packageType, 'full-path': packageHref } = rootfiles[0].attributes;
  if (!packageType) throw new Error(`${rootfile} 缺少 media-type。`);
  if (packageType !== 'application/oebps-package+xml') {
    throw new Error(`${rootfile} 的 media-type 必须为 application/oebps-package+xml。`);
  }
  if (!packageHref) throw new Error(`${rootfile} 缺少 full-path。`);
  let packageRef: BookReference | null;
  let decodedHref: string | undefined;
  try {
    packageRef = resolveBookReference('container.xml', packageHref);
    if (packageRef) decodedHref = decodeURIComponent(packageHref);
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : '';
    throw new Error(`${rootfile} 的 full-path 路径或编码无效。${detail}`, { cause });
  }
  // full-path is a URL relative to the ZIP root. Escapes can encode filename
  // characters, but must not change path boundaries or require normalization.
  if (!packageRef || packageRef.fragment !== undefined || packageRef.path !== decodedHref || /%2f/i.test(packageHref)) {
    throw new Error(`${rootfile} 的 full-path 必须是 EPUB 内的规范 OPF 路径。`);
  }
  const packagePath = packageRef.path;
  if (!originalEntries.has(packagePath)) throw new Error(`${rootfile} 指向的 OPF 文件 ${packagePath} 在 EPUB 中不存在。`);
  const opf = readXml(packagePath);
  if (opf.name !== 'package' || opf.namespace !== OPF) {
    throw new Error(`EPUB 包文件 ${packagePath} 根节点必须是 OPF 命名空间下的 package。`);
  }
  const version = opf.attributes.version;
  if (!version) throw new Error(`EPUB 包文件 ${packagePath} 缺少 version 属性。`);
  if (!/^3(?:\.|$)/.test(version)) {
    const detail = /^2(?:\.|$)/.test(version) ? '声明了 EPUB 2。' : '声明了不受支持的版本。';
    throw new Error(`EPUB 包文件 ${packagePath} ${detail}仅支持 EPUB 3。`);
  }
  const metadata = requiredPackageSection(opf, 'metadata', packagePath);
  const fixedLayoutDefault = metadata.children.some(node => node.attributes.property === 'rendition:layout' && node.text.trim() === 'pre-paginated');
  const manifest = requiredPackageSection(opf, 'manifest', packagePath).children.filter(node => node.name === 'item' && node.namespace === OPF).map((node, index) => {
    const position = `EPUB 包文件 ${packagePath} 的 manifest 第 ${index + 1} 项`;
    const { id, href, 'media-type': mediaType } = node.attributes;
    if (!id) throw new Error(`${position}缺少 id。`);
    if (!href) throw new Error(`${position}缺少 href。`);
    if (!mediaType) throw new Error(`${position}缺少 media-type。`);
    let ref: BookReference | null;
    try { ref = resolveBookReference(packagePath, href); }
    catch (cause) {
      const detail = cause instanceof Error ? cause.message : '';
      throw new Error(`${position}的 href 路径或编码无效。${detail}`, { cause });
    }
    if (!ref) throw new Error(`${position}的 href 指向书外资源。`);
    if (ref.fragment) throw new Error(`${position}的 href 含有不支持的片段。`);
    return { id, path: ref.path, mediaType,
      properties: (node.attributes.properties ?? '').split(/\s+/).filter(Boolean) };
  });
  for (const key of ['id', 'path'] as const) {
    const positions = new Map<string, number>();
    for (const [index, item] of manifest.entries()) {
      const value = item[key];
      const position = index + 1;
      const first = positions.get(value);
      if (first !== undefined) {
        const duplicate = key === 'id' ? `相同的 id “${value}”` : `相同的书内路径 “${value}”`;
        throw new Error(`EPUB 包文件 ${packagePath} 的 manifest 第 ${first} 项和第 ${position} 项使用了${duplicate}。`);
      }
      positions.set(value, position);
    }
  }
  const spinePositions = new Map<string, number>();
  const spineContext = `EPUB 包文件 ${packagePath} 的阅读顺序`;
  const spine = requiredPackageSection(opf, 'spine', packagePath).children.filter(node => node.name === 'itemref' && node.namespace === OPF).map((node, index) => {
    const position = index + 1;
    const entry = `${spineContext}第 ${position} 项`;
    const { idref } = node.attributes;
    if (!idref) throw new Error(`${entry}缺少 idref。`);
    const first = spinePositions.get(idref);
    if (first !== undefined) {
      throw new Error(`${spineContext}第 ${first} 项和第 ${position} 项引用了相同的 idref “${idref}”。`);
    }
    spinePositions.set(idref, position);
    const item = manifest.find(item => item.id === idref);
    if (!item) throw new Error(`${entry}引用的 idref “${idref}” 在 manifest 中不存在。`);
    if (item.mediaType !== 'application/xhtml+xml') throw new Error(`${entry}引用 ${item.path}，需要 XHTML 章节。`);
    if (!originalEntries.has(item.path)) throw new Error(`${entry}缺少章节文件 ${item.path}。`);
    // EPUB applies the package layout only when the spine item has no layout override.
    const properties = (node.attributes.properties ?? '').split(/[\t\n\f\r ]+/);
    if (properties.includes('rendition:layout-pre-paginated') ||
        (fixedLayoutDefault && !properties.includes('rendition:layout-reflowable'))) {
      throw new Error(`${entry}引用了固定版式章节 ${item.path}。目前仅支持可重排章节。`);
    }
    return { ...item, linear: node.attributes.linear !== 'no' };
  });
  if (!spine.length) throw new Error('EPUB 没有可编辑的 XHTML 章节。');
  const navigationFiles = manifest.filter(item => item.properties.includes('nav'));
  if (!navigationFiles.length) throw new Error(`EPUB 包文件 ${packagePath} 的 manifest 缺少 properties="nav" 的导航条目。`);
  const [navigation, nextNavigation] = navigationFiles;
  if (nextNavigation) {
    throw new Error(`EPUB 包文件 ${packagePath} 的 manifest 声明了 ${navigationFiles.length} 个导航条目，例如 ${navigation.path} 和 ${nextNavigation.path}。仅支持一个 XHTML 导航文件。`);
  }
  if (navigation.mediaType !== 'application/xhtml+xml') {
    throw new Error(`EPUB 包文件 ${packagePath} 声明的导航文件 ${navigation.path} 的 media-type 必须为 application/xhtml+xml。`);
  }
  if (!originalEntries.has(navigation.path)) {
    throw new Error(`EPUB 包文件 ${packagePath} 声明的导航文件 ${navigation.path} 在 EPUB 中不存在。`);
  }
  const primaryTitle = metadata.children.find(node => node.name === 'title' && node.namespace === 'http://purl.org/dc/elements/1.1/');
  // EPUB metadata processing strips and collapses only ASCII whitespace.
  const title = primaryTitle?.text.replace(/[\t\n\f\r ]+/g, ' ').replace(/^ | $/g, '') || filename;
  return { filename, title, originalEntries, changes: new Map(), manifest, spine, packagePath, navigationPath: navigation.path };
}

/** Basic structural/reference checks, not a replacement for EPUBCheck. */
export function checkBook(book: BookProject): BookIssue[] {
  const issues: BookIssue[] = [];
  const xmlFiles = new Map<string, XmlElement>();
  const manifestPaths = new Set(book.manifest.map(item => item.path));
  const anchorIds = new Map<string, Set<string | undefined>>();
  const add = (level: BookIssue['level'], path: string, message: string) => issues.push({ level, path, message });
  for (const path of book.changes.keys()) {
    if (!book.manifest.some(item => item.path === path && ['application/xhtml+xml', 'text/css'].includes(item.mediaType))) {
      add('error', path, '存在当前不支持编辑的包文件或资源修改。');
    }
  }
  for (const item of book.manifest) {
    if (!book.originalEntries.has(item.path)) { add('error', item.path, 'manifest 资源缺失。'); continue; }
    if (item.mediaType !== 'application/xhtml+xml') continue;
    try {
      const root = parseXml(bookText(book, item.path));
      xmlFiles.set(item.path, root);
      if (root.name !== 'html' || root.namespace !== 'http://www.w3.org/1999/xhtml') throw new Error('章节必须使用 XHTML html 根节点。');
      if (book.changes.has(item.path)) parseChapter(bookText(book, item.path), 0);
      else if (root.children.filter(node => node.name === 'body' && node.namespace === root.namespace).length !== 1) {
        throw new Error('文档需要一个直接位于 html 下的 body。');
      }
    } catch (failure) { add('error', item.path, failure instanceof Error ? failure.message : 'XHTML 无效。'); }
  }
  function checkRef(path: string, href: string, requireManifest = false) {
    try {
      const ref = resolveBookReference(path, href);
      if (!ref) return;
      if (!book.originalEntries.has(ref.path)) { add('error', path, `引用的资源不存在：${href}`); return; }
      if (requireManifest && !manifestPaths.has(ref.path)) { add('error', path, `目录链接目标未在 manifest 中登记：${href}`); return; }
      if (ref.fragment && xmlFiles.has(ref.path)) {
        let ids = anchorIds.get(ref.path);
        if (!ids) {
          ids = new Set(descendantsAll(xmlFiles.get(ref.path)!).map(node => node.attributes.id ?? node.attributes['xml:id']));
          anchorIds.set(ref.path, ids);
        }
        if (!ids.has(ref.fragment)) add('error', path, `链接目标 id 不存在：${href}`);
      }
    } catch (error) {
      add('error', path, `无法解析内部引用：${href} — ${error instanceof Error ? error.message : '无效的书内路径。'}`);
    }
  }
  for (const [path, root] of xmlFiles) {
    const nodes = descendantsAll(root);
    const ids = new Set<string>();
    for (const node of nodes) {
      const id = node.attributes.id ?? node.attributes['xml:id'];
      if (id && ids.has(id)) add('error', path, `重复的元素 id：${id}`);
      if (id) ids.add(id);
    }
    const hasBase = nodes.some(hasXmlBase);
    if (hasBase) {
      add('warning', path, 'xml:base 暂不支持预览；基础检查已跳过受影响分支的引用，请使用 EPUBCheck 与阅读器验证。');
    }
    const tocLinks = path === book.navigationPath ? tocLinkElements(root) : null;
    for (const node of hasBase ? elementsWithBookBase(root) : nodes) {
      if (node.name === 'style') issues.push(...checkCssTextReferences(book, path, node.text));
      if (node.attributes.style) issues.push(...checkCssTextReferences(book, path, node.attributes.style, 'declarationList'));
      if (node.name === 'link' && stylesheetRelation(node.attributes.rel) && node.attributes.href) {
        try {
          if (!resolveBookReference(path, node.attributes.href)) add('warning', path, '外部样式不会在预览中加载，导出保留原链接。');
        } catch { /* The reference check below reports invalid paths. */ }
      }
      if (tocLinks?.has(node) && node.attributes.href === undefined) {
        add('error', path, '目录链接缺少 href 属性。');
      }
      for (const attribute of ['href', 'src', 'poster']) {
        if (node.attributes[attribute]) checkRef(path, node.attributes[attribute], attribute === 'href' && (tocLinks?.has(node) ?? false));
      }
      const xlinkHref = node.namespacedAttributes['http://www.w3.org/1999/xlink|href'];
      if (xlinkHref) checkRef(path, xlinkHref);
      if (node.name === 'script') add('warning', path, '书内脚本不会在编辑器中执行，导出仍保留原内容。');
    }
  }
  for (const item of book.manifest.filter(item => item.mediaType === 'image/svg+xml' || item.mediaType.startsWith('audio/') || item.mediaType.startsWith('video/'))) {
    add('warning', item.path, '此资源不参与当前预览，导出保留原内容；请在阅读器中检查。');
  }
  if (book.originalEntries.has('META-INF/signatures.xml')) add('warning', book.packagePath, '书内包含签名，修改后原签名可能失效；本工具不验证签名。');
  return [...issues, ...checkCssReferences(book)];
}

function descendantsAll(root: XmlElement): XmlElement[] {
  return [root, ...root.children.flatMap(descendantsAll)];
}

function hasXmlBase(node: XmlElement) {
  return node.namespacedAttributes['http://www.w3.org/XML/1998/namespace|base'] !== undefined;
}

function* elementsWithBookBase(node: XmlElement): Generator<XmlElement> {
  if (hasXmlBase(node)) return;
  yield node;
  for (const child of node.children) yield* elementsWithBookBase(child);
}

type ExportReview = (issues: readonly Readonly<BookIssue>[]) => boolean;

export function exportEpub(book: BookProject): Promise<Uint8Array>;
export function exportEpub(book: BookProject, review: ExportReview): Promise<Uint8Array | null>;
export async function exportEpub(book: BookProject, review?: ExportReview): Promise<Uint8Array | null> {
  const issues = checkBook(book);
  const error = issues.find(issue => issue.level === 'error');
  const blocked = error ? `导出被阻止：${error.path} — ${error.message}` : null;
  const accepted = review ? review(issues) : true;
  if (blocked !== null) throw new Error(blocked);
  if (accepted !== true) return null;
  const zip = new JSZip();
  const entries = new Map<string, Uint8Array>();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE', createFolders: false });
  for (const [path, original] of book.originalEntries) {
    if (path === 'mimetype') continue;
    const changed = book.changes.get(path);
    const bytes = changed === undefined ? original : encodeSourceUtf8(changed, original);
    entries.set(path, bytes);
    // Bound the DEFLATE match search on large entries; ZIP representation is not
    // preserved, but every byte and all final archive/ratio checks still are.
    zip.file(path, bytes, { createFolders: false, compressionOptions: { level: bytes.length > 1024 * 1024 ? 4 : 6 } });
  }
  // JSZip enumerates integer filename keys first; EPUB requires mimetype first.
  const forEachEntry = zip.forEach.bind(zip);
  zip.forEach = callback => {
    callback('mimetype', zip.files.mimetype);
    forEachEntry((path, file) => { if (path !== 'mimetype') callback(path, file); });
  };
  const generate = () => zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  let output = await generate();
  try { inspectZip(output); }
  catch (failure) {
    if (!(failure instanceof ZipCompressionRatioError)) throw failure;
    // Recompression can make an accepted input exceed our own ratio limit. Keep
    // its bytes, use STORE only for those entries, and regenerate at most once.
    for (const path of failure.paths) zip.file(path, entries.get(path)!, { compression: 'STORE', createFolders: false });
    output = await generate(); inspectZip(output);
  }
  return output;
}
