import type { Page } from '@playwright/test';

export const sourceBackupProbeEnabled = process.env.EPUB_SOURCE_BACKUP_PROBE === '1';
const limit = 96;

type SourceBackupProbeRecord = { timeMs: number } & (
  { type: 'pointerdown' | 'pointerup' | 'click'; x: number; y: number; trusted: boolean;
    targetTag: string | null; button: 'backup' | 'undo' | 'redo' | 'other' | null;
    backupY: number | null; backupHeight: number | null; backupDisabled: boolean | null } |
  { type: 'blob-url-created'; bytes: number } |
  { type: 'blob-anchor-click'; userActive?: boolean } |
  { type: 'download'; blob: boolean }
);
type ProbeWindow = Window & { sourceBackupProbeRecords?: SourceBackupProbeRecord[] };
const downloads = new WeakMap<Page, SourceBackupProbeRecord[]>();

export async function installSourceBackupProbe(page: Page) {
  if (!sourceBackupProbeEnabled) return;
  const downloadRecords: SourceBackupProbeRecord[] = [];
  downloads.set(page, downloadRecords);
  page.on('download', download => {
    if (downloadRecords.length === limit) downloadRecords.shift();
    downloadRecords.push({ type: 'download', timeMs: Date.now(), blob: download.url().startsWith('blob:') });
  });

  await page.addInitScript(limit => {
    if (window !== window.parent) return;
    const records: SourceBackupProbeRecord[] = [];
    (window as ProbeWindow).sourceBackupProbeRecords = records;
    const now = Date.now.bind(Date);
    const record = (entry: SourceBackupProbeRecord) => {
      if (records.length === limit) records.shift();
      records.push(entry);
    };
    let trackGesture = false;
    for (const type of ['pointerdown', 'pointerup', 'click'] as const) {
      window.addEventListener(type, event => {
        const target = event.target instanceof Element ? event.target : null;
        const inToolbar = !!target?.closest('.history-actions');
        if (type === 'pointerdown') trackGesture = inToolbar;
        if (!inToolbar && !trackGesture) return;
        if (type === 'click') trackGesture = false;

        const backup = document.querySelector<HTMLButtonElement>('.history-actions button[title^="下载当前文件源码"]');
        const button = target?.closest('button');
        const label = button?.getAttribute('aria-label');
        const rect = backup?.getBoundingClientRect();
        let action: 'backup' | 'undo' | 'redo' | 'other' | null = button ? 'other' : null;
        if (button && button === backup) action = 'backup';
        else if (inToolbar && label === '撤销') action = 'undo';
        else if (inToolbar && label === '重做') action = 'redo';
        record({ type, timeMs: now(), x: event.clientX, y: event.clientY, trusted: event.isTrusted,
          targetTag: target?.tagName.slice(0, 24) ?? null, button: action,
          backupY: rect?.y ?? null, backupHeight: rect?.height ?? null, backupDisabled: backup?.disabled ?? null });
      }, { capture: true, passive: true });
    }

    const createObjectURL = URL.createObjectURL;
    URL.createObjectURL = function (this: typeof URL, ...args: Parameters<typeof createObjectURL>) {
      const result = Reflect.apply(createObjectURL, this, args);
      if (args[0] instanceof Blob) record({ type: 'blob-url-created', timeMs: now(), bytes: args[0].size });
      return result;
    };
    const click = HTMLAnchorElement.prototype.click;
    Object.defineProperty(HTMLAnchorElement.prototype, 'click', {
      configurable: true,
      writable: true,
      value: function (this: HTMLAnchorElement, ...args: Parameters<typeof click>) {
        if (this instanceof HTMLAnchorElement && this.hasAttribute('download') && this.getAttribute('href')?.startsWith('blob:')) {
          record({ type: 'blob-anchor-click', timeMs: now(), userActive: navigator.userActivation?.isActive });
        }
        return Reflect.apply(click, this, args);
      },
    });
  }, limit);
}

export async function readSourceBackupProbe(page: Page): Promise<SourceBackupProbeRecord[]> {
  if (!sourceBackupProbeEnabled) return [];
  const records = await page.evaluate(() => (window as ProbeWindow).sourceBackupProbeRecords ?? []);
  return [...records, ...(downloads.get(page) ?? [])].sort((left, right) => left.timeMs - right.timeMs).slice(-limit);
}
