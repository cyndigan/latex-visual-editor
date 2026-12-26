import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import {
  figureEditChanges,
  readFigureFields,
  type FigureFields,
} from './figureEdit'
import { parser } from './visual-editor/lezer-latex/latex.mjs'
import { parseFigureData } from './visual-editor/utils/tree-operations/environments'

function open(source: string) {
  const state = EditorState.create({ doc: source })
  let figure: ReturnType<typeof parseFigureData> = null
  parser.parse(source).iterate({
    enter(node) {
      if (!figure && node.type.is('FigureEnvironment')) {
        figure = parseFigureData(node.node, state)
      }
    },
  })
  const slice = (from: number, to: number) => state.sliceDoc(from, to)
  const fields = readFigureFields(slice, figure!)
  return {
    fields,
    edit(changes: Partial<FigureFields>) {
      return state
        .update({
          changes: figureEditChanges(slice, figure!, fields, {
            ...fields,
            ...changes,
          }),
        })
        .state.doc.toString()
    },
  }
}

const figure = String.raw`Before.
\begin{figure*}[ht]
  % keep: raw data in run 14
  \centering
  \includegraphics[width=0.5\textwidth, angle=90]{plot.png}
  \caption[Short]{Results for \textbf{model \emph{A}} at 50\% \} load}
  \label{fig:a}
\end{figure*}
After.`

describe('figure editing', () => {
  it('reads complete values from a figure', () => {
    expect(open(figure.replace(', angle=90', '')).fields).toEqual({
      path: 'plot.png',
      width: '0.5',
      placement: 'ht',
      caption: String.raw`Results for \textbf{model \emph{A}} at 50\% \} load`,
      label: 'fig:a',
    })
  })

  it.each([
    ['starred figure', figure],
    ['subfigure', String.raw`\begin{subfigure}[b]{0.4\textwidth}
  \includegraphics[width=\linewidth]{a.png}
  \caption{Left}
\end{subfigure}`],
    ['custom size', String.raw`\begin{figure}
  \includegraphics[height=5cm]{a.png}
\end{figure}`],
    ['no options', String.raw`\begin{figure}\includegraphics{a.png}\end{figure}`],
    ['multi-line caption', '\\begin{figure}\n\\includegraphics{a.png}\n\\caption{One % }\ntwo}\n\\end{figure}'],
  ])('leaves a %s unchanged when nothing is edited', (_name, source) => {
    expect(open(source).edit({})).toBe(source)
  })

  it('changes only the edited parts', () => {
    const { edit } = open(figure)
    expect(edit({ width: '0.7' })).toBe(figure.replace('width=0.5', 'width=0.7'))
    expect(edit({ path: 'new.png' })).toBe(figure.replace('plot.png', 'new.png'))
    expect(edit({ placement: 'b' })).toBe(figure.replace('[ht]', '[b]'))
    expect(edit({ placement: '' })).toBe(figure.replace('[ht]', ''))
    expect(edit({ label: 'fig:$&' })).toBe(
      figure.replace('fig:a', () => 'fig:$&')
    )
    expect(edit({ caption: String.raw`New \textit{text}` })).toBe(
      figure.replace(/Results.*load/, String.raw`New \textit{text}`)
    )
  })

  it('keeps an existing caption containing its label', () => {
    const source = String.raw`\begin{figure}
\includegraphics{a.png}
\caption{Text \label{fig:a}}
\end{figure}`
    const { edit } = open(source)
    expect(edit({ label: 'fig:b' })).toBe(source.replace('fig:a', 'fig:b'))
    expect(
      edit({ caption: String.raw`New \label{fig:a}`, label: 'fig:b' })
    ).toBe(source.replace(String.raw`Text \label{fig:a}`, String.raw`New \label{fig:b}`))
  })

  it('replaces conflicting sizes only when a width is entered', () => {
    const source = String.raw`\begin{figure}
\includegraphics[trim={0 1 2 3},height=5cm,clip]{a.png}
\end{figure}`
    expect(open(source).fields.width).toBe('')
    expect(open(source).edit({ width: '0.5' })).toBe(
      source.replace('height=5cm', String.raw`width=0.5\linewidth`)
    )
  })

  it('adds a width when the image has no options', () => {
    const source = String.raw`\begin{figure}\includegraphics{a.png}\end{figure}`
    expect(open(source).edit({ width: '0.5' })).toBe(
      source.replace('{a.png}', String.raw`[width=0.5\linewidth]{a.png}`)
    )
  })

  it('adds and removes captions and labels on their own lines', () => {
    const bare = String.raw`\begin{figure}
  \fbox{\includegraphics{a.png}} % note
\end{figure}`
    const full = String.raw`\begin{figure}
  \fbox{\includegraphics{a.png}} % note
  \caption{C}
  \label{L}
\end{figure}`
    const without = (line: string) => full.replace(`\n  ${line}`, '')
    expect(open(bare).edit({ caption: 'C', label: 'L' })).toBe(full)
    expect(open(without('\\caption{C}')).edit({ caption: 'C' })).toBe(full)
    expect(open(without('\\label{L}')).edit({ label: 'L' })).toBe(full)
    expect(open(full).edit({ caption: '', label: '' })).toBe(bare)
  })

  it('switches between raster and SVG commands', () => {
    const source = String.raw`\begin{figure}\includegraphics[width=1\linewidth]{a.png}\end{figure}`
    const svg = String.raw`\begin{figure}\includesvg[width=1\linewidth]{b}\end{figure}`
    expect(open(source).edit({ path: 'b.svg' })).toBe(svg)
    expect(open(svg).edit({ path: 'a.png' })).toBe(source)
  })
})
