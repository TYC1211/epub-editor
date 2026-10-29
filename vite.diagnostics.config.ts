import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import base from './vite.config';
import { renderWarningProbe } from './scripts/render-warning-probe';

const logFile = process.env.EPUB_RENDER_DIAGNOSTICS_LOG ??
  `local-evidence/render-warnings/${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID()}.jsonl`;

export default { ...base, plugins: [...(base.plugins ?? []), renderWarningProbe(resolve(logFile))] };
