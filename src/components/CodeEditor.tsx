import { useEffect, useRef, type RefObject } from 'react';
import { basicSetup } from 'codemirror';
import { Compartment, EditorSelection, EditorState, StateEffect, Transaction } from '@codemirror/state';
import { EditorView, highlightWhitespace } from '@codemirror/view';
import { isolateHistory } from '@codemirror/commands';
import { foldedRanges, unfoldEffect } from '@codemirror/language';
import { xml } from '@codemirror/lang-xml';
import { css } from '@codemirror/lang-css';
import { sourceOffsetTarget, sourceTarget, type SourceLocation } from '../core/sourcePosition';
import { sourceUnfoldTransaction } from '../core/sourceFolds';
import { sourceLineSelectionTransaction } from '../core/sourceLineSelection';
import { useTranslation } from '../i18n';

// Stable compartments let a restored EditorState retain history but replace callbacks.
const callbackConfig = new Compartment();
const readOnlyConfig = new Compartment();
const wrappingConfig = new Compartment();
const whitespaceConfig = new Compartment();
const fontConfig = new Compartment();
const contentLabelConfig = new Compartment();
const sourceLabel = (label: string) => EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: 'false' });
const sourceFont = (zoom = 100) => EditorView.theme({ '&': { fontSize: `${13 * zoom / 100}px` } });

function visibleSelectionHead(view: EditorView) {
  const { scrollDOM, state } = view;
  if (!scrollDOM.clientWidth || !scrollDOM.clientHeight) return;
  const { main } = state.selection;
  const side = main.assoc || (main.head > main.anchor ? -1 : 1);
  const caret = view.coordsAtPos(main.head, side);
  if (!caret) return;
  const pane = scrollDOM.getBoundingClientRect();
  const left = view.dom.querySelector('.cm-gutters')?.getBoundingClientRect().right ?? pane.left;
  if (caret.left >= left && caret.right <= pane.left + scrollDOM.clientWidth &&
      caret.bottom > pane.top && caret.top < pane.top + scrollDOM.clientHeight) {
    return EditorSelection.cursor(main.head, side);
  }
}

export interface EditorHandle {
  view: EditorView;
  locate: (from: number, to: number) => void;
  gotoLine: (input: string) => SourceLocation;
  gotoOffset: (offset: number, to?: number) => SourceLocation;
  replaceSource: (source: string) => void;
  patch: (change: { from: number; to: number; insert: string }, selection?: { anchor: number; head?: number }) => void;
  patchMany: (changes: { from: number; to: number; insert: string }[]) => void;
  unfoldSource: () => boolean;
  selectSourceLine: () => boolean;
}

interface Props {
  initialSource: string;
  initialState?: EditorState;
  initialSelection?: { anchor: number; head: number };
  language?: 'xml' | 'css';
  disabled?: boolean;
  lineWrapping?: boolean;
  showWhitespace?: boolean;
  fontZoom?: number;
  focusRequest?: { trigger: HTMLButtonElement; allowRemovedTrigger?: boolean };
  onState?: (state: EditorState) => void;
  handle: RefObject<EditorHandle | null>;
  onChange: (source: string) => void;
  onCursor: (offset: number, docChanged: boolean) => void;
  onComposition: (composing: boolean) => void;
}

