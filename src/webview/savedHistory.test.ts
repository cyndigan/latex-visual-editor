import { history, redo, undo, undoDepth } from '@codemirror/commands'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { createStateWithHistory, matchingHistory, saveHistory } from './savedHistory'

const uri = 'file:///a.tex'

function editedState(): EditorState {
  const state = EditorState.create({ doc: 'one two', extensions: history() })
  return state.update({ changes: { from: 3, to: 7 }, userEvent: 'delete' }).state
}

function restore(saved: unknown, text: string): EditorState {
  return createStateWithHistory(
    { doc: text, extensions: history() },
    matchingHistory(saved, uri, text)
  )
}

function run(state: EditorState, command: typeof undo): EditorState {
  let next = state
  command({ state, dispatch: transaction => (next = transaction.state) })
  return next
}

describe('saved undo history', () => {
  it('undoes and redoes edits made before the editor was unloaded', () => {
    const saved = JSON.parse(JSON.stringify(saveHistory(uri, editedState())))
    const undone = run(restore(saved, 'one'), undo)
    expect(undone.doc.toString()).toBe('one two')
    expect(run(undone, redo).doc.toString()).toBe('one')
  })

  it('ignores history for changed text or another document', () => {
    const saved = saveHistory(uri, editedState())
    expect(matchingHistory(saved, uri, 'two')).toBeUndefined()
    expect(matchingHistory(saved, 'file:///b.tex', 'one')).toBeUndefined()
    expect(matchingHistory(undefined, uri, 'one')).toBeUndefined()
    expect(undoDepth(restore(saved, 'two'))).toBe(0)
    expect(
      undoDepth(createStateWithHistory({ doc: 'one' }, { broken: true }))
    ).toBe(0)
  })
})
