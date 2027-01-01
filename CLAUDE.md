# LaTeX Visual Editor

A VS Code extension that adds a visual editor for `.tex` files, inspired by
Overleaf's visual editor. The editing experience should feel like Obsidian: modern and minimalistic editor with minimal noise.

Built with TypeScript, CodeMirror 6, a Lezer LaTeX grammar, MathJax, and React
(tables only). esbuild bundles it.

## Layout

- `src/extension.ts`, `src/extension/`: extension host (Node)
- `src/webview/editor.ts`: webview entry point
- `src/webview/visual-editor/`: decorations, widgets, grammar, and table editor
- `src/shared/`: code used by both sides, including the message types
- `scripts/`: build, refresh, and end-to-end tests

The webview and the extension host talk only through the messages in
`src/shared/messages.ts`.

## How to design this codebase

- Take inspiration from Obsidian when making UI design decisions.
- Refactoring: shape the code so features fit naturally, and edge cases are naturally handled.
- Redundant code: after making codebase modifications, remove code that is no longer necessary. If a file is not used anymore, it can be deleted.

## Tools

- Node.js and npm (`npm install`)
- VS Code 1.95 or later, with `code` on the PATH
- Playwright with Chrome, to check behaviour in a real browser
- LaTeX Workshop, only for build and SyncTeX features
- Tectonic, the installed LaTeX engine. Build `.tex` files with
  `tectonic <file>.tex`; `latexmk` and `pdflatex` are not installed

## Branches

Never work on `main`. Before changing files there, create `release/x.y.z`, by
default the next minor version. On a release branch, stay on it.

Do not change the version number. That happens only when releasing
([release workflow](.claude/rules/release-workflow.md)).

## After modifying code

Refresh the webview, so that the change can be tried in VS Code:

```sh
npm run refresh:webviews
```

This builds the extension, copies `dist/` over the installed copy in
`~/.vscode/extensions`, and reloads the open visual editors. The installed
version must match the one in `package.json`. If it doesn't, install it, then
run **Developer: Reload Window**:

```sh
npm run build && npm run package
code --install-extension latex-visual-editor-x.y.z.vsix --force
```

If the change touches the extension host (`src/extension*`, `src/shared/` as
used by the host, or `package.json`), also run
**Developer: Reload Window**.

## Testing

Run the codebase tests only when releasing
([release workflow](.claude/rules/release-workflow.md)).

```sh
npm run typecheck   # tsc
npm test            # Vitest unit tests (generates the parser first)
npm run check       # both
npm run build       # parser and bundles
```

- Run tests with `npm test`. On Windows, `npx vitest` from Git Bash can fail
  every file because of path casing.
- Tests sit next to the code as `*.test.ts`. DOM tests start with
  `// @vitest-environment jsdom`.
- jsdom has no text layout, so try clicks, caret position, and styling in the
  webview when a change affects them.
  `scripts/test-table-handling.mjs` shows how to drive the webview with
  Playwright.

End-to-end tests open a separate VS Code window:

```sh
npm run test:e2e:table-handling:system
npm run test:e2e:shortcuts
npm run test:e2e:latex-workshop-shortcuts
npm run test:e2e:visual-auto-build
```