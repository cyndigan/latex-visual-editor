// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mathLeaves } from './source-position'

type MathNode = [type: string, latex: string | null, ...children: MathNode[]]

/** Builds the structure that MathJax renders, with its `data-latex` labels. */
function render([type, latex, ...children]: MathNode): Element {
  const element = document.createElement('g')
  element.setAttribute('data-mml-node', type)
  if (latex !== null) element.setAttribute('data-latex', latex)
  element.append(...children.map(render))
  return element
}

const sources = (source: string, node: MathNode) => {
  const container = document.createElement('div')
  container.append(render(node))
  return mathLeaves(container, source).map(({ from, to }) => [
    from,
    source.slice(from, to),
  ])
}

describe('mathLeaves', () => {
  it('finds repeated symbols in reading order', () => {
    const source = String.raw`x + \alpha x`
    expect(
      sources(source, [
        'math',
        source,
        ['mi', 'x'],
        ['mo', '+'],
        ['mi', String.raw`\alpha`],
        ['mi', 'x'],
      ])
    ).toEqual([[0, 'x'], [2, '+'], [4, String.raw`\alpha`], [11, 'x']])
  })

  it('tells equal subscripts and superscripts apart', () => {
    const node = (source: string): MathNode => [
      'math',
      source,
      ['msubsup', source, ['mi', 'x'], ['mn', '2'], ['mn', '2']],
    ]
    // Leaves are listed in source order.
    expect(sources('x_2^2', node('x_2^2'))).toEqual([[0, 'x'], [2, '2'], [4, '2']])
    expect(sources('x^2_2', node('x^2_2'))).toEqual([[0, 'x'], [2, '2'], [4, '2']])
  })

  it('ignores letters in command and environment names', () => {
    const source = String.raw`\begin{align} a &= \beta b \end{align}`
    expect(
      sources(source, [
        'math',
        source,
        ['mi', 'a'],
        ['mo', '='],
        ['mi', String.raw`\beta`],
        ['mi', 'b'],
      ]).map(([from]) => from)
    ).toEqual([14, 17, 19, 25])
  })

  it('maps symbols from a macro to that macro', () => {
    const source = String.raw`x \in \R`
    expect(
      sources(source, [
        'math',
        source,
        ['mi', 'x'],
        ['mo', String.raw`\in`],
        ['TeXAtom', String.raw`\mathbb{R}`, ['mi', 'R']],
      ]).at(-1)
    ).toEqual([6, String.raw`\R`])
  })
})
