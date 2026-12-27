import { BeginWidget } from './begin'
import { EditorView } from '@codemirror/view'
import { SyntaxNode } from '@lezer/common'
import { typesetNodeIntoElement } from '../utils/typeset-content'
import { typesetSourcePosition } from '../utils/source-position'
import { loadMathJax } from '../../../../mathjax/load-mathjax'

export class BeginTheoremWidget extends BeginWidget {
  constructor(
    public environment: string,
    public name: string,
    public argumentNode?: SyntaxNode | null
  ) {
    super(environment)
  }

  toDOM(view: EditorView) {
    const element = super.toDOM(view)
    element.classList.add('ol-cm-begin-theorem')
    return element
  }

  updateDOM(element: HTMLDivElement, view: EditorView) {
    super.updateDOM(element, view)
    element.classList.add('ol-cm-begin-theorem')
    return true
  }

  eq(widget: BeginTheoremWidget) {
    return (
      super.eq(widget) &&
      widget.name === this.name &&
      widget.argumentNode === this.argumentNode
    )
  }

  coordsAt(element: HTMLElement) {
    return element.getBoundingClientRect()
  }

  clickedPosition(
    view: EditorView,
    element: HTMLElement,
    begin: SyntaxNode,
    event: MouseEvent
  ) {
    const suffix = element.querySelector('.ol-cm-environment-argument')
    const argument = begin
      .getChild('OptionalArgument')
      ?.getChild('ShortOptionalArg')
    if (
      suffix &&
      argument &&
      event.clientX >= suffix.getBoundingClientRect().left
    ) {
      const source = view.state.sliceDoc(argument.from, argument.to)
      const offset = typesetSourcePosition(suffix, source, {
        x: event.clientX,
        y: event.clientY,
      })
      if (offset !== null) return argument.from + offset
    }
    return super.clickedPosition(view, element, begin, event)
  }

  buildName(nameElement: HTMLSpanElement, view: EditorView) {
    nameElement.textContent = this.name
    if (this.argumentNode) {
      const suffixElement = document.createElement('span')
      suffixElement.classList.add('ol-cm-environment-argument')
      typesetNodeIntoElement(this.argumentNode, suffixElement, view.state)
      nameElement.append(' (', suffixElement, ')')

      loadMathJax()
        .then(async MathJax => {
          if (!this.destroyed) {
            await MathJax.typesetPromise([nameElement])
            view.requestMeasure()
            MathJax.typesetClear([nameElement])
          }
        })
        .catch(() => {
          nameElement.classList.add('ol-cm-error')
        })
    }
  }
}
