import { createContext, useContext } from 'react'
import type { CellLineStyle } from '../cell-lines'
import type { HistoryStep } from '../document-history'

/** An offset, or the first or last line at a horizontal position. */
export type CaretPosition = number | { x: number; line: 'first' | 'last' }

export type CellDirection =
  | 'next'
  | 'previous'
  | 'left'
  | 'right'
  | 'up'
  | 'down'

/** Something to do once the current edit is part of the document. */
export type TableAction =
  | {
      type: 'edit'
      row: number
      column: number
      caret?: CaretPosition
      /** Stay within the table instead of adding to it. */
      clamp?: boolean
    }
  | { type: 'menu'; command: string }

export type EditingCell = {
  row: number
  cellIndex: number
  content: string
  initial: string
  /** How the edited lines are written back. */
  lineStyle?: CellLineStyle
  /** The content when editing started. */
  original: string
  /** Where the caret starts, if not at the end. */
  caret?: CaretPosition
}

export type EditingContextValue = {
  editing: EditingCell | null
  startEditing(row: number, cellIndex: number, source: string, initial?: string, caret?: CaretPosition): void
  updateDraft(content: string): void
  commitEditing(highlight?: boolean): void
  cancelEditing(): void
  /** Ends the edit because focus moved to `next`. */
  blurEditing(next: EventTarget | null): void
  /** Moves the caret to another cell. Returns false if there is none. */
  leaveCell(direction: CellDirection, x?: number): boolean
  /** Commits the current edit and then runs an action. */
  requestAction(action: TableAction): void
  /** Records where in the source the caret of the edited cell is. */
  reportCaret(draft: string, head: number): void
  /** Whether the edited cell holds text that is not yet in the document. */
  hasDraft(): boolean
  /** Undoes or redoes a change to the document from a cell. */
  stepHistory(step: HistoryStep): void
}

export const EditingContext = createContext<EditingContextValue | null>(null)

export function useTableEditing() {
  const value = useContext(EditingContext)
  if (!value) throw new Error('Table editing context is missing')
  return value
}
