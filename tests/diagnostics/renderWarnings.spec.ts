import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('the opt-in probe records a controlled warning stack across reloads without recording content', async ({ page }, info) => {
  const logFile = info.config.metadata.renderWarningLog as string;
  const pageIDs: string[] = [];
  const errors: string[] = [];
  page.on('console', message => {
    if (message.text().startsWith('[epub-render-probe-page] ')) pageIDs.push(message.text().split(' ').at(-1)!);
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/?private-query=do-not-record#private-fragment');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect.poll(() => pageIDs.length).toBe(1);
  const events = async () => (await readFile(logFile, 'utf8')).trim().split('\n')
    .map(line => JSON.parse(line)).filter(entry => entry.data?.pageID === pageIDs[0]);
  await expect.poll(async () => (await events()).filter(entry => entry.event === 'epub:probe-ready').length).toBe(1);
  expect((await events()).filter(entry => entry.event === 'epub:render-warning')).toHaveLength(0);
  await page.evaluate(async pageID => {
    console.error('Unrelated controlled console error: do-not-record-unrelated');
    const clientPath = '/@vite/client';
    const { createHotContext } = await import(clientPath);
    for (const url of ['not-a-url', 'data:text/plain,do-not-record-data-url']) {
      createHotContext('/__probe_check__').send('epub:render-warning', {
        pageID, url, browserTime: new Date().toISOString(),
        privateContent: 'do-not-record-malformed-event',
      });
    }
  }, pageIDs[0]);
  await page.evaluate(() => {
    // This is a monitoring self-check, not a natural React failure.
    function emitControlledWarning() {
      console.error('Cannot update a component (`%s`) while rendering a different component (`%s`).',
        'ProbeParent', 'ProbeChild', { privateContent: 'do-not-record-book-or-draft' });
    }
    emitControlledWarning();
  });
  await expect.poll(async () => (await events()).filter(entry => entry.event === 'epub:render-warning').length).toBe(1);
  const warning = (await events()).find(entry => entry.event === 'epub:render-warning');
  expect(warning.data.components).toEqual(['ProbeParent', 'ProbeChild']);
  expect(warning.data.stack).toContain('/__epub_render_probe__.js');
  expect(warning.data.stack).toContain('emitControlledWarning');
  expect(warning.data.url).toBe('http://127.0.0.1:5176/');
  expect(await readFile(logFile, 'utf8')).not.toMatch(/private-query|private-fragment|do-not-record/);
  expect(errors.filter(message => message.includes('Cannot update a component'))).toHaveLength(1);
  expect(errors.filter(message => message.includes('do-not-record-unrelated'))).toHaveLength(1);
  await page.reload();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect.poll(() => pageIDs.length).toBe(2);
  expect(pageIDs[1]).not.toBe(pageIDs[0]);
  await expect.poll(async () => (await readFile(logFile, 'utf8')).includes(pageIDs[1])).toBe(true);
});
