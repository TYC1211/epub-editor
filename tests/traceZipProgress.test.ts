import { beforeAll, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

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
  const writerOptions = mode === 'slow-close' || mode === 'shared-clock' ? { fs: {
    open: fs.open, write: fs.write, writev: fs.writev,
    close(fd, callback) {
      if (mode === 'slow-close') { setTimeout(() => fs.close(fd, callback), 700); return; }
      // Keep both output files open until both processes reach close.
      const gate = process.env.EPUB_TRACE_ZIP_LOG + '.gate', deadline = performance.now() + 3000;
      fs.writeFileSync(path.join(gate, String(process.pid)), '');
      function waitForPeer() {
        if (fs.readdirSync(gate).length === 2) { fs.close(fd, callback); return; }
        if (performance.now() >= deadline) {
          fs.close(fd, error => callback(error || new Error('Timed out waiting for peer ZIP writer')));
          return;
        }
        setTimeout(waitForPeer, 10);
      }
      waitForPeer();
    },
  } } : undefined;
  const zip = new yazl.ZipFile(), seen = new Set(), out = fs.createWriteStream(output, writerOptions);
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
  // Keep the child alive past the next sampling tick to check that close stops logging.
  if (mode === 'slow-close') await new Promise(resolve => setTimeout(resolve, 350));
  const bytes = fs.readFileSync(output), archive = await require('jszip').loadAsync(bytes, { checkCRC32: true });
  const contents = {};
  for (const name of Object.keys(archive.files).sort()) contents[name] = await archive.files[name].async('string');
  if (contents['one.trace'] !== a || contents['two.trace'] !== b || contents['resources/shared'] !== shared) throw new Error('Payload changed');
  return { loadedBefore, outputBytes: bytes.length, outputHash: digest(bytes), inputBytes: a.length + b.length + shared.length,
    contents: Object.fromEntries(Object.entries(contents).map(([name, value]) => [name, digest(value)])) };
}
async function sink(fail) {
  const short = mode === 'short';
  const chunks = [], data = Buffer.alloc(16384, 65);
  let release;
  const out = new Writable({ highWaterMark: 1, write(chunk, _encoding, callback) {
    if (fail) process.nextTick(callback, new Error('controlled writer failure'));
    else if (short) {
      chunks.push(chunk);
      if (chunks.length <= 2) setTimeout(callback, 15);
      else callback();
    } else if (!release) release = callback;
    else callback();
  } });
  const zip = new yazl.ZipFile();
  const done = new Promise(resolve => { out.on('finish', () => resolve({ finished: true })); out.on('error', error => resolve({ error: error.message })); });
  zip.outputStream.pipe(out);
  // The short fixture uses a stored entry so it does not depend on zlib's worker scheduling.
  zip.addReadStream(Readable.from([data]), 'small.trace', { mtime, compress: !short });
  zip.end();
  if (!fail && !short) {
    const deadline = Date.now() + 2000;
    while (!fs.readFileSync(process.env.EPUB_TRACE_ZIP_LOG, 'utf8').includes('"phase":"progress"')) {
      if (Date.now() > deadline) throw new Error('No progress while sink is held');
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    release();
  }
  const result = await done;
  zip.outputStream.destroy();
  await new Promise(resolve => setImmediate(resolve));
  if (!short) return result;
  const bytes = Buffer.concat(chunks), archive = await require('jszip').loadAsync(bytes, { checkCRC32: true });
  if (!(await archive.file('small.trace').async('nodebuffer')).equals(data)) throw new Error('Payload changed');
  return { ...result, outputHash: digest(bytes), outputBytes: bytes.length };
}
async function retentionProof() {
  const records = fs.readFileSync(process.env.EPUB_TRACE_ZIP_LOG, 'utf8').trim().split('\n').map(line => JSON.parse(line))
    .filter(event => event.phase === 'source-preserved');
  const before = records.map(event => {
    const source = fs.statSync(event.sourcePath), kept = fs.statSync(event.preservedPath);
    if (source.ino !== kept.ino || source.dev !== kept.dev) throw new Error('Retention is not a hard link');
    return { path: event.preservedPath, hash: digest(fs.readFileSync(event.sourcePath)), sameInode: true };
  });
  fs.rmSync(dir, { recursive: true });
  const sources = [];
  for (const item of before) {
    const bytes = fs.readFileSync(item.path);
    await require('jszip').loadAsync(bytes, { checkCRC32: true });
    if (digest(bytes) !== item.hash) throw new Error('Retained input changed after source deletion');
    sources.push({ sameInode: item.sameInode, sameBytesAfterDelete: true, crcVerified: true, bytes: bytes.length });
  }
  return { originalDirectoryRemoved: !fs.existsSync(dir), sources };
}
async function retainedFailure() {
  const input = path.join(dir, 'source.zip'); await save(input, [['small.trace', 'completed input before controlled failure']]);
  const operation = await new Promise((resolve, reject) => {
    yauzl.open(input, { lazyEntries: true }, (error, reader) => {
      if (error) return reject(error);
      reader.on('error', reject);
      reader.on('entry', entry => reader.openReadStream(entry, (failure, stream) => {
        if (failure) return reject(failure);
        const zip = new yazl.ZipFile(), out = new Writable({ write(_data, _encoding, callback) { callback(new Error('controlled writer failure')); } });
        out.on('error', error => { stream.destroy(); zip.outputStream.destroy(); reader.close(); resolve({ error: error.message }); });
        zip.outputStream.pipe(out); zip.addReadStream(stream, entry.fileName, { mtime }); zip.end();
      }));
      reader.readEntry();
    });
  });
  return { operation, retention: await retentionProof() };
}
(async () => {
  let result;
  if (mode === 'retained') { result = await api(); result.retention = await retentionProof(); }
  else if (mode === 'retained-error') result = await retainedFailure();
  else if (mode === 'link-failure') {
    fs.linkSync = () => { const error = new Error('controlled cross-device link failure'); error.code = 'EXDEV'; throw error; };
    result = await api();
  } else result = mode === 'api' || mode === 'slow-close' || mode === 'shared-clock' ? await api() : await sink(mode === 'error');
  console.log(JSON.stringify(result));
})().catch(error => { console.error(error); process.exitCode = 1; });
`;
interface Event { phase: string; zipID: string | null; pid: number; inputBytes: number; outputBytes: number; observedAtEpochMs: number;
  wallElapsedMs: number; processCpuUserMicros: number; processCpuSystemMicros: number; targetPath?: string; name?: string; error?: string;
  sourcePath?: string; preservedPath?: string; code?: string; writerBytes?: number; outputEnded?: boolean; writerFinished?: boolean;
  writerNeedDrain?: boolean; writerBufferedBytes?: number;
  writerDrainWait?: { completedCount: number; completedMs: number; longestCompletedMs: number; activeMs: number | null; interruptedMs: number | null } }
interface Report { loadedBefore: boolean; outputBytes: number; outputHash: string; inputBytes: number; contents: Record<string, string> }
let baseline: Report;
function entries(log: string): Event[] { return readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line)); }
async function run(label: string, mode = 'api', log?: string, sourceDirectory?: string) {
  const dir = join(artifacts, label); mkdirSync(dir);
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_OPTIONS: '' }; delete env.EPUB_TRACE_ZIP_LOG;
  delete env.EPUB_TRACE_ZIP_SOURCES;
  if (log !== undefined) env.EPUB_TRACE_ZIP_LOG = log;
  if (sourceDirectory !== undefined) env.EPUB_TRACE_ZIP_SOURCES = sourceDirectory;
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
it('aligns overlapping ZIP timelines from separate processes in a shared log', async () => {
  const log = join(artifacts, 'shared-clock.jsonl'), labels = ['clock-first', 'clock-second'];
  mkdirSync(log + '.gate');
  const startedAt = Date.now();
  const results = await Promise.all(labels.map(label => run(label, 'shared-clock', log)));
  const finishedAt = Date.now(), events = entries(log);
  for (const { report } of results) expect(report).toEqual({ ...baseline, loadedBefore: true });
  for (const event of events) {
    expect(Number.isFinite(event.observedAtEpochMs)).toBe(true);
    expect(event.observedAtEpochMs).toBeGreaterThanOrEqual(startedAt - 5);
    expect(event.observedAtEpochMs).toBeLessThanOrEqual(finishedAt + 5);
  }
  const windows = labels.map(label => {
    const binding = events.find(e => e.phase === 'output-bind' && e.targetPath === join(artifacts, label, 'out.zip'))!;
    expect(binding).toBeDefined();
    const zip = events.filter(e => e.zipID === binding.zipID), close = zip.find(e => e.phase === 'writer-close')!;
    expect(close).toMatchObject({ inputBytes: baseline.inputBytes, outputBytes: baseline.outputBytes });
    for (const event of zip) {
      expect(event.observedAtEpochMs - binding.observedAtEpochMs).toBeCloseTo(event.wallElapsedMs - binding.wallElapsedMs, 2);
    }
    return { binding, close };
  });
  expect(new Set(windows.map(({ binding }) => binding.pid)).size).toBe(2);
  expect(Math.max(...windows.map(({ binding }) => binding.observedAtEpochMs)))
    .toBeLessThan(Math.min(...windows.map(({ close }) => close.observedAtEpochMs)));
});
it('reports periodic progress while a real writable is held and then finishes normally', async () => {
  const log = join(artifacts, 'slow.jsonl'), result = await run('slow', 'slow', log);
  expect(result.report).toEqual({ finished: true });
  const events = entries(log), progress = events.find(e => e.phase === 'progress')!;
  expect(progress).toBeDefined(); expect(progress.wallElapsedMs).toBeGreaterThanOrEqual(200);
  expect(progress.outputBytes).toBeGreaterThan(0);
  expect(progress.writerNeedDrain).toBe(true);
  expect(progress.writerBufferedBytes).toBeGreaterThan(0);
  expect(progress.writerDrainWait).toMatchObject({ completedCount: 0, interruptedMs: null });
  expect(progress.writerDrainWait?.activeMs).toBeGreaterThan(0);
  const finish = events.find(e => e.phase === 'writer-finish');
  expect(finish?.writerDrainWait?.completedCount).toBeGreaterThanOrEqual(1);
  expect(finish?.writerDrainWait?.activeMs).toBeNull();
  expect(events.findIndex(e => e.phase === 'progress')).toBeLessThan(events.findIndex(e => e.phase === 'writer-finish'));
});
it('reports a writer drain wait entirely between samples without altering ZIP bytes', async () => {
  const log = join(artifacts, 'short.jsonl');
  const plain = await run('short-plain', 'short'), observed = await run('short-observed', 'short', log);
  expect(observed.report).toEqual(plain.report);
  expect(observed.report.finished).toBe(true);
  const events = entries(log);
  expect(events.some(e => e.phase === 'progress')).toBe(false);
  const finish = events.find(e => e.phase === 'writer-finish');
  expect(finish?.outputBytes).toBe(plain.report.outputBytes);
  const wait = finish?.writerDrainWait;
  expect(wait).toMatchObject({ completedCount: 2, activeMs: null, interruptedMs: null });
  expect(wait!.longestCompletedMs).toBeGreaterThanOrEqual(10);
  expect(wait!.completedMs - wait!.longestCompletedMs).toBeGreaterThanOrEqual(10);
});
it('reports progress after a file writer finishes until the file closes', async () => {
  const log = join(artifacts, 'slow-close.jsonl'), result = await run('slow-close', 'slow-close', log);
  expect(result.report).toEqual({ ...baseline, loadedBefore: true });
  const events = entries(log), binding = events.find(e => e.phase === 'output-bind' && e.targetPath?.endsWith('/out.zip'));
  expect(binding).toBeDefined();
  const zip = events.filter(e => e.zipID === binding?.zipID);
  const finish = zip.findIndex(e => e.phase === 'writer-finish'), close = zip.findIndex(e => e.phase === 'writer-close');
  expect(finish).toBeGreaterThanOrEqual(0);
  expect(close).toBeGreaterThan(finish);
  const progress = zip.slice(finish + 1, close).find(e => e.phase === 'progress');
  expect(progress, 'progress between writer finish and close').toMatchObject({
    outputEnded: true, writerFinished: true, writerBytes: baseline.outputBytes,
    writerNeedDrain: false, writerBufferedBytes: 0,
  });
  expect(zip.slice(close + 1).some(e => e.phase === 'progress')).toBe(false);
});
it('records writer errors while preserving the original operation failure', async () => {
  const log = join(artifacts, 'error.jsonl'), observed = await run('error-observed', 'error', log), plain = await run('error-plain', 'error');
  expect(observed.report).toEqual(plain.report); expect(plain.report).toEqual({ error: 'controlled writer failure' });
  const events = entries(log);
  const error = events.find(e => e.phase === 'writer-error');
  expect(error?.error).toBe('controlled writer failure');
  expect(error?.writerDrainWait).toMatchObject({
    completedCount: 0, completedMs: 0, longestCompletedMs: 0, activeMs: null,
  });
  expect(error?.writerDrainWait?.interruptedMs).toBeGreaterThanOrEqual(0);
  expect(events.find(e => e.phase === 'writer-close')?.writerDrainWait).toEqual(error?.writerDrainWait);
});
it('leaves ZIP work intact when logging cannot start or the private API is unsupported', async () => {
  const failed = await run('bad-log', 'api', artifacts);
  expect(failed.report).toEqual(baseline); expect(failed.stderr).toContain('ZIP operation continues');
  const log = join(artifacts, 'unsupported.jsonl');
  const unsupported = String.raw`const Module = require('node:module'), load = Module._load;
    Module._load = function(id, ...args) { return id === 'playwright-core/lib/utilsBundle' ? {} : Reflect.apply(load, this, [id, ...args]); };
    require(process.argv[1]); Module._load = load; console.log('command-continues');`;
  const result = await exec(process.execPath, ['-e', unsupported, observer], { env: { ...process.env, NODE_OPTIONS: '', EPUB_TRACE_ZIP_LOG: log, EPUB_TRACE_ZIP_SOURCES: '' } });
  expect(result.stdout.trim()).toBe('command-continues'); expect(entries(log).some(e => e.phase === 'unsupported')).toBe(true);
});
it('retains complete input ZIP hard links after successful or failed output work and source-directory removal', async () => {
  for (const [label, mode, expectedSources] of [['keep-success', 'retained', 2], ['keep-failure', 'retained-error', 1]] as const) {
    const log = join(artifacts, label + '.jsonl'), kept = join(artifacts, label + '-sources');
    const result = await run(label, mode, log, kept);
    if (mode === 'retained') expect(result.report.outputHash).toBe(baseline.outputHash);
    else expect(result.report.operation).toEqual({ error: 'controlled writer failure' });
    expect(result.report.retention.originalDirectoryRemoved).toBe(true);
    expect(result.report.retention.sources).toHaveLength(expectedSources);
    for (const source of result.report.retention.sources) expect(source).toMatchObject({ sameInode: true, sameBytesAfterDelete: true, crcVerified: true });
    const preserved = entries(log).filter(event => event.phase === 'source-preserved');
    expect(preserved).toHaveLength(expectedSources);
    for (const source of preserved) expect(basename(source.preservedPath!)).toMatch(/^\d+-source-\d+\.zip$/);
    expect(entries(log).filter(event => event.phase === 'source-preserve-error')).toHaveLength(0);
  }
});
it('records retention directory and hard-link failures without copying inputs or changing ZIP results', async () => {
  const blocked = join(artifacts, 'blocked-sources'); writeFileSync(blocked, 'keep existing file');
  const relative = join('test-results', basename(artifacts), 'relative-sources'), crossDevice = join(artifacts, 'cross-device-sources');
  for (const [label, sourceDirectory, mode] of [['keep-relative', relative, 'api'], ['keep-blocked', blocked, 'api'], ['keep-exdev', crossDevice, 'link-failure']] as const) {
    const log = join(artifacts, label + '.jsonl'), result = await run(label, mode, log, sourceDirectory);
    expect(result.report).toEqual({ ...baseline, loadedBefore: true });
    const events = entries(log); expect(events.some(event => event.phase === 'source-preserve-error')).toBe(true);
    expect(events.filter(event => event.phase === 'source-preserved')).toHaveLength(0);
    if (mode === 'link-failure') expect(events.filter(event => event.phase === 'source-preserve-error').every(event => event.code === 'EXDEV')).toBe(true);
  }
  expect(readFileSync(blocked, 'utf8')).toBe('keep existing file');
  expect(existsSync(relative)).toBe(false); expect(readdirSync(crossDevice)).toEqual([]);
});
it('does not activate source retention without a usable opt-in log', async () => {
  const alone = join(artifacts, 'sources-without-log'), broken = join(artifacts, 'sources-with-broken-log');
  expect((await run('keep-alone', 'api', undefined, alone)).report).toEqual(baseline);
  expect((await run('keep-log-error', 'api', artifacts, broken)).report).toEqual(baseline);
  expect(existsSync(alone)).toBe(false); expect(existsSync(broken)).toBe(false);
});
