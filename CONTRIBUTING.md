# Contributing / 贡献指南

Issues and pull requests are welcome in English or Chinese. 欢迎用中文或英文提交 Issue 和 Pull Request。贡献前请查看[授权说明](docs/LICENSING.md)，安全问题按[安全政策](SECURITY.md)报告。

## Report a problem / 反馈问题

Describe the expected and actual behavior, the steps to reproduce it, the browser and OS, and the commit or version you used. For EPUB problems, try a bundled sample or make a small synthetic reproduction that you have permission to share. Redact book content, paths, and identifiers from screenshots or diagnostic reports. Do not attach private books, browser drafts, traces, or credentials.

## Develop and test / 开发与验证

Use Node.js 24 or 26 (Node.js 22.12+ also works). Start from `main` and keep each change focused.

```bash
npm ci
npm run dev
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

On Linux, use `npx playwright install --with-deps chromium` if browser libraries are missing. To run a specific browser spec, use `npx playwright test tests/browser/locale.spec.ts --project=chromium`. For more engines, production builds, EPUBCheck, and manual checks, see [Testing](docs/TESTING.md).

- Changes to parsing, export, and drafts should cover byte preservation and failure behavior where relevant. UI changes should consider keyboard access, Chinese input composition, and both interface languages.
- Use generated test fixtures. If intentionally updating bundled examples, document how they were generated; see [sample provenance](docs/SAMPLES.md).
- Include what changed, why, and which checks passed in the PR. Mention any relevant checks you did not run. See the [architecture](DESIGN.md) and [implementation contracts](docs/IMPLEMENTATION-CONTRACTS.md) for cross-cutting behavior.
- [Community guidelines](CODE_OF_CONDUCT.md) apply in project spaces.
