import { EditorView, keymap } from '@codemirror/view'
import {
  ChangeSpec,
  EditorSelection,
  EditorState,
  Prec,
  SelectionRange,
} from '@codemirror/state'
import { ancestorNodeOfType } from '../../utils/tree-query'
import {
  ancestorListType,
  unwrapBulletList,
  unwrapDescriptionList,
  unwrapNumberedList,
  wrapInBulletList,
  wrapInDescriptionList,
  wrapInNumberedList,
} from '../toolbar/lists'
import { createListItem } from './utils/list-item'
import { getListType } from '../../utils/tree-operations/lists'
import { toggleRanges } from '../../commands/ranges'

const cursorIsAtStartOfListItem = (state: EditorState) =>
  state.selection.ranges.every(range => {
    const line = state.doc.lineAt(range.from)
    return /\\item\s*$/.test(state.sliceDoc(line.from, range.from))
  })

const indentIncrease = (view: EditorView) => {
  switch (ancestorListType(view.state)) {
    case 'itemize':
      return wrapInBulletList(view)
    case 'enumerate':
      return wrapInNumberedList(view)
    case 'description':
      return wrapInDescriptionList(view)
    default:
      return false
  }
}

const indentDecrease = (view: EditorView) => {
  switch (ancestorListType(view.state)) {
    case 'itemize':
      return unwrapBulletList(view)
    case 'enumerate':
      return unwrapNumberedList(view)
    case 'description':
      return unwrapDescriptionList(view)
    default:
      return false
  }
}

/**
 * Formatting shortcuts that match Overleaf and can be disabled independently.
 */
export const overleafKeymap = Prec.highest(
  keymap.of([
    {
      key: 'Mod-b',
      preventDefault: true,
      run: toggleRanges('\\textbf'),
    },
    {
      key: 'Mod-i',
      preventDefault: true,
      run: toggleRanges('\\textit'),
    },
  ])
)

/** The braces of the heading that the caret is at an edge of. */
const headingAt = (state: EditorState, edge: 'start' | 'end') => {
  const { main } = state.selection
  if (!main.empty) return null
  const command = ancestorNodeOfType(
    state,
    main.head,
    'SectioningCommand',
    edge === 'start' ? -1 : 1
  )
  const argument = command?.getChild('SectioningArgument')
  const title = argument?.getChild('LongArg')
  const close = argument?.getChild('CloseBrace')
  if (!command || !title || !close) return null
  if (main.head !== (edge === 'start' ? title.from : title.to)) return null
  return { command, title, close }
}

// The braces are hidden, so deleting one of them alone would be unexpected.
const deleteAtHeadingStart = (view: EditorView) => {
  const heading = headingAt(view.state, 'start')
  if (!heading) return false
  const { command, title, close } = heading
  view.dispatch({
    changes: [
      { from: command.from, to: title.from },
      { from: close.from, to: close.to },
    ],
    selection: EditorSelection.cursor(command.from),
    userEvent: 'delete.backward',
  })
  return true
}

const deleteAtHeadingEnd = (view: EditorView) => {
  const heading = headingAt(view.state, 'end')
  if (!heading) return false
  const { to } = heading.close
  if (to < view.state.doc.length) {
    view.dispatch({
      changes: { from: to, to: to + 1 },
      userEvent: 'delete.forward',
    })
  }
  return true
}

/**
 * A keymap which provides behaviours for the visual editor,
 * including lists and text formatting.
 */
export const visualKeymap = Prec.highest(
  keymap.of([
    { key: 'Backspace', run: deleteAtHeadingStart },
    { key: 'Delete', run: deleteAtHeadingEnd },
    // create a new list item with the same indentation
    {
      key: 'Enter',
      run: view => {
        const { state } = view

        let handled = false

        const changes = state.changeByRange(range => {
          if (range.empty) {
            const { from } = range
            const listNode = ancestorNodeOfType(state, from, 'ListEnvironment')
            if (listNode) {
              const line = state.doc.lineAt(range.from)
              const endLine = state.doc.lineAt(listNode.to)

              if (line.number === endLine.number - 1) {
                // last item line
                if (/^\\item(\[])?$/.test(line.text.trim())) {
                  // no content on this line

                  // outside the end of the current list
                  const pos = listNode.to + 1

                  // delete the current line
                  const deleteCurrentLine = {
                    from: line.from,
                    to: line.to + 1,
                    insert: '',
                  }

                  const changes: ChangeSpec[] = [deleteCurrentLine]

                  // the new cursor position
                  let range: SelectionRange

                  // if this is a nested list, insert a new empty list item after this list
                  if (
                    listNode.parent?.parent?.parent?.parent?.type.is(
                      'ListEnvironment'
                    )
                  ) {
                    const newListItem = createListItem(state, pos)

                    changes.push({
                      from: pos,
                      insert: newListItem + '\n',
                    })

                    // place the cursor at the end of the new list item
                    range = EditorSelection.cursor(pos + newListItem.length)
                  } else {
                    // place the cursor outside the end of the current list
                    range = EditorSelection.cursor(pos)
                  }

                  handled = true

                  return {
                    changes,
                    range: range.map(state.changes(deleteCurrentLine)),
                  }
                }
              }

              // handle a list item that isn't at the end of a list
              let insert = '\n' + createListItem(state, from)

              const countWhitespaceAfterPosition = (pos: number) => {
                const line = state.doc.lineAt(pos)
                const followingText = state.sliceDoc(pos, line.to)
                const matches = followingText.match(/^(\s+)/)
                return matches ? matches[1].length : 0
              }

              let pos: number

              if (getListType(state, listNode) === 'description') {
                insert = insert.replace(/\\item $/, '\\item[] ')
                // position the cursor inside the square brackets
                pos = from + insert.length - 2
              } else {
                // move the cursor past any whitespace on the new line
                pos = from + insert.length + countWhitespaceAfterPosition(from)
              }

              handled = true

              return {
                changes: { from, insert },
                range: EditorSelection.cursor(pos, -1),
              }
            }

            const sectioningNode = ancestorNodeOfType(
              state,
              from,
              'SectioningCommand'
            )
            if (sectioningNode) {
              // jump out of a section heading to the start of the next line
              const nextLineNumber = state.doc.lineAt(from).number + 1
              if (nextLineNumber <= state.doc.lines) {
                const line = state.doc.line(nextLineNumber)
                handled = true
                return {
                  range: EditorSelection.cursor(line.from),
                }
              }
            }
          }

          return { range }
        })

        if (handled) {
          view.dispatch(changes, {
            scrollIntoView: true,
            userEvent: 'input',
          })
        }

        return handled
      },
    },
    // Increase list indent
    {
      key: 'Mod-]',
      preventDefault: true,
      run: indentIncrease,
    },
    // Decrease list indent
    {
      key: 'Mod-[',
      preventDefault: true,
      run: indentDecrease,
    },
    // Increase list indent
    {
      key: 'Tab',
      preventDefault: true,
      run: view =>
        cursorIsAtStartOfListItem(view.state) && indentIncrease(view),
    },
    // Decrease list indent
    {
      key: 'Shift-Tab',
      preventDefault: true,
      run: indentDecrease,
    },
  ])
)
