import { useEffect, useReducer, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { draftErrorMessage, draftRepository, sameSnapshot,
  type DraftOrigin, type DraftSnapshot, type DraftSummary } from '../core/drafts';

export interface DraftSession {
  id: string;
  activation: string;
  origin: DraftOrigin;
  version: number;
  saved?: DraftSnapshot;
}
interface Writer {
  session: DraftSession;
  latest: DraftSnapshot;
  saved?: DraftSnapshot;
  version: number;
  updatedAt: number | null;
  error: unknown;
  inFlight: Promise<boolean> | null;
  suspended: boolean;
}

export function useDraftPersistence(session: DraftSession | null, snapshot: DraftSnapshot, paused: boolean, isPausedNow?: () => boolean) {
  const [, redraw] = useReducer(count => count + 1, 0);
  const mounted = useRef(true);
  const writer = useRef<Writer | null>(null);
  const pausedRef = useRef({ paused, isPausedNow });
  pausedRef.current = { paused, isPausedNow };
  // Native visibility events can follow compositionstart before React commits
  // its paused state. Check the live input state at the actual write boundary.
  const pausedNow = () => pausedRef.current.paused || !!pausedRef.current.isPausedNow?.();
  if (writer.current?.session.activation !== session?.activation) {
    writer.current = session ? { session, latest: snapshot, saved: session.saved, version: session.version,
      updatedAt: null, error: null, inFlight: null, suspended: false } : null;
  }
  if (writer.current) writer.current.latest = snapshot;

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const notify = (current: Writer) => { if (mounted.current && writer.current === current) redraw(); };

  async function flush(retry = false): Promise<boolean> {
    const current = writer.current;
    if (!current) return true;
    if (pausedNow() || current.suspended) return false;
    if (current.error && !retry) return false;
    if (retry) current.error = null;
    while (writer.current === current) {
      if (current.inFlight) {
        if (!await current.inFlight) return false;
        continue;
      }
      if (sameSnapshot(current.saved, current.latest)) { notify(current); return true; }
      if (pausedNow() || current.suspended) return false;
      const saving = current.latest;
      current.inFlight = (async () => {
        try {
          const record = await draftRepository.save(current.session.id, current.session.origin, saving, current.version);
          current.version = record.version; current.updatedAt = record.updatedAt; current.saved = saving; current.error = null;
          return true;
        } catch (error) { current.error = error; return false; }
        finally { current.inFlight = null; notify(current); }
      })();
      notify(current);
      if (!await current.inFlight) return false;
    }
    return false;
  }

  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => {
    const current = writer.current;
    if (!current || current.suspended || paused || current.error || sameSnapshot(current.saved, snapshot)) return;
    const timer = window.setTimeout(() => { void flushRef.current(); }, 600);
    return () => window.clearTimeout(timer);
  }, [session?.activation, snapshot, paused]);
  useEffect(() => {
    const saveWhenHidden = () => { if (document.visibilityState === 'hidden') void flushRef.current(); };
    document.addEventListener('visibilitychange', saveWhenHidden);
    return () => document.removeEventListener('visibilitychange', saveWhenHidden);
  }, []);

  const current = writer.current;
  const status = !current ? 'idle' : current.error ?
    (current.error as { name?: string }).name === 'DraftConflictError' ? 'conflict' : 'failed' :
    current.inFlight ? 'saving' : sameSnapshot(current.saved, snapshot) ? 'saved' : 'pending';
  return { status, message: current?.error ? draftErrorMessage(current.error) : '',
    updatedAt: current?.updatedAt, version: current?.version ?? 0,
    flush: () => flushRef.current(), retry: () => { if (writer.current) writer.current.suspended = false; return flushRef.current(true); },
    getVersion: () => writer.current?.version ?? 0,
    suspend: async () => { const current = writer.current; if (current) { current.suspended = true; if (current.inFlight) await current.inFlight; } },
    resume: () => { if (writer.current) writer.current.suspended = false; void flushRef.current(); },
  };
}

export function useDraftList() {
  const [drafts, setDrafts] = useState<DraftSummary[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const subscription = liveQuery(() => draftRepository.list()).subscribe({
      next: records => { setDrafts(records); setReady(true); setError(''); },
      error: failure => { setError(draftErrorMessage(failure)); setReady(true); },
    });
    return () => subscription.unsubscribe();
  }, [attempt]);
  return { drafts, ready, error, retry: () => setAttempt(value => value + 1) };
}
