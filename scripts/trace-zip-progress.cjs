'use strict';

// Explicit preload only. In particular, ordinary runs do not load utilsBundle.
if (process.env.EPUB_TRACE_ZIP_LOG) install(process.env.EPUB_TRACE_ZIP_LOG);

function install(logFile) {
  const { isAbsolute } = require('node:path');
  if (!isAbsolute(logFile)) {
    try { process.stderr.write('[epub-trace-zip] EPUB_TRACE_ZIP_LOG must be an absolute path; observation disabled.\n'); } catch {}
    return;
  }
  const fs = require('node:fs'), { appendFileSync } = fs;
  const started = performance.now(), cpu = process.cpuUsage();
  let usable = true, nextZip = 0, nextSource = 0;
  function record(phase, state, details = {}) {
    if (!usable) return;
    try {
      const used = process.cpuUsage(state ? state.cpu : cpu);
      const now = performance.now();
      appendFileSync(logFile, JSON.stringify({ pid: process.pid, zipID: state ? state.id : null, phase,
        observedAtEpochMs: Number((performance.timeOrigin + now).toFixed(3)),
        wallElapsedMs: Number((now - (state ? state.started : started)).toFixed(3)),
        processCpuUserMicros: used.user, processCpuSystemMicros: used.system,
        inputBytes: state ? state.inputBytes : 0, outputBytes: state ? state.outputBytes : 0,
        queuedEntries: state ? state.queued : 0,
        activeEntryCount: state ? state.active.size : 0,
        activeEntries: state ? [...state.active.values()].slice(0, 8).map(e => ({ entryID: e.id, name: e.name, inputBytes: e.bytes })) : [],
        ...details }) + '\n');
    } catch {
      usable = false;
      try { process.stderr.write('[epub-trace-zip] Cannot write progress log; ZIP operation continues without logging.\n'); } catch {}
    }
  }
  record('observer-start', null, { nodeVersion: process.version, cpuScope: 'whole-process', inputMetric: 'bytes-emitted-by-addReadStream-inputs' });
  if (!usable) return;
  let bundle;
  try { bundle = require('playwright-core/lib/utilsBundle'); }
  catch (error) { record('unsupported', null, { reason: String(error.message).slice(0, 512) }); return; }
  const { yazl, yauzl } = bundle || {};
  const ZipFile = yazl && yazl.ZipFile, open = yauzl && yauzl.open;
  const canSubstitute = (object, key) => {
    const descriptor = Object.getOwnPropertyDescriptor(object, key);
    return !descriptor || descriptor.configurable || ('value' in descriptor ? descriptor.writable : typeof descriptor.get === 'function');
  };
  if (typeof ZipFile !== 'function' || typeof ZipFile.prototype?.addReadStream !== 'function' ||
      typeof open !== 'function' || !canSubstitute(bundle, 'yazl') || !canSubstitute(bundle, 'yauzl') ||
      !canSubstitute(yazl, 'ZipFile') || !canSubstitute(yauzl, 'open')) {
    record('unsupported', null, { reason: 'Expected observable yauzl.open and yazl.ZipFile.addReadStream APIs.' });
    return;
  }
  const sources = new WeakMap();
  const errorText = error => String(error && error.message || error).slice(0, 512);
  const name = value => typeof value === 'string' ? value.slice(0, 512) : '';
  let sourceDirectory = process.env.EPUB_TRACE_ZIP_SOURCES;
  if (sourceDirectory && !isAbsolute(sourceDirectory)) {
    record('source-preserve-error', null, { reason: 'EPUB_TRACE_ZIP_SOURCES must be an absolute directory.' });
    sourceDirectory = undefined;
  }
  function preserveSource(sourcePath, sourceID, sequence) {
    if (!usable || !sourceDirectory || typeof sourcePath !== 'string') return;
    const { join } = require('node:path');
    const preservedPath = join(sourceDirectory, `${process.pid}-source-${sequence}.zip`);
    const details = { sourceID, sourcePath: sourcePath.slice(0, 2048), preservedPath: preservedPath.slice(0, 2048) };
    let linked = false;
    try {
      const original = fs.lstatSync(sourcePath);
      if (!original.isFile()) throw new Error('Source is not a regular file.');
      fs.mkdirSync(sourceDirectory, { recursive: true, mode: 0o700 });
      fs.linkSync(sourcePath, preservedPath); linked = true;
      const kept = fs.lstatSync(preservedPath);
      if (!kept.isFile() || kept.dev !== original.dev || kept.ino !== original.ino) throw new Error('Source changed during hard-link retention.');
      record('source-preserved', null, { ...details, sourceBytes: kept.size, device: kept.dev, inode: kept.ino });
    } catch (error) {
      if (linked) { try { fs.unlinkSync(preservedPath); } catch {} }
      record('source-preserve-error', null, { ...details, error: errorText(error),
        ...(typeof error?.code === 'string' ? { code: error.code.slice(0, 64) } : {}) });
    }
  }
  // Observing emit adds no listener, starts no flow and preserves unhandled errors.
  function watch(emitter, observe) {
    const original = emitter && emitter.emit;
    if (typeof original !== 'function') return false;
    const wrapped = function(...args) {
      if (this === emitter) { try { observe(...args); } catch {} }
      return Reflect.apply(original, this, args);
    };
    try { return Reflect.set(emitter, 'emit', wrapped) && emitter.emit === wrapped; } catch { return false; }
  }
  function observeZip(zip) {
    const state = { id: `${process.pid}:${++nextZip}`, started: performance.now(), cpu: process.cpuUsage(),
      inputBytes: 0, outputBytes: 0, queued: 0, active: new Map(), nextEntry: 0, timer: null, bound: false,
      outputEnded: false, observeFileClose: false };
    const stop = () => { if (state.timer) clearInterval(state.timer); state.timer = null; };
    const output = zip.outputStream, add = zip.addReadStream, pipe = output && output.pipe;
    let drainWait;
    function endDrainWait(drained) {
      if (!drainWait) return;
      if (!drained) drainWait.stopped = true;
      if (drainWait.startedAt === null) return;
      const duration = performance.now() - drainWait.startedAt;
      drainWait.startedAt = null;
      if (drained) {
        drainWait.completedCount++;
        drainWait.completedMs += duration;
        drainWait.longestCompletedMs = Math.max(drainWait.longestCompletedMs, duration);
      } else {
        // At a terminal event, a wait without drain is only partially observed.
        drainWait.interruptedMs = duration;
      }
    }
    function drainWaitDetails() {
      if (!drainWait) return {};
      const ms = duration => Number(duration.toFixed(3));
      return { writerDrainWait: {
        completedCount: drainWait.completedCount,
        completedMs: ms(drainWait.completedMs),
        longestCompletedMs: ms(drainWait.longestCompletedMs),
        activeMs: drainWait.startedAt === null ? null : ms(performance.now() - drainWait.startedAt),
        interruptedMs: drainWait.interruptedMs === null ? null : ms(drainWait.interruptedMs),
      } };
    }
    if (typeof pipe !== 'function' || !watch(output, (event, value) => {
      if (event === 'data') state.outputBytes += Buffer.isBuffer(value) ? value.length : Buffer.byteLength(value);
      else if (event === 'pause' && drainWait && !drainWait.stopped && drainWait.startedAt === null &&
          drainWait.destination.writableNeedDrain === true) {
        // The initial resume event can fire while the writer still needs drain.
        drainWait.startedAt = performance.now();
      } else if (event === 'end') {
        state.outputEnded = true;
        endDrainWait(false);
        record('output-end', state, drainWaitDetails());
      } else if (event === 'error' || event === 'close') {
        endDrainWait(false);
        if (event === 'error' || !state.outputEnded || !state.observeFileClose) stop();
        record(`output-${event}`, state, { ...drainWaitDetails(), ...(event === 'error' ? { error: errorText(value) } : {}) });
      }
    })) { record('unsupported', state, { reason: 'ZIP output stream is not observable.' }); return; }
    record('zip-created', state);
    zip.addReadStream = function(stream, entryName, ...rest) {
      if (this !== zip) return Reflect.apply(add, this, [stream, entryName, ...rest]);
      const entry = { id: ++state.nextEntry, name: name(entryName), bytes: 0, status: 'queued' };
      const finish = (phase, error) => {
        if (entry.status === 'queued') state.queued--;
        state.active.delete(entry.id); entry.status = phase;
        record(phase, state, { entryID: entry.id, name: entry.name, entryInputBytes: entry.bytes, ...(error ? { error: errorText(error) } : {}) });
      };
      state.queued++;
      const observed = watch(stream, (event, value) => {
        if (event === 'data') {
          const bytes = Buffer.isBuffer(value) ? value.length : Buffer.byteLength(value);
          state.inputBytes += bytes; entry.bytes += bytes;
          if (entry.status === 'queued') {
            state.queued--; entry.status = 'reading'; state.active.set(entry.id, entry);
            record('entry-start', state, { entryID: entry.id, name: entry.name });
          }
        } else if (event === 'end') finish('entry-end');
        else if (event === 'error') finish('entry-error', value);
        else if (event === 'close' && (entry.status === 'queued' || entry.status === 'reading')) finish('entry-close');
      });
      if (!observed) { state.queued--; record('unsupported', state, { reason: 'Input stream is not observable.', name: entry.name }); }
      record('entry-queued', state, { entryID: entry.id, name: entry.name, ...(sources.get(stream) || {}) });
      try { return Reflect.apply(add, this, [stream, entryName, ...rest]); }
      catch (error) { if (observed) finish('entry-rejected', error); throw error; }
    };
    output.pipe = function(destination, ...rest) {
      if (this !== output) return Reflect.apply(pipe, this, [destination, ...rest]);
      try { if (!state.bound) {
        state.bound = true;
        // Playwright waits for the automatic file close, which can follow finish.
        state.observeFileClose = destination instanceof fs.WriteStream && destination.autoClose && rest[0]?.end !== false;
        const targetPath = typeof destination.path === 'string' ? destination.path.slice(0, 2048) : null;
        record('output-bind', state, { targetPath });
        const observed = watch(destination, (event, value) => {
          if (event === 'drain') endDrainWait(true);
          else if (event === 'unpipe' && value === output) endDrainWait(false);
          else if (event === 'finish' || event === 'close' || event === 'error') {
            endDrainWait(false);
            if (event !== 'finish' || !state.observeFileClose || !destination.autoClose) stop();
            record(`writer-${event}`, state, { targetPath, ...drainWaitDetails(),
              ...(event === 'error' ? { error: errorText(value) } : {}) });
          }
        });
        if (observed) {
          if (typeof destination.writableNeedDrain === 'boolean') {
            drainWait = { destination, stopped: false, startedAt: null, completedCount: 0,
              completedMs: 0, longestCompletedMs: 0, interruptedMs: null };
          }
          state.timer = setInterval(() => {
            try {
              if (!usable || destination.closed) { stop(); return; }
              const { writableNeedDrain, writableLength, writableObjectMode } = destination;
              record('progress', state, { targetPath, outputEnded: state.outputEnded, writerFinished: destination.writableFinished === true,
                ...drainWaitDetails(), ...(typeof writableNeedDrain === 'boolean' ? { writerNeedDrain: writableNeedDrain } : {}),
                ...(writableObjectMode === false && Number.isSafeInteger(writableLength) && writableLength >= 0
                  ? { writerBufferedBytes: writableLength } : {}),
                ...(typeof destination.bytesWritten === 'number' ? { writerBytes: destination.bytesWritten } : {}) });
            } catch (error) { stop(); record('unsupported', state, { reason: errorText(error) }); }
          }, 250);
          state.timer.unref();
        } else record('unsupported', state, { reason: 'Output destination is not observable.' });
      } } catch (error) { stop(); record('unsupported', state, { reason: errorText(error) }); }
      try { return Reflect.apply(pipe, this, [destination, ...rest]); }
      catch (error) { stop(); record('writer-bind-error', state, { error: errorText(error) }); throw error; }
    };
  }
  function ObservedZipFile(...args) {
    if (!new.target) return Reflect.apply(ZipFile, this, args);
    const zip = Reflect.construct(ZipFile, args, new.target);
    try { observeZip(zip); } catch (error) { record('unsupported', null, { reason: errorText(error) }); }
    return zip;
  }
  ObservedZipFile.prototype = ZipFile.prototype;
  Object.setPrototypeOf(ObservedZipFile, ZipFile);
  function observedOpen(...args) {
    const callback = args.at(-1);
    if (typeof callback !== 'function') return Reflect.apply(open, this, args);
    const sequence = ++nextSource, sourceID = `${process.pid}:source:${sequence}`;
    record('source-open', null, { sourceID, sourcePath: typeof args[0] === 'string' ? args[0].slice(0, 2048) : null });
    preserveSource(args[0], sourceID, sequence);
    args[args.length - 1] = function(error, reader, ...rest) {
      try {
        if (error) record('source-error', null, { sourceID, error: errorText(error) });
        else {
          record('source-ready', null, { sourceID, entries: reader.entryCount });
          const read = reader.openReadStream;
          if (typeof read !== 'function') record('unsupported', null, { sourceID, reason: 'Missing ZIP reader openReadStream.' });
          else reader.openReadStream = function(entry, ...readArgs) {
            const complete = readArgs.at(-1);
            if (typeof complete !== 'function') return Reflect.apply(read, this, [entry, ...readArgs]);
            readArgs[readArgs.length - 1] = function(failure, stream, ...tail) {
              try {
                if (failure) record('source-entry-error', null, { sourceID, name: name(entry.fileName), error: errorText(failure) });
                else {
                  sources.set(stream, { sourceID, sourceName: name(entry.fileName),
                    declaredCompressedBytes: entry.compressedSize, declaredUncompressedBytes: entry.uncompressedSize });
                  record('source-entry-ready', null, { sourceID, name: name(entry.fileName) });
                }
              } catch (error) { record('unsupported', null, { sourceID, reason: errorText(error) }); }
              return Reflect.apply(complete, this, [failure, stream, ...tail]);
            };
            return Reflect.apply(read, this, [entry, ...readArgs]);
          };
        }
      } catch (failure) { record('unsupported', null, { sourceID, reason: errorText(failure) }); }
      return Reflect.apply(callback, this, [error, reader, ...rest]);
    };
    return Reflect.apply(open, this, args);
  }
  try {
    // Bundled exports may be nonconfigurable getters. Proxy subsequent CJS
    // loads instead of assigning to exports or changing installed files.
    const observedYazl = new Proxy(yazl, { get: (target, key, receiver) => key === 'ZipFile' ? ObservedZipFile : Reflect.get(target, key, receiver) });
    const observedYauzl = new Proxy(yauzl, { get: (target, key, receiver) => key === 'open' ? observedOpen : Reflect.get(target, key, receiver) });
    const observedBundle = new Proxy(bundle, { get: (target, key, receiver) => key === 'yazl' ? observedYazl : key === 'yauzl' ? observedYauzl : Reflect.get(target, key, receiver) });
    const Module = require('node:module'), load = Module._load;
    const observedLoad = function(...args) {
      const result = Reflect.apply(load, this, args);
      return result === bundle ? observedBundle : result;
    };
    if (!Reflect.set(Module, '_load', observedLoad)) throw new Error('CommonJS load observation was refused.');
    record('observer-ready', null);
  } catch (error) {
    record('unsupported', null, { reason: errorText(error) });
  }
}