export default function CodeEditor(props: Props) {
  const { t } = useTranslation();
  const label = t(props.language === 'css' ? 'CSS 源码' : 'XHTML 源码');
  const host = useRef<HTMLDivElement>(null);
  const callbacks = useRef(props);
  const { lineWrapping, fontZoom } = props;
  const lastLayout = useRef({ lineWrapping, fontZoom });
  callbacks.current = props;
  useEffect(() => {
    const listeners = [
      EditorView.updateListener.of(update => {
        callbacks.current.onState?.(update.state);
        if (update.docChanged) callbacks.current.onChange(update.state.doc.toString());
        if (update.selectionSet && !update.transactions.some(t => t.annotation(Transaction.userEvent) === 'select.preview')) {
          callbacks.current.onCursor(update.state.selection.main.head, update.docChanged);
        }
      }),
      EditorView.domEventHandlers({
        compositionstart: () => { callbacks.current.onComposition(true); return false; },
        compositionend: () => { callbacks.current.onComposition(false); return false; },
      }),
    ];
    const view = new EditorView({
      parent: host.current!,
      state: props.initialState ?? EditorState.create({
        doc: props.initialSource,
        selection: props.initialSelection,
        extensions: [
          basicSetup, props.language === 'css' ? css() : xml(),
          wrappingConfig.of(props.lineWrapping === false ? [] : EditorView.lineWrapping),
          whitespaceConfig.of(props.showWhitespace ? highlightWhitespace() : []),
          fontConfig.of(sourceFont(props.fontZoom)),
          readOnlyConfig.of(EditorState.readOnly.of(!!props.disabled)),
          callbackConfig.of(listeners),
          EditorState.lineSeparator.of('\n'),
          contentLabelConfig.of(sourceLabel(label)),
          EditorView.theme({
            '&': { height: '100%' },
            '.cm-scroller': { overflow: 'auto', fontFamily: '"SFMono-Regular", Consolas, monospace', lineHeight: '1.85' },
            '.cm-content': { padding: '22px 0' },
            '.cm-line': { padding: '0 20px 0 12px' },
            '.cm-gutters': { background: '#f8f9f7', color: '#a2aaa5', borderRight: '1px solid #edf0eb' },
            '.cm-activeLine': { backgroundColor: '#eaf2ec77' },
            '.cm-activeLineGutter': { backgroundColor: '#eaf2ec' },
            '&.cm-focused': { outline: 'none' },
          }),
        ],
      }),
    });
    view.dispatch({ effects: callbackConfig.reconfigure(listeners) });
    const revealLocation = (anchor: number, head: number) => {
      const effects = [EditorView.scrollIntoView(anchor, { y: 'center' })];
      // CodeMirror reveals folds containing the selection head, but can leave
      // folded text inside a located range hidden when its head is outside.
      const from = Math.min(anchor, head), to = Math.max(anchor, head);
      if (from < to) foldedRanges(view.state).between(from, to, (start, end) => {
        if (start < to && end > from) effects.push(unfoldEffect.of({ from: start, to: end }));
      });
      return effects;
    };
    const goto = (target: SourceLocation & { offset: number }, to = target.offset) => {
      view.dispatch({ selection: { anchor: target.offset, head: to }, effects: revealLocation(target.offset, to),
        annotations: [Transaction.userEvent.of('select.goto'), Transaction.addToHistory.of(false)] });
      return target;
    };
    props.handle.current = {
      view,
      locate: (from, to) => {
        view.dispatch({ selection: { anchor: from, head: to }, effects: revealLocation(from, to),
          annotations: Transaction.userEvent.of('select.preview') });
      },
      gotoLine: input => goto(sourceTarget(view.state.doc, input)),
      gotoOffset: (offset, to = offset) => goto(sourceOffsetTarget(view.state.doc, offset), sourceOffsetTarget(view.state.doc, to).offset),
      unfoldSource: () => {
        if (view.compositionStarted || view.state.readOnly) return false;
        const transaction = sourceUnfoldTransaction(view.state);
        if (!transaction) return false;
        view.dispatch(transaction); return true;
      },
      selectSourceLine: () => {
        if (view.compositionStarted || view.state.readOnly) return false;
        const transaction = sourceLineSelectionTransaction(view.state);
        if (!transaction) return false;
        view.dispatch(transaction); return true;
      },
      patch: (change, selection) => {
        view.dispatch({ changes: change,
          selection: selection ?? { anchor: change.from, head: change.from + change.insert.length },
          scrollIntoView: true,
          annotations: [Transaction.userEvent.of('input.preview'), isolateHistory.of('full')] });
        // History otherwise derives redo's cursor by mapping the pre-change selection through
        // the replacement. Record the explicit post-patch selection without another document edit.
        if (selection) view.dispatch({ selection: view.state.selection, annotations: Transaction.userEvent.of('select.patch') });
      },
      patchMany: changes => {
        if (!changes.length) return;
        view.dispatch({ changes, selection: { anchor: changes[0].from, head: changes[0].from + changes[0].insert.length },
          scrollIntoView: true, annotations: [Transaction.userEvent.of('input.preview'), isolateHistory.of('full')] });
      },
      replaceSource: source => {
        if (source === view.state.doc.toString()) return;
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: source }, selection: { anchor: 0 },
          scrollIntoView: true, annotations: [Transaction.userEvent.of('input.restore'), isolateHistory.of('full')] });
      },
    };
    return () => { props.handle.current = null; view.destroy(); };
    // The editor owns document and history; parent renders must not recreate it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const view = props.handle.current?.view;
    if (!view) return;
    const extension = sourceLabel(label);
    view.dispatch({ effects: contentLabelConfig.get(view.state)
      ? contentLabelConfig.reconfigure(extension) : StateEffect.appendConfig.of(contentLabelConfig.of(extension)) });
  }, [label, props.handle]);
  useEffect(() => {
    props.handle.current?.view.dispatch({ effects: readOnlyConfig.reconfigure(EditorState.readOnly.of(!!props.disabled)) });
  }, [props.disabled]);
  useEffect(() => {
    const view = props.handle.current?.view;
    if (!view) return;
    const previous = lastLayout.current;
    lastLayout.current = { lineWrapping, fontZoom };
    const effects = [wrappingConfig.reconfigure(lineWrapping === false ? [] : EditorView.lineWrapping),
      fontConfig.reconfigure(sourceFont(fontZoom))];
    // Anchor visible carets through reflow. A caret already off-screen should not interrupt manual scrolling.
    if (previous.lineWrapping !== lineWrapping || previous.fontZoom !== fontZoom) {
      const cursor = visibleSelectionHead(view);
      if (cursor) effects.push(EditorView.scrollIntoView(cursor));
    }
    // Reconfigure restored file states too, while retaining document, selection and history.
    view.dispatch({ effects });
  }, [props.handle, lineWrapping, fontZoom]);
  useEffect(() => {
    props.handle.current?.view.dispatch({ effects: whitespaceConfig.reconfigure(props.showWhitespace ? highlightWhitespace() : []) });
  }, [props.showWhitespace]);
  useEffect(() => {
    const request = props.focusRequest;
    if (!request) return;
    const frame = requestAnimationFrame(() => {
      const view = props.handle.current?.view;
      // Error actions disappear when opening their source; do not take focus from another control.
      const removedTrigger = request.allowRemovedTrigger && !request.trigger.isConnected && document.activeElement === document.body;
      if ((document.activeElement === request.trigger || removedTrigger) && view?.contentDOM.getClientRects().length &&
        !view.state.readOnly && !view.compositionStarted) view.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [props.focusRequest, props.handle]);
  return <div className="code-editor" ref={host} />;
}
