import { EditorState, RangeSet, RangeValue } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { skipAtomicRanges } from './skip-preamble-cursor'

class Hidden extends RangeValue {}

describe('restoring a cursor next to hidden text', () => {
  // The braces around the title of a heading are hidden.
  const doc = '\\section{Title}\nText'
  const state = EditorState.create({ doc })
  const hidden = [
    RangeSet.of([new Hidden().range(0, 9), new Hidden().range(14, 15)]),
  ]
  const restore = (pos: number) => skipAtomicRanges(state, hidden, pos, true)

  it('keeps a cursor at the edge of hidden text', () => {
    expect(restore(14)).toBe(14)
    expect(restore(0)).toBe(0)
  })

  it('moves a cursor out of hidden text', () => {
    expect(restore(4)).toBe(9)
  })
})
