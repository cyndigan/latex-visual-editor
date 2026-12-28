// @vitest-environment jsdom
import { EditorSelection } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { afterEach, describe, expect, it } from 'vitest'
import { LaTeXLanguage } from '../languages/latex/latex-language'
import { toggleRanges } from './ranges'

describe('formatting a selection of list items', () => {
  let view: EditorView

  afterEach(() => view.destroy())

  /** Toggles bold on the text between < and >, which stays selected. */
  const bold = (marked: string, times = 1) => {
    const from = marked.indexOf('<')
    view = new EditorView({
      doc: marked.replace(/[<>]/g, ''),
      selection: EditorSelection.range(from, marked.indexOf('>') - 1),
      parent: document.body,
      extensions: [LaTeXLanguage],
    })
    for (let i = 0; i < times; i++) toggleRanges('\\textbf')(view)
    return view.state.doc.toString()
  }

  const plain = '\\begin{itemize}\n  \\item <One\n  \\item Two>\n\\end{itemize}'
  const formatted =
    '\\begin{itemize}\n  \\item \\textbf{One}\n  \\item \\textbf{Two}\n\\end{itemize}'

  it('formats each item', () => {
    expect(bold(plain)).toBe(formatted)
  })

  it('removes the formatting again', () => {
    expect(bold(plain, 2)).toBe(plain.replace(/[<>]/g, ''))
  })

  it('formats the remaining items when some already are', () => {
    expect(
      bold('\\begin{itemize}\n  \\item <One\n  \\item \\textbf{Two}>\n\\end{itemize}')
    ).toBe(formatted)
  })

  it('leaves out the commands of nested lists', () => {
    expect(
      bold(
        '\\begin{itemize}\n\\item <A\n\\begin{itemize}\n\\item B\n\\end{itemize}\n\\item C>\n\\end{itemize}'
      )
    ).toBe(
      '\\begin{itemize}\n\\item \\textbf{A}\n\\begin{itemize}\n\\item \\textbf{B}\n\\end{itemize}\n\\item \\textbf{C}\n\\end{itemize}'
    )
  })
})
