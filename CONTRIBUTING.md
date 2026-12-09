# Contributing to GRIN-Markdown

Bug reports, ideas and pull requests are welcome. For anything larger than a small fix, open an issue first so
we can agree on the approach.

## Build and test

You need Windows, Visual Studio 2022 or 2026 with the C++ desktop workload, and Node.js 22.22 or later
(`web/.nvmrc` has the version CI uses). See [Building](README.md#building) in the README for all the options.

```powershell
.\build.ps1 -Platform x64             # web bundle + x64 DLL
.\build.ps1 -Platform x64 -Install    # also copies into Notepad++ (close it first)
cd web; npm test                      # renderer tests
```

- `npm test` covers the Markdown pipeline and the HTML sanitizing. After an intended change to the rendered
  output, update the snapshot with `npx vitest run -u` and check the diff.
- Try the change in the Notepad++ preview. The README uses every feature, so it makes a good test document.
- CI builds Win32, x64 and ARM64 with a pinned MSVC version and runs CodeQL. Pull requests need both to pass.

## Pull requests

- Keep each pull request to one change, and explain what it changes and why.
- Add an entry under **Unreleased** in `CHANGELOG.md` for anything users would notice.
- Update the README when you add or change a feature, setting or build step.
- Code is C++ for the plugin (`src/`) and JavaScript for the renderer (`web/src/`). Follow the style of the
  file you're editing.

## Security

Don't report vulnerabilities in public issues. See [SECURITY.md](SECURITY.md).

## License

GRIN-Markdown is GPL-3.0-or-later. By contributing, you agree that your contribution is licensed the same way.
