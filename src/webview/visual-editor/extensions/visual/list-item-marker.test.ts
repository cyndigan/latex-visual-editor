// @vitest-environment jsdom
import { EditorSelection } from '@codemirror/state'
import { EditorView, runScopeHandlers } from '@codemirror/view'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LaTeXLanguage } from '../../languages/latex/latex-language'
import { atomicDecorations } from './atomic-decorations'
import { listItemMarker } from './list-item-marker'
import { mousedown } from './selection'
import { visualKeymap } from './visual-keymap'

describe('list items', () => {
  let view: EditorView

  afterEach(() => view.destroy())

  /** Opens a document with the cursor at the | in it. */
  const open = (marked: string) => {
    view = new EditorView({
      doc: marked.replace('|', ''),
      selection: EditorSelection.cursor(marked.indexOf('|')),
      parent: document.body,
      extensions: [
        LaTeXLanguage,
        mousedown,
        listItemMarker,
        atomicDecorations({ previewByPath: () => null }),
        visualKeymap,
      ],
    })
  }
  const press = (key: string) =>
    runScopeHandlers(view, new KeyboardEvent('keydown', { key }), 'editor')
  const type = (text: string) =>
    view.dispatch(view.state.replaceSelection(text), {
      userEvent: 'input.type',
    })
  const marked = () => {
    const { doc, selection } = view.state
    const { head } = selection.main
    return `${doc.sliceString(0, head)}|${doc.sliceString(head)}`
  }
  const list = (items: string, name = 'itemize') =>
    `\\begin{${name}}\n${items}\n\\end{${name}}`

  it('puts a cursor in a marker at the text of its own item', () => {
    open(list('  \\item One\n  \\item Two|'))
    const line = view.state.doc.line(3)

    // as Home does
    view.dispatch({ selection: { anchor: line.from }, userEvent: 'select' })

    expect(marked()).toBe(list('  \\item One\n  \\item |Two'))
  })

  it('puts it in the label of a description item', () => {
    open(list('  \\item[A] One\n  \\item[B] Two|', 'description'))

    view.dispatch({ selection: { anchor: view.state.doc.line(3).from } })

    expect(marked()).toBe(
      list('  \\item[A] One\n  \\item[|B] Two', 'description')
    )
  })

  it('moves left from the text to the previous line', () => {
    open(list('  \\item One\n  \\item |Two'))

    press('ArrowLeft')

    expect(marked()).toBe(list('  \\item One|\n  \\item Two'))
  })

  for (const name of ['itemize', 'enumerate', 'description']) {
    it(`hides the command of a new ${name} item`, () => {
      const item = name === 'description' ? '\\item[A] One' : '\\item One'
      open(list(`  ${item}|`, name))

      press('Enter')

      expect(view.state.doc.line(3).text).toContain('\\item')
      expect(view.dom.textContent).not.toContain('\\item')
    })
  }

  it('shows the begin and end of the lists around the cursor', () => {
    const inner = '  \\begin{enumerate}\n    \\item Two\n  \\end{enumerate}'
    open(`|Above\n${list(`  \\item One\n${inner}`)}`)
    const moveTo = (text: string) =>
      view.dispatch({
        selection: { anchor: view.state.doc.toString().indexOf(text) },
      })
    const shown = () =>
      view.dom.textContent!.match(/\\(begin|end)\{\w+\}/g) ?? []

    expect(shown()).toEqual([])

    moveTo('One')
    expect(shown()).toEqual(['\\begin{itemize}', '\\end{itemize}'])

    moveTo('Two')
    expect(shown()).toEqual([
      '\\begin{itemize}',
      '\\begin{enumerate}',
      '\\end{enumerate}',
      '\\end{itemize}',
    ])
  })

  it('shows a command that is still being typed', () => {
    open(list('  \\item One\n  \\ite|'))

    type('m')

    expect(view.dom.textContent).toContain('\\item')
  })

  it('keeps text apart from a command without a space after it', () => {
    open(list('  \\item|'))
    expect(view.dom.textContent).not.toContain('\\item')

    type('A')
    type('b')

    expect(marked()).toBe(list('  \\item Ab|'))
  })

  /** Clicks a bullet, which puts the cursor somewhere in its marker. */
  const clickBullet = async (index: number) => {
    const bullet = view.dom.querySelectorAll(
      '.ol-cm-item, .ol-cm-description-item'
    )[index]
    // jsdom has no layout to find the clicked position with
    vi.spyOn(view, 'posAndSideAtCoords').mockReturnValue({
      pos: view.posAtDOM(bullet),
      assoc: 1,
    })
    bullet.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, button: 0, detail: 1 })
    )
    bullet.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
    await new Promise(resolve => setTimeout(resolve))
  }

  it('shows the source of an item when its bullet is clicked', async () => {
    open(list('  \\item One|\n  \\item Two'))

    await clickBullet(1)
    expect(marked()).toBe(list('  \\item One\n  \\item |Two'))
    expect(view.dom.textContent).toContain('\\item Two')
    expect(view.dom.textContent).not.toContain('\\item One')

    // the cursor can move in the source, which is hidden after leaving it
    const inside = view.state.doc.line(3).from + 4
    view.dispatch({ selection: { anchor: inside }, userEvent: 'select' })
    expect(view.state.selection.main.head).toBe(inside)
    expect(view.dom.textContent).toContain('\\item Two')
    view.dispatch({ selection: { anchor: view.state.doc.line(3).to } })
    expect(view.dom.textContent).not.toContain('\\item')
  })

  it('shows the source of a description item when it is clicked', async () => {
    open(list('  \\item[A] One|', 'description'))

    await clickBullet(0)

    expect(view.dom.textContent).toContain('\\item[A] One')
  })

  it('hides the source when typing after clicking a bullet', async () => {
    for (const item of ['\\item', '\\item ']) {
      open(`${list(`  ${item}`)}\nAfter|`)
      await clickBullet(0)
      expect(view.dom.textContent).toContain('\\item')

      type('A')

      expect(marked()).toBe(`${list('  \\item A|')}\nAfter`)
      expect(view.dom.textContent).not.toContain('\\item')
      view.destroy()
    }
  })

  it('leaves a label or space typed after the command alone', () => {
    for (const text of ['[', ' ']) {
      open(list('  \\item|'))
      type(text)
      expect(marked()).toBe(list(`  \\item${text}|`))
      view.destroy()
    }
  })

  it('stays rendered when the space after a new item is trimmed', () => {
    open(list('  \\item One|'))
    press('Enter')
    const { head } = view.state.selection.main
    view.dispatch({ changes: { from: head - 1, to: head } })
    expect(view.dom.textContent).not.toContain('\\item')

    type('A')

    expect(marked()).toBe(list('  \\item One\n  \\item A|'))
  })

  it('lets the cursor into a command that is shown as source', () => {
    for (const [items, name] of [
      ['  \\item One|', 'myitems'],
      ['  \\item[a] |One', 'itemize'],
    ]) {
      open(list(items, name))
      const position = view.state.doc.line(2).from + 4
      view.dispatch({ selection: { anchor: position }, userEvent: 'select' })
      expect(view.state.selection.main.head).toBe(position)
      view.destroy()
    }
  })

  it('adds a line after the list with Enter in an empty last item', () => {
    open(`${list('  \\item One\n  \\item |')}\nAfter`)

    press('Enter')

    expect(marked()).toBe(`${list('  \\item One')}\n|\nAfter`)
  })

  it('adds an item to the outer list after a nested one', () => {
    open(list(`\\item One\n${list('\\item Two\n\\item |')}`))

    press('Enter')

    expect(marked()).toBe(list(`\\item One\n${list('\\item Two')}\n\\item |`))
  })

  for (const [name, block] of [
    ['verbatim', '\\begin{verbatim}\ncode|\n\\end{verbatim}'],
    ['lstlisting', '\\begin{lstlisting}\ncode|\n\\end{lstlisting}'],
    ['equation', '\\begin{equation}\na=b|\n\\end{equation}'],
    ['display math', '\\[ x|\ny \\]'],
  ]) {
    it(`leaves Enter in ${name} to the editor`, () => {
      open(list(`\\item One\n${block}`))

      expect(press('Enter')).toBe(false)
    })
  }
})
