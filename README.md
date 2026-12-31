# LaTeX Visual Editor

A VS Code extension that provides a visual editor for LaTeX documents. It is inspired by Overleaf's visual editor and uses the same interface and parser.

![Example screenshot](assets/example-screenshot.png)

## Requirements

A LaTeX compiler is required. [Tectonic](https://tectonic-typesetting.github.io/en-US/)
is a modern alternative that installs required packages automatically.

Installing [LaTeX Workshop](https://marketplace.visualstudio.com/items?itemName=James-Yu.latex-workshop) VSCode extension is recommended. It adds features such as autocompile and SyncTex support.

## Usage

Open a `.tex` file and click the eye icon in the editor title bar, or press
`Ctrl+E` (`Cmd+E` on macOS), to switch between source and visual editor.

### SyncTeX

Requires [LaTeX Workshop](https://marketplace.visualstudio.com/items?itemName=James-Yu.latex-workshop). Build the document first, then jump between the visual editor and the PDF:

| Action | Windows and Linux | macOS |
| --- | --- | --- |
| Jump from the cursor to the PDF | `Ctrl+Alt+J` | `Cmd+Option+J` |
| Jump from the PDF to the source | `Ctrl`+click | `Cmd`+click |

Clicking in the PDF jumps to the visual editor if the file is open in it.

## Features

### Visual editing

- Document structure: titles, authors, headings, lists, theorems, proofs captions, footnotes, and endnotes
- Technical content: inline/display math, citations, references, labels, glossary entries, links, colors, special characters, and code listings
- Media: figures, SVGs, tables, and included listings
- Editor: folding, line numbers and default theme

### Editing tools

- Figure insertion, editing, deletion, upload, paste, and drag-and-drop (hold Shift while dragging)
- Editable tables with cell previews, multi-cell selection, copy/paste,
and row or column deletion
- Table editing from the keyboard (Tab and arrow keys, Enter for a new line in a cell) and a right-click menu
- Live preview above inline and display math while editing it
- Previews of references and citations on hover, and Ctrl/Cmd+click to jump to them
- Formatted HTML paste for headings, styles, links, lists, quotations, code, and tables
- Completion for LaTeX commands, environments, citations, labels, packages, classes, files, graphics, and bibliography styles

### VS Code integration

- Synchronized source and visual editing
- Preserved selection, cursor position, and editor view
- SyncTeX navigation through LaTeX Workshop
- Standard keybindings for find, copy, paste, italic, bold, build, SyncTeX, folding
- `Ctrl/Cmd+E` to switch between source and visual editor

