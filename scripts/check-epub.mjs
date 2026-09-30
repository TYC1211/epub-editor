import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const jar = process.env.EPUBCHECK_JAR ?? join(homedir(), '.local/opt/epubcheck-5.4.0/epubcheck.jar');
const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin/java') : 'java';
const file = process.argv[2];
if (!file || !existsSync(jar)) {
  console.error('用法：npm run check:epub -- path/to/book.epub\n请安装 Java 与 EPUBCheck，或通过 JAVA_HOME / EPUBCHECK_JAR 指定路径。');
  process.exit(2);
}
const result = spawnSync(java, ['-jar', jar, file], { stdio: 'inherit' });
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
