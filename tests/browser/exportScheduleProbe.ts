import type { Page } from '@playwright/test';

// Opt-in diagnosis only. Observe the existing polyfill's queue; never replace
// setImmediate, yield differently, inspect source, or change a test deadline.
export const exportScheduleProbeEnabled = process.env.EPUB_EXPORT_SCHEDULE_PROBE === '1';

export async function installExportScheduleProbe(page: Page) {
  if (!exportScheduleProbeEnabled) return;
  await page.addInitScript(() => {
    const waiting = new Map<string, number>();
    const thresholds = [0.1, 1, 2, 5, 10, 20, 50, 100, 1000, Infinity];
    let active = false, started = 0, sent = 0, delivered = 0, sum = 0, max = 0, pendingMax = 0, histogram = thresholds.map(() => 0);
    const original = window.postMessage;
    window.postMessage = function (this: Window, ...args: unknown[]) {
      if (active && this === window && typeof args[0] === 'string' && args[0].startsWith('setImmediate$')) {
        waiting.set(args[0], performance.now()); sent++; pendingMax = Math.max(pendingMax, waiting.size);
      }
      return Reflect.apply(original, this, args);
    } as typeof window.postMessage;
    window.addEventListener('message', event => {
      if (!active || event.source !== window || typeof event.data !== 'string') return;
      const time = waiting.get(event.data); if (time === undefined) return;
      waiting.delete(event.data); delivered++;
      const duration = performance.now() - time; sum += duration; max = Math.max(max, duration);
      histogram[thresholds.findIndex(threshold => duration <= threshold)]++;
    });
    (window as unknown as { exportScheduleProbe: { start: () => void; read: () => unknown } }).exportScheduleProbe = {
      start: () => { active = true; started = performance.now(); sent = delivered = sum = max = pendingMax = 0; waiting.clear(); histogram = thresholds.map(() => 0); },
      read: () => ({ durationMs: performance.now() - started, sent, delivered, pending: waiting.size, pendingMax,
        waitingSumMs: sum, waitingMaxMs: max, binsMs: thresholds.map(value => Number.isFinite(value) ? value : 'Infinity'), histogram }),
    };
  });
}

export async function startExportScheduleProbe(page: Page) {
  if (exportScheduleProbeEnabled) await page.evaluate(() => (window as unknown as { exportScheduleProbe: { start: () => void } }).exportScheduleProbe.start());
}

export async function readExportScheduleProbe(page: Page) {
  return page.evaluate(() => (window as unknown as { exportScheduleProbe: { read: () => unknown } }).exportScheduleProbe.read());
}
