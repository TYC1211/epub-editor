import { mkdir, writeFile } from 'node:fs/promises';
import { createFixture } from '../tests/fixtures/book.ts';

await mkdir(new URL('../public/', import.meta.url), { recursive: true });
await writeFile(new URL('../public/demo.epub', import.meta.url), await createFixture());
console.log('已生成 public/demo.epub');
