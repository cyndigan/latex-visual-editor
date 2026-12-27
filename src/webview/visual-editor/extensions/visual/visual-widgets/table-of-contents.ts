import { EditorSelection } from '@codemirror/state'
import { EditorView, WidgetType } from '@codemirror/view'
import { syntaxTree } from '@codemirror/language'
import { loadMathJax } from '../../../../mathjax/load-mathjax'
import {
  getTocEntries,
  TocEntry,
} from '../../../utils/tree-operations/table-of-contents'
import { flashLine } from '../../line-flash'
import { placeCaret } from '../selection'
import { typesetNodeIntoElement } from '../utils/typeset-content'

export class TableOfContentsWidget extends WidgetType {
  destroyed = false

  constructor(public entries: TocEntry[]) {
    super()
  }

  toDOM(view: EditorView) {
    this.destroyed = false
    const element = document.createElement('div')
    element.classList.add('ol-cm-toc')
    // keep the editor's focus and selection until the click is handled
    element.addEventListener('mousedown', event => event.preventDefault())
    // a click beside the entries shows the command, to edit or delete it
    element.addEventListener('mouseup', event => {
      if (
        event.button === 0 &&
        !(event.target as Element).closest('.ol-cm-toc-entry')
      ) {
        placeCaret(view, event, view.posAtDOM(element))
      }
    })

    const card = element.appendChild(document.createElement('div'))
    card.classList.add('ol-cm-toc-card')

    const heading = card.appendChild(document.createElement('div'))
    heading.classList.add('ol-cm-toc-heading')
    heading.textContent = 'Contents'

    const topLevel = Math.min(...this.entries.map(entry => entry.level))
    for (const [index, entry] of this.entries.entries()) {
      const button = card.appendChild(document.createElement('button'))
      button.type = 'button'
      button.classList.add('ol-cm-toc-entry')
      button.style.paddingLeft = `${(entry.level - topLevel) * 1.5 + 0.25}em`
      button.addEventListener('click', () => jumpToEntry(view, index))

      const number = button.appendChild(document.createElement('span'))
      number.classList.add('ol-cm-toc-number')
      number.textContent = entry.number

      const title = button.appendChild(document.createElement('span'))
      typesetNodeIntoElement(entry.titleNode, title, view.state)
      // an optional short title keeps its brackets in the syntax tree
      if (entry.titleNode.type.is('OptionalArgument')) {
        title.textContent = entry.title
      }
    }

    if (this.entries.some(entry => entry.title.includes('$'))) {
      loadMathJax()
        .then(async MathJax => {
          if (!this.destroyed) {
            await MathJax.typesetPromise([element])
            view.requestMeasure()
            MathJax.typesetClear([element])
          }
        })
        .catch(() => {
          element.classList.add('ol-cm-error')
        })
    }

    return element
  }

  eq(widget: TableOfContentsWidget) {
    return (
      widget.entries.length === this.entries.length &&
      widget.entries.every((entry, index) => {
        const other = this.entries[index]
        return (
          entry.level === other.level &&
          entry.number === other.number &&
          entry.title === other.title
        )
      })
    )
  }

  get estimatedHeight() {
    return 100 + this.entries.length * 32
  }

  ignoreEvent() {
    return true
  }

  destroy() {
    this.destroyed = true
  }

  coordsAt(element: HTMLElement) {
    return element.getBoundingClientRect()
  }
}

/** Scrolls a heading to the top and moves the caret into its section. */
function jumpToEntry(view: EditorView, index: number) {
  // looked up again, as the widget outlives edits that move the headings
  const entry = getTocEntries(view.state, syntaxTree(view.state))[index]
  if (!entry) return

  const { doc } = view.state
  let line = doc.lineAt(entry.from)
  const headingEnd = line.to
  // skip labels, which would show their source around the caret
  while (line.number < doc.lines) {
    line = doc.line(line.number + 1)
    if (!/^\s*\\label\s*\{[^}]*\}\s*$/.test(line.text)) break
  }
  // a caret on a command or environment would replace its rendering with
  // source, so stay at the end of the heading then
  const position = /^\s*(\\|\$\$)/.test(line.text) ? headingEnd : line.from

  view.dispatch({
    selection: EditorSelection.cursor(position),
    effects: EditorView.scrollIntoView(entry.from, { y: 'start', yMargin: 16 }),
    userEvent: 'select',
  })
  view.focus()
  flashLine(view, entry.from)
}
