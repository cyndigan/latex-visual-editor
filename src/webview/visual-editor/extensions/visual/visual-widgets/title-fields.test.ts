import { describe, expect, it } from 'vitest'
import { authorRange, fromFieldText, toFieldText } from './title-fields'

describe('title and author fields', () => {
  it('finds each author without the space around \\and', () => {
    const argument = String.raw`Ada \and Bob \thanks{x \and y}`
    const text = (index: number) => {
      const range = authorRange(argument, index)!
      return argument.slice(range.from, range.to)
    }
    expect(text(0)).toBe('Ada')
    expect(text(1)).toBe(String.raw`Bob \thanks{x \and y}`)
    expect(authorRange(argument, 2)).toBeNull()
  })

  it('edits line breaks as newlines and writes them back as before', () => {
    const source = 'Ada \\\\\n  University'
    const { text, separators } = toFieldText(source)
    expect(text).toBe('Ada\nUniversity')
    expect(fromFieldText(text, separators)).toBe(source)
    expect(fromFieldText(`${text}\nOslo`, separators)).toBe(`${source} \\\\ Oslo`)
  })

  it('leaves text with comments as it is written', () => {
    const source = 'Ada % lead\n  Lovelace'
    expect(toFieldText(source)).toEqual({ text: source, separators: null })
  })
})
