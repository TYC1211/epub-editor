import { test, type Page } from '@playwright/test';

const probePageMarker = /^\[epub-render-probe-page\] ([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/;

export function captureRenderProbePageIDs(page: Page): void {
  if (process.env.EPUB_RENDER_PROBE_PAGE_IDS !== '1') return;
  const { annotations } = test.info();
  const type = 'epub-render-probe-page';
  page.on('console', message => {
    if (message.type() !== 'info') return;
    const pageID = probePageMarker.exec(message.text())?.[1];
    if (!pageID || annotations.some(entry => entry.type === type && entry.description === pageID)) return;
    // The result keeps this mapping even when Playwright discards a passing trace.
    annotations.push({ type, description: pageID });
  });
}

export async function captureRenderWarnings(page: Page): Promise<string[]> {
  captureRenderProbePageIDs(page);
  const warnings: string[] = [];
  page.on('console', message => {
    if (/Cannot update a component|preview-render-stack/.test(message.text())) warnings.push(message.text());
  });
  await page.addInitScript(() => {
    const original = console.error;
    console.error = (...args: unknown[]) => {
      original(...args);
      if (args.some(arg => typeof arg === 'string' && arg.includes('Cannot update a component'))) {
        // Firefox's Error.stack can omit the message; emit the marker separately.
        original('preview-render-stack', new Error('preview-render-stack').stack);
      }
    };
  });
  return warnings;
}
