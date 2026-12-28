import {
  EditorSelection,
  EditorState,
  StateEffect,
  StateField,
} from '@codemirror/state'
import { type Command, EditorView } from '@codemirror/view'
import {
  type ItemMarker,
  itemMarkerAt,
} from '../../utils/tree-operations/list-items'
import { DescriptionItemWidget } from './visual-widgets/description-item'
import { ItemWidget } from './visual-widgets/item'

/** Whether a marker is shown as a bullet or number, rather than as source. */
function isRendered(state: EditorState, marker: ItemMarker): boolean {
  let rendered = false
  for (const decorations of state.facet(EditorView.decorations)) {
    if (typeof decorations === 'function') continue
    decorations.between(marker.from, marker.to, (from, to, { spec }) => {
      if (
        from < marker.to &&
        to > marker.from &&
        (spec.widget instanceof ItemWidget ||
          spec.widget instanceof DescriptionItemWidget)
      ) {
        rendered = true
      }
    })
  }
  return rendered
}

/** Whether the last thing that happened was typing at the cursor. */
const typing = StateField.define<boolean>({
  create: () => false,
  update(value, tr) {
    if (tr.docChanged) {
      return tr.isUserEvent('input.type') || tr.isUserEvent('delete')
    }
    return tr.selection ? false : value
  },
})

const openMarker = StateEffect.define<number>()

/** The start of the marker that was clicked, until the cursor leaves it. */
const openedMarker = StateField.define<number | null>({
  create: () => null,
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(openMarker)) return effect.value
    }
    if (value === null || (!tr.docChanged && !tr.selection)) return value
    const marker = itemMarkerAt(tr.state, tr.changes.mapPos(value, -1))
    const { head } = tr.state.selection.main
    return marker && head >= marker.from && head <= marker.end
      ? marker.from
      : null
  },
})

const openMarkerOnClick = EditorView.domEventHandlers({
  mousedown(event, view) {
    if (event.button !== 0 || !(event.target instanceof Element)) return
    const element = event.target.closest(
      '.ol-cm-item, .ol-cm-description-item'
    )
    if (!element) return
    const marker = itemMarkerAt(view.state, view.posAtDOM(element))
    if (marker) view.dispatch({ effects: openMarker.of(marker.from) })
  },
})

const isOpened = (state: EditorState, marker: ItemMarker) =>
  state.field(openedMarker, false) === marker.from

const isTyped = (state: EditorState, marker: ItemMarker) =>
  state.field(typing, false) === true &&
  state.sliceDoc(marker.from, marker.end).endsWith('\\item')

/**
 * Whether the source of a marker is shown while the cursor is at it: after
 * clicking its bullet, or while its command is still being typed.
 */
export const isEditingMarker = (state: EditorState, marker: ItemMarker) =>
  isOpened(state, marker) || isTyped(state, marker)

/**
 * Keeps the cursor out of rendered list item markers: anything that would put
 * it in or before one, such as Home or a click, puts it at the item's text
 * instead. A marker that is shown as source is edited like any other text.
 */
const skipMarker = EditorState.transactionFilter.of(tr => {
  if (!tr.selection) return tr
  let selection = tr.selection
  for (const [index, range] of tr.selection.ranges.entries()) {
    if (!range.empty) continue
    const marker = itemMarkerAt(tr.state, range.head)
    if (!marker) continue
    if (!isRendered(tr.docChanged ? tr.state : tr.startState, marker)) continue
    selection = selection.replaceRange(
      EditorSelection.cursor(
        marker.to,
        range.assoc,
        range.bidiLevel ?? undefined, // workaround for inconsistent types
        range.goalColumn
      ),
      index
    )
  }
  return selection === tr.selection ? tr : [tr, { selection }]
})

/**
 * Separates text from the marker of a list item that has no space after its command,
 * so that it doesn't become part of the command.
 */
const separateText = EditorState.transactionFilter.of(tr => {
  if (!tr.isUserEvent('input.type') && !tr.isUserEvent('input.paste')) return tr
  const { startState } = tr
  const spaces: { from: number; insert: string }[] = []
  tr.changes.iterChanges((from, _to, _fromB, _toB, inserted) => {
    if (from === 0 || !/^[^\s[]/.test(inserted.sliceString(0, 1))) return
    const marker = itemMarkerAt(startState, from - 1)
    if (
      marker?.to === from &&
      startState.sliceDoc(marker.from, from).endsWith('\\item') &&
      !isTyped(startState, marker) &&
      (isRendered(startState, marker) || isOpened(startState, marker))
    ) {
      spaces.push({ from, insert: ' ' })
    }
  })
  return spaces.length ? [{ changes: spaces }, tr] : tr
})

export const listItemMarker = [
  typing,
  openedMarker,
  openMarkerOnClick,
  skipMarker,
  separateText,
]

/** Moves left from the start of an item's text, past its marker. */
export const leaveItemBackwards: Command = view => {
  const { state } = view
  const { main, ranges } = state.selection
  if (ranges.length > 1 || !main.empty || main.head === 0) return false
  const marker = itemMarkerAt(state, main.head - 1)
  if (
    marker?.to !== main.head ||
    marker.from === 0 ||
    !isRendered(state, marker)
  ) {
    return false
  }
  view.dispatch({
    selection: EditorSelection.cursor(marker.from - 1),
    scrollIntoView: true,
    userEvent: 'select',
  })
  return true
}
