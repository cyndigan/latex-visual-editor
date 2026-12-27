import { redo, undo } from '@codemirror/commands'
import { Facet } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'

export type HistoryStep = 'undo' | 'redo'

type StepHistory = (view: EditorView, step: HistoryStep) => void

/** How tables undo and redo changes to the document. */
export const documentHistory = Facet.define<StepHistory, StepHistory>({
  combine: values =>
    values[0] ??
    ((view, step) => {
      const command = step === 'undo' ? undo : redo
      command(view)
    }),
})
