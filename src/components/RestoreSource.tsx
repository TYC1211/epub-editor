import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from '../i18n';

interface Props {
  pathLabel: ReactNode; originalLength: number; currentLength: number; disabled: boolean;
  onRestore: () => void; onClose: () => void;
}

export default function RestoreSource({ pathLabel, originalLength, currentLength, disabled, onRestore, onClose }: Props) {
  const { t, locale, diagnostic } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState('');
  useEffect(() => { dialog.current?.showModal(); cancel.current?.focus(); }, []);
  return <dialog ref={dialog} className="draft-dialog restore-source-dialog" aria-labelledby="restore-source-title"
    aria-describedby="restore-source-help" onCancel={event => { if (disabled) event.preventDefault(); else onClose(); }} onClose={onClose}>
    <div className="draft-header"><div><h2 id="restore-source-title">{t('恢复当前文件原文')}</h2><p>{pathLabel}</p></div></div>
    <div className="restore-source-body"><p id="restore-source-help">{t('将当前文件全部源码替换为导入时的原文（示例以载入时为准），包括原始换行和空白。其他文件、原始书籍和资源不会改变。')}</p>
      <p>{t('当前 {0} 个 UTF-16 字符 → 原文 {1} 个 UTF-16 字符', currentLength.toLocaleString(locale), originalLength.toLocaleString(locale))}</p>
      <p>{t('确认后光标回到文件开头；本次恢复可一次撤销，也会按现有规则自动保存到本机草稿。需要独立备份时，请先取消并下载源码。')}</p>
      {error && <p className="restore-source-error" role="alert">{diagnostic(error)}</p>}
      <div className="restore-source-actions"><button ref={cancel} disabled={disabled} onClick={onClose}>{t('取消恢复')}</button>
        <button disabled={disabled} onClick={() => {
          try { onRestore(); } catch (failure) { setError(failure instanceof Error ? failure.message : '无法恢复，源码未改变。'); }
        }}>{t('确认恢复此文件')}</button></div>
    </div>
  </dialog>;
}
