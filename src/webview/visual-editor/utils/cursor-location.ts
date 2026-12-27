// Where the cursor is in the source, so that the source editor can show it too.
import type { ChangeDesc } from '@codemirror/state'

/** Reports the cursor of an editor inside the document, such as a cell's. */
export const reportCursor = (position: number) =>
  window.dispatchEvent(new CustomEvent('nested-cursor', { detail: position }))

/** Asks what is shown at a position to put the caret there. */
export const restoreCursor = (position: number) =>
  window.dispatchEvent(new CustomEvent('restore-cursor', { detail: position }))

/** Moves a position along with a change, staying inside replaced text. */
export function mapCursor(changes: ChangeDesc, position: number) {
  let mapped = position
  changes.iterChangedRanges((fromA, toA, fromB, toB) => {
    if (position >= toA) mapped = position - toA + toB
    else if (position > fromA) mapped = Math.min(fromB + position - fromA, toB)
  })
  return mapped
}
