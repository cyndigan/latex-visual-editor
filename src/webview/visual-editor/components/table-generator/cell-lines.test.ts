import { describe, expect, it } from 'vitest'
import { fromCellText, lineBreakAt, toCellText } from './cell-lines'

const plain = { paragraph: false, alignment: 'left' }

describe('cell lines', () => {
  it('writes several lines as a nested tabular', () => {
    expect(fromCellText('a\nb', { ...plain, alignment: 'right' })).toBe(
      String.raw`\begin{tabular}[t]{@{}r@{}}a \\ b\end{tabular}`
    )
  })

  it('uses \\newline in paragraph columns', () => {
    expect(fromCellText('a\nb', { ...plain, paragraph: true })).toBe(
      String.raw`a \newline b`
    )
  })

  it('drops the tabular and trailing lines when one line remains', () => {
    const wrapper = {
      prefix: String.raw`\begin{tabular}[t]{@{}l@{}}`,
      suffix: String.raw`\end{tabular}`,
    }
    expect(fromCellText('a\n', { ...plain, wrapper })).toBe('a')
  })

  it('reads line breaks as newlines and maps positions', () => {
    const source = 'one \\\\\n two \\newline{} three'
    const { text, offset } = toCellText(source)
    expect(text).toBe('one\ntwo\nthree')
    expect(offset(source.indexOf('two'))).toBe(text.indexOf('two'))
    expect(offset(source.indexOf('three'))).toBe(text.indexOf('three'))
  })

  it('keeps breaks that belong to an environment or a command', () => {
    for (const source of [
      String.raw`$\begin{matrix}a \\ b\end{matrix}$`,
      String.raw`\makecell{a \\ b}`,
      String.raw`a \\[2pt] b`,
    ]) {
      expect(toCellText(source).text).toBe(source)
    }
  })

  const breakAt = (marked: string) => {
    const position = marked.indexOf('|')
    const text = marked.replace('|', '')
    const { from, insert } = lineBreakAt(text, position)
    return text.slice(0, from) + insert + text.slice(from)
  }

  it('does not split commands or math', () => {
    expect(breakAt(String.raw`\textbf{ab|cd}`)).toBe('\\textbf{ab}\n\\textbf{cd}')
    expect(breakAt(String.raw`\textbf{ab|} c`)).toBe('\\textbf{ab}\n c')
    expect(breakAt('$a|+b$ c')).toBe('$a+b$\n c')
  })
})
