import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Plugin } from 'vite';

// Importing the client first preserves Vite's console forwarding. This module is
// injected before the original App entry, only by the explicit diagnostic config.
const probe = String.raw`
import { createHotContext } from '/@vite/client';
if (window === window.parent) {
  const pageID = crypto.randomUUID();
  const hot = createHotContext('/__epub_render_probe__');
  const context = () => ({ pageID, url: location.origin + location.pathname,
    browserTime: new Date().toISOString(), userAgent: navigator.userAgent.slice(0, 512) });
  const send = (event, data) => {
    try { hot.send(event, data); }
    catch { console.warn('[epub-render-probe] Unable to send diagnostic event.'); }
  };
  const originalError = console.error;
  console.error = (...args) => {
    const warning = typeof args[0] === 'string' && args[0].includes('Cannot update a component');
    let stack;
    if (warning) {
      try {
        const limit = Object.getOwnPropertyDescriptor(Error, 'stackTraceLimit');
        const expand = limit?.writable && Number.isFinite(limit.value) && limit.value > 0 && limit.value < 40;
        if (expand) Error.stackTraceLimit = 40;
        try { stack = new Error('epub-render-warning-stack').stack; }
        finally { if (expand) Error.stackTraceLimit = limit.value; }
      } catch {
        // A custom stack formatter must not interrupt console forwarding.
      }
    }
    Reflect.apply(originalError, console, args);
    if (warning) send('epub:render-warning', { ...context(),
      components: args.slice(1, 3).filter(value => typeof value === 'string' && /^[\w.$-]{1,100}$/.test(value)),
      stack: typeof stack === 'string' ? stack.slice(0, 16384) : '' });
  };
  console.info('[epub-render-probe-page]', pageID);
  send('epub:probe-ready', context());
}
`;

export function renderWarningProbe(logFile: string): Plugin {
  const append = (event: string, data: unknown) => appendFileSync(logFile,
    JSON.stringify({ receivedAt: new Date().toISOString(), event, data }) + '\n', 'utf8');
  return {
    name: 'epub-render-warning-probe',
    apply: 'serve',
    resolveId(id) { if (id === '/__epub_render_probe__.js') return '\0epub-render-probe'; },
    load(id) { if (id === '\0epub-render-probe') return probe; },
    configureServer(server) {
      mkdirSync(dirname(logFile), { recursive: true });
      append('epub:session-start', { logFile });
      server.config.logger.info(`Render warning diagnostics: ${logFile}`);
      let writeFailed = false;
      const record = (event: string, data: unknown) => {
        if (!data || typeof data !== 'object') return;
        const value = data as Record<string, unknown>;
        if (typeof value.pageID !== 'string' || !/^[a-f0-9-]{36}$/.test(value.pageID) ||
          typeof value.url !== 'string' || value.url.length > 2048 ||
          typeof value.browserTime !== 'string' || value.browserTime.length > 64 ||
          typeof value.userAgent !== 'string') return;
        let url: URL;
        try { url = new URL(value.url); } catch { return; }
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
        const entry = { pageID: value.pageID, url: url.origin + url.pathname,
          browserTime: value.browserTime, userAgent: value.userAgent.slice(0, 512) };
        const warning = event === 'epub:render-warning' ? {
          components: Array.isArray(value.components) ? value.components.slice(0, 2)
            .filter(component => typeof component === 'string' && /^[\w.$-]{1,100}$/.test(component)) : [],
          stack: typeof value.stack === 'string' ? value.stack.slice(0, 16384) : '',
        } : {};
        try { append(event, { ...entry, ...warning }); }
        catch {
          if (!writeFailed) server.config.logger.error(`Unable to write render diagnostics: ${logFile}`);
          writeFailed = true;
        }
      };
      server.ws.on('epub:render-warning', data => record('epub:render-warning', data));
      server.ws.on('epub:probe-ready', data => record('epub:probe-ready', data));
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const scripts = [...html.matchAll(/<script\b[^>]*>/gi)];
        const source = (tag: string) => /\bsrc\s*=\s*(["'])(.*?)\1/i.exec(tag)?.[2]?.split(/[?#]/)[0];
        const clients = scripts.filter(match => source(match[0])?.endsWith('/@vite/client'));
        const apps = scripts.filter(match => source(match[0])?.endsWith('/src/main.tsx'));
        if (clients.length !== 1 || apps.length !== 1 || clients[0].index! >= apps[0].index!) {
          throw new Error('Render diagnostics require one Vite client before the original /src/main.tsx entry.');
        }
        const index = apps[0].index!;
        return html.slice(0, index) + '<script type="module" src="/__epub_render_probe__.js" data-epub-render-probe></script>\n' + html.slice(index);
      },
    },
  };
}
