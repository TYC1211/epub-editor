import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { DraftSummary } from '../core/drafts';
import { useTranslation } from '../i18n';

interface Props {
  open: boolean;
  drafts: DraftSummary[];
  currentId?: string;
  busy: boolean;
  error: string;
  restoreError?: { draftId: string; message: string; context: string } | null;
  onClose: () => void;
  onRestore: (draft: DraftSummary) => void;
  onDelete: (draft: DraftSummary) => void;
  onRetry: () => void;
}

const formatBytes = (value: number) => `${(value / 1024 / 1024).toFixed(1)} MiB`;
interface StorageSession { permissionVersion: number; requesting: boolean }
interface FocusedDraftRow { id: string; index: number; button: HTMLButtonElement; wasBusy: boolean }

export default function DraftPanel({ open, drafts, currentId, busy, error, restoreError, onClose, onRestore, onDelete, onRetry }: Props) {
  const { t, locale, diagnostic } = useTranslation();
  const missingRestoreError = restoreError && !drafts.some(draft => draft.id === restoreError.draftId)
    ? `${diagnostic(restoreError.context)} ${diagnostic(restoreError.message)}` : '';
  const listError = error ? diagnostic(error) : missingRestoreError;
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const restoreButtons = useRef(new Map<string, HTMLButtonElement>());
  const focusedRow = useRef<FocusedDraftRow | null>(null);
  const storageSession = useRef<StorageSession | null>(null);
  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null);
  const [storageLoading, setStorageLoading] = useState(false);
  const [persistent, setPersistent] = useState<boolean | null>(null);
  const [capacityMessage, setCapacityMessage] = useState('');
  const [persistenceMessage, setPersistenceMessage] = useState('');
  const [requesting, setRequesting] = useState(false);
  useLayoutEffect(() => {
    const session = open ? { permissionVersion: 0, requesting: false } : null;
    storageSession.current = session;
    setStorage(null); setStorageLoading(open); setPersistent(null);
    setCapacityMessage(''); setPersistenceMessage(''); setRequesting(false);
    // Invalidate promises at the commit boundary, before the next opening's reads.
    return () => { storageSession.current = null; };
  }, [open]);
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open && dialog.current?.open) dialog.current?.close();
  }, [open]);
  useLayoutEffect(() => {
    if (!open) { focusedRow.current = null; return; }
    const row = focusedRow.current;
    if (!row) return;
    const index = drafts.findIndex(draft => draft.id === row.id);
    if (index >= 0) row.index = index;
    if (busy) { row.wasBusy = true; return; }
    if (!dialog.current?.open || (index >= 0 && !row.wasBusy)) return;
    row.wasBusy = false;
    if (index < 0) focusedRow.current = null;
    // Disabling or removing a focused button can leave focus on the dialog or body.
    // If focus has already moved to another control, leave it there.
    const document = dialog.current.ownerDocument;
    if (document.activeElement !== document.body && document.activeElement !== dialog.current) return;
    if (index >= 0) { row.button.focus(); return; }
    const adjacent = drafts[Math.min(row.index, drafts.length - 1)];
    const target = adjacent ? restoreButtons.current.get(adjacent.id) : closeButton.current;
    target?.focus();
  }, [open, busy, drafts]);
  useEffect(() => {
    const session = storageSession.current;
    if (!open || !session) return;
    let cancelled = false;
    const current = () => !cancelled && storageSession.current === session;
    const manager = navigator.storage;
    const permissionVersion = session.permissionVersion;
    setStorage(null); setCapacityMessage('');
    setStorageLoading(typeof manager?.estimate === 'function');
    (async () => {
      try {
        if (typeof manager?.estimate !== 'function') return;
        const { usage, quota } = await manager.estimate();
        if (typeof usage !== 'number' || typeof quota !== 'number' || !Number.isFinite(usage) || !Number.isFinite(quota) || usage < 0 || quota < 0) {
          throw new Error('Invalid storage estimate');
        }
        if (current()) setStorage({ usage, quota });
      } catch { if (current()) setCapacityMessage('无法估算容量；草稿保存仍以实际数据库写入结果为准。'); }
      finally { if (current()) setStorageLoading(false); }
    })();
    // Capacity and permission reads are independent; failure of either must not
    // discard the other. A user request supersedes older persisted() snapshots.
    if (!session.requesting && typeof manager?.persisted === 'function') void (async () => {
      const permissionCurrent = () => current() && session.permissionVersion === permissionVersion;
      try {
        const allowed = await manager.persisted();
        if (typeof allowed !== 'boolean') throw new Error('Invalid persistence status');
        if (permissionCurrent()) { setPersistent(allowed); setPersistenceMessage(''); }
      } catch {
        if (permissionCurrent()) { setPersistent(null); setPersistenceMessage('无法读取持久存储状态；仍建议导出独立备份。'); }
      }
    })();
    return () => { cancelled = true; };
  }, [open, drafts]);

  async function requestPersistence() {
    const session = storageSession.current;
    const manager = navigator.storage;
    if (!open || !session || session.requesting || busy || typeof manager?.persist !== 'function') return;
    session.requesting = true; session.permissionVersion++;
    setRequesting(true); setPersistenceMessage('正在申请持久存储…');
    try {
      const allowed = await manager.persist();
      if (typeof allowed !== 'boolean') throw new Error('Invalid persistence result');
      if (storageSession.current !== session) return;
      setPersistent(allowed);
      setPersistenceMessage(allowed ? '浏览器已允许持久存储；仍建议导出独立备份。' : '浏览器未允许持久存储，草稿仍可保存，请定期导出备份。');
    } catch { if (storageSession.current === session) setPersistenceMessage('申请持久存储失败；请定期导出文件。'); }
    finally { if (storageSession.current === session) { session.requesting = false; setRequesting(false); } }
  }

  return <dialog ref={dialog} className="draft-dialog" aria-labelledby="draft-title"
    onFocusCapture={event => { if (event.target !== event.currentTarget) focusedRow.current = null; }}
    onCancel={event => { if (busy) event.preventDefault(); }}
    onClose={event => {
      // close() queues a native event. Parent-driven closes need no second update,
      // and an old event must not close a dialog that has already reopened.
      if (open && !event.currentTarget.open) onClose();
    }}>
    <div className="draft-header"><div><h2 id="draft-title">{t('本地草稿')}</h2><p>{t('仅保存在当前浏览器，不上传，也不等于已导出文件。')}</p></div>
      <button ref={closeButton} disabled={busy} onClick={() => { if (!busy) dialog.current?.close(); }}>{t('关闭草稿')}</button></div>
    {listError && <div className="draft-alert" role="alert">{listError}<button disabled={busy} onClick={onRetry}>{t('重试读取')}</button></div>}
    <div className="draft-list">
      {!drafts.length && !listError && <p className="draft-empty">{t('还没有草稿。打开文件或修改示例后会自动保存。')}</p>}
      {drafts.map((draft, index) => <article key={draft.id} className="draft-row" data-draft-id={draft.id}
        onFocus={event => {
          if (event.target instanceof HTMLButtonElement) focusedRow.current = { id: draft.id, index, button: event.target, wasBusy: false };
        }}>
        <div className="draft-info"><h3>{draft.title} {draft.id === currentId && <span>{t('当前')}</span>}</h3>
          <p>{draft.filename} · {draft.kind.toUpperCase()} · {t('{0} 个文件已修改', draft.changedFiles)}{draft.hasPending && t(' · 含未提交文字')}</p>
          {draft.hasPending && <p className={draft.pendingStale ? 'storage-warning' : undefined}>{t(draft.pendingStale === undefined
            ? '文字基准状态未记录；恢复后核对，不代表可以提交。'
            : draft.pendingStale ? '文字基准已过期；恢复后仍需先备份，再取消重新选段。'
              : '文字基准与已存源码版本一致；恢复后仍需通过格式和 XML 校验。')}</p>}
          <time dateTime={new Date(draft.updatedAt).toISOString()}>{new Date(draft.updatedAt).toLocaleString(locale)} · v{draft.version} · {draft.originId.split(':').at(-1)?.slice(0, 8)}</time>
          {restoreError?.draftId === draft.id && <div className="draft-alert" role="alert" aria-label={diagnostic(restoreError.context)}>{diagnostic(restoreError.message)}</div>}</div>
        <div className="draft-row-actions"><button ref={button => {
          if (button) restoreButtons.current.set(draft.id, button);
          else restoreButtons.current.delete(draft.id);
        }} disabled={busy} onClick={() => onRestore(draft)}>{t(restoreError?.draftId === draft.id ? '重试恢复' : '恢复草稿')}</button>
          <button className="danger-button" disabled={busy} onClick={() => onDelete(draft)}>{t('删除草稿')}</button></div>
      </article>)}
    </div>
    <div className="storage-info">
      <p>{storage ? t('本源站点已使用 {0} / 估算配额 {1}', formatBytes(storage.usage), formatBytes(storage.quota)) : t(storageLoading ? '正在读取容量估算…' : '浏览器未提供有效容量估算。')}{persistent === true && t(' · 已允许持久存储')}</p>
      {storage && storage.quota > 0 && storage.usage / storage.quota >= .8 && <p className="storage-warning" role="alert">{t('本地存储接近配额上限，请导出并清理不需要的草稿。')}</p>}
      <div><small aria-live="polite">{[capacityMessage, persistenceMessage].filter(Boolean).map(diagnostic).join(' ') || t('清理网站数据、隐私模式或浏览器回收存储可能删除草稿，导出文件才是独立备份。')}</small>
        {/* Keep keyboard focus during the request; requestPersistence guards against repeated activation. */}
        <button disabled={typeof navigator.storage?.persist !== 'function' || busy} aria-disabled={requesting} aria-busy={requesting} onClick={() => void requestPersistence()}>{t('申请持久存储')}</button></div>
    </div>
  </dialog>;
}
