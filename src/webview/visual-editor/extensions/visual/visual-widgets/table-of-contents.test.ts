// @vitest-environment jsdom
import { EditorView } from '@codemirror/view'
import { afterEach, describe, expect, it } from 'vitest'
import { atomicDecorations } from '../atomic-decorations'
import { lineFlash } from '../../line-flash'
import { LaTeXLanguage } from '../../../languages/latex/latex-language'
import { markDecorations } from '../mark-decorations'

describe('TableOfContentsWidget', () => {
  let view: EditorView | undefined

  afterEach(() => view?.destroy())

  const createView = (doc: string) =>
    (view = new EditorView({
      doc,
      parent: document.body,
      extensions: [
        LaTeXLanguage,
        markDecorations,
        lineFlash,
        atomicDecorations({ previewByPath: () => null }),
      ],
    }))

  const entries = () =>
    Array.from(view!.dom.querySelectorAll('.ol-cm-toc-entry'), entry =>
      Array.from(entry.children, child => child.textContent)
    )

  const source = String.raw`\documentclass{article}
\begin{document}
\maketitle
\tableofcontents

\section{Typography and \textbf{Dummy} Text}
\label{sec:type}
Text.
\subsection[Short]{A long subsection title}
\section*{Unnumbered}
\addcontentsline{toc}{section}{Unnumbered}
\section{Mathematics}
\appendix
\section{Extra}
\end{document}`

  it('lists the headings with their numbers', () => {
    createView(source)

    expect(entries()).toEqual([
      ['1', 'Typography and Dummy Text'],
      ['1.1', 'Short'],
      ['', 'Unnumbered'],
      ['2', 'Mathematics'],
      ['A', 'Extra'],
    ])
  })

  it('numbers sections within chapters and follows tocdepth', () => {
    createView(String.raw`\documentclass{book}
\begin{document}
\tableofcontents
\part{One}
\chapter{Two}
\section{Three}
\subsection{Four}
\subsubsection{Too deep}
\end{document}`)

    expect(entries()).toEqual([
      ['I', 'One'],
      ['1', 'Two'],
      ['1.1', 'Three'],
      ['1.1.1', 'Four'],
    ])
  })

  it('jumps to the clicked section, even after an edit above it', () => {
    createView(source)
    view!.dispatch({
      changes: { from: source.indexOf('\\maketitle'), insert: 'More.\n' },
    })

    view!.dom.querySelector<HTMLButtonElement>('.ol-cm-toc-entry')!.click()

    const line = view!.state.doc.lineAt(view!.state.selection.main.head)
    expect(line.text).toBe('\\section{Typography and \\textbf{Dummy} Text}')
    expect(view!.state.selection.main.head).toBe(line.to)
    expect(
      view!.dom.querySelector('.cm-reverse-synctex-highlight')?.textContent
    ).toContain('Typography')
  })

  it('stays on the heading line when text follows it', () => {
    createView(String.raw`Intro.
\tableofcontents
\section{Typography}
Inline text.`)

    view!.dom.querySelector<HTMLButtonElement>('.ol-cm-toc-entry')!.click()

    const line = view!.state.doc.lineAt(view!.state.selection.main.head)
    expect(line.text).toBe('\\section{Typography}')
  })

  it('shows the command while the caret is on it', () => {
    createView(source)
    view!.dispatch({
      selection: { anchor: source.indexOf('\\tableofcontents') + 3 },
    })

    expect(view!.dom.querySelector('.ol-cm-toc')).toBeNull()
    expect(view!.dom.textContent).toContain('\\tableofcontents')
  })
})
