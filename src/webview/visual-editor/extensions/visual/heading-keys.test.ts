// @vitest-environment jsdom
import { EditorSelection } from '@codemirror/state'
import { EditorView, runScopeHandlers } from '@codemirror/view'
import { afterEach, describe, expect, it } from 'vitest'
import { LaTeXLanguage } from '../../languages/latex/latex-language'
import { visualKeymap } from './visual-keymap'

describe('deleting at the edges of a heading', () => {
  let view: EditorView

  const press = (marked: string, key: string) => {
    view = new EditorView({
      doc: marked.replace('|', ''),
      selection: EditorSelection.cursor(marked.indexOf('|')),
      parent: document.body,
      extensions: [LaTeXLanguage, visualKeymap],
    })
    runScopeHandlers(view, new KeyboardEvent('keydown', { key }), 'editor')
    return view.state.doc.toString()
  }

  afterEach(() => view.destroy())

  it('turns the heading into text with Backspace at its start', () => {
    expect(press('\\section{|Title}\nText', 'Backspace')).toBe('Title\nText')
  })

  it('joins the next line with Delete at its end, keeping the brace', () => {
    expect(press('\\section{Title|}\nText', 'Delete')).toBe('\\section{Title}Text')
  })
})
