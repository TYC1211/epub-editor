import type { Page } from '@playwright/test';

export async function captureRenderWarnings(page: Page): Promise<string[]> {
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
