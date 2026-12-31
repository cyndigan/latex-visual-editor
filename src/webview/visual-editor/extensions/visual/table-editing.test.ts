// @vitest-environment jsdom
import { EditorSelection } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { act } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { LaTeXLanguage } from '../../languages/latex/latex-language'
import { atomicDecorations } from './atomic-decorations'
import { history } from '@codemirror/commands'

;(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

// jsdom has no text layout.
Range.prototype.getClientRects = () => [] as unknown as DOMRectList

describe('editing in the visual editor', () => {
  let view: EditorView

  const open = (doc: string, cursor = 0) =>
    act(() => {
      view = new EditorView({
        doc,
        selection: EditorSelection.cursor(cursor),
        parent: document.body,
        extensions: [
          LaTeXLanguage,
          history(),
          atomicDecorations({ previewByPath: () => null }),
        ],
      })
    })
  const cells = () => [
    ...view.dom.querySelectorAll<HTMLElement>('.table-generator-cell'),
  ]
  const editedCell = () =>
    cells().findIndex(cell => cell.querySelector('.cm-editor'))
  const click = (index: number) =>
    act(() => {
      for (const type of ['mousedown', 'mouseup']) {
        cells()[index].dispatchEvent(
          new MouseEvent(type, { bubbles: true, button: 0 })
        )
      }
    })
  const press = (key: string, shiftKey = false) =>
    act(() => {
      view.dom
        .querySelector('.table-generator-cell-input .cm-content')!
        .dispatchEvent(
          new KeyboardEvent('keydown', {
            bubbles: true,
            cancelable: true,
            key,
            shiftKey,
          })
        )
    })

  afterEach(() => act(() => view.destroy()))

  const table = String.raw`Text

\begin{tabular}{ll}
\toprule
A & B \\
\midrule
C & D \\
\bottomrule
\end{tabular}
`

  it('moves between cells with Tab', () => {
    open(table)
    click(0)
    press('Tab')
    expect(editedCell()).toBe(1)
    press('Tab')
    expect(editedCell()).toBe(2)
    press('Tab', true)
    expect(editedCell()).toBe(1)
    expect(view.state.doc.toString()).toBe(table)
  })

  it('selects cells when dragging from the cell being edited', () => {
    open(table)
    click(0)
    act(() => {
      const fire = (index: number, type: string, buttons: number) =>
        cells()[index].dispatchEvent(
          new MouseEvent(type, { bubbles: true, button: 0, buttons })
        )
      fire(0, 'mousedown', 1)
      fire(1, 'mousemove', 1)
      fire(1, 'mouseup', 0)
    })
    expect(editedCell()).toBe(-1)
    expect(
      cells().map(cell => cell.classList.contains('selected'))
    ).toEqual([true, true, false, false])
  })

  const pressUndo = () =>
    act(() => {
      view.dom
        .querySelector('.table-generator-cell-input .cm-content')!
        .dispatchEvent(
          new KeyboardEvent('keydown', {
            bubbles: true,
            cancelable: true,
            key: 'z',
            keyCode: 90,
            ctrlKey: true,
          })
        )
    })

  it('undoes an added row from the cell that it moved to', async () => {
    open(table)
    click(3)
    press('Tab')
    expect(view.state.doc.toString()).not.toBe(table)
    pressUndo()
    await act(() => new Promise(resolve => setTimeout(resolve, 100)))
    expect(view.state.doc.toString()).toBe(table)
    expect(editedCell()).toBeGreaterThanOrEqual(0)
  })

  it('adds a line to the cell with Enter', () => {
    open(table)
    click(0)
    press('Enter')
    expect(editedCell()).toBe(0)
    press('Tab')
    // Nothing was typed on the new line, so nothing changes.
    expect(view.state.doc.toString()).toBe(table)
  })

  it('adds a row above the closing line when leaving the last cell', () => {
    open(table)
    click(3)
    press('Tab')
    expect(view.state.doc.toString()).toMatch(
      /C & D \\\\\n\s*&\s*\\\\\n\\bottomrule/
    )
    expect(editedCell()).toBe(4)
  })

  it('shows only the source of display math while editing it', () => {
    const source = 'Text\n\n\\[\na+b\n\\]\n\nMore\n'
    open(source, source.indexOf('a+b') + 1)
    expect(view.dom.querySelector('.ol-cm-math')).toBeNull()
    expect(view.dom.textContent).toContain('\\]')
  })

  it('hides the source around the table when a cell is clicked', () => {
    const source = String.raw`Text

\begin{table}
\centering
\begin{tabular}{ll}
A & B \\
\end{tabular}
\caption{Sample}
\end{table}
`
    open(source)
    const caret = source.indexOf('Sample')
    act(() => view.dispatch({ selection: { anchor: caret } }))
    expect(view.dom.textContent).toContain('\\centering')
    click(0)
    expect(view.dom.textContent).not.toContain('\\centering')
    expect(editedCell()).toBe(0)
    expect(view.state.selection.main.head).toBe(caret)
    act(() => view.dispatch({ selection: { anchor: caret } }))
    expect(view.dom.textContent).toContain('\\centering')
  })
})
