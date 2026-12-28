import { EditorSelection } from '@codemirror/state'
import { type Command, EditorView, type WidgetType } from '@codemirror/view'

/** A block that the cursor moves into instead of passing it. */
export type EnterableWidget = WidgetType & {
  enter(view: EditorView, from: number, to: number, forward: boolean): void
}

type HiddenBlock = {
  /** The hidden source, with the blank space around it on its lines */
  from: number
  to: number
  enter?: (forward: boolean) => void
}

/** Finds blocks that are shown as a widget or not at all, in document order. */
function hiddenBlocks(view: EditorView, from: number, to: number) {
  const { doc } = view.state
  const blocks: HiddenBlock[] = []
  for (const ranges of view.state.facet(EditorView.atomicRanges)) {
    ranges(view).between(
      doc.lineAt(from).from,
      doc.lineAt(to).to,
      (start, end, value) => {
        if (!value.spec?.block || start === end) return
        const first = doc.lineAt(start)
        const last = doc.lineAt(end)
        const widget = value.spec.widget as Partial<EnterableWidget> | undefined
        blocks.push({
          from: doc.sliceString(first.from, start).trim() ? start : first.from,
          to: doc.sliceString(end, last.to).trim() ? end : last.to,
          enter:
            widget?.enter &&
            (forward => widget.enter?.(view, start, end, forward)),
        })
      }
    )
  }
  return blocks.sort((a, b) => a.from - b.from)
}

const setCursor = (view: EditorView, position: number, goalColumn?: number) =>
  view.dispatch({
    selection: EditorSelection.cursor(
      position,
      undefined,
      undefined,
      goalColumn
    ),
    scrollIntoView: true,
    userEvent: 'select',
  })

/** The position on the line of `edge` that is below or above the cursor. */
function alignedPosition(view: EditorView, edge: number, goalColumn?: number) {
  const coords = view.coordsAtPos(edge)
  if (goalColumn === undefined || !coords) return edge
  const line = view.state.doc.lineAt(edge)
  const position = view.posAtCoords(
    {
      x: view.contentDOM.getBoundingClientRect().left + goalColumn,
      y: (coords.top + coords.bottom) / 2,
    },
    false
  )
  return Math.min(Math.max(position, line.from), line.to)
}

/**
 * Moves the cursor from the edge of a hidden block to what is shown beyond it.
 * Returns false when there is nothing, such as above the title.
 */
export function moveBeyondBlock(
  view: EditorView,
  edge: number,
  forward: boolean,
  goalColumn?: number
): boolean {
  const { doc } = view.state
  for (;;) {
    if (edge === (forward ? doc.length : 0)) return false
    const line = doc.lineAt(edge)
    const position =
      edge === (forward ? line.to : line.from) ? edge + (forward ? 1 : -1) : edge
    const block = hiddenBlocks(view, position, position).find(({ from, to }) =>
      forward ? from === position : to === position
    )
    if (!block) {
      setCursor(view, alignedPosition(view, position, goalColumn), goalColumn)
      return true
    }
    if (block.enter) {
      block.enter(forward)
      return true
    }
    edge = forward ? block.to : block.from
  }
}

/**
 * Moves one visible line. Equations and tables are entered. Other blocks, such
 * as the title and the edges of environments, are passed in both directions.
 */
const moveVertically =
  (forward: boolean): Command =>
  view => {
    const { main, ranges } = view.state.selection
    if (ranges.length > 1 || !main.empty) return false
    const { head: start } = main
    const { head: target, goalColumn } = view.moveVertically(main, forward)

    const blocks = hiddenBlocks(
      view,
      Math.min(start, target),
      Math.max(start, target)
    ).filter(({ from, to }) =>
      forward ? from > start && from <= target : to < start && to >= target
    )
    if (!forward) blocks.reverse()
    for (const block of blocks) {
      if (block.enter) {
        block.enter(forward)
        return true
      }
      if (forward ? target <= block.to : target >= block.from) {
        moveBeyondBlock(
          view,
          forward ? block.to : block.from,
          forward,
          goalColumn
        )
        return true
      }
    }
    return false
  }

export const moveLineUp = moveVertically(false)
export const moveLineDown = moveVertically(true)
