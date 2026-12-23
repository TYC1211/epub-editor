import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { EditorState } from '@codemirror/state';
import { redo, redoDepth, undo, undoDepth } from '@codemirror/commands';
import CodeEditor, { type EditorHandle } from './components/CodeEditor';
import ReadingPreview from './components/ReadingPreview';
import { applyTextEdit, readingTextProblem, canConvertBlock, convertBlock, inlineSelectionNode, wrapInlineText, removableInlineNode, unwrapInlineText, splittableParagraph, splitParagraph, mergeableParagraphs, mergeNextParagraph, movableParagraphs, moveParagraph, MAX_SOURCE_LENGTH, parseChapter, XhtmlSyntaxError, type Chapter, type ParagraphDirection } from './core/xhtml';
import { buildPreviewReport, type PreviewContext, type PreviewReport } from './core/preview';
import { bookText, checkBook, exportEpub, importEpub, updateBookText, type BookIssue, type BookProject } from './core/epub';
import { formatBookCheckReport } from './core/bookCheckReport';
import { createBookResources, PreviewResourceError, sanitizeCss } from './core/resources';
import { resolveBookReference } from './core/paths';
import { sample } from './sample';
import { LanguageSelect, useTranslation } from './i18n';
import DraftPanel from './components/DraftPanel';
import { createOrigin, draftErrorMessage, draftRepository, newDraftId, type DraftOrigin, type DraftSnapshot, type DraftSummary, type RestoredDraft } from './core/drafts';
import { useDraftList, useDraftPersistence, type DraftSession } from './hooks/useDraftPersistence';
import SearchPanel from './components/SearchPanel';
import { searchFiles, type SearchHit } from './core/search';
import BookContents, { ContentsDialog } from './components/BookContents';
import BookFileList from './components/BookFileList';
import { filePathDisplay } from './core/filePathDisplay';
import { readNavigation } from './core/navigation';
import type { BookReference } from './core/paths';
import ChapterOutline from './components/ChapterOutline';
import { chapterOutline } from './core/outline';
import { editorShortcut, isUnmodifiedEscape } from './core/shortcuts';
import BookInfo from './components/BookInfo';
import BookChanges from './components/BookChanges';
import SourceComparison from './components/SourceComparison';
import GoToSource from './components/GoToSource';
import ResizableSplit from './components/ResizableSplit';
import RestoreSource from './components/RestoreSource';
import SourceReplace from './components/SourceReplace';
import { sourceLocation, sourceOffsetTarget, type SourceLocation } from './core/sourcePosition';
import { sourceFoldCount } from './core/sourceFolds';
import { emptySourceSelection, sourceSelectionSummary } from './core/sourceSelection';
import { sourceLineSelectionRange } from './core/sourceLineSelection';
import { encodeSourceUtf8 } from './core/sourceEncoding';
import { copyTextToClipboard, type ClipboardCopyResult } from './core/clipboard';
import { MAX_SOURCE_QUERY_LENGTH, sourceReplacementMatches, sourceReplacementPatch, sourceReplacementScope, type SourceMatch, type SourceReplacement } from './core/sourceReplace';

interface Snapshot extends PreviewReport { chapter: Chapter }
interface ChapterPreviewErrorContext { stage: 'chapter'; path: string; editorKey: number; revision: number; source: string }
type PreviewErrorContext = { stage: 'stylesheet'; path: string } | ChapterPreviewErrorContext | null;
interface EditSession { id: string; chapter: Chapter; text: string }
interface OriginCandidate { bytes: Uint8Array; kind: 'epub' | 'xhtml'; filename: string; title: string }
type ImportCopyPhase = 'pending' | 'copied' | 'failed';
type SampleEpub = 'demo' | 'comprehensive';
interface ImportFailure { format: 'EPUB' | 'XHTML'; filename: string; reason: string; sample?: SampleEpub }
interface DraftRecoveryNotice { recovery: 'cancelled' | 'opened'; reason: string }
interface DraftRestoreNotice { restore: true; reason: string; context: string }
interface DraftDeleteNotice { deletion: true; reason: string }
type WorkspaceNotice = string | ImportFailure | DraftRecoveryNotice | DraftRestoreNotice | DraftDeleteNotice;
interface BookCheck { issues: readonly BookIssue[]; errorsOnly: boolean; currentFileOnly: boolean; filterText: string; query: string; openFailure: string; version: number }
interface ImportCopyFeedback { failure: ImportFailure; phase: ImportCopyPhase }
interface SourceRestore { filename: string; editorKey: number; revision: number; current: string; original: string }
interface SourceReplaceSession { filename: string; editorKey: number; revision: number; source: string; initialQuery: string; initialOffset: number; selection?: SourceMatch }
interface SyntaxDiagnostic extends SourceLocation { filename: string; editorKey: number; revision: number; source: string; offset: number }
interface ReadingLocation { key: number; id: string; filename: string; editorKey: number; revision: number; source: string; html: string }
const newDraftSession = (origin: DraftOrigin): DraftSession => ({ id: newDraftId(), activation: newDraftId(), origin, version: 0 });
const importCopyMessages: Record<ImportCopyPhase, string> = {
  pending: '正在复制错误详情…',
  copied: '已复制错误详情。',
  failed: '无法写入剪贴板，请在下方手动复制错误详情。',
};

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function snapshot(source: string, revision: number, context?: PreviewContext): Snapshot {
  const chapter = parseChapter(source, revision);
  return { chapter, ...buildPreviewReport(chapter, context) };
}

function sourceBlockAtOffset(chapter: Chapter, offset: number) {
  return chapter.nodes.filter(node => /^p$|^h[1-6]$/.test(node.name) && node.from <= offset && offset <= node.to)
    .sort((a, b) => (a.to - a.from) - (b.to - b.from))[0];
}

function refocusSourceEditor(view: EditorHandle['view']) {
  const { anchor, head } = view.state.selection.main;
  view.focus();
  // Chromium can restore a stale DOM caret when focus returns from a dialog input.
  const isRendered = (offset: number) => view.visibleRanges.some(range => range.from <= offset && offset <= range.to);
  if (!view.hasFocus || !isRendered(anchor) || !isRendered(head)) return;
  const selection = view.contentDOM.ownerDocument.getSelection();
  if (!selection) return;
  if (anchor === head) {
    const caret = view.domAtPos(head);
    selection.collapse(caret.node, caret.offset);
    return;
  }
  const domAnchor = view.domAtPos(anchor, anchor < head ? 1 : -1);
  const domHead = view.domAtPos(head, anchor < head ? -1 : 1);
  selection.setBaseAndExtent(domAnchor.node, domAnchor.offset, domHead.node, domHead.offset);
}

