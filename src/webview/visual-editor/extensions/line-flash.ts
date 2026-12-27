import { StateEffect, StateField } from '@codemirror/state'
import { Decoration, DecorationSet, EditorView } from '@codemirror/view'

// Match LaTeX Workshop's reverse-SyncTeX editor decoration lifetime.
const flashDuration = 500

const setFlash = StateEffect.define<{ from: number; to: number } | null>()

/** Highlights the line that a jump landed on. */
export const lineFlash = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, transaction) {
    let decorations = value.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (effect.is(setFlash)) {
        decorations = effect.value
          ? Decoration.set([
              Decoration.mark({
                class: 'cm-reverse-synctex-highlight',
              }).range(effect.value.from, effect.value.to),
            ])
          : Decoration.none
      }
    }
    return decorations
  },
  provide: field => EditorView.decorations.from(field),
})

const timeouts = new WeakMap<EditorView, number>()

/** Briefly highlights the line containing a position. */
export function flashLine(view: EditorView, position: number) {
  const { from, to } = view.state.doc.lineAt(position)
  window.clearTimeout(timeouts.get(view))
  // a mark cannot be empty
  view.dispatch({ effects: setFlash.of(from < to ? { from, to } : null) })
  timeouts.set(
    view,
    window.setTimeout(() => {
      // the view may have been destroyed in the meantime
      if (view.dom.isConnected) {
        view.dispatch({ effects: setFlash.of(null) })
      }
    }, flashDuration)
  )
}
