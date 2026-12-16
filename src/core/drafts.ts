import Dexie, { type Table } from 'dexie';
import { importEpub } from './epub';
import { bookText, updateBookText, type BookProject } from './project';
import { MAX_SOURCE_LENGTH, parseChapter, type Chapter } from './xhtml';

export const DRAFT_DB_NAME = 'page-between-drafts';
const SCHEMA = 1;

export interface DraftOrigin {
  id: string;
  kind: 'epub' | 'xhtml';
  filename: string;
  title: string;
  bytes: Uint8Array;
}
export interface PendingText {
  id: string;
  baseSource: string;
  baseRevision: number;
  text: string;
}
export interface DraftSnapshot {
  activePath: string;
  source: string;
  changes: [string, string][];
  revision: number;
  lastChapter: string;
  mobileView: 'code' | 'reading';
  codeSelection: { anchor: number; head: number };
  readingScroll: number;
  pending: PendingText | null;
}
export interface DraftRecord {
  id: string;
  originId: string;
  schema: number;
  version: number;
  updatedAt: number;
  title: string;
  filename: string;
  kind: DraftOrigin['kind'];
  snapshot: DraftSnapshot;
}
export type DraftSummary = Omit<DraftRecord, 'snapshot'> & { changedFiles: number; hasPending: boolean; pendingStale?: boolean };
export interface RestoredDraft {
  record: DraftRecord;
  origin: DraftOrigin;
  book: BookProject | null;
  baseline: string;
  pendingChapter: Chapter | null;
}

export class DraftConflictError extends Error {
  constructor() { super('其他页面已更新或删除此草稿。为避免覆盖，自动保存已暂停；请恢复最新草稿，或另存副本保留当前内容。'); this.name = 'DraftConflictError'; }
}

export function newDraftId(): string {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function fingerprint(bytes: Uint8Array, kind: DraftOrigin['kind']): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error('草稿身份校验需要 HTTPS 或 localhost，请先导出文件。');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)));
  return `${kind}:${[...digest].map(byte => byte.toString(16).padStart(2, '0')).join('')}`;
}

export async function createOrigin(bytes: Uint8Array, kind: DraftOrigin['kind'], filename: string, title = filename): Promise<DraftOrigin> {
  return { id: await fingerprint(bytes, kind), kind, filename, title: title.slice(0, 4096), bytes };
}

function matchesStoredOriginal(stored: DraftOrigin, incoming: DraftOrigin): boolean {
  if (stored.kind !== incoming.kind || !(stored.bytes instanceof Uint8Array) || stored.bytes.length !== incoming.bytes.length) return false;
  for (let index = 0; index < incoming.bytes.length; index++) {
    if (stored.bytes[index] !== incoming.bytes[index]) return false;
  }
  return true;
}

function assertText(value: unknown, maximum = MAX_SOURCE_LENGTH): asserts value is string {
  if (typeof value !== 'string' || value.length > maximum) throw new Error('草稿文本类型或大小不符合当前版本要求。');
}
function assertInteger(value: unknown, maximum = Number.MAX_SAFE_INTEGER): asserts value is number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > maximum) throw new Error('草稿位置或版本数据无效。');
}

export function validateSnapshot(snapshot: DraftSnapshot): void {
  if (!snapshot || typeof snapshot !== 'object') throw new Error('草稿缺少编辑状态。');
  assertText(snapshot.activePath, 1024); assertText(snapshot.source); assertText(snapshot.lastChapter, 1024);
  assertInteger(snapshot.revision);
  if (!['code', 'reading'].includes(snapshot.mobileView)) throw new Error('草稿视图数据无效。');
  if (!snapshot.codeSelection) throw new Error('草稿缺少光标位置。');
  assertInteger(snapshot.codeSelection.anchor, snapshot.source.length);
  assertInteger(snapshot.codeSelection.head, snapshot.source.length);
  assertInteger(snapshot.readingScroll, 10_000_000);
  if (!Array.isArray(snapshot.changes) || snapshot.changes.length > 3000) throw new Error('草稿修改文件数量异常。');
  const paths = new Set<string>();
  let size = 0;
  for (const entry of snapshot.changes) {
    if (!Array.isArray(entry) || entry.length !== 2) throw new Error('草稿修改记录无效。');
    const [path, source] = entry;
    assertText(path, 1024); assertText(source);
    if (paths.has(path)) throw new Error('草稿中存在重复的文件修改。');
    paths.add(path); size += source.length;
  }
  if (size > 32_000_000) throw new Error('草稿修改文本总量超过 3200 万字符。');
  if (snapshot.pending !== null) {
    if (!snapshot.pending || typeof snapshot.pending !== 'object') throw new Error('待提交文字数据无效。');
    assertText(snapshot.pending.id, 128); assertText(snapshot.pending.baseSource); assertText(snapshot.pending.text);
    assertInteger(snapshot.pending.baseRevision, snapshot.revision);
  }
}

