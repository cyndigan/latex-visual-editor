import { describe, expect, it } from 'vitest'
import { mapOffset } from './map-offset'

/** Maps the | in one text to the other, and returns it marked there. */
const map = (marked: string, to: string) => {
  const at = mapOffset(marked.replace('|', ''), to, marked.indexOf('|'))
  return `${to.slice(0, at)}|${to.slice(at)}`
}

describe('mapOffset', () => {
  const written = String.raw`one \\ two`
  const shown = 'one\ntwo'

  it('finds a position across a line break, both ways', () => {
    expect(map('o|ne\ntwo', written)).toBe(String.raw`o|ne \\ two`)
    expect(map('one|\ntwo', written)).toBe(String.raw`one| \\ two`)
    expect(map('one\nt|wo', written)).toBe(String.raw`one \\ t|wo`)
    expect(map(String.raw`one \\ tw|o`, shown)).toBe('one\ntw|o')
    expect(map(String.raw`one \newline |two`, shown)).toBe('one\n|two')
  })

  it('finds a position past an escaped sign', () => {
    expect(map('R&D| team', String.raw`R\&D team`)).toBe(String.raw`R\&D| team`)
  })

  it('keeps the start and the end', () => {
    expect(map('|one\ntwo', written)).toBe(String.raw`|one \\ two`)
    expect(map('one\ntwo|', written)).toBe(String.raw`one \\ two|`)
  })
})
