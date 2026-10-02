import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { bookText, exportEpub, importEpub, updateBookText } from '../src/core/epub';
import { chapterOne, createFixture, paths } from './fixtures/book';
import { moveParagraph, parseChapter } from '../src/core/xhtml';
import { sourceReplacementMatches, sourceReplacementPatch } from '../src/core/sourceReplace';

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

it.skipIf(!existsSync(jar))('EPUBCheck accepts scoped explicit literal XHTML/CSS replacements and unchanged resource references', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'epub-editor-replace-check-'));
  try {
    let book = await importEpub(await createFixture(), 'replace-check.epub');
    for (const [path, query, replacement] of [[paths.one, '原始文字', '源码替换😀文字'], [paths.css, 'rgb(45, 110, 70)', 'rgb(20, 40, 180)']]) {
      const source = bookText(book, path), match = sourceReplacementMatches(source, query).matches[0];
      expect(match).toBeDefined();
      const patch = sourceReplacementPatch(source, source, { ...match, query, replacement, scope: { ...match } });
      book = updateBookText(book, path, patch.source);
    }
    const path = join(directory, 'replaced.epub'); await writeFile(path, await exportEpub(book));
    const result = spawnSync(java, ['-jar', jar, path], { encoding: 'utf8', timeout: 60_000 });
    expect(result.error).toBeUndefined(); expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain('0 errors'); expect(result.stdout).toContain('0 warnings');
  } finally { await rm(directory, { recursive: true, force: true }); }
}, 120_000);

it.skipIf(!existsSync(jar))('EPUBCheck accepts an exported source-preserving paragraph reorder', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'epub-editor-move-check-'));
  try {
    const source = chapterOne.replace('</body>', '<p>移动甲😀乙</p>\r\n  <p >移动乙</p ></body>');
    const book = await importEpub(await createFixture({ [paths.one]: source }), 'move-check.epub');
    const chapter = parseChapter(source, 0), node = chapter.nodes.find(node => node.text === '移动甲😀乙')!;
    const moved = moveParagraph(source, 0, chapter, node.textFrom + 3, node.textFrom + 3, 'down');
    const path = join(directory, 'moved.epub');
    await writeFile(path, await exportEpub(updateBookText(book, paths.one, moved.source)));
    const result = spawnSync(java, ['-jar', jar, path], { encoding: 'utf8', timeout: 60_000 });
    expect(result.error).toBeUndefined();
    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain('0 errors'); expect(result.stdout).toContain('0 warnings');
  } finally { await rm(directory, { recursive: true, force: true }); }
}, 120_000);
