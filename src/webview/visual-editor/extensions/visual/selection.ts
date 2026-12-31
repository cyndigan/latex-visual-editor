import {
  EditorSelection,
  StateEffect,
  Line,
  Text,
  StateField,
  EditorState,
} from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { hasEffect, updateHasEffect } from '../../utils/effects'

export const selectionIntersects = (
  selection: EditorSelection,
  extents: { from: number; to: number }
) =>
  selection.ranges.some(
    range =>
      // Case 1: from is inside node
      (extents.from <= range.from && extents.to >= range.from) ||
      // Case 2: to is inside node
      (extents.from <= range.to && extents.to >= range.to)
  )

export const placeSelectionInsideBlock = (
  view: EditorView,
  event: MouseEvent
) => {
  const line = view.lineBlockAtHeight(event.pageY - view.documentTop)

  const selectionRange = EditorSelection.cursor(line.to)
  const selection = event.ctrlKey
    ? view.state.selection.addRange(selectionRange)
    : selectionRange

  return { selection, effects: EditorView.scrollIntoView(line.to) }
}

/** Moves the caret to a clicked position, like a click in ordinary text. */
export const placeCaret = (
  view: EditorView,
  event: MouseEvent,
  position: number
) => {
  const { selection } = view.state
  const range = event.shiftKey
    ? EditorSelection.range(selection.main.anchor, position)
    : EditorSelection.cursor(position)
  view.dispatch({
    selection: event.ctrlKey ? selection.addRange(range) : range,
    effects: EditorView.scrollIntoView(range.head),
    userEvent: 'select',
  })
  view.focus()
}

export const extendBackwardsOverEmptyLines = (
  doc: Text,
  line: Line,
  limit: number = Number.POSITIVE_INFINITY
) => {
  let { number, from } = line
  for (
    let lineNumber = number - 1;
    lineNumber > 0 && number - lineNumber <= limit;
    lineNumber--
  ) {
    const line = doc.line(lineNumber)
    if (line.text.trim().length > 0) {
      break
    }
    from = line.from
  }
  return from
}

export const extendForwardsOverEmptyLines = (
  doc: Text,
  line: Line,
  limit: number = Number.POSITIVE_INFINITY
) => {
  let { number, to } = line
  for (
    let lineNumber = number + 1;
    lineNumber <= doc.lines && lineNumber - number <= limit;
    lineNumber++
  ) {
    const line = doc.line(lineNumber)
    if (line.text.trim().length > 0) {
      break
    }
    to = line.to
  }

  return to
}

export const mouseDownEffect = StateEffect.define<boolean>()
export const hasMouseDownEffect = hasEffect(mouseDownEffect)
export const updateHasMouseDownEffect = updateHasEffect(mouseDownEffect)

/** Records that a table is in use, which does not move the caret. */
export const tableInUseEffect = StateEffect.define<void>()

/** Whether the caret was left behind for a table, until it moves again. */
export const tableInUse = StateField.define<boolean>({
  create: () => false,
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(tableInUseEffect)) return true
      // A click in the text can leave the caret where it was.
      if (effect.is(mouseDownEffect) && effect.value) return false
    }
    return tr.selection ? false : value
  },
})

/**
 * A listener for mousedown and mouseup events, dispatching an event
 * to record the current mousedown status, which is stored in a state field.
 */
const mouseDownListener = EditorView.domEventHandlers({
  mousedown: (_, view) => {
    // not wrapped in a timeout, so update listeners know that the mouse is down before they process the selection
    view.dispatch({
      effects: mouseDownEffect.of(true),
    })
  },
  mouseup: (_, view) => {
    // wrap in a timeout, so update listeners receive this effect after the new selection has finished being handled
    window.setTimeout(() => {
      view.dispatch({
        effects: mouseDownEffect.of(false),
      })
    })
  },
  contextmenu: (_, view) => {
    // treat a `contextmenu` event as a `mouseup` event, which isn't fired
    window.setTimeout(() => {
      view.dispatch({
        effects: mouseDownEffect.of(false),
      })
    })
  },
  drop: (_, view) => {
    // treat a `drop` event as a `mouseup` event, which isn't fired
    window.setTimeout(() => {
      view.dispatch({
        effects: mouseDownEffect.of(false),
      })
    })
  },
})

const mousedownSelectionState = StateField.define<EditorSelection | undefined>({
  create() {
    return undefined
  },
  update(value, tr) {
    if (value && tr.docChanged) {
      value = value.map(tr.changes)
    }

    for (const effect of tr.effects) {
      // store the previous selection on mousedown
      if (effect.is(mouseDownEffect)) {
        value = effect.value ? tr.startState.selection : undefined
      }
    }

    return value
  },
})

export const getMousedownSelection = (state: EditorState) =>
  state.field(mousedownSelectionState)

export const mousedown = [mouseDownListener, mousedownSelectionState]
