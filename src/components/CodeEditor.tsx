import { useEffect, useRef, type RefObject } from 'react';
import { basicSetup } from 'codemirror';
import { Compartment, EditorState, Transaction } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { isolateHistory } from '@codemirror/commands';
import { xml } from '@codemirror/lang-xml';
import { css } from '@codemirror/lang-css';

// Stable compartments let a restored EditorState retain history but replace callbacks.
const callbackConfig = new Compartment();
const readOnlyConfig = new Compartment();

export interface EditorHandle {
  view: EditorView;
  locate: (from: number, to: number) => void;
  patch: (change: { from: number; to: number; insert: string }) => void;
  patchMany: (changes: { from: number; to: number; insert: string }[]) => void;
}

interface Props {
  initialSource: string;
  initialState?: EditorState;
  initialSelection?: { anchor: number; head: number };
  language?: 'xml' | 'css';
  disabled?: boolean;
  onState?: (state: EditorState) => void;
  handle: RefObject<EditorHandle | null>;
  onChange: (source: string) => void;
  onCursor: (offset: number) => void;
  onComposition: (composing: boolean) => void;
}

export default function CodeEditor(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const callbacks = useRef(props);
  callbacks.current = props;
  useEffect(() => {
    const listeners = [
      EditorView.updateListener.of(update => {
        callbacks.current.onState?.(update.state);
        if (update.docChanged) callbacks.current.onChange(update.state.doc.toString());
        if (update.selectionSet && !update.transactions.some(t => t.annotation(Transaction.userEvent) === 'select.preview')) {
          callbacks.current.onCursor(update.state.selection.main.head);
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
          basicSetup, props.language === 'css' ? css() : xml(), EditorView.lineWrapping,
          readOnlyConfig.of(EditorState.readOnly.of(!!props.disabled)),
          callbackConfig.of(listeners),
          EditorState.lineSeparator.of('\n'),
          EditorView.contentAttributes.of({ 'aria-label': props.language === 'css' ? 'CSS 源码' : 'XHTML 源码', spellcheck: 'false' }),
          EditorView.theme({
            '&': { height: '100%', fontSize: '13px' },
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
    props.handle.current = {
      view,
      locate: (from, to) => {
        view.dispatch({ selection: { anchor: from, head: to }, scrollIntoView: true,
          annotations: Transaction.userEvent.of('select.preview') });
      },
      patch: change => {
        view.dispatch({ changes: change,
          selection: { anchor: change.from, head: change.from + change.insert.length },
          scrollIntoView: true,
          annotations: [Transaction.userEvent.of('input.preview'), isolateHistory.of('full')] });
      },
      patchMany: changes => {
        if (!changes.length) return;
        view.dispatch({ changes, selection: { anchor: changes[0].from, head: changes[0].from + changes[0].insert.length },
          scrollIntoView: true, annotations: [Transaction.userEvent.of('input.preview'), isolateHistory.of('full')] });
      },
    };
    return () => { props.handle.current = null; view.destroy(); };
    // The editor owns document and history; parent renders must not recreate it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    props.handle.current?.view.dispatch({ effects: readOnlyConfig.reconfigure(EditorState.readOnly.of(!!props.disabled)) });
  }, [props.disabled]);
  return <div className="code-editor" ref={host} />;
}