export function sameSnapshot(a: DraftSnapshot | undefined, b: DraftSnapshot): boolean {
  if (!a) return false;
  return a.activePath === b.activePath && a.source === b.source && a.revision === b.revision &&
    a.lastChapter === b.lastChapter && a.mobileView === b.mobileView && a.readingScroll === b.readingScroll &&
    a.codeSelection.anchor === b.codeSelection.anchor && a.codeSelection.head === b.codeSelection.head &&
    a.changes.length === b.changes.length && a.changes.every((entry, index) => entry[0] === b.changes[index][0] && entry[1] === b.changes[index][1]) &&
    (a.pending === null ? b.pending === null : b.pending !== null && a.pending.id === b.pending.id &&
      a.pending.baseSource === b.pending.baseSource && a.pending.baseRevision === b.pending.baseRevision && a.pending.text === b.pending.text);
}

export class DraftDatabase extends Dexie {
  origins!: Table<DraftOrigin, string>;
  drafts!: Table<DraftRecord, string>;
  heads!: Table<DraftSummary, string>;
  constructor(name = DRAFT_DB_NAME) {
    super(name);
    this.version(1).stores({ origins: 'id', drafts: 'id, originId', heads: 'id, originId, updatedAt' });
  }
}

export class DraftRepository {
  constructor(readonly db = new DraftDatabase()) {}

  private assertStorageAvailable() {
    // Dexie's Safari readiness probe can remain pending when the API is absent.
    // Fail before opening the database so the UI never claims to be saving indefinitely.
    if (typeof globalThis.indexedDB?.open !== 'function') throw new Error('浏览器未提供可用的 IndexedDB，本机草稿不可用');
  }

  async list(): Promise<DraftSummary[]> {
    this.assertStorageAvailable();
    const heads = await this.db.heads.orderBy('updatedAt').reverse().toArray();
    for (const head of heads) {
      assertText(head.id, 128); assertText(head.filename, 1024); assertText(head.title, 4096);
      assertInteger(head.updatedAt, 8_640_000_000_000_000); assertInteger(head.version);
      if (!['epub', 'xhtml'].includes(head.kind)) throw new Error('草稿列表格式无效，数据未被删除。');
      if (head.pendingStale !== undefined && typeof head.pendingStale !== 'boolean') throw new Error('草稿待提交文字摘要格式无效，数据未被删除。');
    }
    return heads;
  }

  async matching(originId: string): Promise<DraftSummary | undefined> {
    this.assertStorageAvailable();
    return (await this.db.heads.where('originId').equals(originId).sortBy('updatedAt')).at(-1);
  }

  async save(id: string, origin: DraftOrigin, snapshot: DraftSnapshot, expectedVersion: number): Promise<DraftRecord> {
    this.assertStorageAvailable();
    validateSnapshot(snapshot);
    return this.db.transaction('rw', this.db.origins, this.db.drafts, this.db.heads, async () => {
      const current = await this.db.drafts.get(id);
      if ((current?.version ?? 0) !== expectedVersion) throw new DraftConflictError();
      if (current && (current.schema !== SCHEMA || current.originId !== origin.id)) throw new Error('草稿身份或格式版本不一致，未覆盖已有数据。');
      const storedOrigin = await this.db.origins.get(origin.id);
      if (!storedOrigin) await this.db.origins.add(origin);
      else if (!current && !matchesStoredOriginal(storedOrigin, origin)) {
        throw new Error('保存新草稿所需的原始文件校验失败，请先导出当前内容');
      }
      const record: DraftRecord = { id, originId: origin.id, schema: SCHEMA,
        version: expectedVersion + 1, updatedAt: Date.now(), title: origin.title, filename: origin.filename,
        kind: origin.kind, snapshot };
      await this.db.drafts.put(record);
      const { snapshot: saved, ...head } = record;
      await this.db.heads.put({ ...head, changedFiles: origin.kind === 'epub' ? saved.changes.length : Number(saved.source !== new TextDecoder().decode(origin.bytes)), hasPending: !!saved.pending,
        ...(saved.pending ? { pendingStale: saved.pending.baseRevision !== saved.revision || saved.pending.baseSource !== saved.source } : {}) });
      return record;
    });
  }

