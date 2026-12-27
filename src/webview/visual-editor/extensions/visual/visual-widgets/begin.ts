import { EditorView, WidgetType } from '@codemirror/view'
import { syntaxTree } from '@codemirror/language'
import type { SyntaxNode } from '@lezer/common'
import { ancestorOfNodeWithType } from '../../../utils/tree-operations/ancestors'
import { placeCaret, placeSelectionInsideBlock } from '../selection'

export class BeginWidget extends WidgetType {
  destroyed = false

  constructor(public environment: string) {
    super()
  }

  toDOM(view: EditorView) {
    this.destroyed = false
    const element = document.createElement('div')
    this.buildElement(element, view)

    element.addEventListener('mouseup', event => {
      event.preventDefault()
      const begin = ancestorOfNodeWithType(
        syntaxTree(view.state).resolveInner(view.posAtDOM(element), 1),
        'BeginEnv'
      )
      const position = begin && this.clickedPosition(view, element, begin, event)
      if (typeof position === 'number') placeCaret(view, event, position)
      else view.dispatch(placeSelectionInsideBlock(view, event))
    })

    return element
  }

  /** Maps a click on the displayed name to the environment name. */
  clickedPosition(
    _view: EditorView,
    element: HTMLElement,
    begin: SyntaxNode,
    event: MouseEvent
  ): number | null {
    const group = begin.getChild('EnvNameGroup')
    const from = group?.getChild('OpenBrace')?.to
    const to = group?.getChild('CloseBrace')?.from
    const text = element.querySelector('.ol-cm-environment-name')?.firstChild
    if (from === undefined || to === undefined || !(text instanceof Text)) {
      return null
    }
    const range = document.createRange()
    let index = 0
    for (; index < text.length; index++) {
      range.setStart(text, index)
      range.setEnd(text, index + 1)
      const rect = range.getBoundingClientRect()
      if (event.clientX <= rect.left + rect.width / 2) break
    }
    // The displayed name can differ from the environment name.
    return from + Math.round((index / text.length) * (to - from))
  }

  eq(widget: BeginWidget) {
    return widget.environment === this.environment
  }

  updateDOM(element: HTMLDivElement, view: EditorView) {
    this.destroyed = false
    element.textContent = ''
    element.className = ''
    this.buildElement(element, view)
    return true
  }

  destroy() {
    this.destroyed = true
  }

  ignoreEvent(event: Event): boolean {
    return event.type !== 'mouseup'
  }

  coordsAt(element: HTMLElement) {
    return element.getBoundingClientRect()
  }

  buildName(name: HTMLSpanElement, _view: EditorView) {
    name.textContent = this.environment
  }

  buildElement(element: HTMLDivElement, view: EditorView) {
    element.classList.add('ol-cm-begin', `ol-cm-begin-${this.environment}`)

    const startPadding = document.createElement('span')
    startPadding.classList.add(
      'ol-cm-environment-padding',
      'ol-cm-environment-start-padding'
    )
    element.appendChild(startPadding)

    const name = document.createElement('span')
    name.classList.add('ol-cm-environment-name')
    this.buildName(name, view)
    element.appendChild(name)

    const endPadding = document.createElement('span')
    endPadding.classList.add(
      'ol-cm-environment-padding',
      'ol-cm-environment-end-padding'
    )
    element.appendChild(endPadding)
  }
}
