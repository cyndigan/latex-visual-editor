import * as path from 'node:path'
import { describe, expect, it } from 'vitest'
import { findIncludingRoot, isRootDocument } from './latexRoot'

const project = path.resolve('/project')
const at = (file: string) => path.join(project, file)
const root = (body: string) =>
  `\\documentclass{book}\n\\begin{document}\n${body}\n\\end{document}`
const find = (files: Record<string, string>, target: string) =>
  findIncludingRoot(
    new Map(Object.entries(files).map(([file, text]) => [at(file), text])),
    at(target)
  )

describe('LaTeX main file detection', () => {
  it('recognizes documents that compile on their own', () => {
    expect(isRootDocument(root(''))).toBe(true)
    expect(isRootDocument('\\input{preamble}\n\\begin{document}')).toBe(true)
    expect(isRootDocument('% \\documentclass{book}\n\\section{One}')).toBe(false)
    expect(isRootDocument('50\\% \\documentclass{book}')).toBe(true)
  })

  it('finds a main file through nested includes', () => {
    const files = {
      'main.tex': root('\\include{chapters/two}'),
      'other.tex': root('No chapters'),
      'chapters/two.tex': '\\input{chapters/details.tex}',
      'chapters/details.tex': 'Text',
    }
    expect(find(files, 'chapters/two.tex')).toBe(at('main.tex'))
    expect(find(files, 'chapters/details.tex')).toBe(at('main.tex'))
  })

  it('supports paths relative to the including file and import commands', () => {
    const files = {
      'main.tex': root('\\subfile{a/one}\n\\import{b/}{two}'),
      'a/one.tex': '\\input{part}',
      'a/part.tex': '',
      'b/two.tex': '',
    }
    expect(find(files, 'a/part.tex')).toBe(at('main.tex'))
    expect(find(files, 'b/two.tex')).toBe(at('main.tex'))
  })

  it('ignores commented includes, cycles and unrelated files', () => {
    const files = {
      'main.tex': root('% \\input{one}\n\\input{loop}'),
      'loop.tex': '\\input{loop}\\input{main}',
      'one.tex': '',
    }
    expect(find(files, 'one.tex')).toBeUndefined()
  })
})
