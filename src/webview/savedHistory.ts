import { historyField } from '@codemirror/commands'
import { EditorState, type EditorStateConfig } from '@codemirror/state'

export type SavedHistory = {
  documentUri: string
  documentHash: string
  history: unknown
}

const MAX_HISTORY_LENGTH = 4_000_000

/**
 * Captures undo history so that it survives VS Code unloading a hidden tab.
 */
export function saveHistory(
  documentUri: string,
  state: EditorState
): SavedHistory | undefined {
  const { history } = state.toJSON({ history: historyField })
  if (JSON.stringify(history).length > MAX_HISTORY_LENGTH) return undefined
  return { documentUri, documentHash: hash(state.doc.toString()), history }
}

/**
 * Returns saved history only if it belongs to exactly this document text.
 */
export function matchingHistory(
  saved: unknown,
  documentUri: string,
  text: string
): unknown {
  const candidate = saved as Partial<SavedHistory> | null | undefined
  return candidate?.documentUri === documentUri &&
    candidate.documentHash === hash(text)
    ? candidate.history
    : undefined
}

/**
 * Creates an editor state that continues from previously saved history.
 */
export function createStateWithHistory(
  config: EditorStateConfig,
  history: unknown
): EditorState {
  const state = EditorState.create(config)
  if (history === undefined) return state
  try {
    return EditorState.fromJSON(
      { ...state.toJSON(), history },
      { extensions: config.extensions },
      { history: historyField }
    )
  } catch (error) {
    console.error('Could not restore undo history', error)
    return state
  }
}

/** Fast fingerprint used to detect changes made while a tab was hidden. */
function hash(text: string): string {
  let a = 0x811c9dc5
  let b = 5381
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index)
    a = Math.imul(a ^ code, 0x01000193)
    b = Math.imul(b, 33) ^ code
  }
  return `${text.length}:${a >>> 0}:${b >>> 0}`
}
