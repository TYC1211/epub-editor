import { useEffect, useMemo, useRef, useState } from 'react';
import type { EditorState } from '@codemirror/state';
import { redo, undo } from '@codemirror/commands';
import CodeEditor, { type EditorHandle } from './components/CodeEditor';
import ReadingPreview from './components/ReadingPreview';
import { applyTextEdit, canConvertBlock, convertBlock, MAX_SOURCE_LENGTH, parseChapter, type Chapter } from './core/xhtml';
import { buildPreview, type PreviewContext } from './core/preview';
import { bookText, checkBook, exportEpub, importEpub, updateBookText, type BookIssue, type BookProject } from './core/epub';
import { createBookResources, sanitizeCss } from './core/resources';
import { resolveBookReference } from './core/paths';
import { sample } from './sample';
import DraftPanel from './components/DraftPanel';
import { createOrigin, draftErrorMessage, draftRepository, newDraftId, type DraftOrigin, type DraftSnapshot, type DraftSummary, type RestoredDraft } from './core/drafts';
import { useDraftList, useDraftPersistence, type DraftSession } from './hooks/useDraftPersistence';

interface Snapshot { chapter: Chapter; html: string }
interface EditSession { id: string; chapter: Chapter; text: string }
interface OriginCandidate { bytes: Uint8Array; kind: 'epub' | 'xhtml'; filename: string; title: string }
const newDraftSession = (origin: DraftOrigin): DraftSession => ({ id: newDraftId(), activation: newDraftId(), origin, version: 0 });

function snapshot(source: string, revision: number, context?: PreviewContext): Snapshot {
  const chapter = parseChapter(source, revision);
  return { chapter, html: buildPreview(chapter, context) };
}