  async restore(id: string): Promise<RestoredDraft> {
    this.assertStorageAvailable();
    const { record, origin: storedOrigin } = await this.db.transaction('r', this.db.origins, this.db.drafts, async () => {
      const record = await this.db.drafts.get(id);
      if (!record) throw new Error('草稿已不存在，请刷新草稿列表。');
      const origin = await this.db.origins.get(record.originId);
      if (!origin) throw new Error('草稿缺少原始文件，请勿删除其他草稿，先导出当前内容。');
      return { record, origin };
    });
    if (record.schema !== SCHEMA) throw new Error('不支持此草稿格式版本；数据仍保留在本机。');
    assertText(record.filename, 1024); assertText(record.title, 4096);
    // Names belong to the draft, not the shared content-addressed original bytes.
    const origin = { ...storedOrigin, filename: record.filename, title: record.title };
    assertInteger(record.version); assertInteger(record.updatedAt);
    if (!['epub', 'xhtml'].includes(origin.kind) || !(origin.bytes instanceof Uint8Array) ||
      origin.bytes.length > (origin.kind === 'epub' ? 64 * 1024 * 1024 : MAX_SOURCE_LENGTH * 4)) throw new Error('草稿原始文件数据无效。');
    if (await fingerprint(origin.bytes, origin.kind) !== record.originId || origin.id !== record.originId || record.kind !== origin.kind) {
      throw new Error('草稿原始文件身份校验失败，未恢复或覆盖当前项目。');
    }
    assertText(origin.filename, 1024); assertText(origin.title, 4096);
    const saved = record.snapshot;
    validateSnapshot(saved);
    let book: BookProject | null = null;
    let baseline: string;
    if (origin.kind === 'epub') {
      book = await importEpub(origin.bytes, origin.filename);
      baseline = bookText(book, saved.activePath);
      for (const [path, source] of saved.changes) book = updateBookText(book, path, source);
      if (!book.manifest.some(item => item.path === saved.activePath && ['application/xhtml+xml', 'text/css'].includes(item.mediaType)) ||
        !book.manifest.some(item => item.path === saved.lastChapter && item.mediaType === 'application/xhtml+xml')) throw new Error('草稿当前文件或预览章节无效。');
      if (bookText(book, saved.activePath) !== saved.source) throw new Error('草稿当前源码与文件修改记录不一致。');
    } else {
      baseline = new TextDecoder('utf-8', { fatal: true }).decode(origin.bytes);
      assertText(baseline);
      if (saved.activePath !== origin.filename || saved.changes.length || saved.lastChapter) throw new Error('独立 XHTML 草稿的文件状态不一致。');
    }
    let pendingChapter: Chapter | null = null;
    if (saved.pending) {
      if (book?.manifest.find(item => item.path === saved.activePath)?.mediaType === 'text/css') throw new Error('CSS 草稿不能含阅读侧文字编辑。');
      pendingChapter = parseChapter(saved.pending.baseSource, saved.pending.baseRevision);
      if (!pendingChapter.nodes.some(node => node.id === saved.pending!.id && node.editable)) throw new Error('草稿待提交文字无法映射到安全的源码范围。');
    }
    return { record, origin, book, baseline, pendingChapter };
  }

  async remove(id: string, expectedVersion: number): Promise<void> {
    this.assertStorageAvailable();
    await this.db.transaction('rw', this.db.origins, this.db.drafts, this.db.heads, async () => {
      const record = await this.db.drafts.get(id);
      if (!record) {
        // An orphaned summary is still visible in the list. Remove only the
        // summary: without its snapshot record we don't trust its origin reference.
        const head = await this.db.heads.get(id);
        if (head) {
          if (head.version !== expectedVersion) throw new DraftConflictError();
          await this.db.heads.delete(id);
        }
        return;
      }
      if (record.version !== expectedVersion) throw new DraftConflictError();
      await this.db.drafts.delete(id);
      await this.db.heads.delete(id);
      if (!await this.db.drafts.where('originId').equals(record.originId).count()) await this.db.origins.delete(record.originId);
    });
  }
}

export function draftErrorMessage(error: unknown): string {
  const value = error as { name?: string; message?: string; inner?: { name?: string } } | null;
  if (value?.name === 'QuotaExceededError' || value?.inner?.name === 'QuotaExceededError') {
    return '本地存储空间不足，草稿未保存。请先导出文件，删除不需要的草稿后重试。';
  }
  if (value?.name === 'DraftConflictError') return value.message!;
  return `草稿未保存：${value?.message || '浏览器无法访问本地数据库'}。内容仍在内存中，请及时导出。`;
}

export const draftRepository = new DraftRepository();
