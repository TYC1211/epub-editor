# 内置样本 / Bundled samples

These fixtures exercise the editor without requiring a real book. 本目录为测试和演示提供合成样本，无需使用真实书籍。

| File | Source and regeneration |
| --- | --- |
| [`demo.epub`](../public/demo.epub) | Run `npm run demo`; it uses the [test book fixture](../tests/fixtures/book.ts). |
| [`latest-test.epub`](../public/latest-test.epub) | Run `npm run test:fixture`; the [generator](../scripts/create-test-epub.mjs) packages the XHTML sample with synthetic navigation, CSS, and a generated PNG. |
| [`latest-test.xhtml`](../public/latest-test.xhtml) | Standalone hand-maintained example; also serves as generator input. |

Run the generation commands from the repository root after `npm ci`. ZIP timestamps may differ when regenerated. For reuse rights, see [licensing status](LICENSING.md).
