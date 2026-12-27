import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { LaTeXLanguage } from '../languages/latex/latex-language'
import { referenceAt } from './reference-links'

describe('referenceAt', () => {
  const source = String.raw`See \eqref{eq:a} and \cite[p.~2]{one, two}.`
  const state = EditorState.create({ doc: source, extensions: [LaTeXLanguage] })
  const at = (text: string) => referenceAt(state, source.indexOf(text) + 1)

  it('finds references to labels', () => {
    expect(at('eq:a')).toMatchObject({ kind: 'label', key: 'eq:a' })
  })

  it('finds the citation key at the position', () => {
    expect(at('one')).toMatchObject({ kind: 'citation', key: 'one' })
    const two = at('two')
    expect(two).toMatchObject({ kind: 'citation', key: 'two' })
    expect(source.slice(two!.from, two!.to)).toBe('two')
  })

  it('uses the first key outside of the keys', () => {
    expect(at('cite')).toMatchObject({ key: 'one' })
  })

  it('ignores other text', () => {
    expect(at('See')).toBeNull()
  })
})
