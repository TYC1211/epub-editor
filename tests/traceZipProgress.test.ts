import { beforeAll, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const exec = promisify(execFile), observer = resolve('scripts/trace-zip-progress.cjs');
mkdirSync('test-results', { recursive: true });
const artifacts = mkdtempSync(resolve('test-results/trace-zip-progress-selfcheck-'));

// This exercises current yauzl/yazl APIs, not Playwright's private merge function.
const program = String.raw`
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { Readable, Writable } = require('node:stream');
const loadedBefore = Object.keys(require.cache).some(p => p.endsWith('/playwright-core/lib/utilsBundle.js'));
const { yauzl, yazl } = require('playwright-core/lib/utilsBundle');
const mode = process.argv[1], dir = process.argv[2], mtime = new Date('2000-01-01T00:00:00Z');
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
async function save(file, entries) {
  const zip = new yazl.ZipFile(), out = fs.createWriteStream(file);
  const done = new Promise((resolve, reject) => { out.on('close', resolve); out.on('error', reject); zip.on('error', reject); });
  zip.outputStream.pipe(out);
  for (const [name, data] of entries) zip.addBuffer(Buffer.from(data), name, { mtime });
  zip.end(); await done;
}
async function api() {
  const a = 'a'.repeat(8192), b = 'b'.repeat(4096), shared = 'first shared';
  const first = path.join(dir, 'one.zip'), second = path.join(dir, 'two.zip'), output = path.join(dir, 'out.zip');
  await save(first, [['one.trace', a], ['resources/shared', shared]]);
  await save(second, [['two.trace', b], ['resources/shared', 'later duplicate']]);
  const zip = new yazl.ZipFile(), seen = new Set(), out = fs.createWriteStream(output);
  const done = new Promise((resolve, reject) => { out.on('close', resolve); out.on('error', reject); zip.on('error', reject); });
  zip.outputStream.pipe(out);
  for (const input of [first, second]) await new Promise((resolve, reject) => {
    yauzl.open(input, { lazyEntries: true }, (error, reader) => {
      if (error) return reject(error);
      reader.on('error', reject); reader.on('end', resolve);
      reader.on('entry', entry => {
        if (seen.has(entry.fileName)) { reader.readEntry(); return; }
        seen.add(entry.fileName);
        reader.openReadStream(entry, (failure, stream) => {
          if (failure) return reject(failure);
          stream.on('error', reject); zip.addReadStream(stream, entry.fileName, { mtime }); reader.readEntry();
        });
      });
      reader.readEntry();
    });
  });
  zip.end(); await done;
  const bytes = fs.readFileSync(output), archive = await require('jszip').loadAsync(bytes, { checkCRC32: true });
  const contents = {};
  for (const name of Object.keys(archive.files).sort()) contents[name] = await archive.files[name].async('string');
  if (contents['one.trace'] !== a || contents['two.trace'] !== b || contents['resources/shared'] !== shared) throw new Error('Payload changed');
  return { loadedBefore, outputBytes: bytes.length, outputHash: digest(bytes), inputBytes: a.length + b.length + shared.length,
    contents: Object.fromEntries(Object.entries(contents).map(([name, value]) => [name, digest(value)])) };
}
async function sink(fail) {
  let release;
  const out = new Writable({ highWaterMark: 1, write(_data, _encoding, callback) {
    if (fail) callback(new Error('controlled writer failure'));
    else if (!release) release = callback;
    else callback();
  } });
  const zip = new yazl.ZipFile();
  const done = new Promise(resolve => { out.on('finish', () => resolve({ finished: true })); out.on('error', error => resolve({ error: error.message })); });
  zip.outputStream.pipe(out); zip.addReadStream(Readable.from([Buffer.alloc(16384, 65)]), 'small.trace', { mtime }); zip.end();
  if (!fail) {
    const deadline = Date.now() + 2000;
    while (!fs.readFileSync(process.env.EPUB_TRACE_ZIP_LOG, 'utf8').includes('"phase":"progress"')) {
      if (Date.now() > deadline) throw new Error('No progress while sink is held');
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    release();
  }
  const result = await done; zip.outputStream.destroy();
  await new Promise(resolve => setImmediate(resolve)); return result;
}
(async () => { console.log(JSON.stringify(mode === 'api' ? await api() : await sink(mode === 'error'))); })().catch(error => { console.error(error); process.exitCode = 1; });
`;
interface Event { phase: string; zipID: string | null; pid: number; inputBytes: number; outputBytes: number;
  wallElapsedMs: number; processCpuUserMicros: number; processCpuSystemMicros: number; targetPath?: string; name?: string; error?: string }
interface Report { loadedBefore: boolean; outputBytes: number; outputHash: string; inputBytes: number; contents: Record<string, string> }
let baseline: Report;
function entries(log: string): Event[] { return readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line)); }
async function run(label: string, mode = 'api', log?: string) {
  const dir = join(artifacts, label); mkdirSync(dir);
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_OPTIONS: '' }; delete env.EPUB_TRACE_ZIP_LOG;
  if (log !== undefined) env.EPUB_TRACE_ZIP_LOG = log;
  const result = await exec(process.execPath, ['--require', observer, '-e', program, mode, dir], { cwd: process.cwd(), env });
  return { report: JSON.parse(result.stdout.trim()), stderr: result.stderr };
}
beforeAll(async () => {
  console.info('Trace ZIP API selfcheck artifacts:', artifacts);
  baseline = (await run('baseline')).report;
});
it('does not load the private bundle without an absolute opt-in log path', async () => {
  expect(baseline.loadedBefore).toBe(false);
  const relative = await run('relative', 'api', 'relative-progress.jsonl');
  expect(relative.report).toEqual(baseline);
  expect(relative.stderr).toContain('must be an absolute path');
});
it('observes two current ZIP reader inputs without changing payload, CRC or final bytes', async () => {
  const log = join(artifacts, 'api.jsonl'), result = await run('observed', 'api', log);
  expect(result.report).toEqual({ ...baseline, loadedBefore: true });
  const events = entries(log), binding = events.find(e => e.phase === 'output-bind' && e.targetPath?.endsWith('/out.zip'))!;
  expect(binding).toBeDefined();
  const zip = events.filter(e => e.zipID === binding.zipID), end = zip.find(e => e.phase === 'writer-close')!;
  expect(zip.filter(e => e.phase === 'entry-queued')).toHaveLength(3);
  expect(zip.filter(e => e.phase === 'entry-end')).toHaveLength(3);
  expect(end.inputBytes).toBe(baseline.inputBytes); expect(end.outputBytes).toBe(baseline.outputBytes);
  expect(events.filter(e => e.phase === 'source-ready')).toHaveLength(2);
  for (const event of events) {
    expect(event.wallElapsedMs).toBeGreaterThanOrEqual(0);
    expect(event.processCpuUserMicros).toBeGreaterThanOrEqual(0); expect(event.processCpuSystemMicros).toBeGreaterThanOrEqual(0);
  }
});
it('reports periodic progress while a real writable is held and then finishes normally', async () => {
  const log = join(artifacts, 'slow.jsonl'), result = await run('slow', 'slow', log);
  expect(result.report).toEqual({ finished: true });
  const events = entries(log), progress = events.find(e => e.phase === 'progress')!;
  expect(progress).toBeDefined(); expect(progress.wallElapsedMs).toBeGreaterThanOrEqual(200);
  expect(progress.outputBytes).toBeGreaterThan(0);
  expect(events.findIndex(e => e.phase === 'progress')).toBeLessThan(events.findIndex(e => e.phase === 'writer-finish'));
});
it('records writer errors while preserving the original operation failure', async () => {
  const log = join(artifacts, 'error.jsonl'), observed = await run('error-observed', 'error', log), plain = await run('error-plain', 'error');
  expect(observed.report).toEqual(plain.report); expect(plain.report).toEqual({ error: 'controlled writer failure' });
  expect(entries(log).find(e => e.phase === 'writer-error')?.error).toBe('controlled writer failure');
});
it('leaves ZIP work intact when logging cannot start or the private API is unsupported', async () => {
  const failed = await run('bad-log', 'api', artifacts);
  expect(failed.report).toEqual(baseline); expect(failed.stderr).toContain('ZIP operation continues');
  const log = join(artifacts, 'unsupported.jsonl');
  const unsupported = String.raw`const Module = require('node:module'), load = Module._load;
    Module._load = function(id, ...args) { return id === 'playwright-core/lib/utilsBundle' ? {} : Reflect.apply(load, this, [id, ...args]); };
    require(process.argv[1]); Module._load = load; console.log('command-continues');`;
  const result = await exec(process.execPath, ['-e', unsupported, observer], { env: { ...process.env, NODE_OPTIONS: '', EPUB_TRACE_ZIP_LOG: log } });
  expect(result.stdout.trim()).toBe('command-continues'); expect(entries(log).some(e => e.phase === 'unsupported')).toBe(true);
});
