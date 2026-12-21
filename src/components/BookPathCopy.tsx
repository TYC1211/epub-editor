import { useLayoutEffect, useRef, useState } from 'react';
import { copyBookPath, type BookPathCopyResult } from '../core/bookPathCopy';
import { useTranslation } from '../i18n';

interface Props { path: string; disabled: boolean; isPaused?: () => boolean }
type Phase = 'idle' | 'pending' | BookPathCopyResult;
const messages: Record<Phase, string> = { idle: '', pending: '正在请求复制实际路径…', copied: '已复制实际路径（不是显示转义或链接）。',
  unavailable: '浏览器未提供剪贴板写入，请手动复制实际路径。', failed: '未能确认复制成功，请检查浏览器权限或手动复制实际路径。', empty: '当前书内路径不可用。' };

export default function BookPathCopy({ path, disabled, isPaused }: Props) {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<Phase>('idle');
  const generation = useRef(0), pending = useRef(false);
  useLayoutEffect(() => {
    generation.current++; pending.current = false; setPhase('idle');
    return () => { generation.current++; pending.current = false; };
  }, [path, disabled]);
  async function copy() {
    if (disabled || !path || pending.current || isPaused?.()) return;
    const request = generation.current;
    pending.current = true; setPhase('pending');
    let result: BookPathCopyResult;
    try { result = await copyBookPath(path, navigator.clipboard); }
    catch { result = 'unavailable'; }
    // Do not publish old success/failure into a new file, blocked interval or
    // project. This does not cancel the browser's underlying clipboard write.
    if (generation.current !== request) return;
    pending.current = false; setPhase(result);
  }
  return <div className="book-path-copy">
    <button type="button" aria-label={t('复制当前书内实际路径')} disabled={disabled || !path} aria-disabled={phase === 'pending' || undefined} onClick={copy}
      title={t('仅明确点击时复制实际书内路径，保留不可见字符；不是显示转义、URL或操作系统文件路径')}>{t('复制实际路径')}</button>
    <p role="status" aria-busy={phase === 'pending'}>{t(messages[phase])}</p>
  </div>;
}
