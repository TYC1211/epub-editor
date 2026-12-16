import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOrigin, DraftDatabase, DraftRepository, draftErrorMessage, newDraftId, sameSnapshot, type DraftSnapshot } from '../src/core/drafts';
import { applyTextEdit, parseChapter } from '../src/core/xhtml';
import { bookText } from '../src/core/project';
import { sample } from '../src/sample';
import { chapterOne, chapterTwo, createFixture, paths } from './fixtures/book';
import { characterLimit, largeChapter } from './fixtures/chapterLimits';

const databases: DraftDatabase[] = [];
function repository(name = `draft-test-${crypto.randomUUID()}`) {
  const db = new DraftDatabase(name); databases.push(db); return new DraftRepository(db);
}
const state = (overrides: Partial<DraftSnapshot> = {}): DraftSnapshot => ({ activePath: paths.one, source: chapterOne,
  changes: [], revision: 0, lastChapter: paths.one, mobileView: 'reading', codeSelection: { anchor: 0, head: 0 },
  readingScroll: 0, pending: null, ...overrides });
const standalone = (overrides: Partial<DraftSnapshot> = {}) => state({ activePath: 'sample.xhtml', source: sample, lastChapter: '', ...overrides });

afterEach(async () => {
  const names = [...new Set(databases.map(db => db.name))];
  databases.splice(0).forEach(db => db.close());
  await Promise.all(names.map(name => Dexie.delete(name)));
});

