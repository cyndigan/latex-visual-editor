import { describe, expect, it } from 'vitest'
import {
  describeReference,
  findReferenceTarget,
  type ReferenceKind,
} from './references'

const preview = (text: string, kind: ReferenceKind, key: string) => {
  const target = findReferenceTarget(text, kind, key)
  return target && describeReference(text, kind, target)
}

describe('references', () => {
  const document = String.raw`\begin{document}
\section{First \emph{things}}\label{sec:first}
% \label{eq:a}
\begin{equation}\label{eq:a}
  \begin{aligned} a &= b \end{aligned}
\end{equation}
\begin{figure}
  \includegraphics{x}
  \caption[Short]{A caption with $x^{2}$}
  \label{fig:a.b}
\end{figure}
\begin{theorem}[Name]\label{thm:a}
  Body.
\end{theorem}
\begin{lstlisting}[language=C,label=lst:a]
x
\end{lstlisting}
\begin{thebibliography}{9}
\bibitem{one} First source.
\bibitem{two} Second source.
\end{thebibliography}
\end{document}`

  it('skips commented labels and finds the real one', () => {
    const target = findReferenceTarget(document, 'label', 'eq:a')!
    expect(document.slice(target.from - 16, target.from)).toBe('\\begin{equation}')
  })

  it('previews equations without their label', () => {
    const result = preview(document, 'label', 'eq:a')!
    expect(result.math).toBe(true)
    expect(result.source).toMatch(/^\\begin\{equation\}\s+\\begin\{aligned\}/)
    expect(result.source).not.toContain('label')
  })

  it.each([
    ['sec:first', 'Section', String.raw`First \emph{things}`],
    ['fig:a.b', 'Figure', 'A caption with $x^{2}$'],
    ['thm:a', 'Theorem', 'Body.'],
    ['lst:a', 'Lstlisting', ''],
  ])('describes %s', (key, title, source) => {
    expect(preview(document, 'label', key)).toEqual({
      title,
      source,
      math: false,
    })
  })

  it('previews bibliography items and entries', () => {
    expect(preview(document, 'citation', 'one')?.source).toBe('First source.')
    expect(preview(document, 'citation', 'two')?.source).toBe('Second source.')
    const bibliography = `@article{other, title={No}}
@article{knuth84,
  author = {Knuth, Donald and Lamport, Leslie},
  title = "{L}iterate Programming",
  journal = {The Computer Journal},
  year = 1984
}`
    expect(preview(bibliography, 'citation', 'knuth84')).toEqual({
      title: 'Literate Programming',
      source: 'Knuth, Donald; Lamport, Leslie, The Computer Journal, 1984',
      math: false,
    })
  })

  it('returns nothing for an unknown key', () => {
    expect(preview(document, 'label', 'eq')).toBeNull()
  })
})
