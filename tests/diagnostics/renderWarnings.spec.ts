import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { captureRenderProbePageIDs } from '../browser/renderWarnings';

test('the opt-in probe records a controlled warning stack across reloads without recording content', async ({ page, browserName }, info) => {
  const logFile = info.config.metadata.renderWarningLog as string;
  const isChromium = browserName === 'chromium';
  const pageIDs: string[] = [];
  const errors: string[] = [];
  page.on('console', message => {
    if (message.text().startsWith('[epub-render-probe-page] ')) pageIDs.push(message.text().split(' ').at(-1)!);
    if (message.type() === 'error') errors.push(message.text());
  });
  if (isChromium) {
    await page.addInitScript(() => {
      const originalError = console.error;
      console.error = (...args: unknown[]) => {
        if (args[1] === 'ProbeParent' && args[2] === 'ProbeChild') {
          window.dispatchEvent(new CustomEvent('probe:controlled-warning-forwarded', { detail: Error.stackTraceLimit }));
        }
        Reflect.apply(originalError, console, args);
      };
    });
  }
  await page.goto('/?private-query=do-not-record#private-fragment');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect.poll(() => pageIDs.length).toBe(1);
  const userAgent = await page.evaluate(() => navigator.userAgent.slice(0, 512));
  const allEvents = async () => (await readFile(logFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
  const events = async () => (await allEvents()).filter(entry => entry.data?.pageID === pageIDs[0]);
  await expect.poll(async () => (await events()).filter(entry => entry.event === 'epub:probe-ready').length).toBe(1);
  expect((await events()).find(entry => entry.event === 'epub:probe-ready').data.userAgent).toBe(userAgent);
  expect((await events()).filter(entry => entry.event === 'epub:render-warning')).toHaveLength(0);
  await page.evaluate(async pageID => {
    console.error('Unrelated controlled console error: do-not-record-unrelated');
    const clientPath = '/@vite/client';
    const { createHotContext } = await import(clientPath);
    for (const url of ['not-a-url', 'data:text/plain,do-not-record-data-url']) {
      createHotContext('/__probe_check__').send('epub:render-warning', {
        pageID, url, browserTime: new Date().toISOString(),
        userAgent: navigator.userAgent.slice(0, 512),
        privateContent: 'do-not-record-malformed-event',
      });
    }
  }, pageIDs[0]);
  const limits = await page.evaluate(isChromium => {
    // This is a monitoring self-check, not a natural React failure.
    function emitControlledWarning() {
      console.error('Cannot update a component (`%s`) while rendering a different component (`%s`).',
        'ProbeParent', 'ProbeChild', { privateContent: 'do-not-record-book-or-draft' });
    }
    function descendToWarning(depth: number) {
      if (depth === 0) emitControlledWarning();
      else descendToWarning(depth - 1);
    }
    function startControlledWarning() {
      descendToWarning(14);
    }
    if (!isChromium) {
      startControlledWarning();
      return;
    }
    const previousLimit = Error.stackTraceLimit;
    let forwardedLimit: number | undefined;
    const recordForwardedLimit = (event: Event) => {
      forwardedLimit = (event as CustomEvent<number>).detail;
    };
    window.addEventListener('probe:controlled-warning-forwarded', recordForwardedLimit);
    try {
      Error.stackTraceLimit = 10;
      startControlledWarning();
      return { forwardedLimit, restoredLimit: Error.stackTraceLimit };
    } finally {
      Error.stackTraceLimit = previousLimit;
      window.removeEventListener('probe:controlled-warning-forwarded', recordForwardedLimit);
    }
  }, isChromium);
  await expect.poll(async () => (await events()).filter(entry => entry.event === 'epub:render-warning').length).toBe(1);
  const warning = (await events()).find(entry => entry.event === 'epub:render-warning');
  expect(warning.data.components).toEqual(['ProbeParent', 'ProbeChild']);
  expect(warning.data.userAgent).toBe(userAgent);
  expect(warning.data.stack).toContain('/__epub_render_probe__.js');
  expect(warning.data.stack).toContain('emitControlledWarning');
  if (isChromium) {
    expect(warning.data.stack).toContain('startControlledWarning');
    expect(limits).toEqual({ forwardedLimit: 10, restoredLimit: 10 });
  }
  expect(warning.data.url).toBe('http://127.0.0.1:5176/');
  expect(await readFile(logFile, 'utf8')).not.toMatch(/private-query|private-fragment|do-not-record/);
  expect(errors.filter(message => message.includes('Cannot update a component'))).toHaveLength(1);
  expect(errors.filter(message => message.includes('do-not-record-unrelated'))).toHaveLength(1);
  const { boundaryID, emptyID } = await page.evaluate(async () => {
    // These are controlled field-validation messages, not natural warnings.
    const pageID = crypto.randomUUID(), clientPath = '/@vite/client';
    const { createHotContext } = await import(clientPath);
    const hot = createHotContext('/__probe_agent_check__');
    const context = { pageID, url: location.origin + location.pathname, browserTime: new Date().toISOString(),
      privateContent: 'do-not-record-agent-payload' };
    hot.send('epub:probe-ready', context);
    hot.send('epub:probe-ready', { ...context, userAgent: { privateContent: 'do-not-record-agent-object' } });
    hot.send('epub:probe-ready', { ...context, userAgent: 'U'.repeat(512) + 'do-not-record-agent-tail' });
    const emptyID = crypto.randomUUID();
    hot.send('epub:probe-ready', { ...context, pageID: emptyID, userAgent: '' });
    return { boundaryID: pageID, emptyID };
  });
  const boundaryEvents = async () => (await allEvents()).filter(entry => entry.data?.pageID === boundaryID);
  await expect.poll(async () => (await boundaryEvents()).length).toBe(1);
  expect((await boundaryEvents())[0].data.userAgent).toBe('U'.repeat(512));
  await expect.poll(async () => (await allEvents()).filter(entry => entry.data?.pageID === emptyID).length).toBe(1);
  expect((await allEvents()).find(entry => entry.data?.pageID === emptyID).data.userAgent).toBe('');
  expect(await readFile(logFile, 'utf8')).not.toMatch(/private-query|private-fragment|do-not-record/);
  await page.reload();
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect.poll(() => pageIDs.length).toBe(2);
  expect(pageIDs[1]).not.toBe(pageIDs[0]);
  await expect.poll(async () => (await readFile(logFile, 'utf8')).includes(pageIDs[1])).toBe(true);
  const reloaded = (await allEvents()).find(entry => entry.event === 'epub:probe-ready' && entry.data?.pageID === pageIDs[1]);
  expect(reloaded.data.userAgent).toBe(userAgent);
});

test('the opt-in probe links a controlled React render-phase update to its setter and page', async ({ page }, info) => {
  const logFile = info.config.metadata.renderWarningLog as string;
  const components = ['ProbeRenderWarningApp', 'ProbeRenderWarningPreview'];
  const marker = '[epub-render-probe-page] ';
  const pageIDs: string[] = [];
  const warnings: string[] = [];
  captureRenderProbePageIDs(page);
  page.on('console', message => {
    const text = message.text();
    if (message.type() === 'info' && text.startsWith(marker)) pageIDs.push(text.slice(marker.length));
    if (message.type() === 'error' && text.includes('Cannot update a component') && components.every(name => text.includes(name))) warnings.push(text);
  });

  await page.goto('/');
  await expect(page.getByText('预览已同步', { exact: true })).toBeVisible();
  await expect.poll(() => pageIDs.length).toBe(1);
  const [pageID] = pageIDs;
  const events = async () => (await readFile(logFile, 'utf8')).split('\n').slice(0, -1)
    .map(line => JSON.parse(line)).filter(entry => entry.data?.pageID === pageID);
  await expect.poll(async () => (await events()).filter(entry => entry.event === 'epub:probe-ready').length).toBe(1);
  if (process.env.EPUB_RENDER_PROBE_PAGE_IDS === '1') {
    expect(info.annotations.filter(entry => entry.type === 'epub-render-probe-page')).toEqual([
      { type: 'epub-render-probe-page', description: pageID },
    ]);
  }

  await page.evaluate(async () => {
    const fixturePath = '/tests/diagnostics/fixtures/renderPhaseUpdate.ts';
    const { mountRenderPhaseUpdate } = await import(fixturePath);
    const container = document.createElement('div');
    container.hidden = true;
    document.body.append(container);
    mountRenderPhaseUpdate(container);
  });
  await expect(page.locator('[data-controlled-render-warning]')).toHaveText('1');
  await expect.poll(() => warnings.length).toBe(1);
  const fixtureWarnings = async () => (await events()).filter(entry => entry.event === 'epub:render-warning' &&
    entry.data.components?.includes(components[1]));
  await expect.poll(async () => (await fixtureWarnings()).length).toBe(1);
  const [warning] = await fixtureWarnings();
  expect(warning.data.components).toEqual(components);
  expect(warning.data.stack).toContain('/__epub_render_probe__.js');
  expect(warning.data.stack).toMatch(/scheduleUpdateOnFiber|dispatchSetStateInternal/);
  expect(warning.data.stack).toContain('requestProbeParentUpdate');
  expect(warning.data.stack).toContain('/tests/diagnostics/fixtures/renderPhaseUpdate.ts');
});