describe('Local draft persistence', () => {
  it('rejects a first over-limit source before creating any original, draft or summary', async () => {
    const repo = repository(), source = largeChapter();
    const origin = await createOrigin(new TextEncoder().encode(source), 'xhtml', 'sample.xhtml');
    await expect(repo.save('over-limit-first', origin, standalone({ source: source + ' ' }), 0)).rejects.toThrow('草稿文本类型或大小');
    expect(await repo.db.origins.count()).toBe(0); expect(await repo.db.drafts.count()).toBe(0); expect(await repo.list()).toEqual([]);
  });

  it('keeps an exactly-at-limit saved draft/version when oversized source fails and retries from the same version', async () => {
    const repo = repository(), source = largeChapter(); expect(source.length).toBe(characterLimit);
    const origin = await createOrigin(new TextEncoder().encode(source), 'xhtml', 'sample.xhtml');
    const first = await repo.save('limit-update', origin, standalone({ source }), 0), summary = await repo.list();
    await expect(repo.save(first.id, origin, standalone({ source: source + ' ', revision: 1 }), 1)).rejects.toThrow('草稿文本类型或大小');
    expect(await repo.db.drafts.toArray()).toEqual([first]); expect(await repo.list()).toEqual(summary); expect(await repo.db.origins.count()).toBe(1);
    expect((await repo.restore(first.id)).record).toEqual(first);
    const retry = await repo.save(first.id, origin, standalone({ source, revision: 2 }), 1);
    expect(retry.version).toBe(2); expect(retry.snapshot.source).toBe(source);
    expect((await repo.list())[0].version).toBe(2);
  });
  it('stores pending baseline metadata atomically without treating identical source at a newer revision as current', async () => {
    const repo = repository(), origin = await createOrigin(new TextEncoder().encode(sample), 'xhtml', 'sample.xhtml');
    const node = parseChapter(sample, 0).nodes.find(node => node.text === '一本书的修改，可以从一个词开始。')!;
    const pending = { id: node.id, baseSource: sample, baseRevision: 0, text: '待提交' };
    await repo.save('summary', origin, standalone({ pending }), 0);
    expect((await repo.list())[0]).toMatchObject({ hasPending: true, pendingStale: false });
    expect((await repo.matching(origin.id))?.pendingStale).toBe(false);
    await repo.save('summary', origin, standalone({ pending, revision: 2 }), 1);
    expect((await repo.list())[0].pendingStale).toBe(true);
    await repo.save('summary', origin, standalone({ pending, source: sample.replace('一个词', '一个字') }), 2);
    expect((await repo.list())[0].pendingStale).toBe(true);
    await repo.save('summary', origin, standalone(), 3);
    expect((await repo.list())[0]).toMatchObject({ hasPending: false });
    expect((await repo.list())[0].pendingStale).toBeUndefined();
  });

  it('reads legacy pending summaries without guessing their baseline and rejects malformed optional metadata without deleting data', async () => {
    const repo = repository(), origin = await createOrigin(new TextEncoder().encode(sample), 'xhtml', 'sample.xhtml');
    const node = parseChapter(sample, 0).nodes.find(node => node.text === '一本书的修改，可以从一个词开始。')!;
    const snapshot = standalone({ pending: { id: node.id, baseSource: sample, baseRevision: 0, text: '旧草稿文字' } });
    await repo.save('legacy', origin, snapshot, 0);
    const { pendingStale: _, ...legacy } = (await repo.list())[0];
    await repo.db.heads.put(legacy);
    expect((await repo.list())[0].pendingStale).toBeUndefined();
    expect((await repo.restore('legacy')).record.snapshot).toEqual(snapshot);
    await repo.db.heads.update('legacy', { pendingStale: 'invalid' as unknown as boolean });
    await expect(repo.list()).rejects.toThrow('摘要格式无效');
    expect(await repo.db.drafts.count()).toBe(1);
    expect((await repo.restore('legacy')).record.snapshot).toEqual(snapshot);
  });
  it('generates independent workspace ids', () => {
    expect(newDraftId()).toMatch(/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
    expect(newDraftId()).not.toBe(newDraftId());
  });
  it('identifies exact original bytes rather than filenames', async () => {
    const first = await createOrigin(new TextEncoder().encode('first'), 'xhtml', 'same.xhtml');
    const renamed = await createOrigin(new TextEncoder().encode('first'), 'xhtml', 'renamed.xhtml');
    const different = await createOrigin(new TextEncoder().encode('different'), 'xhtml', 'same.xhtml');
    expect(first.id).toBe(renamed.id); expect(first.id).not.toBe(different.id);
  });

  it('restores the book, multiple file changes, active CSS and view positions', async () => {
    const repo = repository();
    const origin = await createOrigin(await createFixture(), 'epub', 'book.epub', '书');
    const css = 'p { color: green; }';
    const snapshot = state({ activePath: paths.css, source: css, changes: [[paths.one, chapterOne.replace('原始文字', '新文字')],
      [paths.two, chapterTwo.replace('原始文字', '另一文字')], [paths.css, css]], revision: 4,
      lastChapter: paths.two, mobileView: 'code', codeSelection: { anchor: 2, head: 5 }, readingScroll: 500 });
    await repo.save('book-draft', origin, snapshot, 0);
    const restored = await repo.restore('book-draft');
    expect(bookText(restored.book!, paths.one)).toContain('新文字');
    expect(bookText(restored.book!, paths.two)).toContain('另一文字');
    expect(restored.record.snapshot).toEqual(snapshot);
    expect(restored.book!.spine.map(item => item.path)).toEqual([paths.one, paths.two]);
  });

  it('retains invalid code and stale uncommitted text without applying it on restore', async () => {
    const repo = repository();
    const origin = await createOrigin(await createFixture(), 'epub', 'book.epub');
    const base = parseChapter(chapterOne, 0);
    const paragraph = base.nodes.find(node => node.text === '第一章的原始文字。')!;
    const invalid = chapterOne.replace('</body>', '');
    const snapshot = state({ source: invalid, changes: [[paths.one, invalid]], revision: 1,
      pending: { id: paragraph.id, baseSource: chapterOne, baseRevision: 0, text: '尚未提交的中文 🌿' } });
    await repo.save('pending-draft', origin, snapshot, 0);
    const restored = await repo.restore('pending-draft');
    expect(bookText(restored.book!, paths.one)).toBe(invalid);
    expect(restored.record.snapshot.pending!.text).toBe('尚未提交的中文 🌿');
    expect(() => applyTextEdit(invalid, 1, restored.pendingChapter!, paragraph.id, '新字')).toThrow('源码已变化');
  });

  it('shares immutable originals among copies and supports different names for identical XHTML', async () => {
    const repo = repository();
    const bytes = new TextEncoder().encode(sample);
    const first = await createOrigin(bytes, 'xhtml', 'sample.xhtml');
    const second = await createOrigin(bytes, 'xhtml', 'renamed.xhtml');
    await repo.save('first', first, standalone(), 0);
    await repo.save('second', second, standalone({ activePath: 'renamed.xhtml', source: sample.replace('一个词', '一个字') }), 0);
    expect(await repo.db.origins.count()).toBe(1);
    expect((await repo.restore('second')).origin.filename).toBe('renamed.xhtml');
    await repo.remove('first', 1);
    expect(await repo.db.origins.count()).toBe(1);
    expect((await repo.restore('second')).record.snapshot.source).toContain('一个字');
    await repo.remove('second', 1);
    expect(await repo.db.origins.count()).toBe(0);
    expect(await repo.list()).toEqual([]);
  });

  it('uses optimistic transactions to prevent cross-tab overwrites and stale deletion', async () => {
    const repo = repository(); const other = repository(repo.db.name);
    const origin = await createOrigin(new TextEncoder().encode(sample), 'xhtml', 'sample.xhtml');
    await repo.save('shared', origin, standalone(), 0);
    const results = await Promise.allSettled([
      repo.save('shared', origin, standalone({ source: 'first writer' }), 1),
      other.save('shared', origin, standalone({ source: 'second writer' }), 1),
    ]);
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    const failure = results.find(result => result.status === 'rejected') as PromiseRejectedResult;
    expect(failure.reason.name).toBe('DraftConflictError');
    await expect(repo.remove('shared', 1)).rejects.toThrow('其他页面');
    expect((await repo.restore('shared')).record.version).toBe(2);
  });

  it('does not resurrect a deleted draft using an old writer version', async () => {
    const repo = repository();
    const origin = await createOrigin(new TextEncoder().encode(sample), 'xhtml', 'sample.xhtml');
    await repo.save('deleted', origin, standalone(), 0); await repo.remove('deleted', 1);
    await expect(repo.save('deleted', origin, standalone(), 1)).rejects.toThrow('其他页面');
    expect(await repo.db.drafts.count()).toBe(0);
  });

  it('removes an orphaned summary only at the listed version while preserving other draft data', async () => {
    const repo = repository();
    const origin = await createOrigin(new TextEncoder().encode(sample), 'xhtml', 'sample.xhtml');
    const survivor = await repo.save('survivor', origin, standalone({ source: 'keep this edit' }), 0);
    await repo.save('orphan', origin, standalone(), 0);
    const orphan = await repo.save('orphan', origin, standalone({ revision: 1 }), 1);
    await repo.db.drafts.delete(orphan.id);
    const before = await repo.list();
    expect(before.map(head => head.id)).toContain(orphan.id);
    await expect(repo.restore(orphan.id)).rejects.toThrow('草稿已不存在');

    await expect(repo.remove(orphan.id, orphan.version - 1)).rejects.toThrow('其他页面');
    expect(await repo.list()).toEqual(before);
    await repo.remove(orphan.id, orphan.version);
    expect(await repo.list()).toEqual(before.filter(head => head.id !== orphan.id));
    expect(await repo.db.origins.get(origin.id)).toEqual(origin);
    expect((await repo.restore(survivor.id)).record).toEqual(survivor);
    await expect(repo.remove(orphan.id, orphan.version)).resolves.toBeUndefined();
  });

  it('rolls back original, snapshot and metadata together on quota failure', async () => {
    const repo = repository();
    const origin = await createOrigin(new TextEncoder().encode(sample), 'xhtml', 'sample.xhtml');
    repo.db.heads.hook('creating', () => { throw new DOMException('full', 'QuotaExceededError'); });
    await expect(repo.save('quota', origin, standalone(), 0)).rejects.toThrow();
    expect(await repo.db.origins.count()).toBe(0); expect(await repo.db.drafts.count()).toBe(0);
    expect(await repo.list()).toEqual([]);
    expect(draftErrorMessage(new DOMException('full', 'QuotaExceededError'))).toContain('空间不足');
  });

  it('keeps the previous saved snapshot, summary and version after a failed update and retries from that version', async () => {
    const repo = repository(), origin = await createOrigin(new TextEncoder().encode(sample), 'xhtml', 'sample.xhtml');
    await repo.save('quota-update', origin, standalone(), 0);
    const before = { origins: await repo.db.origins.toArray(), drafts: await repo.db.drafts.toArray(), heads: await repo.list() };
    const node = parseChapter(sample, 0).nodes.find(node => node.text === '一本书的修改，可以从一个词开始。')!;
    const snapshot = standalone({ source: sample.replace('一个词', '失败更新'), revision: 1,
      pending: { id: node.id, baseSource: sample, baseRevision: 0, text: '需要保留的未提交文字😀' } });
    const fail = () => { throw new DOMException('full after snapshot write', 'QuotaExceededError'); };
    repo.db.heads.hook('updating', fail);
    try { await expect(repo.save('quota-update', origin, snapshot, 1)).rejects.toThrow(); }
    finally { repo.db.heads.hook('updating').unsubscribe(fail); }
    expect({ origins: await repo.db.origins.toArray(), drafts: await repo.db.drafts.toArray(), heads: await repo.list() }).toEqual(before);
    expect((await repo.restore('quota-update')).record).toEqual(before.drafts[0]);
    const retried = await repo.save('quota-update', origin, snapshot, 1);
    expect(retried.version).toBe(2); expect(retried.snapshot).toEqual(snapshot);
    expect((await repo.list())[0]).toMatchObject({ version: 2, hasPending: true, pendingStale: true, changedFiles: 1 });
    expect(await repo.db.origins.toArray()).toEqual(before.origins);
  });

  it('rejects corrupt originals and unsupported schemas without deleting stored data', async () => {
    const repo = repository();
    const origin = await createOrigin(new TextEncoder().encode(sample), 'xhtml', 'sample.xhtml');
    await repo.save('corrupt', origin, standalone(), 0);
    await repo.db.origins.update(origin.id, { bytes: new TextEncoder().encode('changed bytes') });
    await expect(repo.restore('corrupt')).rejects.toThrow('身份校验');
    expect(await repo.db.drafts.count()).toBe(1);
    await repo.db.origins.put(origin);
    await repo.db.drafts.update('corrupt', { schema: 999 });
    await expect(repo.restore('corrupt')).rejects.toThrow('格式版本');
    expect(await repo.db.drafts.count()).toBe(1);
  });

  it('checks shared original bytes before saving a new draft and can save when the original is absent', async () => {
    const repo = repository();
    const origin = await createOrigin(new TextEncoder().encode(sample), 'xhtml', 'sample.xhtml');
    const initial = await repo.save('old-draft', origin, standalone(), 0);
    const corrupted = origin.bytes.slice();
    corrupted[0] ^= 1;
    await repo.db.origins.update(origin.id, { bytes: corrupted });

    await expect(repo.save('new-draft', origin, standalone(), 0)).rejects.toThrow('保存新草稿所需的原始文件校验失败');
    expect(await repo.db.drafts.toArray()).toEqual([initial]);
    expect(await repo.db.heads.count()).toBe(1);
    expect((await repo.db.origins.get(origin.id))?.bytes).toEqual(corrupted);

    await repo.db.origins.delete(origin.id);
    const replacement = await repo.save('new-draft', origin, standalone(), 0);
    expect((await repo.restore('new-draft')).record).toEqual(replacement);
    expect((await repo.restore('old-draft')).record).toEqual(initial);
  });

  it('rejects inconsistent active file data and unsafe pending edit targets', async () => {
    const repo = repository(); const origin = await createOrigin(await createFixture(), 'epub', 'book.epub');
    await repo.save('broken', origin, state({ source: 'not the current file content' }), 0);
    await expect(repo.restore('broken')).rejects.toThrow('不一致');
    const node = parseChapter(chapterOne, 0).nodes.find(node => node.name === 'body')!;
    await repo.save('unsafe', origin, state({ pending: { id: node.id, baseSource: chapterOne, baseRevision: 0, text: 'text' } }), 0);
    await expect(repo.restore('unsafe')).rejects.toThrow('安全的源码范围');
  });

  it('compares serialized state without treating new array instances as changes', () => {
    expect(sameSnapshot(state({ changes: [[paths.one, 'text']] }), state({ changes: [[paths.one, 'text']] }))).toBe(true);
    expect(sameSnapshot(state(), state({ readingScroll: 100 }))).toBe(false);
    expect(sameSnapshot(state(), state({ revision: 1 }))).toBe(false);
  });

  it('rejects all repository operations promptly when IndexedDB is absent, without opening a database', async () => {
    const repo = repository(), open = vi.spyOn(repo.db, 'open');
    const origin = await createOrigin(new TextEncoder().encode(sample), 'xhtml', 'sample.xhtml');
    vi.stubGlobal('indexedDB', undefined);
    try {
      for (const operation of [() => repo.list(), () => repo.matching(origin.id), () => repo.save('missing', origin, standalone(), 0), () => repo.restore('missing'), () => repo.remove('missing', 0)]) {
        await expect(operation()).rejects.toThrow('IndexedDB');
      }
      expect(open).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });
});
