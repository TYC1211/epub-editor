import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { exportEpub, importEpub, updateBookText } from '../src/core/epub';
import { chapterOne, createFixture, paths } from './fixtures/book';

const jar = process.env.EPUBCHECK_JAR ?? join(homedir(), '.local/opt/epubcheck-5.4.0/epubcheck.jar');
const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin/java') : 'java';

it.skipIf(!existsSync(jar))('EPUBCheck accepts unchanged and edited round-trip fixtures', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'epub-editor-check-'));
  try {
    const book = await importEpub(await createFixture(), 'check.epub');
    const edited = updateBookText(book, paths.one, chapterOne.replace('原始文字', '修改后的文字'));
    for (const [name, project] of [['original', book], ['edited', edited]] as const) {
      const path = join(directory, `${name}.epub`);
      await writeFile(path, await exportEpub(project));
      const result = spawnSync(java, ['-jar', jar, path], { encoding: 'utf8', timeout: 60_000 });
      expect(result.error).toBeUndefined();
      expect(result.status, result.stdout + result.stderr).toBe(0);
      expect(result.stdout).toContain('0 errors');
      expect(result.stdout).toContain('0 warnings');
    }
  } finally { await rm(directory, { recursive: true, force: true }); }
}, 120_000);
