import { useEffect, useRef, useState } from 'react';
import type { DraftSummary } from '../core/drafts';

interface Props {
  open: boolean;
  drafts: DraftSummary[];
  currentId?: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onRestore: (draft: DraftSummary) => void;
  onDelete: (draft: DraftSummary) => void;
  onRetry: () => void;
}

const formatBytes = (value: number) => `${(value / 1024 / 1024).toFixed(1)} MiB`;

export default function DraftPanel({ open, drafts, currentId, busy, error, onClose, onRestore, onDelete, onRetry }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [storage, setStorage] = useState<{ usage: number; quota: number; persistent: boolean } | null>(null);
  const [storageMessage, setStorageMessage] = useState('');
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open && dialog.current?.open) dialog.current?.close();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      try {
        if (!navigator.storage?.estimate) return;
        const estimate = await navigator.storage.estimate();
        const persistent = await navigator.storage.persisted?.() ?? false;
        if (!cancelled && Number.isFinite(estimate.usage) && Number.isFinite(estimate.quota)) {
          setStorage({ usage: estimate.usage!, quota: estimate.quota!, persistent });
        }
      } catch { if (!cancelled) setStorageMessage('无法估算容量；草稿保存仍以实际数据库写入结果为准。'); }
    })();
    return () => { cancelled = true; };
  }, [open, drafts]);

  async function requestPersistence() {
    try {
      const allowed = await navigator.storage?.persist?.() ?? false;
      setStorage(previous => previous ? { ...previous, persistent: allowed } : previous);
      setStorageMessage(allowed ? '浏览器已允许持久存储；仍建议导出独立备份。' : '浏览器未允许持久存储，草稿仍可保存，请定期导出备份。');
    } catch { setStorageMessage('申请持久存储失败；请定期导出文件。'); }
  }

  return <dialog ref={dialog} className="draft-dialog" aria-labelledby="draft-title"
    onCancel={event => { if (busy) event.preventDefault(); }}
    onClose={event => {
      // close() queues a native event. Parent-driven closes need no second update,
      // and an old event must not close a dialog that has already reopened.
      if (open && !event.currentTarget.open) onClose();
    }}>
    <div className="draft-header"><div><h2 id="draft-title">本地草稿</h2><p>仅保存在当前浏览器，不上传，也不等于已导出文件。</p></div>
      <button disabled={busy} onClick={() => { if (!busy) onClose(); }}>关闭草稿</button></div>
    {error && <div className="draft-alert" role="alert">{error}<button disabled={busy} onClick={onRetry}>重试读取</button></div>}
    <div className="draft-list">
      {!drafts.length && !error && <p className="draft-empty">还没有草稿。打开文件或修改示例后会自动保存。</p>}
      {drafts.map(draft => <article key={draft.id} className="draft-row" data-draft-id={draft.id}>
        <div className="draft-info"><h3>{draft.title} {draft.id === currentId && <span>当前</span>}</h3>
          <p>{draft.filename} · {draft.kind.toUpperCase()} · {draft.changedFiles} 个文件已修改{draft.hasPending && ' · 含未提交文字'}</p>
          {draft.hasPending && <p className={draft.pendingStale ? 'storage-warning' : undefined}>{draft.pendingStale === undefined
            ? '文字基准状态未记录；恢复后核对，不代表可以提交。'
            : draft.pendingStale ? '文字基准已过期；恢复后仍需先备份，再取消重新选段。'
              : '文字基准与已存源码版本一致；恢复后仍需通过格式和 XML 校验。'}</p>}
          <time dateTime={new Date(draft.updatedAt).toISOString()}>{new Date(draft.updatedAt).toLocaleString('zh-CN')} · v{draft.version} · {draft.originId.split(':').at(-1)?.slice(0, 8)}</time></div>
        <div className="draft-row-actions"><button disabled={busy} onClick={() => onRestore(draft)}>恢复草稿</button>
          <button className="danger-button" disabled={busy} onClick={() => onDelete(draft)}>删除草稿</button></div>
      </article>)}
    </div>
    <div className="storage-info">
      <p>{storage ? `本源站点已使用 ${formatBytes(storage.usage)} / 估算配额 ${formatBytes(storage.quota)}${storage.persistent ? ' · 已允许持久存储' : ''}` : '浏览器未提供容量估算。'}</p>
      {storage && storage.quota > 0 && storage.usage / storage.quota >= .8 && <p className="storage-warning" role="alert">本地存储接近配额上限，请导出并清理不需要的草稿。</p>}
      <div><small>{storageMessage || '清理网站数据、隐私模式或浏览器回收存储可能删除草稿，导出文件才是独立备份。'}</small>
        <button disabled={!navigator.storage?.persist || busy} onClick={() => void requestPersistence()}>申请持久存储</button></div>
    </div>
  </dialog>;
}
