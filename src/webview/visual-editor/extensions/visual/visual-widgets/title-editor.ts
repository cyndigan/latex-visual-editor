import { selectAll } from '@codemirror/commands'
import { syntaxTree } from '@codemirror/language'
import { Annotation, EditorState, Prec } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'
import { documentHistory } from '../../../components/table-generator/document-history'
import { LaTeXLanguage } from '../../../languages/latex/latex-language'
import { editorTheme, themeClassHighlighter } from '../../../themes/cm6'
import { atomicDecorations } from '../atomic-decorations'
import { markDecorations } from '../mark-decorations'
import { mousedown } from '../selection'
import { overleafKeymap } from '../visual-keymap'
import { visualHighlightStyle, visualTheme } from '../visual-theme'
import {
  authorRange,
  fromFieldText,
  sameFieldText,
  toFieldText,
} from './title-fields'
import { reportCursor } from '../../../utils/cursor-location'
import { mapOffset } from '../../../utils/map-offset'
import { lostFocusToMenu } from '../../../utils/menu-focus'

export type Field =
  | { command: 'Title' }
  | { command: 'Author'; argument: number; author: number }

const fromDocument = Annotation.define<boolean>()

/** Whether a position of the source is inside the field. */
export function fieldContains(
  state: EditorState,
  field: Field,
  position: number
) {
  const range = fieldRange(state, field)
  return Boolean(range && position >= range.from && position <= range.to)
}

function findArguments(state: EditorState, command: Field['command']) {
  const nodes: SyntaxNode[] = []
  syntaxTree(state).iterate({
    enter(nodeRef) {
      if (!nodeRef.type.is(command)) return
      const argument = nodeRef.node.getChild('TextArgument')
      if (argument) nodes.push(argument)
    },
  })
  return nodes
}

/** Where the field is now, as edits move it. */
function fieldRange(state: EditorState, field: Field) {
  const nodes = findArguments(state, field.command)
  const node =
    field.command === 'Title' ? nodes.at(-1) : nodes[field.argument]
  if (!node) return null
  // Inside the braces
  const from = node.from + 1
  const to = node.to - 1
  if (field.command === 'Title') return { from, to }
  const range = authorRange(state.sliceDoc(from, to), field.author)
  return range && { from: from + range.from, to: from + range.to }
}

/** Replaces only what differs, which keeps the caret in place. */
function difference(from: string, to: string) {
  let start = 0
  while (start < from.length && from[start] === to[start]) start++
  let end = 0
  while (
    end < from.length - start &&
    end < to.length - start &&
    from[from.length - 1 - end] === to[to.length - 1 - end]
  ) {
    end++
  }
  return {
    from: start,
    to: from.length - end,
    insert: to.slice(start, to.length - end),
  }
}

/** A & or % typed as text must not be read as LaTeX. */
const escapeTyping = EditorState.transactionFilter.of(transaction => {
  if (!transaction.docChanged || !transaction.isUserEvent('input')) {
    return transaction
  }
  const value = transaction.newDoc.toString()
  const insert = value.replace(/(?<!\\)[&%]/g, '\\$&')
  if (insert === value) return transaction
  return [
    transaction,
    { changes: difference(value, insert), sequential: true },
  ]
})

/**
 * Edits a title or author where it is shown, changing the source as you type.
 */
export function openFieldEditor(
  view: EditorView,
  element: HTMLElement,
  field: Field,
  /** A click, or a position in the source. */
  caret: { x: number; y: number } | number,
  onClose: () => void
) {
  const range = fieldRange(view.state, field)
  if (!range) return null
  const { text, separators } = toFieldText(
    view.state.sliceDoc(range.from, range.to)
  )

  // What was last written, which can end in a space that \and would claim.
  let written = ''
  const write = (value: string) => {
    const current = fieldRange(view.state, field)
    if (!current) return
    const end = current.from + written.length
    if (view.state.sliceDoc(current.from, end) === written) {
      current.to = Math.max(current.to, end)
    }
    const source = view.state.sliceDoc(current.from, current.to)
    const { separators } = toFieldText(source)
    let insert = fromFieldText(value, separators)
    // Keep \and apart from a name that starts right after it.
    if (/\\and$/.test(view.state.sliceDoc(current.from - 4, current.from))) {
      insert = ` ${insert}`
    }
    const change = difference(source, insert)
    written = insert
    view.dispatch({
      changes: {
        from: current.from + change.from,
        to: current.from + change.to,
        insert: change.insert,
      },
      userEvent: 'input.type',
    })
  }

  const report = (state: EditorState) => {
    const current = fieldRange(view.state, field)
    if (!current) return
    const source = view.state.sliceDoc(current.from, current.to)
    const { head } = state.selection.main
    reportCursor(current.from + mapOffset(state.doc.toString(), source, head))
  }

  const step = (type: 'undo' | 'redo') => () => {
    view.state.facet(documentHistory)(view, type)
    return true
  }
  const close = () => {
    onClose()
    return true
  }

  element.replaceChildren()
  element.classList.add('ol-cm-field-editor')
  const editor = new EditorView({
    state: EditorState.create({
      doc: text,
      extensions: [
        separators ? escapeTyping : [],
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
        Prec.highest(
          keymap.of([
            { key: 'Mod-z', run: step('undo'), preventDefault: true },
            { key: 'Mod-y', run: step('redo'), preventDefault: true },
            { key: 'Mod-Shift-z', run: step('redo'), preventDefault: true },
            { key: 'Mod-a', run: selectAll },
            {
              key: 'Enter',
              run: editor => {
                editor.dispatch(editor.state.replaceSelection('\n'), {
                  userEvent: 'input',
                })
                return true
              },
            },
            {
              key: 'Escape',
              run: () => {
                view.focus()
                return close()
              },
            },
          ])
        ),
        EditorView.lineWrapping,
        EditorView.domEventHandlers({
          blur: (_, editor) => {
            if (lostFocusToMenu(editor.contentDOM)) return
            // after CodeMirror has finished with the event
            window.setTimeout(close)
          },
        }),
        EditorView.updateListener.of(update => {
          if (
            update.docChanged &&
            !update.transactions.some(tr => tr.annotation(fromDocument))
          ) {
            write(update.state.doc.toString())
          }
          if (update.docChanged || update.selectionSet) report(update.state)
        }),
      ],
    }),
    parent: element,
  })
  editor.focus()
  let anchor: number
  if (typeof caret === 'number') {
    const source = view.state.sliceDoc(range.from, range.to)
    anchor = mapOffset(source, text, caret - range.from)
  } else {
    anchor = editor.posAtCoords(caret, false)
  }
  editor.dispatch({ selection: { anchor: Math.min(anchor, text.length) } })

  return {
    editor,
    /** Shows changes made elsewhere, such as by undo. */
    sync() {
      const current = fieldRange(view.state, field)
      if (!current) return
      const { text } = toFieldText(
        view.state.sliceDoc(current.from, current.to)
      )
      const shown = editor.state.doc.toString()
      if (!sameFieldText(text, shown)) {
        editor.dispatch({
          changes: difference(shown, text),
          annotations: fromDocument.of(true),
        })
      }
    },
  }
}
