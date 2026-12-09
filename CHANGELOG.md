# Changelog

All notable changes to GRIN-Markdown are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

When you tag a release, rename **Unreleased** to `[x.y.z] - YYYY-MM-DD`: the release workflow
copies that section into the GitHub release notes.

## [Unreleased]

### Changed

- The `nord-nova` theme shows H1 headings in Nord green (`--nord14`) instead of bright blue.
- Updated the bundled renderer libraries: markdown-it 15.0.3 and DOMPurify 3.5.1.

### Security

- markdown-it 15.0.3 fixes quadratic-time parsing of inline HTML and of multi-line link reference
  definitions (GHSA-vfgh-jcmw-g37q, GHSA-gfr2-rv44-r23c), which could freeze the preview on a crafted file.
- DOMPurify 3.5.1 fixes two `SAFE_FOR_TEMPLATES` bypasses (GHSA-qm7q-q8h9-jg8q, GHSA-hrxw-jjj6-2g2j).
  GRIN-Markdown does not use that option, so it was not affected.

### Development

- Unit tests for the renderer (Vitest): GitHub Flavored Markdown features, alerts, heading ids, front
  matter, scroll-sync line numbers, Mermaid blocks, and HTML sanitizing against script injection.
  Run them with `npm test` in `web/`; CI runs them on every push and pull request, and releases wait for them.
- CodeQL code scanning for the C++ plugin, the JavaScript renderer and the GitHub Actions workflows.
- Dependabot update pull requests for npm packages and GitHub Actions.
- The build is pinned to MSVC 14.52 (Visual Studio 2026) and Node.js 22.23.5. `build.ps1 -MsvcVersion` (or `GRIN_MSVC_VERSION`)
  chooses the toolset, and each CI build records the exact toolchain in its summary and the release notes.
- Release notes include this changelog's section for the version.
- Issue forms for bug reports and feature requests, a pull request template, `CONTRIBUTING.md`, `SECURITY.md`
  (private vulnerability reporting) and README status badges.
- Release zips get signed build provenance attestations; check one with `gh attestation verify <zip> --repo shaunmoho/GRIN-Markdown`.

## [1.0.0] - 2026-10-30

First release.

### Added

- Dockable live preview panel for Notepad++ that renders GitHub Flavored Markdown: tables, task lists,
  strikethrough, autolinks, footnotes, emoji shortcodes, raw HTML, heading anchors and YAML front matter.
- GitHub alerts (`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`).
- Mermaid diagrams, with inline syntax errors and cached rendering.
- Syntax highlighting for about 40 languages, with a choice of code themes.
- Scroll sync from editor to preview, and double-click in the preview to jump to the source line.
- Light and dark styling that follows Notepad++'s dark mode, plus custom stylesheets per theme.
- Links open in the browser or in Notepad++; relative images load from the document's folder.
- Works fully offline: every library is bundled.
- Builds for Win32, x64 and ARM64, with release zips, SHA-256 hashes and nppPluginList entries.

[Unreleased]: https://github.com/shaunmoho/GRIN-Markdown/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/shaunmoho/GRIN-Markdown/releases/tag/v1.0.0