export default function App() {
  const [source, setSource] = useState(sample);
  const [revision, setRevision] = useState(0);
  const [preview, setPreview] = useState<Snapshot | null>(() => snapshot(sample, 0));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filename, setFilename] = useState('chapter-01.xhtml');
  const [editorKey, setEditorKey] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [edit, setEdit] = useState<EditSession | null>(null);
  const [composing, setComposing] = useState(false);
  const [readingComposing, setReadingComposing] = useState(false);
  const [mobileView, setMobileView] = useState<'code' | 'reading'>('reading');
  const [baseline, setBaseline] = useState(sample);
  const [book, setBook] = useState<BookProject | null>(null);
  const [lastChapter, setLastChapter] = useState('');
  const [fragment, setFragment] = useState('');
  const [navigationKey, setNavigationKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [issues, setIssues] = useState<BookIssue[] | null>(null);
  const [codeSelection, setCodeSelection] = useState({ anchor: 0, head: 0 });
  const [readingScroll, setReadingScroll] = useState(0);
  const readingPositions = useRef(new Map<string, number>());
  const [draftSession, setDraftSession] = useState<DraftSession | null>(null);
  const [originCandidate, setOriginCandidate] = useState<OriginCandidate | null>(null);
  const [identityError, setIdentityError] = useState('');
  const [manualSaveRequested, setManualSaveRequested] = useState(false);
  const [draftPanelOpen, setDraftPanelOpen] = useState(false);
  const [draftActionError, setDraftActionError] = useState('');
  const offeredRecovery = useRef(false);
  const observedDrafts = useRef(new Set<string>());
  const epubInput = useRef<HTMLInputElement>(null);
  const sessions = useRef(new Map<string, EditorState>());
  const resources = useMemo(() => book ? createBookResources(book) : null, [book?.originalEntries]);
  useEffect(() => () => resources?.dispose(), [resources]);
  const editor = useRef<EditorHandle | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const isCss = book?.manifest.find(item => item.path === filename)?.mediaType === 'text/css';
  const dirty = book ? book.changes.size > 0 : source !== baseline;
  const synced = !!preview && preview.chapter.revision === revision && !composing && !error;
  const selectedNode = preview?.chapter.nodes.find(node => node.id === selected);
  const draftSnapshot = useMemo<DraftSnapshot>(() => ({
    activePath: filename, source, changes: book ? [...book.changes] : [], revision,
    lastChapter: book ? lastChapter : '', mobileView,
    codeSelection: { anchor: Math.min(codeSelection.anchor, source.length), head: Math.min(codeSelection.head, source.length) }, readingScroll,
    pending: edit ? { id: edit.id, baseSource: edit.chapter.source, baseRevision: edit.chapter.revision, text: edit.text } : null,
  }), [filename, source, book, revision, lastChapter, mobileView, codeSelection, readingScroll, edit]);
  const persistence = useDraftPersistence(draftSession, draftSnapshot, composing || readingComposing);
  const localDrafts = useDraftList();
  const draftStatus = identityError ? 'failed' : draftSession ? persistence.status : dirty || edit || originCandidate || manualSaveRequested ? 'pending' : 'idle';
  const externalUpdate = !!draftSession && persistence.status !== 'saving' && (
    localDrafts.drafts.some(draft => draft.id === draftSession.id && draft.version > persistence.version) ||
    observedDrafts.current.has(draftSession.id) && !localDrafts.drafts.some(draft => draft.id === draftSession.id));
  const storageError = identityError || persistence.message || localDrafts.error;

  useEffect(() => {
    if (draftSession || identityError || (!dirty && !edit && !originCandidate && !manualSaveRequested)) return;
    let cancelled = false;
    const candidate = originCandidate ?? { bytes: new TextEncoder().encode(baseline), kind: 'xhtml' as const, filename, title: filename };
    void createOrigin(candidate.bytes, candidate.kind, candidate.filename, candidate.title).then(origin => {
      if (!cancelled) setDraftSession(newDraftSession(origin));
    }).catch(failure => { if (!cancelled) { setIdentityError(draftErrorMessage(failure)); setManualSaveRequested(false); } });
    return () => { cancelled = true; };
  }, [draftSession, identityError, dirty, !!edit, originCandidate, manualSaveRequested, baseline, filename]);

  useEffect(() => {
    localDrafts.drafts.forEach(draft => observedDrafts.current.add(draft.id));
    if (!localDrafts.ready || offeredRecovery.current) return;
    offeredRecovery.current = true;
    if (localDrafts.drafts.length && !dirty && !edit && !book && !draftSession) setDraftPanelOpen(true);
  }, [localDrafts.ready, localDrafts.drafts, dirty, edit, book, draftSession]);

  useEffect(() => {
    if (!draftSession || !manualSaveRequested || composing || readingComposing) return;
    setManualSaveRequested(false);
    void persistence.retry().then(saved => {
      if (saved) { setNotice('当前内容与未提交文字已保存到本机草稿；这不等于导出文件。'); if (localDrafts.error) localDrafts.retry(); }
    });
  }, [draftSession, manualSaveRequested, composing, readingComposing]);

  useEffect(() => {
    if (composing) return;
    const timer = window.setTimeout(() => {
      try {
        const path = isCss ? lastChapter : filename;
        const context = book && resources ? { book, resources, path } : undefined;
        if (isCss && book && resources) sanitizeCss(source, book, filename, resources);
        setPreview(snapshot(isCss && book ? bookText(book, path) : source, revision, context)); setError('');
      }
      catch (failure) { setError(failure instanceof Error ? failure.message : '解析失败'); }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [source, revision, composing, book, resources, filename, isCss, lastChapter]);

  useEffect(() => {
    if (!composing && !readingComposing && ((!draftSession && !dirty && !edit && !originCandidate) || draftStatus === 'saved')) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, edit, originCandidate, draftSession, composing, readingComposing, draftStatus]);

  useEffect(() => { if (edit) textarea.current?.focus(); }, [!!edit]);

  function changeSource(value: string) {
    setSource(value);
    setRevision(version => version + 1);
    if (book) setBook(current => current ? updateBookText(current, filename, value) : null);
    setIssues(null);
    setNotice('');
  }

  function selectNode(id: string, locateCode = true) {
    if (isCss) { setNotice('当前正在编辑 CSS。请切回章节后定位或修改段落文字。'); return; }
    if (edit && id !== edit.id) {
      setNotice('请先完成或取消当前文字编辑，再选择其他段落。');
      return;
    }
    setSelected(id);
    if (!synced) {
      setNotice('当前显示上一次有效预览。等待同步后才能精确定位到源码。');
      return;
    }
    const node = preview?.chapter.nodes.find(item => item.id === id);
    if (node && locateCode) editor.current?.locate(node.from, node.to);
  }

  function startEdit() {
    if (!synced || isCss || busy || !selectedNode?.editable || !preview) return;
    setEdit({ id: selectedNode.id, chapter: preview.chapter, text: selectedNode.text });
    setNotice('');
  }

  function commitEdit() {
    if (!edit || readingComposing || composing) return;
    try {
      const current = editor.current?.view.state.doc.toString();
      if (current === undefined) throw new Error('代码编辑器尚未就绪。');
      const patch = applyTextEdit(current, revision, edit.chapter, edit.id, edit.text);
      if (patch.source !== current) editor.current?.patch(patch);
      setEdit(null);
      setNotice('文字已提交到源码。可用“撤销”恢复本次修改。');
    } catch (failure) {
      setNotice(failure instanceof Error ? failure.message : '无法提交修改');
    }
  }

  function changeBlockType(target: string) {
    if (!synced || !preview || !selectedNode || isCss || busy || edit || composing || readingComposing) return;
    try {
      const current = editor.current?.view.state.doc.toString();
      if (current === undefined) throw new Error('代码编辑器尚未就绪。');
      const converted = convertBlock(current, revision, preview.chapter, selectedNode.id, target);
      if (converted.changes.length) {
        editor.current?.patchMany(converted.changes);
        setNotice(`已转换为 <${target}>；文字、属性和内联标签保持原样，可一次撤销。`);
      }
    } catch (failure) { setNotice(failure instanceof Error ? failure.message : '结构转换失败，源码未改变。'); }
  }

  async function prepareReplace() {
    if (composing || readingComposing) { setNotice('请先完成输入法输入，再切换项目。'); return false; }
    const saved = draftSession ? await persistence.flush() : !(dirty || edit || originCandidate);
    if (!saved) return window.confirm('当前草稿尚未保存，切换可能丢失内存中的修改和未提交文字。请先导出或复制需要的内容，仍要继续吗？');
    return !(dirty || edit) || window.confirm('当前修改与未提交文字已保留在本机草稿，可稍后恢复。是否切换项目？');
  }

  function replaceDocument(value: string, name: string, origin: DraftOrigin | null = null, candidate: OriginCandidate | null = null) {
    const nextSession = origin ? newDraftSession(origin) : null;
    setSource(value); setBaseline(value); setRevision(0); setPreview(null);
    setFilename(name); setSelected(null); setEdit(null); setError('');
    setNotice(''); setEditorKey(key => key + 1); setComposing(false);
    setBook(null); sessions.current.clear(); setIssues(null); setFragment('');
    setDraftSession(nextSession); setOriginCandidate(candidate); setIdentityError('');
    setManualSaveRequested(false); setCodeSelection({ anchor: 0, head: 0 }); setReadingScroll(0); readingPositions.current.clear();
    setReadingComposing(false);
  }

  function activateBook(project: BookProject, origin: DraftOrigin | null = null, candidate: OriginCandidate | null = null) {
    const path = project.spine[0].path;
    // Read before replacing the current work, so an unsupported encoding cannot discard it.
    const text = bookText(project, path);
    replaceDocument(text, path, origin, candidate);
    setBook(project); setLastChapter(path);
    setNotice(`已导入《${project.title}》，共 ${project.spine.length} 个阅读顺序条目。`);
  }

  function applyRestored(restored: RestoredDraft) {
    const { record, origin, book: project, baseline: original, pendingChapter } = restored;
    const saved = record.snapshot;
    const activation = newDraftId();
    sessions.current.clear(); readingPositions.current.clear();
    setSource(saved.source); setBaseline(original); setFilename(saved.activePath); setRevision(saved.revision);
    setBook(project); setLastChapter(saved.lastChapter); setPreview(null); setError(''); setFragment('');
    setSelected(saved.pending?.id ?? null); setCodeSelection(saved.codeSelection); setReadingScroll(saved.readingScroll);
    readingPositions.current.set(project ? saved.lastChapter : saved.activePath, saved.readingScroll);
    setMobileView(saved.pending ? 'reading' : saved.mobileView);
    setEdit(saved.pending && pendingChapter ? { id: saved.pending.id, chapter: pendingChapter, text: saved.pending.text } : null);
    setComposing(false); setReadingComposing(false); setIssues(null); setEditorKey(key => key + 1);
    setDraftSession({ id: record.id, activation, origin, version: record.version, saved });
    setOriginCandidate(null); setIdentityError(''); setManualSaveRequested(false); setDraftPanelOpen(false);
    setNotice('已恢复本机草稿，预览会重新生成。撤销历史仅保留在当前页面会话中。');
  }

  async function attachOrigin(candidate: OriginCandidate): Promise<{ origin: DraftOrigin | null; restored: boolean; failure: string }> {
    let origin: DraftOrigin;
    try { origin = await createOrigin(candidate.bytes, candidate.kind, candidate.filename, candidate.title); }
    catch (failure) { return { origin: null, restored: false, failure: draftErrorMessage(failure) }; }
    let matching: DraftSummary | undefined;
    try { matching = await draftRepository.matching(origin.id); }
    catch { /* Local storage failure must not stop in-memory file editing. */ }
    if (matching && window.confirm('检测到这个原始文件已有本机草稿。是否恢复最近草稿？选择取消将新建草稿，原草稿不会被覆盖。')) {
      applyRestored(await draftRepository.restore(matching.id));
      return { origin, restored: true, failure: '' };
    }
    return { origin, restored: false, failure: '' };
  }

  async function restoreDraft(draft: DraftSummary) {
    if (busy) return;
    setBusy(true);
    setDraftActionError('');
    try { if (await prepareReplace()) applyRestored(await draftRepository.restore(draft.id)); }
    catch (failure) { const message = `恢复失败：${failure instanceof Error ? failure.message : '无法读取草稿'}。当前项目未被覆盖。`; setDraftActionError(message); setNotice(message); }
    finally { setBusy(false); }
  }

  async function deleteDraft(draft: DraftSummary) {
    const current = draftSession?.id === draft.id;
    if (busy || !window.confirm(current ? '删除这条草稿并关闭当前项目？内存中的修改和未提交文字也会丢弃，请先导出或复制需要的内容。此操作不可撤销。' : `删除《${draft.title}》的这条草稿？此操作不可撤销，其他草稿和原文件不会被删除。`)) return;
    setBusy(true);
    setDraftActionError('');
    try {
      if (current) await persistence.suspend();
      await draftRepository.remove(draft.id, current ? persistence.getVersion() : draft.version);
      if (current) replaceDocument(sample, 'chapter-01.xhtml');
      setNotice('草稿已删除；若没有其他副本引用，同一草稿的原始文件副本也已清理。');
    } catch (failure) { if (current) persistence.resume(); const message = `删除未完成：${failure instanceof Error ? failure.message : '无法删除草稿'}`; setDraftActionError(message); setNotice(message); }
    finally { setBusy(false); }
  }

  function saveDraftNow() {
    if (busy || composing || readingComposing) return;
    if (draftSession) void persistence.retry().then(saved => {
      if (saved) { setNotice('草稿已保存到本机，导出文件仍需单独执行。'); if (localDrafts.error) localDrafts.retry(); }
    });
    else { setIdentityError(''); setManualSaveRequested(true); }
  }

  function saveDraftCopy() {
    if (!draftSession || busy || composing || readingComposing) return;
    setDraftSession(newDraftSession(draftSession.origin)); setManualSaveRequested(true);
    setNotice('正在另存草稿副本，原草稿不会被覆盖。');
  }

  async function resetExample() {
    if (busy) return;
    setBusy(true);
    try { if (await prepareReplace()) replaceDocument(sample, 'chapter-01.xhtml'); }
    finally { setBusy(false); }
  }

  function switchFile(path: string, targetFragment = '') {
    if (!book || busy || composing) return;
    if (edit) { setNotice('请先完成或取消当前文字编辑，再切换文件。'); return; }
    if (path === filename) { setFragment(targetFragment); setNavigationKey(key => key + 1); return; }
    try {
      const text = bookText(book, path);
      setSource(text); setFilename(path); setRevision(0); setPreview(null); setError('');
      setSelected(null); setFragment(targetFragment); setComposing(false); setNotice('');
      const selection = sessions.current.get(path)?.selection.main;
      setCodeSelection(selection ? { anchor: selection.anchor, head: selection.head } : { anchor: 0, head: 0 });
      const readingPath = book.manifest.find(item => item.path === path)?.mediaType === 'text/css' ? lastChapter : path;
      setReadingScroll(readingPositions.current.get(readingPath) ?? 0);
      setEditorKey(key => key + 1);
      if (book.manifest.find(item => item.path === path)?.mediaType === 'application/xhtml+xml') setLastChapter(path);
    } catch (failure) { setNotice(failure instanceof Error ? failure.message : '无法打开文件'); }
  }

  function navigateBook(href: string) {
    if (!book) return;
    try {
      const ref = resolveBookReference(isCss ? lastChapter : filename, href);
      if (ref && book.manifest.some(item => item.path === ref.path && item.mediaType === 'application/xhtml+xml')) {
        switchFile(ref.path, ref.fragment);
      } else setNotice('此链接无法作为 XHTML 章节打开。');
    } catch { setNotice('链接路径不规范，未执行跳转。'); }
  }

  async function openEpub(file: File) {
    if (busy) return;
    setBusy(true);
    try {
      if (!await prepareReplace()) return;
      if (file.size > 64 * 1024 * 1024) throw new Error('EPUB 超过 64 MiB 的压缩包限制。');
      const bytes = new Uint8Array(await file.arrayBuffer());
      const project = await importEpub(bytes, file.name);
      const candidate: OriginCandidate = { bytes, kind: 'epub', filename: file.name, title: project.title };
      const attached = await attachOrigin(candidate);
      if (!attached.restored) { activateBook(project, attached.origin, candidate); setIdentityError(attached.failure); }
    } catch (failure) { setNotice(failure instanceof Error ? failure.message : 'EPUB 导入失败，原文档未修改。'); }
    finally { setBusy(false); }
  }

  async function openDemo() {
    if (busy) return;
    setBusy(true);
    try {
      if (!await prepareReplace()) return;
      const response = await fetch('/demo.epub');
      if (!response.ok) throw new Error('无法读取示例 EPUB。');
      const bytes = new Uint8Array(await response.arrayBuffer());
      const project = await importEpub(bytes, '页间示例.epub');
      const candidate: OriginCandidate = { bytes, kind: 'epub', filename: project.filename, title: project.title };
      const attached = await attachOrigin(candidate);
      if (!attached.restored) { activateBook(project, attached.origin, candidate); setIdentityError(attached.failure); }
    } catch (failure) { setNotice(failure instanceof Error ? failure.message : '示例读取失败。'); }
    finally { setBusy(false); }
  }

  async function openFile(file: File) {
    if (busy) return;
    setBusy(true);
    try {
      if (!await prepareReplace()) return;
      if (file.size > MAX_SOURCE_LENGTH * 4) throw new Error('文件超过原型的单章大小限制。');
      const bytes = new Uint8Array(await file.arrayBuffer());
      const value = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      if (value.length > MAX_SOURCE_LENGTH) throw new Error('文件超过 100 万字符的限制。');
      const declaredEncoding = value.match(/^\s*<\?xml[^?]*encoding\s*=\s*["']([^"']+)/i)?.[1];
      if (declaredEncoding && !/^utf-?8$/i.test(declaredEncoding)) throw new Error('原型仅支持 UTF-8 编码的 XHTML 文件。');
      const candidate: OriginCandidate = { bytes, kind: 'xhtml', filename: file.name, title: file.name };
      const attached = await attachOrigin(candidate);
      if (!attached.restored) { replaceDocument(value, file.name, attached.origin, candidate); setIdentityError(attached.failure); }
    } catch (failure) { setNotice(failure instanceof Error ? failure.message : '文件读取失败'); }
    finally { setBusy(false); }
  }

  async function download() {
    if (!synced || edit || busy) return;
    setBusy(true);
    try {
      let blob: Blob;
      if (book) {
        const found = checkBook(book);
        setIssues(found);
        if (found.some(issue => issue.level === 'error')) throw new Error('检查发现错误，已阻止导出。请查看检查结果。');
        if (found.some(issue => issue.level === 'warning') && !window.confirm('书籍检查有警告。基础检查不代替 EPUBCheck，仍要导出吗？')) return;
        blob = new Blob([new Uint8Array(await exportEpub(book))], { type: 'application/epub+zip' });
      } else blob = new Blob([source], { type: 'application/xhtml+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = book ? book.filename.replace(/\.epub$/i, '') + '-edited.epub' : filename; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`已生成 ${book ? 'EPUB' : 'XHTML'} 下载，请确认文件已保存；本机草稿与导出文件是两份独立数据。`);
    } catch (failure) { setNotice(failure instanceof Error ? failure.message : '导出失败，修改内容仍保留在内存中。'); }
    finally { setBusy(false); }
  }

  function downloadTextBackup(text: string, name: string) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = name; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('已生成文字备份；它不是整本 EPUB 导出，也不包含其他文件的修改。');
  }

  return <div className="app">
    <header className="app-header">
      <div className="brand"><span className="brand-mark" aria-hidden="true">页</span>
        <div><h1>页间 <span>EPUB EDITOR</span></h1><p>留住源码，让修改更轻。</p></div>
      </div>
      <div className="header-actions">
        <span className="prototype-label">{busy ? '正在处理文件…' : '阶段 C · 本地草稿'}</span>
        <button disabled={busy || composing || readingComposing} onClick={() => setDraftPanelOpen(true)}>本地草稿</button>
        <button disabled={busy} onClick={() => epubInput.current?.click()}>打开 EPUB</button>
        <button disabled={busy} onClick={() => fileInput.current?.click()}>打开 XHTML</button>
        <button className="primary" disabled={!synced || !!edit || busy} onClick={() => void download()}>{book ? '导出 EPUB' : '下载 XHTML'} <span aria-hidden="true">↓</span></button>
        <input ref={epubInput} type="file" accept=".epub" hidden aria-label="选择 EPUB 文件"
          onChange={event => { const file = event.target.files?.[0]; if (file) void openEpub(file); event.target.value = ''; }} />
        <input ref={fileInput} type="file" accept=".xhtml,.html,.htm" hidden aria-label="选择 XHTML 文件"
          onChange={event => { const file = event.target.files?.[0]; if (file) void openFile(file); event.target.value = ''; }} />
      </div>
    </header>

    <div className="workspace">
      <aside className="sidebar" aria-label="章节与原型说明">
        <div className="sidebar-title">{book ? '阅读顺序' : '当前文档'} <span>{book ? book.spine.length : '01'}</span></div>
        {book ? <div className="book-files"><h2 className="book-title">{book.title}</h2>
          {book.spine.map((item, index) => <button key={`${item.id}-${index}`} className={`file-item ${filename === item.path ? 'active' : ''}`} title={item.path}
            disabled={busy} onClick={() => switchFile(item.path)}>
            <span className="file-icon">{String(index + 1).padStart(2, '0')}</span><span>{item.path.split('/').at(-1)}{!item.linear && ' · 非主线'}</span>
            {book.changes.has(item.path) && <i title="内容已修改" />}</button>)}
          <p className="resource-heading">样式与导航</p>
          {book.manifest.filter(item => item.mediaType === 'text/css' || item.path === book.navigationPath).map(item =>
            <button key={item.id} className={`file-item ${filename === item.path ? 'active' : ''}`} title={item.path} disabled={busy} onClick={() => switchFile(item.path)}>
              <span className="file-icon">{item.mediaType === 'text/css' ? '#' : '≡'}</span><span>{item.path.split('/').at(-1)}</span>{book.changes.has(item.path) && <i title="内容已修改" />}
            </button>)}
          <p className="resource-heading">资源 · {book.manifest.filter(item => !['application/xhtml+xml', 'text/css'].includes(item.mediaType)).length}</p>
          {book.manifest.filter(item => !['application/xhtml+xml', 'text/css'].includes(item.mediaType)).map(item => <p className="asset-item" key={item.id} title={item.path}>{item.path.split('/').at(-1)}</p>)}
        </div> : <button className="file-item" title={filename} onClick={() => setMobileView('code')}>
          <span className="file-icon" aria-hidden="true">〈/〉</span><span>{filename}</span>{dirty && <i title="内容已修改" />}
        </button>}
        <div className="sidebar-section">
          <p className="eyebrow">如何体验</p>
          <ol><li>点击右侧段落，定位源码。</li><li>选择简单段落，编辑文字。</li><li>复杂标签在代码侧修改。</li></ol>
        </div>
        <div className="sidebar-bottom">
          <span className="local-badge"><span /> 本地处理，不上传内容</span>
          <p>原文件与修改会自动保存到本机草稿。脚本不执行、不上传书籍；请定期导出独立备份。</p>
          <button className="text-button" disabled={busy} onClick={() => void openDemo()}>载入示例 EPUB ↗</button><br />
          <button className="text-button" disabled={busy} onClick={() => void resetExample()}>重新载入 XHTML 示例 ↗</button>
        </div>
      </aside>

      <main className="main-workspace">
        <div className="document-bar">
          <div className="breadcrumbs">{book ? book.title : '文档'} <span>/</span> <strong>{filename}</strong>{dirty && <span className="modified">{book ? `${book.changes.size} 个文件已修改` : '已修改'}</span>}</div>
          {book && <div className="book-controls"><select aria-label="选择书内文件" value={filename} disabled={busy} onChange={event => switchFile(event.target.value)}>
            {book.manifest.filter(item => ['application/xhtml+xml', 'text/css'].includes(item.mediaType)).map(item => <option key={item.id} value={item.path}>{item.path.split('/').at(-1)}</option>)}
          </select><button disabled={busy} onClick={() => setIssues(checkBook(book))}>检查书籍</button></div>}
          <span className={`sync-badge ${error ? 'error' : synced ? 'synced' : 'pending'}`} role="status">
            <i />{error ? '预览未同步' : synced ? '预览已同步' : composing ? '输入中' : '等待同步'}
          </span>
        </div>
        <div className="draft-status-bar"><span className={`draft-status ${draftStatus}`} role="status">{
          draftStatus === 'saved' ? '草稿已保存到本机' : draftStatus === 'saving' ? '正在保存草稿…' : draftStatus === 'pending' ? '草稿待保存' : draftStatus === 'failed' ? '草稿未保存' : draftStatus === 'conflict' ? '草稿保存已暂停' : '编辑后自动保存本机草稿'
        }</span><div><button disabled={busy || composing || readingComposing} onClick={saveDraftNow}>{draftStatus === 'failed' ? '重试保存' : '保存草稿'}</button>
          {draftSession && <button disabled={busy || composing || readingComposing} onClick={saveDraftCopy}>另存草稿副本</button>}</div></div>
        {(storageError || externalUpdate) && <div className="draft-alert workspace-draft-alert" role="alert"><strong>{storageError || '另一个页面更新或删除了此草稿，当前界面仍是旧版本。继续修改时不会自动覆盖；请恢复最新草稿或另存副本。'}</strong>
          <small>草稿不是独立备份。未提交文字可复制或备份；无效源码也可下载备份，修正后再导出 EPUB。</small>
          <button disabled={busy} onClick={() => setDraftPanelOpen(true)}>查看本地草稿</button></div>}
        {issues && <section className="check-panel" aria-label="检查结果"><div className="check-title"><strong>{issues.length ? `基础检查：${issues.filter(issue => issue.level === 'error').length} 个错误，${issues.filter(issue => issue.level === 'warning').length} 个警告` : '基础检查通过（不代替 EPUBCheck）'}</strong><button onClick={() => setIssues(null)}>关闭检查</button></div>
          {issues.map((issue, index) => <p key={index} className={`issue-${issue.level}`}><span>{issue.level === 'error' ? '错误' : '警告'}</span><strong>{issue.path}</strong> — {issue.message}</p>)}
        </section>}
        <div className="mobile-tabs" aria-label="切换编辑视图">
          <button aria-pressed={mobileView === 'code'} onClick={() => {
            if (edit) { setNotice('请先完成或取消文字编辑。'); return; }
            setMobileView('code');
          }}>代码</button>
          <button aria-pressed={mobileView === 'reading'} onClick={() => setMobileView('reading')}>阅读</button>
        </div>
        <div className={`split-view show-${mobileView}`}>
          <section className="code-pane" aria-label="代码视图">
            <div className="pane-header"><div><span className="pane-symbol">〈/〉</span><h2>代码视图</h2><span className="pane-meta">{isCss ? 'CSS' : 'XHTML'}</span></div>
              <div className="history-actions">
                <button disabled={busy || composing} onClick={() => downloadTextBackup(source, filename.split('/').at(-1)!)} title="下载当前文件源码（允许语法错误）">源码备份</button>
                <button disabled={busy} onClick={() => { if (editor.current) undo(editor.current.view); }} title="撤销（Ctrl / ⌘ + Z）">撤销</button>
                <button disabled={busy} onClick={() => { if (editor.current) redo(editor.current.view); }} title="重做">重做</button>
              </div>
            </div>
            <CodeEditor key={editorKey} initialSource={source} initialState={sessions.current.get(filename)}
              initialSelection={codeSelection} language={isCss ? 'css' : 'xml'} disabled={busy} onState={state => {
                sessions.current.set(filename, state);
                const { anchor, head } = state.selection.main;
                setCodeSelection(current => current.anchor === anchor && current.head === head ? current : { anchor, head });
              }} handle={editor} onChange={changeSource}
              onComposition={setComposing} onCursor={offset => {
                if (!synced || isCss || !preview || edit) return;
                const node = preview.chapter.nodes.filter(item => /^p$|^h[1-6]$/.test(item.name) && item.from <= offset && offset <= item.to)
                  .sort((a, b) => (a.to - a.from) - (b.to - b.from))[0];
                setSelected(node?.id ?? null);
              }} />
            <div className="pane-footer"><span>UTF-8</span><span>{source.length.toLocaleString()} 字符 · v{revision}</span></div>
          </section>

          <section className="reading-pane" aria-label="阅读视图">
            <div className="pane-header"><div><span className="pane-symbol">▤</span><h2>阅读视图</h2><span className="pane-meta">连续滚动</span></div>
              <span className="view-only">隔离预览</span>
            </div>
            {error && <div className="error-banner" role="alert"><strong>源码暂时无法解析</strong><p>{error}</p>
              <small>{preview ? '下面保留上一次有效预览，阅读侧编辑与源码定位已停用。' : '请在代码视图修正文档。'}</small></div>}
            {preview ? <ReadingPreview key={isCss ? lastChapter : filename} html={preview.html} selected={selected} onSelect={id => selectNode(id)} onNavigate={navigateBook} fragment={fragment} navigationKey={navigationKey}
              initialScroll={readingScroll} onScroll={position => { setReadingScroll(position); readingPositions.current.set(isCss ? lastChapter : filename, position); }} />
              : <div className="empty-preview">等待有效的 XHTML 文档…</div>}
            {edit ? <div className="inline-editor">
              <div className="edit-caption"><label htmlFor="paragraph-text">编辑段落文字</label><span>单次提交 · 局部修改</span></div>
              <textarea id="paragraph-text" ref={textarea} value={edit.text} rows={3} disabled={busy}
                onChange={event => setEdit({ ...edit, text: event.target.value })}
                onCompositionStart={() => setReadingComposing(true)} onCompositionEnd={() => setReadingComposing(false)}
                onKeyDown={event => {
                  if (event.nativeEvent.isComposing) return;
                  if (event.key === 'Escape') { setEdit(null); setNotice('已取消，源码未改变。'); }
                  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); commitEdit(); }
                }} />
              <div className="edit-actions"><span>Esc 取消 · Ctrl / ⌘ + Enter 完成</span>
                <button disabled={busy || readingComposing} onClick={() => downloadTextBackup(edit.text, `${filename.split('/').at(-1)}.pending.txt`)}>备份文字</button>
                <button disabled={busy || readingComposing} onClick={() => { setEdit(null); setNotice('已取消，源码未改变。'); }}>取消</button>
                <button className="primary" disabled={busy || readingComposing || composing} onClick={commitEdit}>完成编辑</button>
              </div>
            </div> : <div className="selection-bar">
              <div><strong>{isCss ? '样式编辑 · 预览最近打开的章节' : selectedNode ? `已选择 <${selectedNode.name}>` : '点击段落，连接两种视图'}</strong>
                <p>{!synced ? '等待源码与预览同步后再编辑。' : isCss ? lastChapter : selectedNode ? selectedNode.editable ? '支持安全的纯文本编辑；周围标签和缩进保持不变。' : selectedNode.reason : '先选择内容，再直接编辑简单文字。'}</p>
              </div>
              <div className="block-actions">
                {selectedNode && canConvertBlock(selectedNode) && !isCss && <select aria-label="段落或标题类型" value={selectedNode.name}
                  disabled={!synced || busy || composing || readingComposing} onChange={event => changeBlockType(event.target.value)}>
                  <option value="p">段落</option>{[1, 2, 3, 4, 5, 6].map(level => <option key={level} value={`h${level}`}>标题 {level}</option>)}
                </select>}
                {selectedNode && !selectedNode.editable ? <button disabled={!synced || busy} onClick={() => { selectNode(selectedNode.id); setMobileView('code'); editor.current?.view.focus(); }}>在代码中编辑</button>
                  : <button disabled={!synced || isCss || busy || !selectedNode?.editable} onClick={startEdit}>编辑文字</button>}
              </div>
            </div>}
          </section>
        </div>
        <footer className="workspace-footer"><span role="status">{notice || '草稿仅保存在当前浏览器。请确认保存状态，并定期导出；恢复草稿不会恢复撤销历史。'}</span>
          <span className="footer-version">LOCAL / 0.3</span></footer>
      </main>
    </div>
    <DraftPanel open={draftPanelOpen} drafts={localDrafts.drafts} currentId={draftSession?.id} busy={busy} error={localDrafts.error || draftActionError || (draftPanelOpen ? persistence.message : '')}
      onClose={() => { setDraftPanelOpen(false); setDraftActionError(''); }} onRestore={draft => void restoreDraft(draft)} onDelete={draft => void deleteDraft(draft)} onRetry={() => { setDraftActionError(''); localDrafts.retry(); }} />
  </div>;
}
