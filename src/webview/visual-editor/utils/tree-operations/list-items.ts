import { syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import type { SyntaxNode } from '@lezer/common'
import { ancestorOfNodeWithType } from './ancestors'

/** The part of a list item that is shown as its bullet, number or indent. */
export type ItemMarker = {
  /** Start of the command, or of its line when only indentation precedes it */
  from: number
  /** Where the text of the item starts, or its label when it has one */
  to: number
  /** End of the command, including its label and the space after it */
  end: number
}

export function itemMarker(state: EditorState, item: SyntaxNode): ItemMarker {
  const line = state.doc.lineAt(item.from)
  const indented = !state.sliceDoc(line.from, item.from).trim()
  const label = item.getChild('OptionalArgument')
  return {
    from: indented ? line.from : item.from,
    to: label ? label.from + 1 : item.to,
    end: item.to,
  }
}

/** Finds the marker that a position is in or at the start of. */
export function itemMarkerAt(
  state: EditorState,
  position: number
): ItemMarker | null {
  const node = syntaxTree(state).resolveInner(position, 1)
  const item =
    node.type.is('Whitespace') && node.nextSibling?.type.is('Command')
      ? node.nextSibling.firstChild?.firstChild
      : ancestorOfNodeWithType(node, 'Item')
  if (!item?.type.is('Item')) return null
  const marker = itemMarker(state, item)
  return position >= marker.from && position < marker.to ? marker : null
}