export default function App() {
  const { t, locale, diagnostic } = useTranslation();
  const [source, setSource] = useState(sample);
  const [revision, setRevision] = useState(0);
  const [preview, setPreview] = useState<Snapshot | null>(() => snapshot(sample, 0));
  const [error, setError] = useState('');
  const [errorContext, setErrorContext] = useState<PreviewErrorContext>(null);
  const [syntaxDiagnostic, setSyntaxDiagnostic] = useState<SyntaxDiagnostic | null>(null);
  const [previewFailure, setPreviewFailure] = useState(false);
  const [notice, setNotice] = useState<WorkspaceNotice>('');
  const [importCopy, setImportCopy] = useState<ImportCopyFeedback | null>(null);
  const pendingImportCopy = useRef<ImportFailure | null>(null);
  const [filename, setFilename] = useState('chapter-01.xhtml');
  const [editorKey, setEditorKey] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [edit, setEdit] = useState<EditSession | null>(null);
  const [composing, setComposing] = useState(false);
  const [readingComposing, setReadingComposing] = useState(false);
  // Commands may arrive in the same task, before composition state commits.
  const readingComposingNow = useRef(false);
  const [mobileView, setMobileView] = useState<'code' | 'reading'>('reading');
  const [baseline, setBaseline] = useState(sample);
  const [book, setBook] = useState<BookProject | null>(null);
  const [bookFileListKey, setBookFileListKey] = useState(0);
  const [lastChapter, setLastChapter] = useState('');
  const [fragment, setFragment] = useState<string>();
  const [navigation, setNavigation] = useState<{ key: number; focusRequest?: number }>({ key: 0 });
  const [busy, setBusy] = useState(false);
  const [bookCheck, setBookCheck] = useState<BookCheck | null>(null);
  const bookCheckButton = useRef<HTMLButtonElement>(null);
  const checkSummary = useRef<HTMLHeadingElement>(null);
  const checkFocusRequest = useRef<{ issues: readonly BookIssue[]; trigger: HTMLButtonElement } | null>(null);
  const [fileSourceFocus, setFileSourceFocus] = useState<{ editorKey: number; trigger: HTMLButtonElement; allowRemovedTrigger?: boolean } | null>(null);
  const checkFilterInput = useRef<HTMLInputElement>(null);
  const checkFilterComposing = useRef(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchToggle = useRef<HTMLButtonElement>(null);
  const returnSearchFocusToSource = useRef(false);
  const [searchTarget, setSearchTarget] = useState<SearchHit | null>(null);
  const [searchFocusKey, setSearchFocusKey] = useState(0);
  const [searchComposing, setSearchComposing] = useState(false);
  const searchComposingNow = useRef(false);
  const updateSearchComposition = useCallback((active: boolean) => {
    searchComposingNow.current = active; setSearchComposing(active);
  }, []);
  const [outlineComposing, setOutlineComposing] = useState(false);
  const outlineComposingNow = useRef(false);
  const updateOutlineComposition = useCallback((active: boolean) => {
    outlineComposingNow.current = active; setOutlineComposing(active);
  }, []);
  const [contentsComposing, setContentsComposing] = useState(false);
  const contentsComposingNow = useRef(new Set<string>());
  const updateContentsComposition = useCallback((id: string, active: boolean) => {
    if (active) contentsComposingNow.current.add(id);
    else contentsComposingNow.current.delete(id);
    setContentsComposing(contentsComposingNow.current.size > 0);
  }, []);
  const [contentsOpen, setContentsOpen] = useState(false);
  const contentsButton = useRef<HTMLButtonElement>(null);
  const restoreContentsFocus = useRef(false);
  const [bookInfoOpen, setBookInfoOpen] = useState(false);
  const bookInfoButton = useRef<HTMLButtonElement>(null);
  const restoreBookInfoFocus = useRef(false);
  const [changesOpen, setChangesOpen] = useState(false);
  const changesToggle = useRef<HTMLButtonElement>(null);
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const comparisonButton = useRef<HTMLButtonElement>(null);
  const restoreComparisonFocus = useRef(false);
  const [sourceRestore, setSourceRestore] = useState<SourceRestore | null>(null);
  const sourceRestoreWasOpen = useRef(false);
  const [sourceReplace, setSourceReplace] = useState<SourceReplaceSession | null>(null);
  const sourceReplaceWasOpen = useRef(false);
  const [sourceJump, setSourceJump] = useState<{ filename: string; editorKey: number; initial: SourceLocation; lines: number } | null>(null);
  const [cursorLocation, setCursorLocation] = useState<SourceLocation>({ line: 1, column: 1 });
  const [sourceWrapping, setSourceWrapping] = useState(true);
  const [sourceWhitespace, setSourceWhitespace] = useState(false);
  const [sourceZoom, setSourceZoom] = useState(100);
  const sourceJumpWasOpen = useRef(false);
  const originalSource = useMemo(() => {
    if (!comparisonOpen) return '';
    if (!book) return baseline;
    const bytes = book.originalEntries.get(filename);
    return bytes ? new TextDecoder('utf-8', { fatal: true }).decode(bytes) : '';
  }, [comparisonOpen, book?.originalEntries, filename, baseline]);
  const navigationSource = book ? book.changes.get(book.navigationPath) : undefined;
  const contents = useMemo(() => book ? readNavigation(book) : null, [book?.originalEntries, navigationSource]);
  const searchableFiles = useMemo(() => searchOpen ? searchFiles(book, filename, source) : [], [searchOpen, book, filename, source]);
  const [codeSelection, setCodeSelection] = useState({ anchor: 0, head: 0 });
  // A retiring editor can still report its live selection. Only activation may
  // seed the next editor's initial selection.
  const [initialCodeSelection, setInitialCodeSelection] = useState({ anchor: 0, head: 0 });
  const [codeRangeCount, setCodeRangeCount] = useState(1);
  const [historyDepths, setHistoryDepths] = useState({ editorKey: 0, undo: 0, redo: 0 });
  const history = historyDepths.editorKey === editorKey ? historyDepths : { undo: 0, redo: 0 };
  const [foldStatus, setFoldStatus] = useState({ editorKey: 0, count: 0 });
  const sourceFolds = foldStatus.editorKey === editorKey ? foldStatus.count : 0;
  const [sourceSelection, setSourceSelection] = useState({ editorKey: 0, summary: emptySourceSelection });
  const selectionSummary = sourceSelection.editorKey === editorKey ? sourceSelection.summary : emptySourceSelection;
  const [lineSelectionStatus, setLineSelectionStatus] = useState({ editorKey: 0, available: false });
  const canSelectSourceLine = lineSelectionStatus.editorKey === editorKey && lineSelectionStatus.available;
  const [readingScroll, setReadingScroll] = useState(0);
  const readingPositions = useRef(new Map<string, number>());
  const previewGeneration = useRef(0);
  const currentPreviewGeneration = previewGeneration.current;
  const readingHeading = useRef<HTMLHeadingElement>(null);
  const chapterFocus = useRef<{ generation: number; fragment?: string } | null>(null);
  const chapterFocusCurrent = chapterFocus.current?.generation === currentPreviewGeneration && chapterFocus.current.fragment === fragment;
  const [readingLocation, setReadingLocation] = useState<ReadingLocation | null>(null);
  const readingLocationKey = useRef(0);
  const [draftSession, setDraftSession] = useState<DraftSession | null>(null);
  const [originCandidate, setOriginCandidate] = useState<OriginCandidate | null>(null);
  const [identityError, setIdentityError] = useState('');
  const [manualSaveRequested, setManualSaveRequested] = useState(false);
  const [draftPanelOpen, setDraftPanelOpen] = useState(false);
  const draftPanelOpener = useRef<HTMLButtonElement | null>(null);
  const [draftActionError, setDraftActionError] = useState('');
  const [draftRestoreError, setDraftRestoreError] = useState<(DraftRestoreNotice & { draftId: string }) | null>(null);
  const offeredRecovery = useRef(false);
  const observedDrafts = useRef(new Set<string>());
  const epubInput = useRef<HTMLInputElement>(null);
  const epubOpenButton = useRef<HTMLButtonElement>(null);
  const xhtmlOpenButton = useRef<HTMLButtonElement>(null);
  const demoOpenButton = useRef<HTMLButtonElement>(null);
  const comprehensiveOpenButton = useRef<HTMLButtonElement>(null);
  const sessions = useRef(new Map<string, EditorState>());
  const resources = useMemo(() => book ? createBookResources(book) : null, [book?.originalEntries]);
  useEffect(() => () => resources?.dispose(), [resources]);
  const editor = useRef<EditorHandle | null>(null);
  const locatedSearchTarget = useRef<{ hit: SearchHit; editorKey: number; doc: EditorState['doc'] } | null>(null);
  const sourceCursorToSync = useRef<{ editorKey: number; offset: number } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const isCss = book?.manifest.find(item => item.path === filename)?.mediaType === 'text/css';
  const bookFileOptions = useMemo(() => {
    const editable = (book?.manifest ?? []).filter(item => item.mediaType === 'application/xhtml+xml' || item.mediaType === 'text/css');
    const names = new Map<string, number>();
    const options = editable.map(({ id, path }) => {
      const display = filePathDisplay(path);
      names.set(display.basename, (names.get(display.basename) ?? 0) + 1);
      return { id, path, display };
    });
    return options.map(({ id, path, display }) => ({
      id, path, label: display.markedCharacters === 0 && names.get(display.basename) === 1 ? display.basename : display.path,
    }));
  }, [book?.manifest]);
  const documentPathLabel = book ? filePathDisplay(filename).path : filename;
  const sourceDialogPath = (path: string) => book ? <bdi dir="ltr">{filePathDisplay(path).path}</bdi> : path;
  const spineIndex = book?.spine.findIndex(item => item.path === (isCss ? lastChapter : filename)) ?? -1;
  const dirty = book ? book.changes.size > 0 : source !== baseline;
  const currentFileDirty = book ? book.changes.has(filename) : source !== baseline;
  const originalSourceBytes = book ? book.originalEntries.get(filename) : draftSession?.origin.kind === 'xhtml' ? draftSession.origin.bytes :
    originCandidate?.kind === 'xhtml' ? originCandidate.bytes : undefined;
  const synced = !!preview && preview.chapter.revision === revision && !composing && !error;
  const diagnosticCurrent = !!syntaxDiagnostic && syntaxDiagnostic.filename === filename && syntaxDiagnostic.editorKey === editorKey &&
    syntaxDiagnostic.revision === revision && syntaxDiagnostic.source === source;
  const previewChapterCurrent = isCss && errorContext?.stage === 'chapter' && errorContext.path === lastChapter &&
    errorContext.editorKey === editorKey && errorContext.revision === revision && errorContext.source === source;
  const sourceReplaceCurrent = !!sourceReplace && sourceReplace.filename === filename && sourceReplace.editorKey === editorKey &&
    sourceReplace.revision === revision && sourceReplace.source === source;
  const selectedNode = preview?.chapter.nodes.find(node => node.id === selected);
  const readingProblem = edit && !readingComposing ? readingTextProblem(edit.text) : null;
  const readingEditStale = !!edit && (edit.chapter.revision !== revision || edit.chapter.source !== source);
  const dialogOpeningBlocked = busy || composing || readingComposing || searchComposing || outlineComposing || contentsComposing;
  const modalOpen = draftPanelOpen || contentsOpen || bookInfoOpen || comparisonOpen || !!sourceJump || !!sourceRestore || !!sourceReplace;
  const sourceReadingNode = useMemo(() => synced && !isCss && preview && codeRangeCount === 1
    ? sourceBlockAtOffset(preview.chapter, codeSelection.head) : undefined, [synced, isCss, preview, codeRangeCount, codeSelection.head]);
  const readingLocationCurrent = readingLocation && preview && synced && !isCss && !busy && !edit && !readingComposing && !modalOpen &&
    readingLocation.id === selected && readingLocation.filename === filename && readingLocation.editorKey === editorKey && readingLocation.revision === revision &&
    readingLocation.source === source && readingLocation.html === preview.html ? readingLocation : null;
  useEffect(() => { setReadingLocation(null); }, [filename, editorKey, revision, source, busy, !!edit, composing, readingComposing, modalOpen]);
  useEffect(() => { setReadingLocation(location => location?.id === selected ? location : null); }, [selected]);
  const formatNode = useMemo(() => preview && codeRangeCount === 1 ? inlineSelectionNode(preview.chapter, codeSelection.anchor, codeSelection.head) : undefined,
    [preview?.chapter, codeSelection, codeRangeCount]);
  const removableFormat = useMemo(() => preview && codeRangeCount === 1 ? removableInlineNode(preview.chapter, codeSelection.anchor, codeSelection.head) : undefined,
    [preview?.chapter, codeSelection, codeRangeCount]);
  const splitNode = useMemo(() => preview && codeRangeCount === 1 ? splittableParagraph(preview.chapter, codeSelection.anchor, codeSelection.head) : undefined,
    [preview?.chapter, codeSelection, codeRangeCount]);
  const mergeNodes = useMemo(() => preview && codeRangeCount === 1 ? mergeableParagraphs(preview.chapter, codeSelection.anchor, codeSelection.head) : undefined,
    [preview?.chapter, codeSelection, codeRangeCount]);
  const moveUpNodes = useMemo(() => preview && codeRangeCount === 1 ? movableParagraphs(preview.chapter, codeSelection.anchor, codeSelection.head, 'up') : undefined,
    [preview?.chapter, codeSelection, codeRangeCount]);
  const moveDownNodes = useMemo(() => preview && codeRangeCount === 1 ? movableParagraphs(preview.chapter, codeSelection.anchor, codeSelection.head, 'down') : undefined,
    [preview?.chapter, codeSelection, codeRangeCount]);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const outlineToggle = useRef<HTMLButtonElement>(null);
  const [readingZoom, setReadingZoom] = useState(100);
  const outline = useMemo(() => outlineOpen && preview && !isCss ? chapterOutline(preview.chapter) : null, [outlineOpen, preview?.chapter, isCss]);
  const draftSnapshot = useMemo<DraftSnapshot>(() => ({
    activePath: filename, source, changes: book ? [...book.changes] : [], revision,
    lastChapter: book ? lastChapter : '', mobileView,
    codeSelection: { anchor: Math.min(codeSelection.anchor, source.length), head: Math.min(codeSelection.head, source.length) }, readingScroll,
    pending: edit ? { id: edit.id, baseSource: edit.chapter.source, baseRevision: edit.chapter.revision, text: edit.text } : null,
  }), [filename, source, book, revision, lastChapter, mobileView, codeSelection, readingScroll, edit]);
  const persistence = useDraftPersistence(draftSession, draftSnapshot, composing || readingComposing,
    () => readingComposingNow.current || !!editor.current?.view.compositionStarted);
  const localDrafts = useDraftList();
  const draftStatus = identityError ? 'failed' : draftSession ? persistence.status : dirty || edit || originCandidate || manualSaveRequested ? 'pending' : 'idle';
  const externalUpdate = !!draftSession && persistence.status !== 'saving' && (
    localDrafts.drafts.some(draft => draft.id === draftSession.id && draft.version > persistence.version) ||
    observedDrafts.current.has(draftSession.id) && !localDrafts.drafts.some(draft => draft.id === draftSession.id));
  const storageError = identityError || persistence.message || localDrafts.error;

  function formatRestoreError(reason: string) {
    const detail = diagnostic(reason);
    const punctuated = (locale === 'en' ? /[。！？.!?]$/ : /[。！？]$/).test(detail);
    const punctuation = punctuated ? '' : t('。');
    return t('恢复失败：{0}{1}当前项目已保留。', detail, punctuation);
  }

  function formatDeleteError(reason: string) {
    return t('删除未完成：{0}', diagnostic(reason));
  }

  function formatWorkspaceNotice(value: Exclude<WorkspaceNotice, ImportFailure>) {
    if (typeof value === 'string') return diagnostic(value);
    if ('restore' in value) return `${value.context} ${formatRestoreError(value.reason)}`;
    if ('deletion' in value) return formatDeleteError(value.reason);
    return t(value.recovery === 'cancelled'
      ? '恢复本机草稿失败：{0} 已取消打开原文件，当前项目已保留。'
      : '恢复本机草稿失败：{0} 已打开原文件。', diagnostic(value.reason));
  }
  useEffect(() => {
    if (!searchTarget) { locatedSearchTarget.current = null; return; }
    if (filename !== searchTarget.path) { setSearchTarget(null); return; }
    const handle = editor.current;
    if (!handle) return;
    const { doc } = handle.view.state;
    const located = locatedSearchTarget.current?.hit === searchTarget ? locatedSearchTarget.current : null;
    if (source !== searchTarget.source || (!located && doc.toString() !== searchTarget.source)) {
      setNotice('搜索结果已过期，请重新选择最新结果。'); setSearchTarget(null); return;
    }
    if (!located) {
      locatedSearchTarget.current = { hit: searchTarget, editorKey, doc };
      sourceCursorToSync.current = null;
      handle.locate(searchTarget.from, searchTarget.to);
    } else if (located.editorKey !== editorKey || located.doc !== doc) {
      setSearchTarget(null); return;
    }
    // Preview synchronization may highlight the result, but must not move the source selection again.
    const { ranges, main } = handle.view.state.selection;
    if (synced && searchTarget.nodeId && ranges.length === 1 && main.anchor === searchTarget.from && main.head === searchTarget.to) {
      setSelected(searchTarget.nodeId);
    }
    if (synced || error || !searchTarget.nodeId) setSearchTarget(null);
  }, [searchTarget, filename, source, synced, error, editorKey]);

  useEffect(() => {
    const cursor = sourceCursorToSync.current;
    if (!cursor || cursor.editorKey !== editorKey || !synced || isCss || edit || !preview || !editor.current) return;
    if (editor.current.view.state.doc.toString() !== preview.chapter.source) return;
    if (editor.current.view.state.selection.main.head === cursor.offset) setSelected(sourceBlockAtOffset(preview.chapter, cursor.offset)?.id ?? null);
    sourceCursorToSync.current = null;
  }, [preview, synced, isCss, edit, codeSelection, editorKey]);

  useEffect(() => {
    if (draftSession || identityError || (!dirty && !edit && !originCandidate && !manualSaveRequested)) return;
    let cancelled = false;
    const candidate = originCandidate ?? { bytes: new TextEncoder().encode(baseline), kind: 'xhtml' as const, filename, title: filename };
    void createOrigin(candidate.bytes, candidate.kind, candidate.filename, candidate.title).then(origin => {
      if (!cancelled) setDraftSession(newDraftSession(origin));
    }).catch(failure => { if (!cancelled) { setIdentityError(draftErrorMessage(failure)); setManualSaveRequested(false); } });
    return () => { cancelled = true; };
  }, [draftSession, identityError, dirty, !!edit, originCandidate, manualSaveRequested, baseline, filename]);

  useLayoutEffect(() => {
    localDrafts.drafts.forEach(draft => observedDrafts.current.add(draft.id));
    if (!localDrafts.ready || offeredRecovery.current) return;
    // Starting work dismisses the startup offer; transient input or dialogs only defer it.
    if (!localDrafts.drafts.length || dirty || edit || book || draftSession) { offeredRecovery.current = true; return; }
    if (dialogOpeningBlocked || modalOpen || readingComposingNow.current || searchComposingNow.current || outlineComposingNow.current || editor.current?.view.compositionStarted) return;
    // A native compositionend can precede CodeMirror's pending DOM changes.
    const frame = window.requestAnimationFrame(() => {
      if (offeredRecovery.current || readingComposingNow.current || searchComposingNow.current || outlineComposingNow.current || editor.current?.view.compositionStarted) return;
      offeredRecovery.current = true;
      if (editor.current && editor.current.view.state.doc.toString() !== baseline) return;
      setDraftPanelOpen(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [localDrafts.ready, localDrafts.drafts, dirty, edit, book, draftSession, dialogOpeningBlocked, modalOpen, baseline]);

  useEffect(() => {
    if (!draftSession || !manualSaveRequested || composing || readingComposing) return;
    setManualSaveRequested(false);
    void persistence.retry().then(saved => {
      if (saved) { setNotice('当前内容与未提交文字已保存到本机草稿；这不等于导出文件。'); if (localDrafts.error) localDrafts.retry(); }
    });
  }, [draftSession, manualSaveRequested, composing, readingComposing]);

  useEffect(() => {
    if (composing) return;
    const generation = currentPreviewGeneration;
    let cancelled = false;
    const current = () => !cancelled && previewGeneration.current === generation;
    const timer = window.setTimeout(() => {
      if (!current()) return;
      let failureContext: PreviewErrorContext = isCss ? { stage: 'stylesheet', path: filename } : null;
      try {
        const path = isCss ? lastChapter : filename;
        const context = book && resources ? { book, resources, path } : undefined;
        if (isCss && book && resources) sanitizeCss(source, book, filename, resources);
        if (isCss) failureContext = { stage: 'chapter', path, editorKey, revision, source };
        const next = snapshot(isCss && book ? bookText(book, path) : source, revision, context);
        // Parsing can reenter browser events; the project may have changed while it ran.
        if (!current()) return;
        setPreview(next); setError(''); setErrorContext(null); setPreviewFailure(false); setSyntaxDiagnostic(null);
      }
      catch (failure) {
        if (!current()) return;
        setError(failure instanceof Error ? failure.message : '解析失败'); setErrorContext(failureContext); setPreviewFailure(failure instanceof PreviewResourceError);
        let diagnostic: SyntaxDiagnostic | null = null;
        const doc = editor.current?.view.state.doc;
        if (!isCss && failure instanceof XhtmlSyntaxError && failure.offset !== undefined && doc?.toString() === source) {
          try { diagnostic = { filename, editorKey, revision, source, ...sourceOffsetTarget(doc, failure.offset) }; }
          catch { /* Do not expose an unverified parser position. */ }
        }
        setSyntaxDiagnostic(diagnostic);
      }
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [source, revision, composing, book, resources, filename, isCss, lastChapter, editorKey, currentPreviewGeneration]);

  useEffect(() => {
    if (!composing && !readingComposing && ((!draftSession && !dirty && !edit && !originCandidate) || draftStatus === 'saved')) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, edit, originCandidate, draftSession, composing, readingComposing, draftStatus]);

  useEffect(() => { if (edit) textarea.current?.focus(); }, [!!edit]);
  useEffect(() => {
    if (contentsOpen || !restoreContentsFocus.current) return;
    restoreContentsFocus.current = false;
    if (!modalOpen) contentsButton.current?.focus({ preventScroll: true });
  }, [contentsOpen, modalOpen]);
  useEffect(() => {
    if (bookInfoOpen || !restoreBookInfoFocus.current) return;
    restoreBookInfoFocus.current = false;
    if (!modalOpen) bookInfoButton.current?.focus({ preventScroll: true });
  }, [bookInfoOpen, modalOpen]);
  useEffect(() => {
    if (comparisonOpen || !restoreComparisonFocus.current) return;
    restoreComparisonFocus.current = false;
    if (!modalOpen) comparisonButton.current?.focus({ preventScroll: true });
  }, [comparisonOpen, modalOpen]);
  useEffect(() => {
    if (sourceJumpWasOpen.current && !sourceJump && editor.current) refocusSourceEditor(editor.current.view);
    sourceJumpWasOpen.current = !!sourceJump;
  }, [!!sourceJump]);
  useEffect(() => {
    if (sourceRestoreWasOpen.current && !sourceRestore) editor.current?.view.focus();
    sourceRestoreWasOpen.current = !!sourceRestore;
  }, [!!sourceRestore]);
  useEffect(() => {
    if (sourceReplaceWasOpen.current && !sourceReplace && editor.current) refocusSourceEditor(editor.current.view);
    sourceReplaceWasOpen.current = !!sourceReplace;
  }, [!!sourceReplace]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = editorShortcut(event);
      if (!shortcut || event.defaultPrevented || searchComposingNow.current || outlineComposingNow.current || contentsComposingNow.current.size ||
        draftPanelOpen || contentsOpen || bookInfoOpen || comparisonOpen || sourceJump || sourceRestore || sourceReplace) return;
      if (shortcut === 'locate-reading') {
        if (sourceReadingNode && locateReadingFromSource()) event.preventDefault();
        return;
      }
      event.preventDefault();
      if (busy || composing || readingComposing || readingComposingNow.current || editor.current?.view.compositionStarted) return;
      if (shortcut === 'save') saveDraftNow();
      else if (shortcut === 'goto') openSourceJump();
      else if (shortcut === 'replace') openSourceReplace();
      else {
        if (editor.current?.view.hasFocus) returnSearchFocusToSource.current = true;
        else if (!searchOpen) returnSearchFocusToSource.current = false;
        setSearchOpen(true); setSearchFocusKey(key => key + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  function toggleSearch() {
    if (!dialogOpeningAllowed()) return;
    if (searchOpen) { closeSearch(false); return; }
    returnSearchFocusToSource.current = false;
    setSearchOpen(true);
  }

  function closeSearch(returnToSource = returnSearchFocusToSource.current) {
    setSearchOpen(false);
    if (modalOpen || !dialogOpeningAllowed()) return;
    const view = editor.current?.view;
    if (returnToSource && view?.contentDOM.getClientRects().length) {
      view.focus();
      if (view.hasFocus) return;
    }
    searchToggle.current?.focus({ preventScroll: true });
  }

  function sourceDisplayChangeAllowed() {
    return !busy && !composing && !readingComposing && !readingComposingNow.current && !editor.current?.view.compositionStarted;
  }

  function switchMobileView(view: 'code' | 'reading') {
    if (!sourceDisplayChangeAllowed()) return;
    if (view === 'code' && edit) { setNotice('请先完成或取消文字编辑。'); return; }
    setMobileView(view);
  }

  function dialogOpeningAllowed() {
    return !dialogOpeningBlocked && !readingComposingNow.current && !searchComposingNow.current && !outlineComposingNow.current &&
      !contentsComposingNow.current.size && !editor.current?.view.compositionStarted;
  }

  function openFilePicker(input: HTMLInputElement | null) {
    if (dialogOpeningAllowed()) input?.click();
  }

  function openDialog(target: 'contents' | 'info' | 'drafts' | 'comparison', trigger?: HTMLButtonElement) {
    if (!dialogOpeningAllowed()) return;
    if (target === 'contents') setContentsOpen(true);
    else if (target === 'info') setBookInfoOpen(true);
    else if (target === 'drafts') {
      draftPanelOpener.current = trigger ?? null;
      offeredRecovery.current = true; setDraftRestoreError(null); setDraftPanelOpen(true);
    }
    else setComparisonOpen(true);
  }

  function closeComparison() {
    restoreComparisonFocus.current = true;
    setComparisonOpen(false);
  }

  function dismissDraftPanel() {
    const trigger = draftPanelOpener.current;
    draftPanelOpener.current = null;
    setDraftPanelOpen(false); setDraftActionError(''); setDraftRestoreError(null);
    if (trigger?.isConnected && !trigger.disabled) trigger.focus();
  }

  function openSourceJump() {
    if (busy || composing || readingComposing || !editor.current || editor.current.view.compositionStarted) return;
    if (edit) { setNotice('请先完成或取消文字编辑，再跳转源码。'); return; }
    const state = editor.current.view.state;
    setSourceJump({ filename, editorKey, initial: sourceLocation(state.doc, state.selection.main.head), lines: state.doc.lines });
  }

  function jumpToSource(input: string) {
    if (busy || composing || readingComposing || edit || !editor.current || editor.current.view.compositionStarted) throw new Error('当前不能跳转，请先完成编辑或输入法输入。');
    if (sourceJump?.filename !== filename || sourceJump.editorKey !== editorKey) throw new Error('当前文件已变化，请关闭跳转窗口后重试。');
    const target = editor.current.gotoLine(input);
    setSourceJump(null); setSearchTarget(null); setFragment(undefined); setMobileView('code');
    setNotice(`已定位第 ${target.line} 行、第 ${target.column} 列，源码未改变。`);
  }

  function setIssues(issues: readonly BookIssue[] | null, trigger?: HTMLButtonElement) {
    checkFocusRequest.current = issues && trigger && document.activeElement === trigger &&
      !modalOpen && !checkFilterComposing.current && dialogOpeningAllowed() ? { issues, trigger } : null;
    checkFilterComposing.current = false;
    setFileSourceFocus(null);
    setBookCheck(current => issues ? {
      issues, errorsOnly: false, currentFileOnly: false, filterText: '', query: '', openFailure: '', version: (current?.version ?? 0) + 1,
    } : null);
  }

  function updateCheckFilter(filterText: string) {
    const report = bookCheck?.issues;
    const composingFilter = checkFilterComposing.current;
    setBookCheck(current => {
      if (!current || current.issues !== report) return current;
      if (composingFilter) return { ...current, filterText };
      const query = filterText.trim().toLowerCase();
      return { ...current, filterText, query, openFailure: query === current.query ? current.openFailure : '' };
    });
  }

  function closeBookCheck() {
    if (checkFilterComposing.current) return;
    setIssues(null);
    if (!modalOpen && dialogOpeningAllowed()) bookCheckButton.current?.focus({ preventScroll: true });
  }

  function handleBookCheckEscape(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing || event.repeat ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.getModifierState('AltGraph') ||
      modalOpen || checkFilterComposing.current || !dialogOpeningAllowed()) return;
    event.preventDefault();
    closeBookCheck();
  }

  function closeBookChanges() {
    setChangesOpen(false);
    if (!modalOpen && dialogOpeningAllowed()) changesToggle.current?.focus({ preventScroll: true });
  }

  function handleBookChangesEscape(event: ReactKeyboardEvent<HTMLElement>) {
    if (!isUnmodifiedEscape(event.nativeEvent) || modalOpen || !dialogOpeningAllowed()) return;
    event.preventDefault();
    closeBookChanges();
  }

  function changeSource(value: string) {
    setSource(value);
    setRevision(version => version + 1);
    if (book) setBook(current => current ? updateBookText(current, filename, value) : null);
    setIssues(null);
    setNotice('');
  }

  function locateSyntaxError() {
    const handle = editor.current;
    if (!syntaxDiagnostic || isCss || busy || composing || readingComposing || edit || !handle ||
      handle.view.compositionStarted || handle.view.state.readOnly) return;
    if (!diagnosticCurrent || handle.view.state.doc.toString() !== syntaxDiagnostic.source) {
      setNotice('解析诊断已过期，请等待当前源码的最新诊断。'); return;
    }
    try {
      const target = handle.gotoOffset(syntaxDiagnostic.offset);
      setSearchTarget(null); setFragment(undefined); setMobileView('code'); handle.view.focus();
      setNotice(`已定位解析器报告处：第 ${target.line} 行、第 ${target.column} 列。问题可能出现在此前；源码未改变。`);
    } catch (failure) { setNotice(failure instanceof Error ? failure.message : '无法定位解析错误，源码未改变。'); }
  }

  function runSourceHistory(direction: 'undo' | 'redo') {
    const view = editor.current?.view;
    if (!view || busy || composing || readingComposing || readingComposingNow.current || view.compositionStarted || view.state.readOnly) return;
    const depth = direction === 'undo' ? undoDepth(view.state) : redoDepth(view.state);
    if (!depth) return;
    const changed = direction === 'undo' ? undo(view) : redo(view);
    if (changed && !edit) view.focus();
  }

  function unfoldCurrentSource() {
    const handle = editor.current;
    if (!handle || busy || composing || readingComposing || edit || modalOpen || handle.view.compositionStarted || handle.view.state.readOnly) return;
    if (handle.unfoldSource()) setNotice('已展开当前文件的源码折叠；源码、选区和修改历史未改变。');
  }

  function selectCurrentSourceLine() {
    const handle = editor.current;
    if (!handle || busy || composing || readingComposing || edit || modalOpen || handle.view.compositionStarted || handle.view.state.readOnly) return;
    if (!handle.selectSourceLine()) return;
    setSearchTarget(null); setFragment(undefined); setMobileView('code'); handle.view.focus();
    setNotice('已选中光标所在源码行（包含已有换行）；源码与修改历史未改变。');
  }

  function selectNode(id: string, locateCode = true) {
    if (readingComposing || readingComposingNow.current || editor.current?.view.compositionStarted) return false;
    if (isCss) { setNotice('当前正在编辑 CSS。请切回章节后定位或修改段落文字。'); return false; }
    if (edit && id !== edit.id) {
      setNotice('请先完成或取消当前文字编辑，再选择其他段落。');
      return false;
    }
    const node = preview?.chapter.nodes.find(item => item.id === id);
    if (!node) return false;
    sourceCursorToSync.current = null;
    setSelected(id);
    if (!synced) {
      setNotice('当前显示上一次有效预览。等待同步后才能精确定位到源码。');
      return true;
    }
    if (locateCode) editor.current?.locate(node.from, node.to);
    return true;
  }

  function openSourceRestore() {
    if (busy || composing || readingComposing || edit || !currentFileDirty || !editor.current || editor.current.view.compositionStarted) return;
    try {
      const bytes = book?.originalEntries.get(filename);
      if (book && !bytes) throw new Error('当前文件的原文不存在，不能恢复。');
      const original = bytes ? new TextDecoder('utf-8', { fatal: true }).decode(bytes) : baseline;
      const current = editor.current.view.state.doc.toString();
      if (current === original) return;
      setSourceRestore({ filename, editorKey, revision, current, original });
    } catch (failure) { setNotice(failure instanceof Error ? failure.message : '无法读取原文，源码未改变。'); }
  }

  function restoreCurrentSource() {
    if (busy || composing || readingComposing || edit || !editor.current || !sourceRestore || editor.current.view.compositionStarted) throw new Error('请先完成文字编辑或输入法输入，源码未改变。');
    if (sourceRestore.filename !== filename || sourceRestore.editorKey !== editorKey || sourceRestore.revision !== revision ||
      sourceRestore.current !== editor.current.view.state.doc.toString()) throw new Error('当前文件或源码版本已变化，请取消后重新确认。');
    editor.current.replaceSource(sourceRestore.original);
    setSourceRestore(null); setSelected(null); setSearchTarget(null); setFragment(undefined);
    setNotice('当前文件已恢复原文，其他文件未改变。可用“撤销”找回恢复前的修改。');
  }

  function openSourceReplace() {
    const view = editor.current?.view;
    if (!view || busy || composing || readingComposing || edit || view.compositionStarted || view.state.readOnly) return;
    const current = view.state.doc.toString(), { from, to, head } = view.state.selection.main;
    if (current.length > MAX_SOURCE_LENGTH) { setNotice('当前源码超过 100 万字符的替换限制，请先在源码中缩小文档。'); return; }
    let initialQuery = '';
    let selection: SourceMatch | undefined;
    if (view.state.selection.ranges.length === 1 && to > from) {
      try { selection = sourceReplacementScope(current, { from, to }); } catch { /* Do not expose an invalid selection scope. */ }
      if (selection && to - from <= MAX_SOURCE_QUERY_LENGTH) {
        const candidate = current.slice(from, to);
        try { sourceReplacementMatches(current, candidate); initialQuery = candidate; } catch { /* Unsupported selection does not seed a query. */ }
      }
    }
    setSourceReplace({ filename, editorKey, revision, source: current, initialQuery, initialOffset: initialQuery ? from : head, selection });
  }

  function replacementEditor() {
    const handle = editor.current;
    if (!handle || !sourceReplace || busy || composing || readingComposing || edit || handle.view.compositionStarted || handle.view.state.readOnly) {
      throw new Error('当前不能替换或定位，请先完成编辑或输入法输入。');
    }
    if (!sourceReplaceCurrent || handle.view.state.doc.toString() !== sourceReplace.source) throw new Error('当前文件或源码版本已变化，请取消后重新查找。');
    return { handle, session: sourceReplace };
  }

  function locateSourceReplacement(from: number, to: number) {
    const { handle } = replacementEditor();
    const target = handle.gotoOffset(from, to);
    setSourceReplace(null); setSearchTarget(null); setFragment(undefined); setMobileView('code');
    setNotice(`已选中第 ${target.line} 行、第 ${target.column} 列的字面源码匹配；源码与历史未改变。`);
  }

  function replaceCurrentSourceMatch(request: SourceReplacement) {
    const { handle, session } = replacementEditor();
    if (request.scope !== undefined && (!session.selection || request.scope.from !== session.selection.from || request.scope.to !== session.selection.to)) {
      throw new Error('源码选区与打开窗口时不一致，请取消后重新选择。');
    }
    const patch = sourceReplacementPatch(handle.view.state.doc.toString(), session.source, request);
    handle.patch(patch, { anchor: patch.from, head: patch.from + patch.insert.length });
    setSourceReplace(null); setSearchTarget(null); setFragment(undefined); setMobileView('code');
    setNotice('已替换当前文件的一处字面源码，可独立一次撤销；其他匹配和文件未改变，请检查语法与预览。');
  }

  function startEdit() {
    if (!synced || isCss || busy || !selectedNode?.editable || !preview || editor.current?.view.compositionStarted) return;
    setEdit({ id: selectedNode.id, chapter: preview.chapter, text: selectedNode.text });
    setNotice('');
  }

  function requestReadingLocation(id: string, html: string) {
    setReadingLocation({ key: ++readingLocationKey.current, id, filename, editorKey, revision, source, html });
  }

  function locateReadingFromSource() {
    const view = editor.current?.view;
    if (!view || !preview || !synced || isCss || busy || edit || composing || readingComposing || modalOpen || view.compositionStarted || view.state.readOnly) return false;
    if (view.state.selection.ranges.length !== 1 || view.state.doc.toString() !== source || source !== preview.chapter.source) return false;
    const node = sourceBlockAtOffset(preview.chapter, view.state.selection.main.head);
    if (!node) { setNotice('请把源码光标放在可映射的段落或标题内，再定位阅读视图。'); return false; }
    setSelected(node.id); setFragment(undefined);
    requestReadingLocation(node.id, preview.html);
    setMobileView('reading');
    setNotice('已请求定位阅读视图到当前源码段落；源码、光标和撤销/重做历史未改变。');
    return true;
  }

  function locateSourceFromReading() {
    const handle = editor.current;
    if (!handle || !preview || !selectedNode || !synced || isCss || busy || edit || composing || readingComposing || modalOpen ||
      handle.view.compositionStarted || handle.view.state.readOnly || handle.view.state.doc.toString() !== source || preview.chapter.source !== source) return;
    handle.locate(selectedNode.from, selectedNode.to);
    setMobileView('code'); handle.view.focus();
    setNotice('已定位到选中段落的源码并居中；源码与撤销/重做历史未改变。');
  }

  function commitEdit() {
    if (!edit || busy || readingComposing || readingComposingNow.current || composing || editor.current?.view.compositionStarted) return;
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

  function cancelEdit() {
    if (busy || readingComposing || readingComposingNow.current) return;
    setEdit(null); setNotice('已取消，源码未改变。');
  }

  function changeBlockType(target: string) {
    if (!synced || !preview || !selectedNode || isCss || busy || edit || composing || readingComposing || editor.current?.view.compositionStarted) return;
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

  function formatSelectedText(target: 'strong' | 'em') {
    if (!synced || !preview || isCss || busy || edit || composing || readingComposing || !editor.current || editor.current.view.compositionStarted) return;
    try {
      const state = editor.current.view.state;
      if (state.selection.ranges.length !== 1) throw new Error('请只保留一个文字选区后再添加格式。');
      const { anchor, head } = state.selection.main;
      const wrapped = wrapInlineText(state.doc.toString(), revision, preview.chapter, anchor, head, target);
      editor.current.patchMany(wrapped.changes);
      editor.current.view.focus();
      setNotice(`已插入 <${target}> 起止标签，可一次撤销。此段现在含内联格式，文字请在源码中编辑。`);
    } catch (failure) { setNotice(failure instanceof Error ? failure.message : '无法添加内联格式，源码未改变。'); }
  }

  function removeTextFormat() {
    if (!synced || !preview || isCss || busy || edit || composing || readingComposing || !editor.current || editor.current.view.compositionStarted) return;
    try {
      const state = editor.current.view.state;
      if (state.selection.ranges.length !== 1) throw new Error('请只保留一个文字选区后再移除格式。');
      const { anchor, head } = state.selection.main;
      const unwrapped = unwrapInlineText(state.doc.toString(), revision, preview.chapter, anchor, head);
      editor.current.patchMany(unwrapped.changes); editor.current.view.focus();
      setNotice('已移除当前整个 strong/em 的两个标签，文字保持原样，可一次撤销。');
    } catch (failure) { setNotice(failure instanceof Error ? failure.message : '无法移除格式，源码未改变。'); }
  }

  function splitSelectedParagraph() {
    if (!synced || !preview || isCss || busy || edit || composing || readingComposing || !editor.current || editor.current.view.compositionStarted) return;
    try {
      const state = editor.current.view.state;
      if (state.selection.ranges.length !== 1) throw new Error('请只保留一个光标后再拆分段落。');
      const { anchor, head } = state.selection.main;
      const split = splitParagraph(state.doc.toString(), revision, preview.chapter, anchor, head);
      editor.current.patch(split); editor.current.view.focus();
      setNotice('已拆分为两个段落，仅插入起止标签和换行；原文字保持不变，可一次撤销。');
    } catch (failure) { setNotice(failure instanceof Error ? failure.message : '无法拆分段落，源码未改变。'); }
  }

  function mergeSelectedParagraph() {
    if (!synced || !preview || isCss || busy || edit || composing || readingComposing || !editor.current || editor.current.view.compositionStarted) return;
    try {
      const state = editor.current.view.state;
      if (state.selection.ranges.length !== 1) throw new Error('请只保留一个光标后再合并段落。');
      const { anchor, head } = state.selection.main;
      const merged = mergeNextParagraph(state.doc.toString(), revision, preview.chapter, anchor, head);
      editor.current.patch(merged); editor.current.view.focus();
      setNotice('已合并下一段，仅删除中间标签与排版空白；没有自动插入文字或空格，可一次撤销。');
    } catch (failure) { setNotice(failure instanceof Error ? failure.message : '无法合并段落，源码未改变。'); }
  }

  function moveSelectedParagraph(direction: ParagraphDirection) {
    if (!synced || !preview || isCss || busy || edit || composing || readingComposing || !editor.current || editor.current.view.compositionStarted) return;
    try {
      const state = editor.current.view.state;
      if (state.selection.ranges.length !== 1) throw new Error('请只保留一个光标后再移动段落。');
      const { anchor, head } = state.selection.main;
      const moved = moveParagraph(state.doc.toString(), revision, preview.chapter, anchor, head, direction);
      editor.current.patch(moved, { anchor: moved.cursor }); editor.current.view.focus();
      setSelected(moved.nodeId); setSearchTarget(null);
      setNotice(direction === 'up' ? '段落已上移，文字与中间排版空白保持原样，光标跟随移动，可一次撤销。'
        : '段落已下移，文字与中间排版空白保持原样，光标跟随移动，可一次撤销。');
    } catch (failure) { setNotice(failure instanceof Error ? failure.message : '无法移动段落，源码未改变。'); }
  }

  function projectReplacementAllowed() {
    if (composing || readingComposing || readingComposingNow.current || editor.current?.view.compositionStarted ||
      searchComposingNow.current || outlineComposingNow.current || contentsComposingNow.current.size) {
      setNotice('请先完成输入法输入，再切换项目。'); return false;
    }
    return true;
  }

  async function prepareReplace() {
    if (!projectReplacementAllowed()) return false;
    const saved = draftSession ? await persistence.flush() : !(dirty || edit || originCandidate);
    if (!projectReplacementAllowed()) return false;
    if (!saved) return window.confirm(t('当前草稿尚未保存，切换可能丢失内存中的修改和未提交文字。请先导出或复制需要的内容，仍要继续吗？'));
    return !(dirty || edit) || window.confirm(t('当前修改与未提交文字已保留在本机草稿，可稍后恢复。是否切换项目？'));
  }

  // The draft can finish saving while an incoming file is being checked.
  const latestPrepareReplace = useRef(prepareReplace);
  useLayoutEffect(() => { latestPrepareReplace.current = prepareReplace; });

  function replaceDocument(value: string, name: string, origin: DraftOrigin | null = null, candidate: OriginCandidate | null = null) {
    const nextSession = origin ? newDraftSession(origin) : null;
    previewGeneration.current++;
    setSource(value); setBaseline(value); setRevision(0); setPreview(null);
    setFilename(name); setSelected(null); setEdit(null); setError(''); setSyntaxDiagnostic(null);
    setNotice(''); setDraftRestoreError(null); setEditorKey(key => key + 1); setComposing(false);
    setBook(null); setBookFileListKey(key => key + 1); sessions.current.clear(); setIssues(null); setFragment(undefined);
    setDraftSession(nextSession); setOriginCandidate(candidate); setIdentityError('');
    setManualSaveRequested(false); setCodeSelection({ anchor: 0, head: 0 }); setReadingScroll(0); readingPositions.current.clear();
    setInitialCodeSelection({ anchor: 0, head: 0 });
    readingComposingNow.current = false; setReadingComposing(false);
    setSearchTarget(null); setSearchOpen(false);
    setContentsOpen(false);
    setBookInfoOpen(false);
    setChangesOpen(false);
    setComparisonOpen(false);
    setSourceJump(null);
    setSourceRestore(null);
  }

  async function importAndActivateBook(bytes: Uint8Array, name: string) {
    const project = await importEpub(bytes, name);
    const path = project.spine[0].path;
    const text = bookText(project, path);
    if (!await latestPrepareReplace.current()) return;
    const candidate: OriginCandidate = { bytes, kind: 'epub', filename: name, title: project.title };
    const attached = await attachOrigin(candidate);
    if (!attached || attached.restored || !projectReplacementAllowed()) return;
    replaceDocument(text, path, attached.origin, candidate);
    setBook(project); setLastChapter(path);
    setIdentityError(attached.failure);
    setNotice(attached.recoveryNotice ?? `已导入《${project.title}》，共 ${project.spine.length} 个阅读顺序条目。`);
  }

  function applyRestored(restored: RestoredDraft) {
    setSourceRestore(null);
    setSourceJump(null);
    setComparisonOpen(false);
    setBookInfoOpen(false);
    setChangesOpen(false);
    const { record, origin, book: project, baseline: original, pendingChapter } = restored;
    const saved = record.snapshot;
    const activation = newDraftId();
    previewGeneration.current++;
    setSearchTarget(null); setSearchOpen(false);
    sessions.current.clear(); readingPositions.current.clear();
    setSource(saved.source); setBaseline(original); setFilename(saved.activePath); setRevision(saved.revision);
    setBook(project); setBookFileListKey(key => key + 1); setLastChapter(saved.lastChapter); setPreview(null); setError(''); setSyntaxDiagnostic(null); setFragment(undefined);
    setSelected(saved.pending?.id ?? null); setCodeSelection(saved.codeSelection); setReadingScroll(saved.readingScroll);
    setInitialCodeSelection(saved.codeSelection);
    readingPositions.current.set(project ? saved.lastChapter : saved.activePath, saved.readingScroll);
    setMobileView(saved.pending ? 'reading' : saved.mobileView);
    setEdit(saved.pending && pendingChapter ? { id: saved.pending.id, chapter: pendingChapter, text: saved.pending.text } : null);
    setComposing(false); readingComposingNow.current = false; setReadingComposing(false); setIssues(null); setEditorKey(key => key + 1);
    setDraftSession({ id: record.id, activation, origin, version: record.version, saved });
    draftPanelOpener.current = null;
    setOriginCandidate(null); setIdentityError(''); setManualSaveRequested(false); setDraftPanelOpen(false); setDraftRestoreError(null);
    setNotice('已恢复本机草稿，预览会重新生成。撤销历史仅保留在当前页面会话中。');
  }

  async function attachOrigin(candidate: OriginCandidate): Promise<{ origin: DraftOrigin | null; restored: boolean; failure: string; recoveryNotice?: DraftRecoveryNotice } | null> {
    if (!projectReplacementAllowed()) return null;
    let origin: DraftOrigin;
    try { origin = await createOrigin(candidate.bytes, candidate.kind, candidate.filename, candidate.title); }
    catch (failure) { return { origin: null, restored: false, failure: draftErrorMessage(failure) }; }
    if (!projectReplacementAllowed()) return null;
    let matching: DraftSummary | undefined;
    try { matching = await draftRepository.matching(origin.id); }
    catch { /* Local storage failure must not stop in-memory file editing. */ }
    if (!projectReplacementAllowed()) return null;
    if (matching && window.confirm(t('检测到这个原始文件已有本机草稿。是否恢复最近草稿？选择取消将新建草稿，原草稿不会被覆盖。'))) {
      let restored: RestoredDraft;
      try { restored = await draftRepository.restore(matching.id); }
      catch (failure) {
        if (!projectReplacementAllowed()) return null;
        const reason = failure instanceof Error ? failure.message : '无法读取草稿。';
        const proceed = window.confirm(t('恢复本机草稿失败：{0}\n是否继续打开原文件并新建草稿？选择取消将保留当前项目。', diagnostic(reason)));
        if (!projectReplacementAllowed()) return null;
        if (!proceed) {
          setNotice({ recovery: 'cancelled', reason });
          return null;
        }
        return { origin, restored: false, failure: '', recoveryNotice: { recovery: 'opened', reason } };
      }
      if (!projectReplacementAllowed()) return null;
      applyRestored(restored);
      return { origin, restored: true, failure: '' };
    }
    return { origin, restored: false, failure: '' };
  }

  async function restoreDraft(draft: DraftSummary) {
    if (busy) return;
    setBusy(true);
    setDraftActionError('');
    try {
      if (!await prepareReplace()) return;
      const restored = await draftRepository.restore(draft.id);
      if (!projectReplacementAllowed()) return;
      applyRestored(restored);
    }
    catch (failure) {
      const reason = failure instanceof Error ? failure.message : '无法读取草稿';
      const context = draft.title === draft.filename ? draft.filename : `《${draft.title}》（${draft.filename}）`;
      const restoreNotice: DraftRestoreNotice = { restore: true, reason, context };
      setDraftRestoreError({ draftId: draft.id, ...restoreNotice }); setNotice(restoreNotice);
    }
    finally { setBusy(false); }
  }

  function retryDraftList() {
    setDraftActionError('');
    setDraftRestoreError(current => current && localDrafts.drafts.some(draft => draft.id === current.draftId) ? current : null);
    localDrafts.retry();
  }

  async function deleteDraft(draft: DraftSummary) {
    const current = draftSession?.id === draft.id;
    if (busy || !window.confirm(current ? t('删除这条草稿并关闭当前项目？内存中的修改和未提交文字也会丢弃，请先导出或复制需要的内容。此操作不可撤销。') : t('删除《{0}》的这条草稿？此操作不可撤销，其他草稿和原文件不会被删除。', draft.title))) return;
    setBusy(true);
    setDraftActionError('');
    try {
      if (current) await persistence.suspend();
      await draftRepository.remove(draft.id, current ? persistence.getVersion() : draft.version);
      setDraftRestoreError(error => error?.draftId === draft.id ? null : error);
      if (current) replaceDocument(sample, 'chapter-01.xhtml');
      setNotice('草稿已删除；若没有其他副本引用，同一草稿的原始文件副本也已清理。');
    } catch (failure) {
      if (current) persistence.resume();
      const reason = failure instanceof Error ? failure.message : '无法删除草稿';
      setDraftActionError(reason); setNotice({ deletion: true, reason });
    }
    finally { setBusy(false); }
  }

  function saveDraftNow() {
    if (busy || composing || readingComposing || readingComposingNow.current || editor.current?.view.compositionStarted) return;
    if (draftSession) void persistence.retry().then(saved => {
      if (saved) { setNotice('草稿已保存到本机，导出文件仍需单独执行。'); if (localDrafts.error) localDrafts.retry(); }
    });
    else { setIdentityError(''); setManualSaveRequested(true); }
  }

  function saveDraftCopy() {
    if (!draftSession || busy || composing || readingComposing || readingComposingNow.current || editor.current?.view.compositionStarted) return;
    setDraftSession(newDraftSession(draftSession.origin)); setManualSaveRequested(true);
    setNotice('正在另存草稿副本，原草稿不会被覆盖。');
  }

  async function resetExample() {
    if (busy) return;
    setBusy(true);
    try { if (await prepareReplace() && projectReplacementAllowed()) replaceDocument(sample, 'chapter-01.xhtml'); }
    finally { setBusy(false); }
  }

  function claimChapterFocus() {
    const request = chapterFocus.current;
    if (request?.generation !== previewGeneration.current || request.generation !== currentPreviewGeneration || request.fragment !== fragment) return false;
    chapterFocus.current = null;
    return document.hasFocus() && document.activeElement === readingHeading.current;
  }

  function switchFile(path: string, targetFragment?: string, focusRequest?: number, onReadFailure?: (message: string) => void): boolean {
    if (!book || busy || composing || editor.current?.view.compositionStarted) return false;
    if (edit) { setNotice('请先完成或取消当前文字编辑，再切换文件。'); return false; }
    if (path === filename) {
      chapterFocus.current = null;
      setFragment(targetFragment); setNavigation(current => ({ key: current.key + 1, focusRequest })); return true;
    }
    try {
      const text = bookText(book, path);
      chapterFocus.current = null;
      previewGeneration.current++;
      if (focusRequest !== undefined && readingHeading.current) {
        // Keep a stable focus point while the source frame is replaced.
        readingHeading.current.focus({ preventScroll: true });
        if (document.activeElement === readingHeading.current) chapterFocus.current = { generation: previewGeneration.current, fragment: targetFragment };
      }
      setSource(text); setFilename(path); setRevision(0); setPreview(null); setError(''); setSyntaxDiagnostic(null);
      setSourceJump(null);
      setSelected(null); setFragment(targetFragment); setComposing(false); setNotice('');
      setBookCheck(current => current?.openFailure ? { ...current, openFailure: '' } : current);
      setNavigation(current => ({ key: current.key + 1 }));
      const selection = sessions.current.get(path)?.selection.main;
      const initial = selection ? { anchor: selection.anchor, head: selection.head } : { anchor: 0, head: 0 };
      setCodeSelection(initial); setInitialCodeSelection(initial);
      const readingPath = book.manifest.find(item => item.path === path)?.mediaType === 'text/css' ? lastChapter : path;
      setReadingScroll(readingPositions.current.get(readingPath) ?? 0);
      setEditorKey(key => key + 1);
      if (book.manifest.find(item => item.path === path)?.mediaType === 'application/xhtml+xml') setLastChapter(path);
      return true;
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : '无法打开文件';
      if (onReadFailure) onReadFailure(message);
      else setNotice(message);
      return false;
    }
  }

  function stepChapter(direction: -1 | 1) {
    if (!book || spineIndex < 0 || busy || composing || readingComposing || edit || editor.current?.view.compositionStarted) return;
    const target = book.spine[spineIndex + direction];
    if (!target || !switchFile(target.path)) return;
    setSearchTarget(null); setMobileView('reading');
  }

  function navigateBook(href: string, focusRequest?: number) {
    if (!book) return;
    try {
      const ref = resolveBookReference(isCss ? lastChapter : filename, href);
      if (ref && book.manifest.some(item => item.path === ref.path && item.mediaType === 'application/xhtml+xml')) {
        switchFile(ref.path, ref.fragment, focusRequest);
      } else setNotice('此链接无法作为 XHTML 章节打开。');
    } catch { setNotice('链接路径不规范，未执行跳转。'); }
  }

  function locateSearchHit(hit: SearchHit) {
    if (busy || composing || readingComposing || modalOpen || editor.current?.view.compositionStarted) return false;
    if (edit) { setNotice('请先完成或取消文字编辑，再定位搜索结果。'); return false; }
    const current = hit.path === filename ? source : book ? bookText(book, hit.path) : '';
    if (current !== hit.source) { setNotice('搜索结果已过期，请等待更新后重试。'); return false; }
    if (hit.path !== filename && !switchFile(hit.path)) return false;
    setFragment(undefined); setSearchTarget({ ...hit }); setMobileView('code');
    return true;
  }

  function navigateContents(target: BookReference, onReadFailure?: (message: string) => void) {
    if (busy || composing || readingComposing || editor.current?.view.compositionStarted) return;
    if (edit) { setNotice('请先完成或取消文字编辑，再使用目录跳转。'); return; }
    if (!switchFile(target.path, target.fragment, undefined, onReadFailure)) return;
    setSearchTarget(null); setMobileView('reading'); setContentsOpen(false);
  }

  function canOpenBookSource(path: string) {
    return !!book?.originalEntries.has(path) && book.manifest.some(item => item.path === path &&
      ['application/xhtml+xml', 'text/css'].includes(item.mediaType));
  }

  function openBookSource(path: string, trigger?: HTMLButtonElement, onReadFailure?: (message: string) => void, allowRemovedTrigger = false): boolean {
    if (!canOpenBookSource(path) || !sourceDisplayChangeAllowed()) return false;
    if (edit) { setNotice('请先完成或取消文字编辑，再打开文件。'); return false; }
    if (!switchFile(path, undefined, undefined, onReadFailure)) return false;
    setSearchTarget(null); setMobileView('code');
    if (trigger && document.activeElement === trigger) {
      setFileSourceFocus({ editorKey: path === filename ? editorKey : editorKey + 1, trigger, allowRemovedTrigger });
    }
    return true;
  }

  function openPreviewChapterSource(context: ChapterPreviewErrorContext, trigger?: HTMLButtonElement) {
    if (context !== errorContext || !previewChapterCurrent || editor.current?.view.state.doc.toString() !== context.source) return;
    openBookSource(context.path, trigger, undefined, true);
  }

  function openCheckedIssue(issue: BookIssue, trigger?: HTMLButtonElement) {
    const report = bookCheck?.issues;
    if (!report?.includes(issue)) return;
    const opened = openBookSource(issue.path, trigger, message => {
      setBookCheck(current => current?.issues === report ? { ...current, openFailure: message } : current);
    });
    if (!opened) return;
    setBookCheck(current => current?.issues === report ? { ...current, openFailure: '' } : current);
  }

  function openChangedFile(path: string, trigger?: HTMLButtonElement) {
    if (!book?.changes.has(path)) return;
    openBookSource(path, trigger);
  }

  function closeChapterOutline() {
    if (outlineComposingNow.current) return;
    setOutlineOpen(false);
    if (!modalOpen && dialogOpeningAllowed()) outlineToggle.current?.focus({ preventScroll: true });
  }

  function handleOutlineEscape(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing || event.repeat ||
      event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.getModifierState('AltGraph')) return;
    if (!outlineOpen || isCss || modalOpen || !dialogOpeningAllowed()) return;
    event.preventDefault();
    closeChapterOutline();
  }

  function locateHeading(id: string) {
    if (!preview || !synced || busy || isCss || edit || readingComposing || modalOpen || editor.current?.view.compositionStarted) return;
    if (!selectNode(id)) return;
    setSearchTarget(null);
    setFragment(undefined);
    // A selection that is already current needs an explicit request to scroll again.
    if (id === selected) requestReadingLocation(id, preview.html);
    setMobileView('reading');
  }

  function beginImport() {
    if (busy || !projectReplacementAllowed()) return false;
    setNotice(current => typeof current !== 'string' && 'format' in current ? '' : current);
    setImportCopy(null);
    setBusy(true);
    return true;
  }

  function dismissImportFailure(failure: ImportFailure) {
    setNotice(current => current === failure ? '' : current);
    setImportCopy(current => current?.failure === failure ? null : current);
    if (modalOpen || !dialogOpeningAllowed()) return;
    const sampleButton = failure.sample === 'demo' ? demoOpenButton.current
      : failure.sample === 'comprehensive' ? comprehensiveOpenButton.current : null;
    if (sampleButton && !sampleButton.disabled && sampleButton.getClientRects().length) {
      sampleButton.focus();
      if (document.activeElement === sampleButton) return;
    }
    const button = failure.format === 'EPUB' ? epubOpenButton : xhtmlOpenButton;
    button.current?.focus({ preventScroll: true });
  }

  async function copyImportFailure(failure: ImportFailure) {
    if (pendingImportCopy.current === failure) return;
    const pending: ImportCopyFeedback = { failure, phase: 'pending' };
    pendingImportCopy.current = failure;
    setImportCopy(pending);
    let result: ClipboardCopyResult;
    try { result = await copyTextToClipboard(importFailureText(failure), navigator.clipboard); }
    catch { result = 'unavailable'; }
    if (pendingImportCopy.current === failure) pendingImportCopy.current = null;
    // The underlying write may finish after a dismissal or a new failure.
    setImportCopy(current => current === pending ? { failure, phase: result === 'copied' ? 'copied' : 'failed' } : current);
  }

  async function openEpub(file: File) {
    if (!beginImport()) return;
    try {
      if (file.size > 64 * 1024 * 1024) throw new Error('EPUB 超过 64 MiB 的压缩包限制。');
      const bytes = new Uint8Array(await file.arrayBuffer());
      await importAndActivateBook(bytes, file.name);
    } catch (failure) {
      setNotice({ format: 'EPUB', filename: file.name, reason: failure instanceof Error ? failure.message : '无法读取 EPUB 文件。' });
    }
    finally { setBusy(false); }
  }

  async function openDemo(sample: SampleEpub) {
    if (!beginImport()) return;
    const comprehensive = sample === 'comprehensive';
    const name = comprehensive ? '最新版本综合测试.epub' : '页间示例.epub';
    try {
      let response: Response;
      try { response = await fetch(comprehensive ? '/latest-test.epub' : '/demo.epub'); }
      catch (cause) { throw new Error('无法读取示例 EPUB：网络请求失败，请检查连接后重试。', { cause }); }
      if (!response.ok) throw new Error(`无法读取示例 EPUB：HTTP ${response.status}。`);
      let bytes: Uint8Array;
      try { bytes = new Uint8Array(await response.arrayBuffer()); }
      catch (cause) { throw new Error('无法读取示例 EPUB：响应正文读取失败，请重试。', { cause }); }
      await importAndActivateBook(bytes, name);
    } catch (failure) {
      setNotice({ format: 'EPUB', filename: name, reason: failure instanceof Error ? failure.message : '无法读取示例 EPUB。', sample });
    }
    finally { setBusy(false); }
  }

  async function openFile(file: File) {
    if (!beginImport()) return;
    try {
      if (file.size > MAX_SOURCE_LENGTH * 4) throw new Error('文件超过原型的单章大小限制。');
      const bytes = new Uint8Array(await file.arrayBuffer());
      let value: string;
      try { value = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
      catch (cause) { throw new Error('文件不是有效的 UTF-8。', { cause }); }
      if (value.length > MAX_SOURCE_LENGTH) throw new Error('文件超过 100 万字符的限制。');
      const declaredEncoding = value.match(/^\s*<\?xml[^?]*encoding\s*=\s*["']([^"']+)/i)?.[1];
      if (declaredEncoding && !/^utf-?8$/i.test(declaredEncoding)) throw new Error('原型仅支持 UTF-8 编码的 XHTML 文件。');
      if (!await latestPrepareReplace.current()) return;
      const candidate: OriginCandidate = { bytes, kind: 'xhtml', filename: file.name, title: file.name };
      const attached = await attachOrigin(candidate);
      if (!attached || attached.restored || !projectReplacementAllowed()) return;
      replaceDocument(value, file.name, attached.origin, candidate); setIdentityError(attached.failure);
      if (attached.recoveryNotice) setNotice(attached.recoveryNotice);
    } catch (failure) {
      setNotice({ format: 'XHTML', filename: file.name, reason: failure instanceof Error ? failure.message : '无法读取 XHTML 文件。' });
    }
    finally { setBusy(false); }
  }

  async function download() {
    if (!synced || edit || busy || editor.current?.view.compositionStarted) return;
    setBusy(true);
    try {
      let blob: Blob;
      if (book) {
        const bytes = await exportEpub(book, found => {
          setIssues(found);
          if (found.some(issue => issue.level === 'error')) throw new Error('检查发现错误，已阻止导出。请查看检查结果。');
          return !found.some(issue => issue.level === 'warning') || window.confirm(t('书籍检查有警告。基础检查不代替 EPUBCheck，仍要导出吗？'));
        });
        if (bytes === null) return;
        blob = new Blob([new Uint8Array(bytes)], { type: 'application/epub+zip' });
      } else blob = new Blob([encodeSourceUtf8(source, originalSourceBytes)], { type: 'application/xhtml+xml;charset=utf-8' });
      downloadBlob(blob, book ? book.filename.replace(/\.epub$/i, '') + '-edited.epub' : filename);
      setNotice(`已生成 ${book ? 'EPUB' : 'XHTML'} 下载，请确认文件已保存；本机草稿与导出文件是两份独立数据。`);
    } catch (failure) { setNotice(failure instanceof Error ? failure.message : '导出失败，修改内容仍保留在内存中。'); }
    finally { setBusy(false); }
  }

  function downloadTextBackup(text: string, name: string, original?: Uint8Array) {
    downloadBlob(new Blob([encodeSourceUtf8(text, original)], { type: 'text/plain;charset=utf-8' }), name);
    setNotice('已生成文字备份；它不是整本 EPUB 导出，也不包含其他文件的修改。');
  }

  function downloadCheckReport() {
    if (!book || !bookCheck || busy) return;
    const report = formatBookCheckReport(book.filename, bookCheck.issues, locale, diagnostic);
    downloadBlob(new Blob([report], { type: 'text/plain;charset=utf-8' }), book.filename.replace(/\.epub$/i, '') + '-check-report.txt');
  }

  const importFailed = typeof notice !== 'string' && 'format' in notice;
  const issues = bookCheck?.issues;
  useLayoutEffect(() => {
    const request = checkFocusRequest.current;
    checkFocusRequest.current = null;
    if (request && request.issues === issues && document.activeElement === request.trigger && !modalOpen && dialogOpeningAllowed()) {
      checkSummary.current?.focus();
    }
  }, [issues]);
  const errorsOnly = bookCheck?.errorsOnly ?? false;
  const currentFileOnly = bookCheck?.currentFileOnly ?? false;
  const checkQuery = bookCheck?.query ?? '';
  const issueGroups = useMemo(() => {
    const groups = new Map<string, { issue: BookIssue; count: number; pathLabel: string }>();
    for (const issue of issues ?? []) {
      const key = JSON.stringify([issue.level, issue.path, issue.message]);
      const group = groups.get(key);
      if (group) group.count += 1;
      else groups.set(key, { issue, count: 1, pathLabel: filePathDisplay(issue.path).path });
    }
    return [...groups];
  }, [issues]);
  const visibleIssues = useMemo(() => issueGroups.filter(([, { issue, pathLabel }]) =>
    (!errorsOnly || issue.level === 'error') && (!currentFileOnly || issue.path === filename) &&
    (!checkQuery || issue.path.toLowerCase().includes(checkQuery) || pathLabel.toLowerCase().includes(checkQuery) ||
      issue.message.toLowerCase().includes(checkQuery) || diagnostic(issue.message).toLowerCase().includes(checkQuery))),
  [issueGroups, errorsOnly, currentFileOnly, filename, checkQuery, diagnostic]);
  function importFailureText(failure: ImportFailure) {
    return t('{0} 导入失败\n文件：{1}\n原因：{2}', failure.format, failure.filename, diagnostic(failure.reason));
  }

  const importCopyPhase = importCopy?.failure === notice ? importCopy.phase : undefined;
  return <div className="app">
    <header className="app-header">
      <div className="brand"><span className="brand-mark" aria-hidden="true">页</span>
        <div><h1>{t('页间')} <span>EPUB EDITOR</span></h1><p>{t('留住源码，让修改更轻。')}</p></div>
      </div>
      <div className="header-actions">
        <span className="prototype-label">{busy ? t('正在处理文件…') : t('阶段 C · 本地草稿')}</span>
        <button ref={searchToggle} disabled={dialogOpeningBlocked} title={t('全书搜索（Ctrl / ⌘ + Shift + F）')}
          aria-keyshortcuts="Control+Shift+F Meta+Shift+F" aria-expanded={searchOpen} aria-controls={searchOpen ? 'book-search' : undefined}
          onClick={toggleSearch}>{t('全书搜索')}</button>
        {book && <button ref={contentsButton} disabled={dialogOpeningBlocked} onClick={() => openDialog('contents')}>{t('书籍目录')}</button>}
        {book && <button ref={bookInfoButton} disabled={dialogOpeningBlocked} onClick={() => openDialog('info')}>{t('书籍信息')}</button>}
        <button disabled={dialogOpeningBlocked} onClick={event => openDialog('drafts', event.currentTarget)}>{t('本地草稿')}</button>
        <button ref={epubOpenButton} disabled={dialogOpeningBlocked} onClick={() => openFilePicker(epubInput.current)}>{t('打开 EPUB')}</button>
        <button ref={xhtmlOpenButton} disabled={dialogOpeningBlocked} onClick={() => openFilePicker(fileInput.current)}>{t('打开 XHTML')}</button>
        <LanguageSelect disabled={!dialogOpeningAllowed() || modalOpen} />
        <button className="primary" disabled={!synced || !!edit || busy} onClick={() => void download()}>{book ? t('导出 EPUB') : t('下载 XHTML')} <span aria-hidden="true">↓</span></button>
        <input ref={epubInput} type="file" accept=".epub" hidden aria-label={t('选择 EPUB 文件')}
          onChange={event => { const file = event.target.files?.[0]; if (file) void openEpub(file); event.target.value = ''; }} />
        <input ref={fileInput} type="file" accept=".xhtml,.html,.htm" hidden aria-label={t('选择 XHTML 文件')}
          onChange={event => { const file = event.target.files?.[0]; if (file) void openFile(file); event.target.value = ''; }} />
      </div>
    </header>

    <div className="workspace">
      <aside className="sidebar" aria-label={t('章节与原型说明')}>
        <div className="sidebar-title">{book ? t('阅读顺序') : t('当前文档')} <span>{book ? book.spine.length : '01'}</span></div>
        {book ? <div className="book-files"><h2 className="book-title">{book.title}</h2>
          {contents && <details className="sidebar-contents" open><summary onClick={event => { if (contentsComposingNow.current.size) event.preventDefault(); }}>{t('书籍目录')}</summary>
            <BookContents key={bookFileListKey} report={contents} activePath={filename} disabled={busy || composing || readingComposing || !!edit}
              canLocate={dialogOpeningAllowed} onFilterComposition={updateContentsComposition} onNavigate={navigateContents} /></details>}
          <BookFileList key={bookFileListKey} book={book} activePath={filename} disabled={busy || composing || readingComposing || !!edit || modalOpen}
            onOpenFile={path => { if (!busy && !composing && !readingComposing && !edit && !modalOpen) switchFile(path); }} />
        </div> : <button className="file-item" title={filename} onClick={() => setMobileView('code')}>
          <span className="file-icon" aria-hidden="true">〈/〉</span><span>{filename}</span>{dirty && <i title={t('内容已修改')} />}
        </button>}
        <div className="sidebar-section">
          <p className="eyebrow">{t('如何体验')}</p>
          <ol><li>{t('点击右侧段落，定位源码。')}</li><li>{t('选择简单段落，编辑文字。')}</li><li>{t('复杂标签在代码侧修改。')}</li></ol>
        </div>
        <div className="sidebar-bottom">
          <span className="local-badge"><span /> {t('本地处理，不上传内容')}</span>
          <p>{t('原文件与修改会自动保存到本机草稿。书内脚本不执行、不上传书籍；请定期导出独立备份。')}</p>
          <button ref={demoOpenButton} className="text-button" disabled={busy} onClick={() => void openDemo('demo')}>{t('载入示例 EPUB ↗')}</button><br />
          <button ref={comprehensiveOpenButton} className="text-button" disabled={busy} onClick={() => void openDemo('comprehensive')}>{t('载入综合测试 EPUB ↗')}</button><br />
          <button className="text-button" disabled={busy} onClick={() => void resetExample()}>{t('重新载入 XHTML 示例 ↗')}</button>
        </div>
      </aside>

      <main className="main-workspace">
        <footer className={importFailed ? 'workspace-footer import-failure' : 'workspace-footer'} tabIndex={importFailed ? 0 : undefined}>
          <span role="status">{importFailed ? <>
            <strong>{t('{0} 导入失败', notice.format)} <bdi>{notice.filename}</bdi></strong>
            <span>{diagnostic(notice.reason)}</span>
            <span>{t('当前项目已保留。')}</span>
            {importCopyPhase && <span>{t(importCopyMessages[importCopyPhase])}</span>}
          </> : formatWorkspaceNotice(notice) || t('草稿仅保存在当前浏览器。请确认保存状态，并定期导出；恢复草稿不会恢复撤销历史。')}</span>
          {importFailed ? <div className="import-failure-actions">
            <button type="button" onClick={() => dismissImportFailure(notice)}>{t('关闭提示')}</button>
            <button type="button" aria-disabled={importCopyPhase === 'pending'} onClick={() => void copyImportFailure(notice)}>{t('复制详情')}</button>
          </div>
            : <span className="footer-version">LOCAL / 0.3</span>}
          {importFailed && importCopyPhase === 'failed' && <textarea className="import-failure-details"
            aria-label={t('手动复制的错误详情')} readOnly rows={3} value={importFailureText(notice)} />}
        </footer>
        {searchOpen && <SearchPanel files={searchableFiles} isEpub={!!book} focusKey={searchFocusKey} disabled={busy || composing || readingComposing || !!edit || modalOpen}
          onComposition={updateSearchComposition} onLocate={locateSearchHit} onClose={closeSearch} />}
        <div className="document-bar">
          <div className="breadcrumbs" title={book ? documentPathLabel : undefined}>
            {book ? book.title : t('文档')} <span>/</span> <strong>{book ? <bdi dir="ltr">{documentPathLabel}</bdi> : filename}</strong>
            {dirty && <span className="modified">{book ? t('{0} 个文件已修改', book.changes.size) : t('已修改')}</span>}
          </div>
          {book && <div className="book-controls"><select aria-label={t('选择书内文件')} value={filename} disabled={busy} onChange={event => switchFile(event.target.value)}>
            {bookFileOptions.map(({ id, path, label }) => <option key={id} value={path}>{label}</option>)}
          </select>
            <button aria-label={t('上一章')} title={t('按 EPUB 阅读顺序打开上一章')} disabled={busy || composing || readingComposing || !!edit || spineIndex <= 0} onClick={() => stepChapter(-1)}>{t('上一章')}</button>
            <button aria-label={t('下一章')} title={t('按 EPUB 阅读顺序打开下一章')} disabled={busy || composing || readingComposing || !!edit || spineIndex < 0 || spineIndex >= book.spine.length - 1} onClick={() => stepChapter(1)}>{t('下一章')}</button>
            <button ref={bookCheckButton} disabled={busy} aria-expanded={!!issues} aria-controls={issues ? 'book-check' : undefined}
              onClick={event => setIssues(checkBook(book), event.detail === 0 ? event.currentTarget : undefined)}>{t('检查书籍')}</button></div>}
          <div className="document-view-actions">
            <span className={`sync-badge ${error ? 'error' : synced ? 'synced' : 'pending'}`} role="status">
              <i />{error ? t('预览未同步') : synced ? t('预览已同步') : composing ? t('输入中') : t('等待同步')}
            </span>
            <button ref={outlineToggle} disabled={busy || !!isCss || outlineComposing} aria-expanded={outlineOpen && !isCss}
              aria-controls={outlineOpen && !isCss ? 'chapter-outline' : undefined}
              onClick={() => { if (outlineOpen) closeChapterOutline(); else setOutlineOpen(true); }} onKeyDown={handleOutlineEscape}>{t('章节大纲')}</button>
          </div>
        </div>
        {outlineOpen && !isCss && <ChapterOutline key={editorKey} outline={outline} selected={selected} disabled={!synced || busy || !!edit || readingComposing}
          inFilterComposition={outlineComposing} onFilterComposition={updateOutlineComposition}
          onLocate={locateHeading} onClose={closeChapterOutline} onKeyDown={handleOutlineEscape} />}
        <div className="draft-status-bar"><span className={`draft-status ${draftStatus}`} role="status">{
          draftStatus === 'saved' ? t('草稿已保存到本机') : draftStatus === 'saving' ? t('正在保存草稿…') : draftStatus === 'pending' ? t('草稿待保存') : draftStatus === 'failed' ? t('草稿未保存') : draftStatus === 'conflict' ? t('草稿保存已暂停') : t('编辑后自动保存本机草稿')
        }</span><div><button disabled={busy || composing || readingComposing} title={t('保存本机草稿（Ctrl / ⌘ + S），不导出文件')} aria-keyshortcuts="Control+S Meta+S" onClick={saveDraftNow}>{draftStatus === 'failed' ? t('重试保存') : t('保存草稿')}</button>
          {draftSession && <button disabled={busy || composing || readingComposing} onClick={saveDraftCopy}>{t('另存草稿副本')}</button>}
          {book && <button ref={changesToggle} disabled={busy} aria-expanded={changesOpen} aria-controls={changesOpen ? 'book-changes' : undefined}
            onClick={() => setChangesOpen(open => !open)}>{t('修改清单')}</button>}</div></div>
        {book && changesOpen && <BookChanges book={book} activePath={filename} disabled={busy || composing || readingComposing || !!edit} onOpenFile={openChangedFile}
          onClose={closeBookChanges} onKeyDown={handleBookChangesEscape} />}
        {(storageError || externalUpdate) && <div className="draft-alert workspace-draft-alert" role="alert"><strong>{diagnostic(storageError) || t('另一个页面更新或删除了此草稿，当前界面仍是旧版本。继续修改时不会自动覆盖；请恢复最新草稿或另存副本。')}</strong>
          <small>{t('草稿不是独立备份。未提交文字可复制或备份；无效源码也可下载备份，修正后再导出 EPUB。')}</small>
          <button disabled={dialogOpeningBlocked} onClick={event => openDialog('drafts', event.currentTarget)}>{t('查看本地草稿')}</button></div>}
        {issues && <section id="book-check" className="check-panel" aria-label={t('检查结果')} onKeyDown={handleBookCheckEscape}><div className="check-title">
          <h2 ref={checkSummary} className="check-summary" tabIndex={-1}>{issues.length ? t('基础检查：{0} 个错误，{1} 个警告', issues.filter(issue => issue.level === 'error').length, issues.filter(issue => issue.level === 'warning').length) : t('基础检查通过（不代替 EPUBCheck）')}</h2>
          <div className="check-actions">
          {!!issues.length && <>
            <label className="check-filter"><input type="checkbox" checked={errorsOnly} onChange={event => {
              const checked = event.currentTarget.checked;
              setBookCheck(current => current ? { ...current, errorsOnly: checked, openFailure: '' } : null);
            }} />{t('仅看错误')}</label>
            <label className="check-filter"><input type="checkbox" checked={currentFileOnly} onChange={event => {
              const checked = event.currentTarget.checked;
              setBookCheck(current => current ? { ...current, currentFileOnly: checked, openFailure: '' } : null);
            }} />{t('仅看本文件')}</label>
          </>}
          <button disabled={busy} onClick={downloadCheckReport}>{t('下载检查报告')}</button>
          <button aria-keyshortcuts="Escape" title={t('检查面板内 Esc')} onClick={closeBookCheck}>{t('关闭检查')}</button></div></div>
          {!!issues.length && <div key={bookCheck?.version} className="check-query">
            <input ref={checkFilterInput} aria-label={t('筛选检查条目')} placeholder={t('筛选路径或原因')} value={bookCheck?.filterText ?? ''}
              onChange={event => updateCheckFilter(event.currentTarget.value)}
              onCompositionStart={() => { checkFilterComposing.current = true; }}
              onCompositionEnd={event => { checkFilterComposing.current = false; updateCheckFilter(event.currentTarget.value); }} />
            <button type="button" aria-label={t('清空检查筛选')} disabled={!bookCheck?.filterText} onClick={() => {
              if (checkFilterComposing.current) return;
              updateCheckFilter(''); checkFilterInput.current?.focus();
            }}>{t('清空')}</button>
          </div>}
          {bookCheck?.openFailure && <p className="check-open-failure" role="alert" tabIndex={0}>{diagnostic(bookCheck.openFailure)}</p>}
          {!!issues.length && <div key={JSON.stringify([bookCheck?.version, errorsOnly, currentFileOnly ? filename : null, checkQuery])} className="check-results-list" role="region" aria-label={t('检查条目')} tabIndex={visibleIssues.length ? 0 : undefined}>
            {!!visibleIssues.length && <p className="check-help">{t('点击文件路径打开源码，手动修复后重新检查；不自动修改，也不定位到具体错误字符。')}</p>}
            {!visibleIssues.length && <p className="check-help" role="status">{currentFileOnly
              ? t('当前文件没有符合筛选条件的检查条目。') : checkQuery ? t('没有匹配的检查条目。') : t('当前没有错误，取消“仅看错误”可查看警告。')}</p>}
            {visibleIssues.map(([key, { issue, count, pathLabel }]) => <p key={key} className={`issue-${issue.level}`}>
              <span>{issue.level === 'error' ? t('错误') : t('警告')}</span>
              {canOpenBookSource(issue.path) ? <button className="issue-file" aria-label={t('打开检查文件 {0}', pathLabel)} disabled={busy || composing || readingComposing || !!edit}
                title={t('打开相关文件源码')} onClick={event => openCheckedIssue(issue, event.detail === 0 ? event.currentTarget : undefined)}><bdi dir="ltr">{pathLabel}</bdi></button>
                : <strong><bdi dir="ltr">{pathLabel}</bdi><small>{t('（当前不可编辑）')}</small></strong>}
              {' — '}{diagnostic(issue.message)}{count > 1 && <small>{t('（出现 {0} 次）', count)}</small>}
            </p>)}
          </div>}
        </section>}
        <div className="mobile-tabs" aria-label={t('切换编辑视图')}>
          <button aria-pressed={mobileView === 'code'} disabled={busy || composing || readingComposing} onClick={() => switchMobileView('code')}>{t('代码')}</button>
          <button aria-pressed={mobileView === 'reading'} disabled={busy || composing || readingComposing} onClick={() => switchMobileView('reading')}>{t('阅读')}</button>
        </div>
        <ResizableSplit view={mobileView} disabled={busy || composing || readingComposing} canResize={sourceDisplayChangeAllowed}>
          <section className="code-pane" aria-label={t('代码视图')}>
            <div className="pane-header"><div><span className="pane-symbol">〈/〉</span><h2>{t('代码视图')}</h2><span className="pane-meta">{isCss ? 'CSS' : 'XHTML'}</span></div>
              <div className="history-actions">
                <button disabled={!sourceReadingNode || busy || !!edit || composing || readingComposing} onClick={locateReadingFromSource} aria-keyshortcuts="Control+Alt+L Meta+Alt+L" title={t('定位源码光标所在段落或标题（Ctrl/⌘ + Alt + L）；即使已选中也可再次定位，不改源码')}>{t('定位阅读')}</button>
                <button disabled={busy || composing || readingComposing || !!edit} onClick={openSourceReplace} title={t('仅当前文件的单行字面替换，先预览再确认（Ctrl / ⌘ + Alt + H），不提供替换全部')} aria-keyshortcuts="Control+Alt+H Meta+Alt+H">{t('源码替换')}</button>
                <button disabled={busy || composing || readingComposing || !!edit} onClick={openSourceJump} title={t('跳转到源码行（Ctrl / ⌘ + Alt + G）')} aria-keyshortcuts="Control+Alt+G Meta+Alt+G">{t('跳转行')}</button>
                <button disabled={busy || composing || readingComposing || !!edit || modalOpen || !canSelectSourceLine} onClick={selectCurrentSourceLine}
                  title={t('只从单一空光标选择所在源码行，包含已有换行；不按视觉换行，不修改源码')}>{t('选中当前行')}</button>
                <button disabled={busy || composing || readingComposing || !!edit || modalOpen || !sourceFolds} onClick={unfoldCurrentSource}
                  title={t('仅展开当前文件已有的源码折叠，不改源码、选区或修改历史')}>{t('展开源码折叠')}<span className="history-count" aria-hidden="true">{sourceFolds}</span></button>
                <button ref={comparisonButton} disabled={dialogOpeningBlocked} onClick={() => openDialog('comparison')}>{t('原文对照')}</button>
                <button disabled={busy || composing || readingComposing || !!edit || !currentFileDirty} onClick={openSourceRestore} title={t('确认后只恢复当前文件的导入原文，可一次撤销')}>{t('恢复原文')}</button>
                <button disabled={busy || composing} onClick={() => { if (!editor.current?.view.compositionStarted) downloadTextBackup(source, filename.split('/').at(-1)!, originalSourceBytes); }} title={t('下载当前文件源码（允许语法错误）')}>{t('源码备份')}</button>
                <button aria-label={t('撤销')} aria-describedby="source-history-help" disabled={busy || composing || readingComposing || !history.undo}
                  onClick={() => runSourceHistory('undo')} title={history.undo ? t('当前文件可撤销 {0} 步源码修改（Ctrl / ⌘ + Z）', history.undo) : t('当前文件没有可撤销的源码修改')}
                  aria-keyshortcuts="Control+Z Meta+Z">{t('撤销')}<span className="history-count" aria-hidden="true">{history.undo}</span></button>
                <button aria-label={t('重做')} aria-describedby="source-history-help" disabled={busy || composing || readingComposing || !history.redo}
                  onClick={() => runSourceHistory('redo')} title={history.redo ? t('当前文件可重做 {0} 步源码修改（Ctrl + Y / ⌘ + Shift + Z）', history.redo) : t('当前文件没有可重做的源码修改')}
                  aria-keyshortcuts="Control+Y Meta+Shift+Z">{t('重做')}<span className="history-count" aria-hidden="true">{history.redo}</span></button>
                <span id="source-history-help" className="visually-hidden">{t('当前文件有 {0} 步可撤销、{1} 步可重做的源码修改。连续输入可能合为一步；不包含未提交阅读文字，刷新恢复草稿不恢复历史。', history.undo, history.redo)}</span>
              </div>
            </div>
            {!isCss && <div className="text-format-actions"><button disabled={!synced || busy || !!edit || composing || readingComposing || !formatNode} onClick={() => formatSelectedText('strong')}>{t('加粗')}</button>
              <button disabled={!synced || busy || !!edit || composing || readingComposing || !formatNode} onClick={() => formatSelectedText('em')}>{t('强调')}</button>
              <button title={t('移除光标所在的整个无属性 strong/em 标签对，不只是选中文字')} disabled={!synced || busy || !!edit || composing || readingComposing || !removableFormat} onClick={removeTextFormat}>{t('移除内联格式')}</button>
              <button title={t('只拆分无属性的纯文本 p，在文字中间放置一个光标')} disabled={!synced || busy || !!edit || composing || readingComposing || !splitNode} onClick={splitSelectedParagraph}>{t('拆分段落')}</button>
               <button title={t('与紧邻的无属性纯文本 p 合并，不自动添加空格')} disabled={!synced || busy || !!edit || composing || readingComposing || !mergeNodes} onClick={mergeSelectedParagraph}>{t('合并下一段')}</button>
               <button title={t('与上一段紧邻的无属性同前缀纯文本 p 交换，不跨注释或其他结构')} disabled={!synced || busy || !!edit || composing || readingComposing || !moveUpNodes} onClick={() => moveSelectedParagraph('up')}>{t('段落上移')}</button>
               <button title={t('与下一段紧邻的无属性同前缀纯文本 p 交换，不跨注释或其他结构')} disabled={!synced || busy || !!edit || composing || readingComposing || !moveDownNodes} onClick={() => moveSelectedParagraph('down')}>{t('段落下移')}</button>
               <span>{t('选中文字加格式；单一光标操作纯文本段落')}</span></div>}
            <CodeEditor key={editorKey} initialSource={source} initialState={sessions.current.get(filename)}
              focusRequest={fileSourceFocus?.editorKey === editorKey ? fileSourceFocus : undefined}
              initialSelection={initialCodeSelection} language={isCss ? 'css' : 'xml'} lineWrapping={sourceWrapping} showWhitespace={sourceWhitespace} fontZoom={sourceZoom} disabled={busy} onState={state => {
                sessions.current.set(filename, state);
                const undoSteps = undoDepth(state), redoSteps = redoDepth(state);
                const folded = sourceFoldCount(state);
                const lineAvailable = !!sourceLineSelectionRange(state);
                setLineSelectionStatus(current => current.editorKey === editorKey && current.available === lineAvailable ? current : { editorKey, available: lineAvailable });
                setFoldStatus(current => current.editorKey === editorKey && current.count === folded ? current : { editorKey, count: folded });
                setHistoryDepths(current => current.editorKey === editorKey && current.undo === undoSteps && current.redo === redoSteps ? current :
                  { editorKey, undo: undoSteps, redo: redoSteps });
                setCodeRangeCount(state.selection.ranges.length);
                const summary = sourceSelectionSummary(state);
                setSourceSelection(current => current.editorKey === editorKey && current.summary.ranges === summary.ranges &&
                  current.summary.selectedRanges === summary.selectedRanges && current.summary.units === summary.units && current.summary.lines === summary.lines ? current : { editorKey, summary });
                const { anchor, head } = state.selection.main;
                setCodeSelection(current => current.anchor === anchor && current.head === head ? current : { anchor, head });
                const location = sourceLocation(state.doc, head);
                setCursorLocation(current => current.line === location.line && current.column === location.column ? current : location);
              }} handle={editor} onChange={changeSource}
              onComposition={setComposing} onCursor={(offset, docChanged) => {
                if (isCss || edit) return;
                // Changed-document offsets cannot be looked up in the previous preview's map.
                if (docChanged || !synced || !preview || sourceCursorToSync.current?.editorKey === editorKey) {
                  sourceCursorToSync.current = { editorKey, offset }; return;
                }
                setSelected(sourceBlockAtOffset(preview.chapter, offset)?.id ?? null);
              }} />
            <div className="pane-footer"><span>UTF-8</span><label className="source-zoom">{t('字号')} <select aria-label={t('源码字号')} value={sourceZoom} disabled={busy || composing || readingComposing} onChange={event => { if (sourceDisplayChangeAllowed()) setSourceZoom(Number(event.target.value)); }}>
              {[100, 115, 130, 150].map(value => <option key={value} value={value}>{value}%</option>)}</select></label><button className="cursor-position" aria-pressed={sourceWrapping} disabled={busy || composing || readingComposing} title={t('仅改变源码显示；关闭后可横向滚动，不插入换行')} onClick={() => { if (sourceDisplayChangeAllowed()) setSourceWrapping(wrapping => !wrapping); }}>{t('自动换行')}</button><button className="cursor-position" aria-pressed={sourceWhitespace} disabled={busy || composing || readingComposing} title={t('普通空格显示为点，Tab 显示为箭头；不修改字符，不标记换行或其他空白')} onClick={() => { if (sourceDisplayChangeAllowed()) setSourceWhitespace(visible => !visible); }}>{t('显示空白')}</button><button className="cursor-position" aria-label={t('源码光标位置')} title={t('点击跳转到行和列')} disabled={busy || composing || readingComposing || !!edit} onClick={openSourceJump}>{t('第 {0} 行 · 第 {1} 列', cursorLocation.line, cursorLocation.column)}</button>
              <span className="source-selection-summary" aria-label={t('源码选区统计')} title={t('原始源码UTF-16单位，包含标签/空白；emoji通常占2，CRLF占2。行数按非空选区实际覆盖的源码行去重，末端刚到下一行行首不计该行；不按视觉换行或阅读文字计数。')}>
                {selectionSummary.units ? t('选区 {0} UTF-16 · {1} 行', selectionSummary.units.toLocaleString(locale), selectionSummary.lines.toLocaleString(locale)) : t('未选择源码')}
                {selectionSummary.ranges > 1 && t(' · {0}/{1} 范围选中', selectionSummary.selectedRanges, selectionSummary.ranges)}
              </span><span>{t('{0} 字符 · v{1}', source.length.toLocaleString(locale), revision)}</span></div>
          </section>

          <section className="reading-pane" aria-label={t('阅读视图')}>
            <div className="pane-header"><div><span className="pane-symbol">▤</span>
              <h2 ref={readingHeading} tabIndex={-1} onBlur={() => { chapterFocus.current = null; }}>{t('阅读视图')}</h2>
              <span className="pane-meta">{t('连续滚动')}</span></div>
              <div className="reading-actions"><button disabled={!selectedNode || !synced || isCss || busy || !!edit || composing || readingComposing || modalOpen}
                onClick={locateSourceFromReading} title={t('将阅读侧已选中段落的源码起始位置居中，并聚焦源码；不修改内容或历史')}>{t('定位源码')}</button>
              <label className="reading-zoom">{t('缩放')} <select aria-label={t('阅读缩放')} value={readingZoom} onChange={event => setReadingZoom(Number(event.target.value))}>
                {[75, 90, 100, 110, 125, 150].map(value => <option key={value} value={value}>{value}%</option>)}
               </select></label></div>
            </div>
            {error && <div className="error-banner" role="alert"><strong>{previewFailure ? t('阅读预览暂不可用') : t('源码暂时无法解析')}</strong>
              {errorContext?.stage === 'stylesheet' && <p>{t('样式处理阶段')} <code>{errorContext.path}</code></p>}
              {errorContext?.stage === 'chapter' && <p>{t('章节预览阶段')} <code>{errorContext.path}</code></p>}
              <p>{diagnostic(error)}</p>
              <small>{preview ? t('下面保留上一次有效预览，阅读侧编辑与从阅读侧定位源码已停用。')
                : previewFailure ? t('原书资源与源码仍保留，可切换其他章节或备份源码。')
                : errorContext?.stage === 'chapter' ? t('请打开上述章节的代码视图修正源码。') : t('请在代码视图修正文档。')}</small>
              {isCss && errorContext?.stage === 'chapter' && <button disabled={!previewChapterCurrent || !canOpenBookSource(errorContext.path) || busy || composing || readingComposing || !!edit}
                onClick={event => openPreviewChapterSource(errorContext, event.detail === 0 ? event.currentTarget : undefined)}>{t('打开预览章节源码')}</button>}
              {syntaxDiagnostic && !isCss && <div className="source-error-location"><span>{t('源码位置：第 {0} 行 · 第 {1} 列（UTF-16）', syntaxDiagnostic.line, syntaxDiagnostic.column)}</span>
                <button disabled={!diagnosticCurrent || busy || composing || readingComposing || !!edit} onClick={locateSyntaxError}>{t('定位解析错误')}</button>
                <small>{diagnosticCurrent ? t('这是解析器报告处，问题可能出现在此前；只定位，不自动修复。') : t('诊断已过期，等待当前源码的最新诊断。')}</small></div>}
            </div>}
            {preview && preview.unsupportedSvgCount > 0 && <div className="preview-limitations" role="note" aria-label={t('预览限制')}>
              <span>{t('此预览有 {0} 处内嵌 SVG 暂不显示；原文件与导出内容仍保留。', preview.unsupportedSvgCount)}</span>
              {!synced && <small>{t('这是上一次有效预览的说明，当前源码尚未同步。')}</small>}
            </div>}
            {preview ? <ReadingPreview key={`${currentPreviewGeneration}:${isCss ? lastChapter : filename}`} html={preview.html} zoom={readingZoom} selected={selected} onSelect={id => selectNode(id)} onNavigate={navigateBook} fragment={fragment} navigationKey={navigation.key} navigationFocus={navigation.focusRequest}
              claimChapterFocus={chapterFocusCurrent ? claimChapterFocus : undefined}
              initialScroll={readingScroll} locateRequest={readingLocationCurrent} onScroll={position => {
                if (previewGeneration.current !== currentPreviewGeneration) return;
                setReadingScroll(position); readingPositions.current.set(isCss ? lastChapter : filename, position);
              }} />
              : <div className="empty-preview">{previewFailure ? t('该章节暂不预览，原源码仍保留。') : t('等待有效的 XHTML 文档…')}</div>}
            {edit ? <div className="inline-editor">
              <div className="edit-caption"><label htmlFor="paragraph-text">{t('编辑段落文字')}</label><span>{t('单次提交 · 局部修改')}</span></div>
              <textarea id="paragraph-text" ref={textarea} value={edit.text} rows={3} disabled={busy}
                aria-describedby={`reading-edit-help${readingProblem ? ' reading-edit-problem' : ''}${readingEditStale ? ' reading-edit-stale' : ''}`} aria-invalid={!!readingProblem}
                onChange={event => setEdit({ ...edit, text: event.target.value })}
                onCompositionStart={() => { readingComposingNow.current = true; setReadingComposing(true); }} onCompositionEnd={() => { readingComposingNow.current = false; setReadingComposing(false); }}
                onKeyDown={event => {
                  if (busy || readingComposing || readingComposingNow.current || event.nativeEvent.isComposing || event.defaultPrevented || event.repeat) return;
                  if (event.key === 'Escape') cancelEdit();
                  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !event.altKey && !event.shiftKey &&
                    !event.nativeEvent.getModifierState('AltGraph')) { event.preventDefault(); commitEdit(); }
                }} />
              <p id="reading-edit-help" className="reading-edit-help">{t('仅支持非空单行文字，无首尾空白、制表符或连续空格；提交时仍核对源码版本和 XML。')}</p>
              <p id="reading-edit-problem" className="reading-edit-problem" aria-live="polite">{readingProblem ? diagnostic(readingProblem) : null}</p>
              <p id="reading-edit-stale" className="reading-edit-problem" aria-live="polite">{readingEditStale && t('编辑基准已过期：源码版本已改变，这份文字不能提交。请先备份文字，再取消并重新选择段落；撤销回原文也不会重新激活旧编辑。')}</p>
              <div className="edit-actions"><span>{t('Esc 取消 · Ctrl / ⌘ + Enter 完成')}</span>
                <button disabled={busy || readingComposing} onClick={() => { if (!busy && !readingComposing && !readingComposingNow.current) downloadTextBackup(edit.text, `${filename.split('/').at(-1)}.pending.txt`); }}>{t('备份文字')}</button>
                <button disabled={busy || readingComposing} onClick={cancelEdit}>{t('取消')}</button>
                <button className="primary" disabled={busy || readingComposing || composing} onClick={commitEdit}>{t('完成编辑')}</button>
              </div>
            </div> : <div className="selection-bar">
              <div><strong>{isCss ? t('样式编辑 · 预览最近打开的章节') : selectedNode ? t('已选择 <{0}>', selectedNode.name) : t('点击段落，连接两种视图')}</strong>
                <p>{!synced ? t('等待源码与预览同步后再编辑。') : isCss ? lastChapter : selectedNode ? selectedNode.editable ? t('支持安全的纯文本编辑；周围标签和缩进保持不变。') : diagnostic(selectedNode.reason ?? '') : t('先选择内容，再直接编辑简单文字。')}</p>
              </div>
              <div className="block-actions">
                {selectedNode && canConvertBlock(selectedNode) && !isCss && <select aria-label={t('段落或标题类型')} value={selectedNode.name}
                  disabled={!synced || busy || composing || readingComposing} onChange={event => changeBlockType(event.target.value)}>
                  <option value="p">{t('段落')}</option>{[1, 2, 3, 4, 5, 6].map(level => <option key={level} value={`h${level}`}>{t('标题 {0}', level)}</option>)}
                </select>}
                 {selectedNode && !selectedNode.editable ? <button disabled={!synced || busy || composing || readingComposing || modalOpen} onClick={locateSourceFromReading}>{t('在代码中编辑')}</button>
                  : <button disabled={!synced || isCss || busy || !selectedNode?.editable} onClick={startEdit}>{t('编辑文字')}</button>}
              </div>
            </div>}
          </section>
        </ResizableSplit>
      </main>
    </div>
    {contents && <ContentsDialog key={bookFileListKey} open={contentsOpen} onClose={() => {
      restoreContentsFocus.current = true;
      setContentsOpen(false);
    }} canClose={() => !contentsComposingNow.current.size}
      report={contents} activePath={filename} disabled={busy || composing || readingComposing || !!edit}
      canLocate={dialogOpeningAllowed} onFilterComposition={updateContentsComposition} onNavigate={navigateContents} />}
    {book && <BookInfo book={book} open={bookInfoOpen} onClose={() => {
      restoreBookInfoFocus.current = true;
      setBookInfoOpen(false);
    }} />}
    {comparisonOpen && <SourceComparison pathLabel={sourceDialogPath(filename)} original={originalSource} current={source} pending={!!edit} onClose={closeComparison} />}
    {sourceRestore && <RestoreSource pathLabel={sourceDialogPath(sourceRestore.filename)} originalLength={sourceRestore.original.length} currentLength={sourceRestore.current.length}
      disabled={busy || composing || readingComposing || !!edit} onRestore={restoreCurrentSource} onClose={() => setSourceRestore(null)} />}
    {sourceReplace && <SourceReplace pathLabel={sourceDialogPath(sourceReplace.filename)} source={sourceReplace.source} initialQuery={sourceReplace.initialQuery} initialOffset={sourceReplace.initialOffset} selection={sourceReplace.selection}
      stale={!sourceReplaceCurrent} disabled={busy || composing || readingComposing || !!edit} onReplace={replaceCurrentSourceMatch}
      onLocate={locateSourceReplacement} onClose={() => setSourceReplace(null)} />}
    {sourceJump && <GoToSource pathLabel={sourceDialogPath(sourceJump.filename)} initial={sourceJump.initial} lines={sourceJump.lines}
      disabled={busy || composing || readingComposing || !!edit} onJump={jumpToSource} onClose={() => setSourceJump(null)} />}
    <DraftPanel open={draftPanelOpen} drafts={localDrafts.drafts} currentId={draftSession?.id} busy={busy} error={diagnostic(localDrafts.error) || (draftActionError ? formatDeleteError(draftActionError) : draftPanelOpen ? diagnostic(persistence.message) : '')}
      restoreError={draftRestoreError && { ...draftRestoreError, message: formatRestoreError(draftRestoreError.reason) }} onClose={dismissDraftPanel}
      onRestore={draft => void restoreDraft(draft)} onDelete={draft => void deleteDraft(draft)} onRetry={retryDraftList} />
  </div>;
}
