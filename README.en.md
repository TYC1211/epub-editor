# Page Between · EPUB Editor

[简体中文](README.md) · [MITNC-1.0](LICENSE) · [Issues](https://github.com/TYC1211/epub-editor/issues)

Page Between is a local-first EPUB editor that displays **XHTML/CSS source** alongside a **reading preview**. Edit the markup while checking the layout, or jump from a passage in the preview to its source. The browser processes imported books, stores drafts locally, and exports edits as separate files.

**Project status:** `0.3.0` · Web prototype in active development · Designed for desktop browsers, with a narrow-screen layout and Chinese and English interfaces.

## Features

| Feature | Scope |
| --- | --- |
| Source and preview | CodeMirror source editing, sandboxed reading preview, navigation between views, zoom, and a resizable split pane. |
| Local edits | Edit supported text and paragraphs in the preview, or use the source view for complex markup. Edits can be undone. |
| Navigation and search | Browse the reading order, table of contents, chapter outlines, or file paths. Search XHTML text or source across the book; replace matches within the current file. |
| Local drafts | Autosave, recover drafts, and save copies. The editor reports save failures and version conflicts across tabs. |
| Checks and export | Check basic structure and references, then export EPUB or download standalone XHTML. EPUB export preserves the uncompressed bytes of unchanged entries. |

## Quick start

Install Node.js 24 or 26 and npm (Node.js 22.12 or later in the 22.x series also works), then run:

```bash
git clone https://github.com/TYC1211/epub-editor.git
cd epub-editor
npm ci
npm run dev
```

Open the URL printed by the development server (usually <http://localhost:5173>). Use **中文 / English** to switch the interface language without changing the book.

1. Load a sample EPUB from the sidebar, or use **Open EPUB** and choose a chapter. Use **Open XHTML** for a standalone file.
2. Edit the source and wait for **Preview synced**. To edit a supported plain-text paragraph in the preview, choose **Edit text** and then **Apply edit**.
3. Confirm **Draft saved locally** before closing the page. To keep a separate file, use **Export EPUB** or **Download XHTML**.

Drafts are tied to the browser and site origin. A different protocol, hostname, or port uses separate storage. Clearing site data can remove drafts, so keep an exported copy.

## Compatibility and limits

- Supports UTF-8, reflowable EPUB 3 with a single rendition. EPUB 2, fixed layout, DRM, font obfuscation, ZIP64, and split ZIP archives are unsupported.
- The preview does not run book scripts or load external network resources. Some content, including SVG and media, may be omitted from the preview but preserved for export. Invalid source keeps the last valid preview visible and pauses editing from the preview.
- ZIP imports are limited to 64 MiB. Other restrictions apply to entries, uncompressed size, and editable source length; see [technical limits](docs/LIMITS.md) (Chinese).
- To validate exports, use [EPUBCheck](https://www.w3.org/publishing/epubcheck/) and verify how the book displays in the intended reader. The built-in checks cover basic structure and references.

## Development and testing

The project uses TypeScript, React, and Vite, with CodeMirror for source editing. Tests use Vitest and Playwright.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local development server. |
| `npm run build` | Type-check and produce the production build. |
| `npm test` | Run the Vitest suite. |
| `npm run test:e2e` | Run Chromium end-to-end tests. Run `npx playwright install chromium` before the first run. |
| `npm run test:e2e:production` | Test the production build in Chromium, Firefox, and WebKit. Requires all three browser engines. |

See [testing and validation](docs/TESTING.md) (Chinese) for browser setup, engine selection, and EPUBCheck integration.

### Repository layout

```text
src/core/          EPUB and ZIP processing, source mapping, preview resources, and drafts
src/components/    Source and reading views, navigation, dialogs, and draft UI
src/hooks/         Draft persistence and state subscriptions
src/App.tsx        Editor interaction and file operations
public/            Bundled examples and test books
tests/             Automated tests and manual checklists
scripts/           Fixture generation, EPUBCheck, and independent byte checks
docs/              User and developer documentation
```

## Documentation

| Document | Description |
| --- | --- |
| [Feature guide](docs/FEATURES.md) | Usage, keyboard shortcuts, and editing requirements (Chinese). |
| [Architecture](DESIGN.md) | Source mapping, preview isolation, drafts, and export (Chinese). |
| [Sample provenance](docs/SAMPLES.md) | Sources and generation steps for bundled EPUB and XHTML files. |
| [Documentation index](docs/README.md) | Implementation contracts, manual checklists, and development records (Chinese). |

## Contributing

Bug reports and proposals are welcome in [GitHub Issues](https://github.com/TYC1211/epub-editor/issues). See the [contribution guide](CONTRIBUTING.md) before opening a pull request. Report security issues privately using the [security policy](SECURITY.md).

## License

Project-owned materials are licensed under the [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE), a source-available license distinct from the standard MIT License. See [licensing details](docs/LICENSING.md) for third-party dependencies and earlier MIT-licensed versions.
