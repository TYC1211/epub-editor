import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { SourceLocation } from '../core/sourcePosition';
import { useTranslation } from '../i18n';

interface Props {
  pathLabel: ReactNode; initial: SourceLocation; lines: number; disabled: boolean;
  onJump: (input: string) => void; onClose: () => void;
}

export default function GoToSource({ pathLabel, initial, lines, disabled, onJump, onClose }: Props) {
  const { t, locale, diagnostic } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(`${initial.line}:${initial.column}`);
  const [error, setError] = useState('');
  const [composing, setComposing] = useState(false);
  const composingNow = useRef(false);
  useEffect(() => { dialog.current?.showModal(); input.current?.focus(); input.current?.select(); }, []);
  return <dialog ref={dialog} className="draft-dialog source-jump-dialog" aria-labelledby="source-jump-title"
    onCancel={event => { if (disabled || composing || composingNow.current) event.preventDefault(); else onClose(); }} onClose={onClose}>
    <div className="draft-header"><div><h2 id="source-jump-title">{t('跳转到源码行')}</h2><p>{pathLabel}</p></div>
      <button disabled={disabled || composing} onClick={() => { if (!disabled && !composing && !composingNow.current) onClose(); }}>{t('取消跳转')}</button></div>
    <form onSubmit={event => {
      event.preventDefault();
      if (disabled || composing || composingNow.current) return;
      try { onJump(value); } catch (failure) { setError(failure instanceof Error ? failure.message : '无法定位，源码未改变。'); }
    }}>
      <label htmlFor="source-jump-input">{t('行号或行号:列号')}</label>
      <input id="source-jump-input" ref={input} type="text" value={value} maxLength={64} disabled={disabled}
        autoComplete="off" spellCheck={false} aria-describedby={error ? 'source-jump-help source-jump-error' : 'source-jump-help'} aria-invalid={!!error}
        onChange={event => { setValue(event.target.value); setError(''); }}
        onCompositionStart={() => { composingNow.current = true; setComposing(true); }} onCompositionEnd={() => { composingNow.current = false; setComposing(false); }}
        onKeyDown={event => { if (event.key === 'Enter' && (event.nativeEvent.isComposing || composing || composingNow.current)) event.preventDefault(); }} />
      <p id="source-jump-help">{t('当前共 {0} 行。行、列从 1 开始，列按 UTF-16 计数。只输入行号将定位行首。支持全角数字和冒号。仅移动光标，不修改源码。', lines.toLocaleString(locale))}</p>
      {error && <p id="source-jump-error" role="alert">{diagnostic(error)}</p>}
      <div className="source-jump-actions"><span>{t('Enter 跳转 · Esc 取消')}</span><button className="primary" disabled={disabled || composing} type="submit">{t('跳转')}</button></div>
    </form>
  </dialog>;
}
