import {
  history,
  redo,
  redoDepth,
  selectAll,
  undo,
  undoDepth,
} from '@codemirror/commands'
import { EditorState } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { useLayoutEffect, useRef } from 'react'
import { LaTeXLanguage } from '../../languages/latex/latex-language'
import { atomicDecorations } from '../../extensions/visual/atomic-decorations'
import { markDecorations } from '../../extensions/visual/mark-decorations'
import { mousedown } from '../../extensions/visual/selection'
import { overleafKeymap } from '../../extensions/visual/visual-keymap'
import { visualHighlightStyle, visualTheme } from '../../extensions/visual/visual-theme'
import { editorTheme, themeClassHighlighter } from '../../themes/cm6'
import { withinFormattingCommand } from '../../utils/tree-operations/formatting'
import { lineBreakAt } from './cell-lines'
import { lostFocusToMenu } from '../../utils/menu-focus'
import {
  useTableEditing,
  type CaretPosition,
  type CellDirection,
} from './contexts/editing-context'

const filterInput = (value: string) =>
  value
    .replace(/(^|[^\\])&/g, '$1\\&')
    .replace(/(^|[^\\])%/g, '$1\\%')
    .replaceAll('\\\\', '')

function caretOffset(editor: EditorView, caret?: CaretPosition): number {
  const { length } = editor.state.doc
  if (caret === undefined) return length
  if (typeof caret === 'number') return Math.min(caret, length)
  const line = editor.coordsAtPos(caret.line === 'first' ? 0 : length)
  if (!line) return length
  const y = (line.top + line.bottom) / 2
  return editor.posAtCoords({ x: caret.x, y }, false)
}

export function CellInput() {
  const {
    editing,
    updateDraft,
    blurEditing,
    cancelEditing,
    leaveCell,
    stepHistory,
    reportCaret,
  } = useTableEditing()
  const ref = useRef<HTMLDivElement>(null)
  const callbacks = useRef({
    updateDraft,
    blurEditing,
    cancelEditing,
    leaveCell,
    stepHistory,
    reportCaret,
  })
  callbacks.current = {
    updateDraft,
    blurEditing,
    cancelEditing,
    leaveCell,
    stepHistory,
    reportCaret,
  }

  useLayoutEffect(() => {
    const host = ref.current
    if (!host || !editing) return
    // Once the caret has left, losing focus must not end the next edit.
    let left = false
    const leave = (direction: CellDirection, x?: number) => {
      left = true
      left = callbacks.current.leaveCell(direction, x)
      return true
    }
    const leaveAtEdge =
      (direction: 'left' | 'right') =>
      ({ state }: EditorView) => {
        const { main } = state.selection
        const edge = direction === 'left' ? 0 : state.doc.length
        return main.empty && main.head === edge && leave(direction)
      }
    const leaveFromLine =
      (direction: 'up' | 'down') =>
      (editor: EditorView) => {
        const { main } = editor.state.selection
        const next = editor.moveVertically(main, direction === 'down')
        const current = editor.coordsAtPos(main.head, main.assoc || 1)
        const target = editor.coordsAtPos(next.head, next.assoc || 1)
        // Fonts differ in height within a line, such as beside a command.
        const staysOnLine =
          !current ||
          !target ||
          Math.abs(current.top - target.top) <
            (current.bottom - current.top) / 2
        return main.empty && staysOnLine && leave(direction, current?.left)
      }
    const breakLine = (editor: EditorView) => {
      const { main } = editor.state.selection
      if (!editing.lineStyle) {
        editor.dispatch(editor.state.replaceSelection('\n'))
        return true
      }
      const text = editor.state.doc.toString()
      const { from, insert, cursor } = lineBreakAt(text, main.head)
      editor.dispatch({
        changes: main.empty
          ? { from, insert }
          : { from: main.from, to: main.to, insert: '\n' },
        selection: { anchor: main.empty ? cursor : main.from + 1 },
        userEvent: 'input',
      })
      return true
    }
    // Typing in the cell is undone first, then changes to the document.
    const undoStep = (editor: EditorView) => {
      if (undoDepth(editor.state)) return undo(editor)
      callbacks.current.stepHistory('undo')
      return true
    }
    const redoStep = (editor: EditorView) => {
      if (redoDepth(editor.state)) return redo(editor)
      callbacks.current.stepHistory('redo')
      return true
    }
    const editor = new EditorView({
      state: EditorState.create({
        doc: editing.original,
        extensions: [
          history(),
          // Part of the typing, so that both are undone together.
          EditorState.transactionFilter.of(transaction => {
            // A nested table needs its own separators.
            if (!transaction.docChanged || !editing.lineStyle) {
              return transaction
            }
            const value = transaction.newDoc.toString()
            const insert = filterInput(value)
            if (insert === value) return transaction
            return [
              transaction,
              { changes: { from: 0, to: value.length, insert }, sequential: true },
            ]
          }),
          LaTeXLanguage,
          visualHighlightStyle,
          themeClassHighlighter,
          visualTheme,
          editorTheme(false, {
            variableName: 'var(--vscode-symbolIcon-variableForeground)',
            string: 'var(--vscode-debugTokenExpression-string)',
          }),
          atomicDecorations({ previewByPath: () => null }),
          markDecorations,
          mousedown,
          overleafKeymap,
          keymap.of([
            { key: 'Escape', run: () => { callbacks.current.cancelEditing(); return true } },
            {
              key: 'Tab',
              run: () => leave('next'),
              shift: () => leave('previous'),
            },
            { key: 'Mod-a', run: selectAll },
            { key: 'Mod-z', run: undoStep, preventDefault: true },
            { key: 'Mod-y', run: redoStep, preventDefault: true },
            { key: 'Mod-Shift-z', run: redoStep, preventDefault: true },
            { key: 'Enter', run: breakLine, shift: breakLine },
            { key: 'ArrowLeft', run: leaveAtEdge('left') },
            { key: 'ArrowRight', run: leaveAtEdge('right') },
            { key: 'ArrowUp', run: leaveFromLine('up') },
            { key: 'ArrowDown', run: leaveFromLine('down') },
          ]),
          EditorView.lineWrapping,
          EditorView.domEventHandlers({
            blur: (event, view) => {
              if (left || lostFocusToMenu(view.contentDOM)) return
              callbacks.current.blurEditing(event.relatedTarget)
            },
          }),
          EditorView.updateListener.of(update => {
            if (update.docChanged || update.selectionSet) {
              const isFormatted = withinFormattingCommand(update.state)
              window.dispatchEvent(
                new CustomEvent('table-formatting-changed', {
                  detail: {
                    bold: isFormatted('\\textbf'),
                    italic: isFormatted('\\textit'),
                  },
                })
              )
            }
            if (update.docChanged) {
              callbacks.current.updateDraft(update.state.doc.toString())
            }
            if (update.docChanged || update.selectionSet) {
              callbacks.current.reportCaret(
                update.state.doc.toString(),
                update.state.selection.main.head
              )
            }
          }),
        ],
      }),
      parent: host,
    })
    editor.focus()
    // A typed key that started the edit can be undone like other typing.
    if (editing.content !== editing.original) {
      editor.dispatch({
        changes: {
          from: 0,
          to: editor.state.doc.length,
          insert: editing.content,
        },
        userEvent: 'input.type',
      })
    }
    editor.dispatch({ selection: { anchor: caretOffset(editor, editing.caret) } })
    return () => editor.destroy()
  }, [])

  if (!editing) return null
  return <div ref={ref} className="table-generator-cell-input" />
}
